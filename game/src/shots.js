// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward from
// a fresh grid for a fixed amount of race time, the player's car steered by a simple autopilot
// (aim at a point ahead on the racing line, brake early for corners), so the frame is what a
// real race looks like and the same seed always gives the same frame.

import { STEP } from './config.js';
import { maxCurvatureAhead, pointAhead } from './track.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Race seconds simulated for the play scene: just past the lap-2 line (crossed at ~19.4 s
 * with seed 1), so the LAP 2/3 banner shows and the field is still fighting. */
const PLAY_SECONDS = 20.5;
/** The end scene runs until the player finishes, or this long. */
const END_LIMIT_SECONDS = 300;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** The autopilot: chase a point ahead on the racing line, slow for the corner after it. It
 * also overtakes: when a rival sits on the line just ahead, it moves to the other side of
 * the line instead of sitting on the rival's bumper — the old version aimed at the
 * centreline always and locked the player behind NOVA for a whole lap at 172 px/s, the
 * contact scrub's equilibrium, which is why the staged shots showed YOU in P6. The offset
 * is a deterministic function of the track position, so the same seed stages the same
 * frame. */
function autopilot(world) {
  const car = world.state.cars[0];
  const track = world.state.track;
  const speed = Math.hypot(car.vx, car.vy);
  const lookahead = 100 + speed * 0.4;
  const target = pointAhead(track, car.sample, lookahead);
  // Base line: weave gently across the road so the car does not sit in one rut.
  let offset = 24 * Math.sin(car.sample * 0.01);
  // Overtake: a rival on the line just ahead — pass on the side it is not on.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (let j = 1; j < world.state.cars.length; j += 1) {
    const rival = world.state.cars[j];
    if (rival.finished) continue;
    const ahead = rival.progress - car.progress;
    if (ahead < 0 || ahead > 170) continue;
    const dx = rival.x - car.x;
    const dy = rival.y - car.y;
    const lateral = -dx * fy + dy * fx;
    if (Math.abs(lateral) > 55) continue;
    offset = lateral >= 0 ? -46 : 46;
    break;
  }
  const tx = target.x - Math.sin(target.heading) * offset;
  const ty = target.y + Math.cos(target.heading) * offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const sharp = maxCurvatureAhead(track, car.sample, 180);
  // The autopilot drives harder than the rivals so the screenshot race fights at the front
  // instead of trailing it: it carries much more speed through corners (factor 1800 vs the
  // rivals' 900) and uses the boost pads' higher cap on the straights.
  const cornerSpeed = Math.sqrt(1800 / Math.max(sharp, 0.0009));
  const targetSpeed = Math.min(560, cornerSpeed);
  return {
    throttle: speed < targetSpeed ? 1 : 0,
    brake: speed > targetSpeed + 50 ? 1 : 0,
    steer,
  };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best lap to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilot(world));
    // The play scene ends when the player finishes; the end scene keeps going until the
    // whole field is in (or 30 s after the player finished), so the results table shows
    // every car with a time and a gap, not five cars still mid-lap.
    if (name === 'end') {
      const player = world.state.cars[0];
      if (player.finished && (world.state.phase === 'done' || world.state.elapsed > player.finishTime + 30)) break;
    } else if (events & EVENT_FINISH) break;
  }
  const over = world.state.cars[0].finished;
  const best = world.state.cars[0].bestLap;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best };
}
