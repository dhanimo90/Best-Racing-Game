// The circuit: a closed Catmull-Rom spline through the control points, sampled into a dense
// centreline. Everything the race needs asks the centreline: where the road is, how far along it
// a car is, which way it points, and how sharp the corner ahead is.

import { ROAD_HALF, SAMPLE_EVERY, TRACK_POINTS } from './config.js';

/** One point on a Catmull-Rom segment: p0..p3 are the surrounding control points. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points every SAMPLE_EVERY px, with heading and curvature. */
export function buildTrack() {
  const points = TRACK_POINTS;
  const count = points.length;
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    const steps = 24;
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to even spacing so a sample index means a distance along the track.
  // cum[i] is the distance from raw[0] to raw[i]; cum[m] is the full loop length.
  const m = raw.length;
  const cum = [0];
  for (let i = 1; i <= m; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % m];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[m];
  const samples = [];
  let target = SAMPLE_EVERY;
  let ri = 1;
  while (target < length) {
    while (cum[ri] < target) ri += 1;
    const a = raw[ri - 1];
    const b = raw[ri % m];
    const f = (target - cum[ri - 1]) / Math.max(1e-6, cum[ri] - cum[ri - 1]);
    samples.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    target += SAMPLE_EVERY;
  }
  const n = samples.length;
  const heading = new Float64Array(n);
  const curvature = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = samples[(i - 4 + n) % n];
    const b = samples[(i + 4) % n];
    heading[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h0 = Math.atan2(samples[(i + 1) % n][1] - samples[i][1], samples[(i + 1) % n][0] - samples[i][0]);
    const h1 = Math.atan2(samples[i][1] - samples[(i - 1 + n) % n][1], samples[i][0] - samples[(i - 1 + n) % n][0]);
    let dh = h0 - h1;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    curvature[i] = dh / SAMPLE_EVERY;
  }
  return { samples, heading, curvature, length: n * SAMPLE_EVERY, count: n };
}

/**
 * The nearest centreline sample to (x, y), searching a window around `hint` (the car's last
 * sample). The window is small on purpose: at a hairpin the far leg of the track is spatially
 * close, and a wide search would let a car jump across it and skip track. Returns
 * { index, dist } with dist in px.
 */
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  const window = 24;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hint + k) % count) + count) % count;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** The nearest centreline sample to (x, y), searching the whole track (one-off use). */
export function nearestSampleFull(track, x, y) {
  const { samples, count } = track;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i += 1) {
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** True when (x, y) is on the road surface (inside the road half-width). */
export function onRoad(track, x, y, hint) {
  return nearestSample(track, x, y, hint).dist <= ROAD_HALF;
}

/** Signed index change from `from` to `to` along the loop (wraps at the start line). */
export function indexDelta(track, from, to) {
  let d = to - from;
  const half = track.count / 2;
  if (d > half) d -= track.count;
  if (d < -half) d += track.count;
  return d;
}

/** The point `ahead` px along the centreline from sample `index`, and its heading. */
export function pointAhead(track, index, ahead) {
  const steps = Math.round(ahead / SAMPLE_EVERY);
  const i = (((index + steps) % track.count) + track.count) % track.count;
  return { x: track.samples[i][0], y: track.samples[i][1], heading: track.heading[i], index: i };
}

/** The sharpest |curvature| in the next `ahead` px from sample `index`. */
export function maxCurvatureAhead(track, index, ahead) {
  const steps = Math.round(ahead / SAMPLE_EVERY);
  let max = 0;
  for (let s = 0; s <= steps; s += 1) {
    const c = Math.abs(track.curvature[(((index + s) % track.count) + track.count) % track.count]);
    if (c > max) max = c;
  }
  return max;
}
