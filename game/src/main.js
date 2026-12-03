// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and race over.
//
// ?seed=N fixes the race (rival lines and scenery). ?shot=start|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.

import { BEST_KEY, CAR_CHOICES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // The machine picked on the title screen (keys 1 / 2 / 3); 0 is FALCON, the default.
  let carChoice = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    // Apply the picked machine to the player driver: a real setup, not a skin.
    const choice = CAR_CHOICES[carChoice];
    const you = world.state.cars[0].driver;
    you.topSpeed = choice.topSpeed;
    you.accel = choice.accel;
    you.grip = choice.grip;
    you.color = choice.color;
    you.dark = choice.dark;
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Racing ${choice.name}. 3 laps, 6 cars. First to the flag wins.`);
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = world.state.cars[0];
    if (player.bestLap > 0 && (best === 0 || player.bestLap < best)) {
      best = player.bestLap;
      saveBest(best);
    }
    announce(`Race over. You finished P${player.position}. Best lap ${best.toFixed(3)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    const sel = input.takeSelect();
    if (sel >= 0 && screen === SCREEN_TITLE) {
      carChoice = sel;
      announce(`Picked ${CAR_CHOICES[carChoice].name}: ${CAR_CHOICES[carChoice].desc}.`);
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const events = world.step(STEP, input.drive());
    if (events & EVENT_FINISH) endRace();
    else if (events & EVENT_LAP) {
      const player = world.state.cars[0];
      announce(`Lap ${player.lap} of 3. Position P${player.position}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, carChoice);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Circuit GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
