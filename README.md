# Starlight Survey — a space exploration game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/4orky/best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/4orky/best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Built for the [Make the best space exploration game](https://make.fun/bounty/best-space-exploration-game-20261204-1200) bounty on make.fun.

## The game

You are the survey ship SS Wayfinder, charting the Veridian Reach — eight
worlds nobody has mapped. Fly out from Meridian Station, scan every world,
harvest ore, crystal and gas to fill the cargo quota, and dock back home to
bring the survey in.

The Reach is not empty: two asteroid belts drift across the lanes, and every
minute or so a solar flare sweeps the sector — shelter in a world's shadow or
behind the station while it passes, or watch your hull burn. Fuel is finite,
so plan your route and come home to refuel.

Every first scan writes a line in the discovery log: Aurelia's rust-red dune
seas, Thalassa's unbroken ocean, the ember-crystal vents of Varkesh, the
ringed giant Nadir, the wreckage of the First Fleet adrift in the Hollow.

## How to play

| Key | What it does |
| --- | --- |
| ↑ / W | Thrust |
| ← → / A D | Steer |
| ↓ / S | Brake |
| Mouse hold | Steer toward the pointer and fly there |
| E | Toggle scan (hold position in a world's scan ring) |
| H | Toggle harvest (hold position in a world's harvest ring) |
| P | Pause |
| M | Mute |
| Click | Launch, resume, fly again |

The gold arrow at the screen edge points at the nearest unscanned world.
Scanned worlds show their name and yield; the quota strip under the top bar
shows what is still missing. Dock at Meridian Station to refuel, repair and —
once all eight worlds are charted and the quota is filled — complete the
survey.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. To hand the
entry in, run:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That writes `out/dossier.json` next to the copied `game/` and
`screenshots/` folders.

Everything is drawn on one canvas and every sound is synthesised with
the Web Audio API. The game runs from its own files with no network
requests at all.

## Layout

- `game/index.html` — the page, a 1280×720 canvas and nothing else
- `game/src/config.js` — the numbers: sizes, colours, tuning, the eight worlds
- `game/src/random.js` — the seeded random source behind the sector
- `game/src/world.js` — the simulation: flight, scanning, harvest, flares, asteroids, log
- `game/src/input.js` — keyboard and pointer state, one frame at a time
- `game/src/audio.js` — synthesised engine, scan pings, harvest ticks, alarms, fanfare
- `game/src/render.js` — every pixel: starfield, nebulae, worlds, ship, HUD, log, minimap
- `game/src/shots.js` — the four staged scenes the screenshots show
- `game/src/main.js` — the entry point and the frame loop
- `main.ts` — the hand-in program that builds the dossier
- `screenshots/` — four real renders of the game's own code
