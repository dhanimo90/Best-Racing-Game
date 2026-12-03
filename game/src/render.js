// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop colour.
// Flat vector shapes, canvas text for the HUD and the panels.

import { BOOST_PADS, CAR_CHOICES, FIELD, FONT, LAPS, PALETTE, ROAD_HALF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const KMH_PER_PX = 0.45;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  let geo = null;
  // Frames painted: drives the win confetti, so it falls while the results are up.
  let frames = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** The follow camera: zoomed in on the player, clamped so the view never leaves the field.
   * 1.35 keeps the player car big while showing enough of the circuit to read the corner. */
  const CAM_ZOOM = 1.35;
  function applyCamera(player) {
    const vw = FIELD.width / CAM_ZOOM;
    const vh = FIELD.height / CAM_ZOOM;
    const cx = Math.min(Math.max(player.x, vw / 2), FIELD.width - vw / 2);
    const cy = Math.min(Math.max(player.y, vh / 2), FIELD.height - vh / 2);
    const s = view.scale * CAM_ZOOM;
    const tx = view.x + (FIELD.width / 2) * view.scale - cx * s;
    const ty = view.y + (FIELD.height / 2) * view.scale - cy * s;
    context.setTransform(s, 0, 0, s, tx, ty);
  }

  function applyField() {
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  }
  function buildGeo(track) {
    const left = [];
    const right = [];
    const kerbs = [];
    for (let i = 0; i < track.count; i += 1) {
      const s = track.samples[i];
      const h = track.heading[i];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      left.push([s[0] + nx * ROAD_HALF, s[1] + ny * ROAD_HALF]);
      right.push([s[0] - nx * ROAD_HALF, s[1] - ny * ROAD_HALF]);
      if (i % 6 === 0 && Math.abs(track.curvature[i]) > 0.004) {
        const side = track.curvature[i] > 0 ? 1 : -1;
        kerbs.push({ x: s[0] + nx * side * (ROAD_HALF + 5), y: s[1] + ny * side * (ROAD_HALF + 5), angle: h, red: (i / 6) % 2 === 0 });
      }
    }
    return { left, right, kerbs };
  }

  function pathFrom(points) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    context.closePath();
  }

  function text(value, x, y, size, color, align, weight) {
    context.fillStyle = color;
    context.font = `${weight || 600} ${size}px ${FONT}`;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1.5;
    context.stroke();
  }

  function drawTrack(state) {
    const track = state.track;
    if (geo === null) geo = buildGeo(track);
    // Road.
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = ROAD_HALF * 2;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    pathFrom(track.samples.map((s) => [s[0], s[1]]));
    context.stroke();
    // Centre dashes.
    context.strokeStyle = PALETTE.centreLine;
    context.lineWidth = 3;
    context.setLineDash([20, 26]);
    context.beginPath();
    context.moveTo(track.samples[0][0], track.samples[0][1]);
    for (let i = 1; i < track.samples.length; i += 1) context.lineTo(track.samples[i][0], track.samples[i][1]);
    context.closePath();
    context.stroke();
    context.setLineDash([]);
    // Edge lines.
    context.strokeStyle = PALETTE.edgeLine;
    context.lineWidth = 3;
    pathFrom(geo.left);
    context.stroke();
    pathFrom(geo.right);
    context.stroke();
    // Kerbs on the outside of the sharp corners.
    for (const k of geo.kerbs) {
      context.save();
      context.translate(k.x, k.y);
      context.rotate(k.angle);
      context.fillStyle = k.red ? PALETTE.kerbRed : PALETTE.kerbWhite;
      context.fillRect(-7, -5, 14, 10);
      context.restore();
    }
    // Boost pads: chevrons on the main straight.
    for (const pad of BOOST_PADS) {
      const idx = Math.round(pad.at / 4) % track.count;
      const s = track.samples[idx];
      const h = track.heading[idx];
      context.save();
      context.translate(s[0], s[1]);
      context.rotate(h);
      context.fillStyle = PALETTE.boost;
      context.globalAlpha = 0.75;
      for (let c = -1; c <= 1; c += 1) {
        context.beginPath();
        context.moveTo(c * 28 - 12, -34);
        context.lineTo(c * 28 + 4, 0);
        context.lineTo(c * 28 - 12, 34);
        context.lineTo(c * 28 - 2, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
    context.globalAlpha = 1;
    // Start/finish: a checkered strip across the road at sample 0.
    const s0 = track.samples[0];
    const h0 = track.heading[0];
    context.save();
    context.translate(s0[0], s0[1]);
    context.rotate(h0);
    for (let r = -2; r < 2; r += 1) {
      for (let c = -4; c < 4; c += 1) {
        context.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        context.fillRect(c * 13, r * 13, 13, 13);
      }
    }
    context.restore();
    // Start gantry: two posts and the circuit name over the line.
    context.save();
    context.translate(s0[0], s0[1]);
    context.rotate(h0);
    context.fillStyle = '#22252c';
    context.fillRect(-4, -ROAD_HALF - 16, 8, 16);
    context.fillRect(-4, ROAD_HALF, 8, 16);
    context.fillStyle = PALETTE.grandstandRoof;
    context.fillRect(-8, -ROAD_HALF - 20, 16, ROAD_HALF * 2 + 40);
    context.fillStyle = '#ffffff';
    context.font = `700 13px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.save();
    context.rotate(Math.PI / 2);
    context.fillText('SUNSET CIRCUIT', 0, -2);
    context.restore();
    context.restore();
  }

  function drawScenery(state) {
    // Dry patches on the grass, under everything else.
    for (const p of state.patches) {
      context.save();
      context.translate(p.x, p.y);
      context.rotate(p.rot);
      context.fillStyle = p.dark ? PALETTE.patchDark : PALETTE.patch;
      context.globalAlpha = 0.5;
      context.beginPath();
      context.ellipse(0, 0, p.rx, p.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
    context.globalAlpha = 1;
    for (const t of state.trees) {
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLight;
      context.beginPath();
      context.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    for (const t of state.tyres) {
      context.fillStyle = PALETTE.tyre;
      context.beginPath();
      context.arc(t.x, t.y, 11, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(t.x, t.y, 5, 0, Math.PI * 2);
      context.fillStyle = '#3a3e46';
      context.fill();
    }
    // Grandstand in the infield along the main straight.
    context.fillStyle = PALETTE.grandstand;
    roundRect(context, 480, 540, 320, 34, 6);
    context.fill();
    context.fillStyle = PALETTE.grandstandRoof;
    roundRect(context, 480, 534, 320, 12, 6);
    context.fill();
    context.fillStyle = '#d8d3c8';
    for (let x = 492; x < 790; x += 14) {
      context.fillRect(x, 554, 6, 6);
      context.fillRect(x + 3, 566, 5, 5);
    }
  }

  function drawSkidsAndDust(state) {
    for (const s of state.skids) {
      context.save();
      context.translate(s.x, s.y);
      context.rotate(s.angle);
      context.fillStyle = PALETTE.skid;
      context.globalAlpha = s.life * 0.9;
      context.fillRect(-12, -8, 24, 3);
      context.fillRect(-12, 5, 24, 3);
      context.restore();
    }
    context.globalAlpha = 1;
    for (const d of state.dust) {
      context.fillStyle = d.smoke ? PALETTE.smoke : PALETTE.dust;
      context.globalAlpha = d.life;
      context.beginPath();
      context.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    const d = car.driver;
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    roundRect(context, -15, -7, 36, 20, 6);
    context.fill();
    // Wheels.
    context.fillStyle = '#14161a';
    const wheelW = d.openWheel ? 9 : 7;
    context.fillRect(-12, -11, wheelW, 6);
    context.fillRect(8, -11, wheelW, 6);
    context.fillRect(-12, 5, wheelW, 6);
    context.fillRect(8, 5, wheelW, 6);
    // Body: nose to the right, rear wing to the left.
    context.fillStyle = d.color;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(10, -8);
    context.lineTo(-12, -8);
    context.lineTo(-16, -5);
    context.lineTo(-16, 5);
    context.lineTo(-12, 8);
    context.lineTo(10, 8);
    context.closePath();
    context.fill();
    // Cockpit and stripe.
    context.fillStyle = d.dark;
    roundRect(context, -4, -5, 12, 10, 4);
    context.fill();
    context.fillStyle = '#ffffff';
    context.fillRect(-2, -8, 4, 16);
    // Rear wing.
    context.fillStyle = d.dark;
    context.fillRect(-19, -10, 4, 20);
    // Number on the roof.
    context.fillStyle = '#ffffff';
    context.font = `700 9px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.position), 2, 0);
    context.restore();
    if (isPlayer) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(car.x, car.y, 24, 0, Math.PI * 2);
      context.stroke();
    }
    // Driver name above the car, so the field reads as named rivals, not coloured dots.
    context.font = `700 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.lineWidth = 3;
    context.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    context.strokeText(d.name, car.x, car.y - 26);
    context.fillStyle = isPlayer ? '#ffffff' : d.color;
    context.fillText(d.name, car.x, car.y - 26);
  }

  function drawSpeedLines(player) {
    const speed = Math.hypot(player.vx, player.vy);
    if (speed < 420) return;
    const strength = Math.min(1, (speed - 420) / 120);
    context.strokeStyle = `rgba(255, 255, 255, ${0.35 * strength})`;
    context.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + player.angle * 0.3;
      const r0 = 130 + ((i * 67) % 90);
      const r1 = r0 + 26 + speed * 0.05;
      const x0 = player.x + Math.cos(a) * r0;
      const y0 = player.y + Math.sin(a) * r0;
      const x1 = player.x + Math.cos(a) * r1;
      const y1 = player.y + Math.sin(a) * r1;
      context.beginPath();
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
    }
  }

  function drawMinimap(state) {
    const track = state.track;
    const x0 = FIELD.width - 206;
    const y0 = FIELD.height - 204;
    const w = 190;
    const h = 116;
    panel(x0, y0, w, h);
    text('SUNSET CIRCUIT', x0 + 10, y0 + 16, 10, PALETTE.muted, 'left', 700);
    // The track outline, scaled to the box.
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of track.samples) {
      if (s[0] < minX) minX = s[0];
      if (s[0] > maxX) maxX = s[0];
      if (s[1] < minY) minY = s[1];
      if (s[1] > maxY) maxY = s[1];
    }
    const scale = Math.min((w - 24) / (maxX - minX), (h - 34) / (maxY - minY));
    const ox = x0 + (w - (maxX - minX) * scale) / 2;
    const oy = y0 + 22 + (h - 22 - (maxY - minY) * scale) / 2;
    const mx = (x) => ox + (x - minX) * scale;
    const my = (y) => oy + (y - minY) * scale;
    context.strokeStyle = '#e8e8e8';
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < track.samples.length; i += 4) {
      const s = track.samples[i];
      if (i === 0) context.moveTo(mx(s[0]), my(s[1]));
      else context.lineTo(mx(s[0]), my(s[1]));
    }
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      const isPlayer = car.driver.name === 'YOU';
      context.fillStyle = car.driver.color;
      context.beginPath();
      context.arc(mx(car.x), my(car.y), isPlayer ? 4.5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (isPlayer) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawStandings(state) {
    const order = state.cars.slice().sort((a, b) => a.position - b.position);
    const x0 = FIELD.width - 266;
    const y0 = 108;
    const w = 250;
    const h = 26 + order.length * 20;
    panel(x0, y0, w, h);
    text('STANDINGS', x0 + 14, y0 + 19, 12, PALETTE.muted, 'left', 800);
    for (let i = 0; i < order.length; i += 1) {
      const car = order[i];
      const y = y0 + 40 + i * 20;
      const isPlayer = car.driver.name === 'YOU';
      if (isPlayer) {
        context.fillStyle = 'rgba(242, 153, 74, 0.25)';
        roundRect(context, x0 + 6, y - 14, w - 12, 18, 5);
        context.fill();
      }
      context.fillStyle = car.driver.color;
      context.fillRect(x0 + 14, y - 11, 10, 10);
      text(`P${car.position}  ${car.driver.name}`, x0 + 32, y, 14, isPlayer ? PALETTE.accent : PALETTE.text, 'left', isPlayer ? 800 : 600);
      text(car.finished ? fmtTime(car.finishTime) : `LAP ${car.lap}/${LAPS}`, x0 + w - 14, y, 13, PALETTE.muted, 'right', 600);
    }
  }

  /** The start gantry: three lights above the countdown number. During the countdown the
   * first `lit` lights burn red; when the lights go out all three flash green. */
  function drawLights(lit, green) {
    panel(552, 196, 176, 68);
    for (let i = 0; i < 3; i += 1) {
      const x = 592 + i * 48;
      const on = green || i < lit;
      context.fillStyle = on ? (green ? PALETTE.hudGood : '#e5484d') : 'rgba(255, 255, 255, 0.14)';
      context.beginPath();
      context.arc(x, 230, 19, 0, Math.PI * 2);
      context.fill();
      if (on) {
        context.strokeStyle = 'rgba(255, 255, 255, 0.5)';
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  function drawHud(state, best) {
    const player = state.cars[0];
    const speed = Math.hypot(player.vx, player.vy);
    const speedKmh = Math.round(speed * KMH_PER_PX);
    panel(16, 12, 250, 64);
    text(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 40, 26, PALETTE.text, 'left', 800);
    text(`POS  P${player.position}/6`, 30, 64, 20, player.position <= 3 ? PALETTE.hudGood : PALETTE.text, 'left', 700);
    panel(FIELD.width - 266, 12, 250, 88);
    const lapTime = state.phase === 'race' || state.phase === 'done' ? state.elapsed - player.lapStart : 0;
    text(`TIME  ${fmtTime(lapTime)}`, FIELD.width - 30, 40, 20, PALETTE.text, 'right', 700);
    const raceTime = state.phase === 'race' || state.phase === 'done' ? state.elapsed : 0;
    text(`RACE  ${fmtTime(raceTime)}`, FIELD.width - 30, 64, 16, PALETTE.muted, 'right', 600);
    const last = player.lapTimes.length > 0 ? player.lapTimes[player.lapTimes.length - 1] : 0;
    text(`LAST  ${fmtTime(last)}   BEST  ${fmtTime(best)}`, FIELD.width - 30, 88, 16, PALETTE.muted, 'right', 600);
    drawStandings(state);
    // Speed, bottom right, off the road.
    panel(FIELD.width - 206, FIELD.height - 76, 190, 60);
    text(`${speedKmh}`, FIELD.width - 66, FIELD.height - 28, 42, PALETTE.text, 'right', 800);
    text('km/h', FIELD.width - 30, FIELD.height - 28, 16, PALETTE.muted, 'right', 600);
    // Speed bar under the number.
    const barW = 170;
    const barX = FIELD.width - 196;
    const barY = FIELD.height - 22;
    context.fillStyle = 'rgba(255, 255, 255, 0.15)';
    context.fillRect(barX, barY, barW, 5);
    context.fillStyle = player.onBoost ? PALETTE.boost : player.slipstream ? PALETTE.hudGood : PALETTE.accent;
    context.fillRect(barX, barY, barW * Math.min(1, speed / 600), 5);
    if (player.onBoost) text('BOOST!', FIELD.width - 196, FIELD.height - 30, 18, PALETTE.boost, 'left', 800);
    else if (player.slipstream) text('SLIPSTREAM!', FIELD.width - 196, FIELD.height - 30, 18, PALETTE.hudGood, 'left', 800);
    else if (player.offRoad) text('OFF TRACK', FIELD.width - 196, FIELD.height - 30, 18, PALETTE.hudBad, 'left', 800);
    drawMinimap(state);
    if (state.phase === 'countdown') {
      const n = Math.ceil(state.countdown);
      drawLights(n, false);
      text(n > 0 ? String(n) : 'GO!', FIELD.width / 2, 330, 110, n > 0 ? PALETTE.accent : PALETTE.hudGood, 'center', 800);
    } else if (state.goFlash > 0) {
      drawLights(0, true);
      context.globalAlpha = Math.min(1, state.goFlash);
      text('GO!', FIELD.width / 2, 330, 110, PALETTE.hudGood, 'center', 800);
      context.globalAlpha = 1;
    }
    if (state.lapFlash > 0 && state.phase === 'race') {
      context.globalAlpha = Math.min(1, state.lapFlash);
      text(`LAP ${state.lapFlashLap}/${LAPS}`, FIELD.width / 2, 300, 64, PALETTE.accent, 'center', 800);
      context.globalAlpha = 1;
    }
  }

  /** One machine card on the title screen: a top-down car, its name and line, and three
   * stat bars (acceleration, top speed, grip). The picked card gets the accent border. */
  function drawCarCard(choice, index, x, y, selected) {
    const w = 200;
    const h = 168;
    context.fillStyle = selected ? 'rgba(242, 153, 74, 0.16)' : 'rgba(255, 255, 255, 0.05)';
    roundRect(context, x, y, w, h, 10);
    context.fill();
    context.strokeStyle = selected ? PALETTE.accent : PALETTE.panelBorder;
    context.lineWidth = selected ? 3 : 1.5;
    context.stroke();
    text(`[${index + 1}]`, x + 10, y + 20, 12, PALETTE.muted, 'left', 700);
    // The machine, top-down, nose to the right.
    context.save();
    context.translate(x + w / 2, y + 46);
    context.fillStyle = '#14161a';
    context.fillRect(-12, -13, 7, 6);
    context.fillRect(8, -13, 7, 6);
    context.fillRect(-12, 7, 7, 6);
    context.fillRect(8, 7, 7, 6);
    context.fillStyle = choice.color;
    context.beginPath();
    context.moveTo(20, 0);
    context.lineTo(12, -9);
    context.lineTo(-13, -9);
    context.lineTo(-18, -6);
    context.lineTo(-18, 6);
    context.lineTo(-13, 9);
    context.lineTo(12, 9);
    context.closePath();
    context.fill();
    context.fillStyle = choice.dark;
    roundRect(context, -4, -6, 13, 12, 4);
    context.fill();
    context.fillStyle = '#ffffff';
    context.fillRect(-2, -9, 4, 18);
    context.fillStyle = choice.dark;
    context.fillRect(-21, -11, 4, 22);
    context.restore();
    text(choice.name, x + w / 2, y + 84, 20, selected ? PALETTE.accent : PALETTE.text, 'center', 800);
    text(choice.desc, x + w / 2, y + 106, 12, PALETTE.muted, 'center', 600);
    const bars = [
      ['ACCEL', choice.accel / 520],
      ['TOP', choice.topSpeed / 505],
      ['GRIP', Math.max(0, Math.min(1, (choice.grip - 0.85) / 0.3))],
    ];
    for (let i = 0; i < bars.length; i += 1) {
      const by = y + 120 + i * 13;
      text(bars[i][0], x + 12, by, 10, PALETTE.muted, 'left', 700);
      context.fillStyle = 'rgba(255, 255, 255, 0.15)';
      context.fillRect(x + 56, by - 8, 132, 6);
      context.fillStyle = selected ? PALETTE.accent : choice.color;
      context.fillRect(x + 56, by - 8, 132 * Math.max(0.08, Math.min(1, bars[i][1])), 6);
    }
    if (selected) text('SELECTED', x + w / 2, y + h - 6, 12, PALETTE.accent, 'center', 800);
  }

  function drawTitle(state, best, selection) {
    panel(300, 56, 680, 500);
    text('MAKE.FUN  •  BEST RACING GAME', 640, 88, 15, PALETTE.muted, 'center', 700);
    text('SUNSET CIRCUIT GP', 640, 128, 46, PALETTE.accent, 'center', 800);
    text('A 3-lap top-down Grand Prix — six cars, one flag.', 640, 160, 19, PALETTE.text, 'center', 600);
    text('Boost pads live on the main straight — tuck behind a rival to slipstream.', 640, 184, 15, PALETTE.muted, 'center', 600);
    text('PICK YOUR MACHINE — press 1, 2 or 3', 640, 216, 15, PALETTE.accent, 'center', 800);
    for (let i = 0; i < CAR_CHOICES.length; i += 1) {
      drawCarCard(CAR_CHOICES[i], i, 320 + i * 220, 232, i === selection);
    }
    text('↑ / W  accelerate      ↓ / S  brake', 640, 424, 19, PALETTE.text, 'center', 700);
    text('← → / A D  steer      P  pause', 640, 450, 19, PALETTE.text, 'center', 700);
    text(`Best lap: ${fmtTime(best)}`, 640, 486, 18, PALETTE.accent, 'center', 700);
    text('Press SPACE or click to start', 640, 522, 22, PALETTE.hudGood, 'center', 800);
    drawStandings(state);
    drawMinimap(state);
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10, 12, 18, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(490, 280, 300, 130);
    text('PAUSED', 640, 335, 40, PALETTE.text, 'center', 800);
    text('Press P or SPACE to continue', 640, 375, 17, PALETTE.muted, 'center', 600);
  }

  function drawOver(state, best) {
    const order = state.cars.slice().sort((a, b) => a.position - b.position);
    const youWon = state.cars[0].position === 1;
    const winner = order[0];
    // Win confetti: deterministic pieces that fall while the results are up.
    if (youWon) {
      const confetti = [PALETTE.accent, PALETTE.hudGood, PALETTE.boost, '#f2c94c', '#9b6dd6', '#ff5a5a'];
      for (let i = 0; i < 60; i += 1) {
        const seed = i * 2654435761;
        const x = (seed % 1240) + 20;
        const y = (((seed >> 8) % 700) + frames * 4) % 720;
        context.fillStyle = confetti[i % confetti.length];
        context.fillRect(x, y, 7, 4);
      }
    }
    panel(330, 110, 620, 440);
    text(youWon ? 'YOU WIN!' : 'RACE COMPLETE', 640, 168, 42, youWon ? PALETTE.hudGood : PALETTE.accent, 'center', 800);
    text('Pos    Driver        Laps    Best lap      Time        Gap', 372, 210, 18, PALETTE.muted, 'left', 700);
    for (let i = 0; i < order.length; i += 1) {
      const car = order[i];
      const y = 248 + i * 34;
      const isPlayer = car.driver.name === 'YOU';
      text(`${car.position}`, 372, y, 20, isPlayer ? PALETTE.accent : PALETTE.text, 'left', 800);
      text(car.driver.name, 424, y, 20, isPlayer ? PALETTE.accent : PALETTE.text, 'left', 700);
      text(`${car.lapsDone}/${LAPS}`, 560, y, 20, PALETTE.text, 'left', 600);
      text(fmtTime(car.bestLap), 648, y, 20, PALETTE.text, 'left', 600);
      if (car.finished) text(fmtTime(car.finishTime), 758, y, 20, PALETTE.muted, 'left', 600);
      // The gap to the winner, so the table reads like a real result: +0.412, not just times.
      const gap = !car.finished
        ? '—'
        : car === winner
          ? '—'
          : `+${(car.finishTime - winner.finishTime).toFixed(3)}`;
      text(gap, 868, y, 20, isPlayer ? PALETTE.accent : PALETTE.gap, 'left', 600);
    }
    text(`Your best lap: ${fmtTime(best)}`, 640, 480, 18, PALETTE.accent, 'center', 700);
    text('Press SPACE to race again', 640, 516, 20, PALETTE.hudGood, 'center', 800);
  }

  function draw(state, screen, best, selection) {
    resize();
    frames += 1;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // World layer: the title shows the whole circuit, so the track reads in one screenshot;
    // every other screen follows the player with the camera.
    if (screen === SCREEN_TITLE) applyField();
    else applyCamera(state.cars[0]);
    // Grass, two tones in a checker of big squares.
    context.fillStyle = PALETTE.grass;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.grassDark;
    for (let gy = 0; gy < 6; gy += 1) {
      for (let gx = 0; gx < 10; gx += 1) {
        if ((gx + gy) % 2 === 0) context.fillRect(gx * 128, gy * 120, 128, 120);
      }
    }
    drawScenery(state);
    drawTrack(state);
    drawSkidsAndDust(state);
    const order = state.cars.slice().sort((a, b) => a.y - b.y);
    for (const car of order) drawCar(car, car.driver.name === 'YOU');
    drawSpeedLines(state.cars[0]);
    // HUD layer: fixed to the field, never zoomed.
    applyField();
    if (screen === SCREEN_TITLE) drawTitle(state, best, selection ?? 0);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else drawHud(state, best);
  }

  return { draw };
}
