[![make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/masadawasesa-cloud/mata-api/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/masadawasesa-cloud/mata-api/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Mata Api — Penjaga Krakatau

A 3D flight game about watching a volcano. One floatplane, one restless
island, one long day: photograph the crater vent, drop a sensor package
into the crater lake, then bring the shore-post watch crew home before
the eruption meter peaks. The island is a Krakatau-like cone with a
glowing lava lake, an ash column that drifts east and chokes the engine,
crater thermals that shove the aeroplane upward, and a home islet with
its own strip, dock ring and windsock.

## The aeroplane

The **Candra C-2**, a survey floatplane modelled proportion for
proportion on the Cessna 208B Grand Caravan Amphibian: slab-sided
fuselage with six cabin windows a side, strut-braced tapered wing, tall
fin on a dorsal fillet, a 2.7 m three-blade propeller, and long slender
floats with water rudders. The survey camera rides in the belly pod.

## The three sorties

1. **Vent Survey** — centre the vent in the survey frame, wings near
   level, 520–1,280 m out, and hold. Quality is scored on distance and
   steadiness.
2. **Sensor Drop** — release the belly package over the crater lake,
   low and slow. The falling package keeps the aeroplane's momentum —
   and the ash column pushes it east.
3. **Evacuation** — land on the water inside the shore-post ring, take
   the three watch crew aboard (she climbs worse with the weight), and
   land them in the home dock ring before the mountain blows.

Systems that bite: ash fades engine power to 42% and eats the hull,
the eruption meter rises all day and prices every delay, fuel and hull
are finite, and every touchdown is graded SMOOTH, FIRM, HARD or CRASH
with the sink rate, speed and bank that caused it.

## Controls

- **W / S** pitch (W = nose up) · **A / D** bank
- **SHIFT / CTRL** throttle — a held-key ramp; the engine spools, it
  does not snap, and power carries a pitch couple with it
- **SPACE** drop the sensor package · **C** camera (chase / survey pod
  / far) · **G** guidance · **P** pause · **R** retry · **ENTER** the
  whole day · **1 / 2 / 3** a single sortie
- On touch screens: hold-to-fly buttons for bank, pitch and throttle,
  plus DROP, camera and pause.

## Running it

The game is plain static files — no build step, no network requests.
Serve the `game/` folder with any static server and open
`game/index.html` in desktop Chrome:

```
node serve.ts          # serves the repository root on :8080
# then open http://localhost:8080/game/
```

`main.ts` is the hand-in program: it copies `game/` and `screenshots/`
to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with
the kit's `buildDossier`.

## Layout

- `game/index.html` — the page, HUD canvas and touch controls
- `game/js/world.js` — terrain, sea, sky, lava, ash, weather, spray/wake
- `game/js/vegetation.js` — the island's planting, rocks, windsock
- `game/js/props.js` — home strip, huts, shore post and its crew, rings
- `game/js/aircraft.js` — the Candra C-2 model
- `game/js/flight.js` — the flight model: damped controls, spool,
  ash fade, thermals, ground effect, landing verdicts
- `game/js/audio.js` — a WebAudio synth: engine, wind, hull, one-shots
- `game/js/hud.js` — instruments, sector map, survey frame, banners, menu
- `game/js/main.js` — the day: sorties, scoring, cameras, staging hooks
- `game/vendor/three.min.js` — Three.js r149, vendored
- `screenshots/` — four real renders; `1-drop.jpg` is the cover

## Licence

MIT — see `LICENSE`.
