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

/** The autopilot: chase a point ahead on the line, slow for the corner after it. */
function autopilot(world) {
  const car = world.state.cars[0];
  const track = world.state.track;
  const speed = Math.hypot(car.vx, car.vy);
  const lookahead = 100 + speed * 0.4;
  const target = pointAhead(track, car.sample, lookahead);
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  const sharp = maxCurvatureAhead(track, car.sample, 180);
  // The autopilot drives a touch harder than the rivals so the screenshot race fights
  // through the field instead of trailing it.
  const cornerSpeed = Math.sqrt(1200 / Math.max(sharp, 0.0009));
  const targetSpeed = Math.min(520, cornerSpeed);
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
    if (events & EVENT_FINISH) break;
  }
  const over = world.state.cars[0].finished;
  const best = world.state.cars[0].bestLap;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best };
}
