# Lumen Glassworks: interactive 3D glass bottle factory

This is a real-time digital twin of a glass bottle plant. It covers raw batch, furnace, IS forming, annealing lehr, inspection, labelling, robotic packing, palletising and wrapping, and truck loading. All machinery is modelled as code with **Forma / Sculta** and exported to GLB. The plant is then assembled, lit and animated with **Three.js**.

"Lumen Glassworks" is a fictional brand.

**Live:** https://sajithelements.vercel.app/prompt/3d/glass-factory/live/

## Run it

```bash
npm install
npm run dev          # http://localhost:5180
```

Other commands:

| Command | What it does |
|---|---|
| `npm run models` | Rebuild every `forma/*.sculta` into `assets/models/*.glb` and `forma/previews/*.png`. Strict checks: every part must be watertight. |
| `npm run models -- forklift wheel` | Rebuild only the named assets. |
| `npm run build` | Production build to `dist/`. |
| `npm run build:live` | Production build to `live/`, which is committed. The Vercel site serves the repo as static files with no build step, so run this and commit `live/` after any change to publish it. |
| `npm run test:e2e` | Headless-Chrome test of every production stage and camera mode, with screenshots saved to `test-output/`. Needs the dev server running. |

URL options:

| Option | Effect |
|---|---|
| `?quality=low` | Force the low-quality mode. |
| `?prewarm=0` | Start from an empty plant. Without it, the plant runs 480 s while loading so it opens in steady production. |
| `?mode=tour` (also `follow`, `scroll`) | Open in that camera mode. |
| `?season=winter` (also `spring`, `summer`, `autumn`) | Open in that season. |
| `?time=18.5` `?wind=0.8` `?weather=rain` | Open at that time of day (hours), wind strength (0–1) or weather (`sunny`, `cloudy`, `rain`). Without these, the last environment settings picked are used (Summer, 13:00, light breeze, sunny the first time). |

## Controls

| Control | Action |
|---|---|
| Drag / right-drag / wheel | Orbit / pan / zoom |
| Section dock A–H (bottom) or keys `1`–`8` | Fly to a section, highlight its floor area and show its info panel |
| On load | The camera starts on an overview framed so the plant fills the screen, zooms into section A, then runs the cinematic tour through every section. Skipped with `?mode=…` or when the OS asks for reduced motion. |
| Overview (`O` / `Esc`) | Isometric overview |
| Cinematic tour (`T`) | Looping tour of every section. Grabbing the view hands control back to you. |
| Follow a bottle (`B`) | Follows one bottle, then its carton, its pallet and its truck. You can still orbit around it. |
| Scroll journey | The mouse wheel or touch-drag moves the camera along a path through the plant |
| Seasons (top-left) or `S` | Spring, Summer, Autumn or Winter. Changing season blends the trees, grass, ground, sky, fog, sunlight and weather over about 2 s. Spring brings fresh greens, blossom and drifting petals. Autumn brings gold/orange/red crowns, thinning leaves, straw grass and falling leaves. Winter brings bare twiggy broadleaf trees, snow-dusted spruces, snow cover, a low cold sun and snowfall. |
| Environment panel (sliders button next to the seasons) | **Time of day**: 0–24 h. The sun rises, crosses and sets on a season-dependent path: long high summer days, short low winter days. Dawn and dusk turn golden. At night there is moonlight, stars and lit street lamps with pools of light on the car parks. The clock button starts a time-lapse. **Wind**: from Calm through Breeze and Windy to Storm. It scales tree sway, travelling gusts and lean, and how hard petals, leaves and snow are blown. **Weather**: Sunny (clear sky, sun disc, crisp shadows), Cloudy (grey overcast sky, soft light) or Rain. Rain brings a dark sky, mist, wind-slanted rain streaks, wet glossy asphalt and darker grass and leaves. In winter the Rain button becomes Snow and gives a snowstorm. |
| `Space` / play button | Pause / play |
| Speed slider | 0.25× to 8× |
| Roof / Walls | Show or hide the roof and walls |
| Quality | Starts in Fast (performance) mode. High adds GTAO, 4K shadows and glass transmission. `?quality=high` opens in High. |
| `F` / fullscreen button | Fullscreen |

## Production flow

There is one continuous bottle conveyor of about 58 m. It has a 3 m U-turn and is followed by a carton roller line (with a curve) and a pallet roller line.

| | Section | What happens |
|---|---|---|
| A | Furnace | Silos feed an inclined batch belt and a screw charger. The furnace has flowing molten glass, flickering heat light and heat haze. |
| B | IS machine | Six sections run on a 7 s cycle: gob shear, chute, mould close, blowhead, mould open, then the takeout arm sets a red-hot bottle on the conveyor exactly as its slot passes. |
| C | Lehr | 14 m. The glow on each bottle (a per-instance shader attribute) cools from orange to clear glass as it moves through. |
| D | Inspection | A scanning light curtain, laser and backlight while each bottle spins 360°. Stack lights flash green or red. Every 23rd bottle is defective: a pusher moves it to the reject conveyor, from which it falls into the cullet bin. |
| E | Labeller | The roll and rewind spin while each bottle is wrapped. The label (`assets/textures/label.svg`) appears progressively around the bottle. There is no filling or capping. |
| F | Packing | A 6-axis robot with analytic IK and minimum-jerk motion picks 3 bottles and places them into divided cartons from the erector. The case sealer folds the flaps and runs the tape. |
| G | Palletising | A robot stacks 12 cartons per pallet (3 × 2 × 2 layers) from the pallet dispenser. A rotary stretch wrapper then makes 3 turns, with the carriage rising and falling and the film growing. |
| H | Shipping | An autonomous forklift loads pallets through the roller-shutter door and over the dock leveller. A full truck (4 pallets) pulls out, closes its doors and leaves. The next truck arrives, turns, opens its doors and reverses onto the dock. |

