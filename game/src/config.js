// Every tuning number, colour and the circuit shape in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. Sunset Circuit GP is a top-down circuit racer: 6 cars, 3 laps, first to the flag.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid (the player plus five rivals). */
export const LAPS = 3;
export const CAR_COUNT = 6;

/** Seconds of countdown before the lights go out. */
export const COUNTDOWN = 3;

/**
 * The circuit's control points, in driving order (counter-clockwise on screen). A Catmull-Rom
 * spline through them is the centreline; sample 0 is the start/finish line on the main straight.
 * The shape: a long main straight, a tight left-hander, an S-curve, a fast top straight, a
 * sweeping right, and a hairpin back onto the straight.
 */
export const TRACK_POINTS = [
  [340, 660], // start/finish, main straight
  [180, 650], // turn 1 entry
  [80, 560], // turn 1, tight left
  [70, 420], // left side, climbing
  [120, 300], // S-curve, left
  [200, 190], // S-curve, right
  [320, 120], // top approach
  [480, 95], // top straight, west
  [700, 85], // top straight
  [920, 95], // top straight, east
  [1080, 150], // sweeping right
  [1180, 280], // fast right
  [1220, 430], // right side, diving
  [1170, 560], // hairpin entry
  [1060, 640], // hairpin, tightest corner
  [860, 660], // main straight, east end
  [560, 665], // main straight, mid
];

/** Half the road's width, in pixels; kerbs sit just outside it. */
export const ROAD_HALF = 52;

/** How far apart, in pixels, the centreline samples sit (the track module samples the spline). */
export const SAMPLE_EVERY = 4;

/** The player's car and its limits. Speeds are px/s; km/h shown is speed * KMH_PER_PX. */
export const PLAYER = {
  accel: 430,
  brake: 760,
  reverseAccel: 260,
  reverseMax: 140,
  topSpeed: 470,
  turnRate: 4.0,
  grip: 9,
  driftGrip: 2.6,
  length: 34,
  width: 18,
};

/** Off the road the car is capped and dragged: grass punishes, it does not stop you. */
export const OFF_ROAD = { topSpeed: 200, drag: 1.4 };

/** Boost pads on the main straight: extra acceleration and a higher cap while on one. */
export const BOOST = { accel: 380, topSpeed: 600 };

/** Slipstream: tuck in behind a rival to go faster — a reward for close racing. While the
 * player sits behindMin..behindMax px behind a rival, within lateral px of its line and
 * above minSpeed, the top speed rises by topBonus and the HUD says so. */
export const SLIPSTREAM = { behindMin: 25, behindMax: 120, lateral: 48, minSpeed: 280, topBonus: 45 };

/** The two boost pads: centreline distances (px from the start line) and half-lengths. */
export const BOOST_PADS = [
  { at: 250, half: 46 },
  { at: 2700, half: 46 },
];

/** The drivers: the player first, then the five rivals, each with its own pace and colour.
 * `grip` is a multiplier on the base lateral grip (PLAYER.grip): 1 is neutral, above 1 the
 * car holds the line, below 1 it slides more. Rivals all run 1. */
export const DRIVERS = [
  { name: 'YOU', color: '#e5484d', dark: '#8f2b2e', topSpeed: 470, accel: 430, skill: 1.0, openWheel: false },
  { name: 'NOVA', color: '#4f8ef7', dark: '#2c5aa8', topSpeed: 462, accel: 424, skill: 0.97, openWheel: true },
  { name: 'KIWI', color: '#43b581', dark: '#2a7a55', topSpeed: 452, accel: 416, skill: 0.94, openWheel: false },
  { name: 'ORBIT', color: '#f2c94c', dark: '#a8871f', topSpeed: 478, accel: 410, skill: 0.92, openWheel: true },
  { name: 'VESPA', color: '#9b6dd6', dark: '#64409a', topSpeed: 448, accel: 420, skill: 0.95, openWheel: false },
  { name: 'COMET', color: '#f2994a', dark: '#a8621f', topSpeed: 458, accel: 412, skill: 0.93, openWheel: true },
];

/** Rubber-banding: a rival behind the player gains a little pace, one ahead loses a little. */
export const RUBBER_BAND = { behindGain: 0.05, aheadLoss: 0.04, range: 420 };

export const PALETTE = {
  backdrop: '#20242e',
  grass: '#5d8a48',
  grassDark: '#527c40',
  asphalt: '#3b3f47',
  asphaltLight: '#454a55',
  edgeLine: '#e8e8e8',
  kerbRed: '#d8443c',
  kerbWhite: '#f2f0e8',
  centreLine: '#c8c25a',
  startLine: '#f2f2f2',
  panel: 'rgba(20, 24, 34, 0.96)',
  panelBorder: '#3a4152',
  text: '#f2f4f6',
  muted: '#aab2c0',
  accent: '#f2994a',
  accentDark: '#c96f1e',
  hudGood: '#7ee787',
  hudBad: '#ff7b72',
  tree: '#2f6b2a',
  treeLight: '#3f8a36',
  tyre: '#22252c',
  grandstand: '#8a5a3b',
  grandstandRoof: '#e07840',
  dust: 'rgba(214, 196, 150, 0.55)',
  smoke: 'rgba(232, 232, 238, 0.55)',
  patch: '#8a7a48',
  patchDark: '#775f3a',
  skid: 'rgba(18, 18, 22, 0.5)',
  boost: '#39c5d8',
  // The finish-screen gap column.
  gap: '#8b94a7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-circuit-gp.best-lap';

/**
 * The three machines the player picks on the title screen (keys 1 / 2 / 3). Each one is a
 * real setup, not a skin: top speed, acceleration and grip all change how the car drives,
 * and the choice is applied to the player driver at race start. FALCON is the balanced
 * default — the same numbers YOU ran before, so the staged screenshots are unchanged.
 */
export const CAR_CHOICES = [
  {
    name: 'FALCON',
    desc: 'Balanced — quick everywhere',
    color: '#ff5a5a',
    dark: '#a83232',
    topSpeed: 470,
    accel: 430,
    grip: 1.0,
  },
  {
    name: 'VIPER',
    desc: 'Rocket off the line',
    color: '#2fd8c8',
    dark: '#1a8a80',
    topSpeed: 452,
    accel: 520,
    grip: 0.92,
  },
  {
    name: 'TITAN',
    desc: 'Fastest down the straight',
    color: '#f2c94c',
    dark: '#a8862a',
    topSpeed: 505,
    accel: 380,
    grip: 1.08,
  },
];
