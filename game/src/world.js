// The race itself, with no drawing and no browser in it: the cars, their physics, the rival
// drivers, laps, positions, collisions, skid marks and dust. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import { BOOST, BOOST_PADS, CAR_COUNT, COUNTDOWN, DRIVERS, FIELD, LAPS, OFF_ROAD, PLAYER, ROAD_HALF, RUBBER_BAND, SAMPLE_EVERY, SLIPSTREAM, STEP } from './config.js';
import { buildTrack, indexDelta, maxCurvatureAhead, nearestSample, nearestSampleFull, pointAhead } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;

const TWO_PI = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A rival's racing line offset: re-rolled now and then so the field moves around. */
function rollOffset(random) {
  return (random() * 2 - 1) * 30;
}

export function createWorld(random) {
  const track = buildTrack();
  const length = track.length;

  // Static scenery, placed once from the seed: trees clear of the road, tyre stacks outside the
  // sharp corners, a grandstand along the main straight.
  const trees = [];
  for (let i = 0; i < 90; i += 1) {
    const x = 30 + random() * (FIELD.width - 60);
    const y = 30 + random() * (FIELD.height - 60);
    const near = nearestSampleFull(track, x, y);
    if (near.dist > ROAD_HALF + 42) trees.push({ x, y, r: 12 + random() * 10 });
  }
  const tyres = [];
  for (let i = 0; i < track.count; i += 24) {
    if (Math.abs(track.curvature[i]) > 0.006) {
      const s = track.samples[i];
      const h = track.heading[i];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const side = track.curvature[i] > 0 ? 1 : -1;
      tyres.push({ x: s[0] + nx * side * (ROAD_HALF + 26), y: s[1] + ny * side * (ROAD_HALF + 26) });
    }
  }
  // Dry patches on the grass, clear of the road: the infield is terrain, not flat green.
  const patches = [];
  for (let i = 0; i < 40 && patches.length < 14; i += 1) {
    const x = 60 + random() * (FIELD.width - 120);
    const y = 60 + random() * (FIELD.height - 120);
    const near = nearestSampleFull(track, x, y);
    if (near.dist > ROAD_HALF + 70) {
      patches.push({ x, y, rx: 45 + random() * 65, ry: 26 + random() * 42, rot: random() * Math.PI, dark: random() < 0.5 });
    }
  }

  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    cars.push({
      driver: DRIVERS[i],
      x: 0, y: 0, angle: 0, vx: 0, vy: 0,
      sample: 0, progress: 0, lap: 1, lapsDone: 0,
      lapStart: 0, lapTimes: [], totalTime: 0, bestLap: 0,
      finished: false, finishTime: 0, position: i + 1,
      offRoad: false, drifting: false, onBoost: false, slipstream: false,
      offset: rollOffset(random), offsetTimer: 2 + random() * 4,
    });
  }

  const skids = [];
  const dust = [];
  const state = {
    track, cars, trees, tyres, patches,
    skids, dust,
    phase: 'countdown', countdown: COUNTDOWN, goFlash: 0,
    lapFlash: 0, lapFlashLap: 1,
    elapsed: 0,
  };

  function gridSpot(i) {
    // Two-wide rows behind the start line, the player last so there is a field to fight through:
    // car 0 (the player) takes the back row, the last rival the front row.
    const row = Math.floor((CAR_COUNT - 1 - i) / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const index = (((-44 - row * 30) % track.count) + track.count) % track.count;
    const s = track.samples[index];
    const h = track.heading[index];
    return { x: s[0] - Math.sin(h) * side * 26, y: s[1] + Math.cos(h) * side * 26, angle: h, sample: index };
  }

  function reset() {
    skids.length = 0;
    dust.length = 0;
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const spot = gridSpot(i);
      car.x = spot.x;
      car.y = spot.y;
      car.angle = spot.angle;
      car.vx = 0;
      car.vy = 0;
      car.sample = spot.sample;
      car.progress = -((44 + Math.floor((CAR_COUNT - 1 - i) / 2) * 30) * SAMPLE_EVERY);
      car.lap = 1;
      car.lapsDone = 0;
      car.lapStart = 0;
      car.lapTimes = [];
      car.totalTime = 0;
      car.bestLap = 0;
      car.finished = false;
      car.finishTime = 0;
      car.position = i + 1;
      car.offRoad = false;
      car.drifting = false;
      car.onBoost = false;
      car.slipstream = false;
    }
    state.phase = 'countdown';
    state.countdown = COUNTDOWN;
    state.goFlash = 0;
    state.lapFlash = 0;
    state.lapFlashLap = 1;
    state.elapsed = 0;
  }

  function onPad(car) {
    const mod = (((car.progress % length) + length) % length);
    for (const pad of BOOST_PADS) {
      if (Math.abs(mod - pad.at) < pad.half) return true;
    }
    return false;
  }

  /** Drive one car one step. `drive` is { throttle, brake, steer } in -1..1. */
  function driveCar(car, drive, dt) {
    const d = car.driver;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    let vF = car.vx * fx + car.vy * fy;
    let vL = car.vx * rx + car.vy * ry;

    const top = car.onBoost ? BOOST.topSpeed : d.topSpeed + (car.slipstream ? SLIPSTREAM.topBonus : 0);
    if (drive.throttle > 0) vF += d.accel * drive.throttle * dt;
    if (drive.brake > 0) vF -= PLAYER.brake * drive.brake * dt;
    if (vF > top) vF = top;
    if (vF < -PLAYER.reverseMax) vF = -PLAYER.reverseMax;
    if (drive.throttle === 0 && drive.brake === 0) vF -= vF * 0.22 * dt;

    const speedFactor = clamp(Math.abs(vF) / 80, 0, 1) * (1 - 0.22 * clamp(Math.abs(vF) / 530, 0, 1));
    const dir = vF >= 0 ? 1 : -1;
    car.angle += drive.steer * PLAYER.turnRate * speedFactor * dir * dt;

    const drifting = Math.abs(drive.steer) >= 0.95 && Math.abs(vF) > 300;
    car.drifting = drifting;
    // The driver's grip factor (1 for every rival; the player's car choice sets it).
    const grip = drifting ? PLAYER.driftGrip : PLAYER.grip * (d.grip ?? 1);
    vL *= Math.exp(-grip * dt);
    if (drifting) vF -= vF * 0.3 * dt;

    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    const nrx = -nfy;
    const nry = nfx;
    car.vx = nfx * vF + nrx * vL;
    car.vy = nfy * vF + nry * vL;
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    const near = nearestSample(track, car.x, car.y, car.sample);
    const delta = indexDelta(track, car.sample, near.index);
    car.sample = near.index;
    car.progress += delta * SAMPLE_EVERY;
    car.offRoad = near.dist > ROAD_HALF;
    if (car.offRoad && vF > OFF_ROAD.topSpeed) {
      const f = Math.max(OFF_ROAD.topSpeed, vF - 620 * dt);
      const k = f / Math.max(1, vF);
      car.vx *= k;
      car.vy *= k;
    }
    car.onBoost = onPad(car);

    if (car.drifting || (drive.brake > 0 && Math.abs(vF) > 320)) {
      if (skids.length > 500) skids.shift();
      skids.push({ x: car.x - nfx * 14, y: car.y - nfy * 14, angle: car.angle, life: 1 });
    }
    // Drifting throws grey smoke off the rear wheels; off-road running throws dust.
    if (car.drifting && Math.abs(vF) > 300 && dust.length < 120) {
      dust.push({ x: car.x - nfx * 14 + (random() - 0.5) * 8, y: car.y - nfy * 14 + (random() - 0.5) * 8, life: 0.5, r: 4 + random() * 4, smoke: true });
    }
    if (car.offRoad && Math.abs(vF) > 120 && dust.length < 120) {
      dust.push({ x: car.x - nfx * 12, y: car.y - nfy * 12, life: 0.7, r: 5 + random() * 5 });
    }
  }

  /** The rival drivers: follow the racing line, brake early for corners, stay in the fight. */
  function aiDrive(car, dt) {
    const speed = Math.hypot(car.vx, car.vy);
    car.offsetTimer -= dt;
    if (car.offsetTimer <= 0) {
      car.offset = rollOffset(random);
      car.offsetTimer = 2 + random() * 4;
    }
    const lookahead = 90 + speed * 0.38;
    const target = pointAhead(track, car.sample, lookahead);
    const tx = target.x - Math.sin(target.heading) * car.offset;
    const ty = target.y + Math.cos(target.heading) * car.offset;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const diff = wrapAngle(want - car.angle);
    const steer = clamp(diff * 2.4, -1, 1);

    const sharp = maxCurvatureAhead(track, car.sample, 170);
    let targetSpeed = Math.sqrt(900 / Math.max(sharp, 0.0009));
    const player = cars[0];
    const gap = player.progress - car.progress;
    let band = 1;
    if (gap > RUBBER_BAND.range) band = 1 + RUBBER_BAND.behindGain;
    else if (gap < -RUBBER_BAND.range) band = 1 - RUBBER_BAND.aheadLoss;
    targetSpeed = Math.min(car.driver.topSpeed * band, targetSpeed);
    const throttle = speed < targetSpeed ? 1 : 0;
    const brake = speed > targetSpeed + 50 ? 1 : 0;
    return { throttle, brake, steer };
  }

  function rankCars() {
    const order = cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lapsDone !== b.lapsDone) return b.lapsDone - a.lapsDone;
      return b.progress - a.progress;
    });
    for (let i = 0; i < order.length; i += 1) order[i].position = i + 1;
  }

  function step(dt, input) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
        state.goFlash = 1;
      }
      return 0;
    }
    if (state.phase !== 'race') return 0;
    state.elapsed += dt;
    if (state.goFlash > 0) state.goFlash -= dt;
    if (state.lapFlash > 0) state.lapFlash -= dt;

    // Slipstream, player only: tuck in behind a rival and the car picks up pace. Checked
    // from last step's positions, so it applies while the player holds the gap.
    const player = cars[0];
    const pSpeed = Math.hypot(player.vx, player.vy);
    let slip = false;
    if (!player.finished && pSpeed > SLIPSTREAM.minSpeed) {
      for (let j = 1; j < cars.length; j += 1) {
        const rival = cars[j];
        if (rival.finished) continue;
        const ahead = rival.progress - player.progress;
        if (ahead < SLIPSTREAM.behindMin || ahead > SLIPSTREAM.behindMax) continue;
        const dx = rival.x - player.x;
        const dy = rival.y - player.y;
        const fx = Math.cos(player.angle);
        const fy = Math.sin(player.angle);
        const lateral = Math.abs(-dx * fy + dy * fx);
        if (lateral < SLIPSTREAM.lateral) {
          slip = true;
          break;
        }
      }
    }
    player.slipstream = slip;

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished && i === 0) continue;
      let drive = i === 0 ? input : aiDrive(car, dt);
      if (car.finished) drive = { throttle: Math.min(drive.throttle, 0.4), brake: 0, steer: drive.steer };
      driveCar(car, drive, dt);
      if (car.finished) continue;
      const before = car.lapsDone;
      if (car.progress >= 0) car.lapsDone = Math.floor(car.progress / length);
      if (car.lapsDone > before) {
        const lapTime = state.elapsed - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = state.elapsed;
        car.lap = Math.min(LAPS, car.lapsDone + 1);
        if (i === 0) {
          events |= EVENT_LAP;
          state.lapFlash = 2;
          state.lapFlashLap = car.lap;
        }
      }
      if (car.lapsDone >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = state.elapsed;
        car.totalTime = state.elapsed;
        if (i === 0) events |= EVENT_FINISH;
      }
    }

    // Car to car: push apart and scrub a little speed, so contact costs time.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 30) {
          const push = (30 - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          a.vx *= 0.96;
          a.vy *= 0.96;
          b.vx *= 0.96;
          b.vy *= 0.96;
        }
      }
    }

    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= dt / 6;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      dust[i].life -= dt;
      if (dust[i].life <= 0) dust.splice(i, 1);
    }

    rankCars();
    // The race is over only when the whole field has finished, so the results table can
    // fill in: the player crossing the line does not freeze the rivals mid-lap. (The live
    // game still shows the over screen as soon as the player finishes; the staged end
    // shot keeps stepping until the field is in.)
    if (cars.every((c) => c.finished)) state.phase = 'done';
    return events;
  }

  reset();
  return { state, reset, step };
}
