[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/dhanimo90/Best-Racing-Game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/dhanimo90/Best-Racing-Game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Sunset Circuit GP

A top-down arcade Grand Prix for the [make.fun "Make the best racing game" bounty](https://make.fun/bounty/best-racing-game-20261202-2000): six cars, three laps, one flag. It runs offline in a desktop browser from its own static files — no network, no build step.

## The race

Sunset Circuit is a closed loop with a long main straight (with two boost pads), a tight
left-hander, an S-curve, a fast top straight, a sweeping right and a hairpin back onto the
straight. You start last on the grid (P6) and fight through five rivals — NOVA, KIWI,
ORBIT, VESPA and COMET — each with its own pace and racing line. The field rubber-bands
gently so the fight stays close for the whole race.

Corners reward braking early: carry too much speed in and the car drifts wide, scrubs
speed and leaves skid marks and smoke; run off the road onto the grass and you are capped and
dragged. Tuck in behind a rival to slipstream — the HUD says SLIPSTREAM! and the top speed
rises. A lap counter, live position, a live standings board, a track minimap, speed readout,
lap times and best lap are always on screen, and crossing the checkered line after lap 3 ends
the race. The camera follows your car; the minimap keeps the whole circuit in view.

## Controls

- **Up / W** — accelerate
- **Down / S** — brake (and reverse)
- **Left / Right / A / D** — steer
- **P or Esc** — pause
- **Space / Enter / click** — start, restart

## Play it

```sh
node serve.ts
```

Then open http://localhost:8080 in desktop Chrome. `?seed=N` fixes the race;
`?shot=start|play|end&seed=1` stages the screenshot scenes.

## Files

- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/` — the playable game as static files (`index.html` + ES modules under `src/`):
  `config.js` (tuning, circuit, drivers, slipstream), `track.js` (Catmull-Rom centreline),
  `world.js` (physics, rival AI, laps, positions, slipstream, drift smoke, terrain patches),
  `render.js` (follow camera, minimap, live standings, lap banner, speed bar, name labels,
  drawing, HUD, screens), `input.js`, `shots.js` (deterministic screenshot scenes),
  `main.js` (boot and loop).
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged.
- `screenshots/` — three real renders of the game's own code in Chrome.
- `shots.json` — the screenshot scenes and their query strings.
- `serve.ts` — a tiny static server for local play-testing.

## License

MIT — see [LICENSE](LICENSE). Copyright (c) 2026 dhanimo90.