Products never teleport or overlap:

- Every conveyor is an **accumulating line** (`AccumLine`) with minimum pitch, stops and end-of-line holds.
- Every hand-off between stations (forming → belt, belt → robot → carton, carton → robot → pallet, pallet → forklift → truck) is position-continuous.

## Project structure

```
index.html              UI shell: frosted-glass HUD (brand pill, camera-mode pill, throughput + info cards,
                        playback card, section dock), inline SVG icons
src/main.js             renderer, lights, environment, post-processing (GTAO + bloom), boot, frame loop
src/factory.js          building, steel, roof/walls, yard, markings, fences, platform + stairs,
                        ducts/pipes/cable trays, lighting, racks, control room, main conveyor, section highlight
src/conveyor.js         Path (lines + arcs), AccumLine, belt and roller conveyor geometry builders
src/animations.js       Simulation: fixed-step clock, main line, instance pools, pallet rendering, overlap audit
src/camera.js           overview, GSAP fly-to, cinematic tour, follow chain, scroll journey
src/materials.js        PBR materials, hot-glass / label / haze shaders
src/texgen.js           procedural surface generators (porcelain floor tiles, cladding, precast, asphalt, grating, chain…)
src/texture-worker.js   runs texgen in Web Workers, returns ImageBitmaps
src/textures.js         parallel worker pool, TexSet (map/roughness/bump), metric box UVs
src/surface.js          triplanar detail + bump shader patch for machine materials
src/environment.js      lightweight unlit reflection room for PMREM
src/site.js             surroundings: grass/forest-floor terrain with hills, front road + forest road, truck yard,
                        front and side car parks (marked bays, accessible bays, wheel stops, kerbs, grass medians),
                        parked cars with per-instance paint, street lamps, park trees, sky dome
src/forest.js           procedural spruce / broadleaf / bush / grass-tuft geometry from alpha cards, per-vertex AO,
                        instanced with LOD and wind sway; a seasonal shader adds autumn colour, leaf fall, blossom and snow
src/seasons.js          environment: season presets (foliage / ground uniforms, sky, fog, light) with smooth
                        blending, time of day (sun path, dusk, moon, stars, lamps), weather (sunny / cloudy / rain,
                        wet surfaces), wind, GPU particles (petals, leaves, snow, rain) kept out of the building
src/ui.js               DOM controls, keyboard, stats
src/layout.js           every position, path and production constant, plus section copy
src/assets.js           GLB loading + InstancedAsset pools
src/bottles.js          instanced bottles + label bands (one draw call each)
src/robot.js            6-axis robot IK and motion queue
src/stations/*.js       furnace, forming, lehr, inspection, labeller, packing, palletising, shipping
src/styles.css          UI styling
forma/*.sculta          38 Forma/Sculta source models (Z-up, metres); previews in forma/previews/
assets/models/*.glb     exported models (generated by `npm run models`)
assets/textures/        label artwork
scripts/build-models.mjs  Sculta CLI batch export (strict), then compression
scripts/gen-cars.py      writes the car (saloon, hatchback, SUV, pickup) and street-lamp sources: `python scripts/gen-cars.py forma`
scripts/gen-truck.py     writes the truck sources (cab-over cab, box body, rear door, dual-ready wheel): `python scripts/gen-truck.py forma`
scripts/compress-models.mjs  glTF-Transform: dedup, weld, quantize, meshopt
scripts/e2e.mjs         automated browser test
```

## Performance techniques

- Instanced bottles, labels, cartons, pallets, rollers, legs, columns, trusses, racks and lamps.
- Slot pools: entity objects are never reused, and slots are recycled.
- Delta-time animation with fixed simulation substeps (at most 1/30 s), so the plant behaves the same at any frame rate and speed.
- Fast load: GLBs are meshopt-compressed (997 KB → 401 KB) and decoded with `MeshoptDecoder`. Quantised node transforms are baked back into metre-space geometry at load. Surface textures are generated in parallel Web Workers while the models download (1.45 s → 0.43 s, off the main thread). The reflection environment is a small unlit scene prefiltered at 128 px. The production build transfers about 0.7 MB.
- Low-quality mode: pixel ratio 1, 1K shadows, no GTAO, alpha glass instead of transmission.

## Models (Forma / Sculta)

The assets were written in the Sculta language (the engine behind Forma 3D, `sculta-3d` 0.4.6) and built with its CLI, using `eval --strict --scene`. The CLI is the same engine the MCP server uses.

Sculta is Z-up with the front facing -Y. GLB export converts to Three.js Y-up, so a Forma point `(x, y, z)` becomes `(x, z, -y)` in Three.js. To change a machine, edit its `.sculta` file and run `npm run models -- <name>`, then reload.

## Tested

`npm run test:e2e` checks:

- Every stage advances: bottles formed, rejected, labelled, packed; cartons sealed; pallets wrapped; trucks loaded, shipped and replaced.
- Hot and cooled bottles are both seen.
- No overlapping or floating products during 600 simulated seconds.
- All camera modes work, plus pause, the quality switch and the roof/wall toggles.
- There are zero console errors.
