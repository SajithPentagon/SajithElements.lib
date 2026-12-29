# My World

An island in a rolling sea, drawn as true to life as a browser allows: a lake with a waterfall and a cabin, an office tower, a working airport and a working glass factory. [`my_world_cartoon`](../my_world_cartoon) is the same world as a calm miniature; nothing is shared between the two.

## The glass factory

This is a real-time digital twin of a glass bottle plant. It covers raw batch, furnace, IS forming, annealing lehr, inspection, labelling, robotic packing, palletising and wrapping, and truck loading. All machinery is modelled as code with **Forma / Sculta** and exported to GLB. The plant is then assembled, lit and animated with **Three.js**.

"Lumen Glassworks" is a fictional brand.

**Live:** https://sajithelements.vercel.app/my_works/my_world/live/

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
| `?time=18.5` `?wind=0.8` `?weather=rain` | Open at that time of day (hours), wind strength (0–1) or weather (`sunny`, `cloudy`, `rain`). Without these, the last environment settings picked are used (Autumn, 13:00, light breeze, sunny the first time). |

## Controls

| Control | Action |
|---|---|
| Double-click / double-tap | The camera flies closer to that spot; on a machine of the factory seen from further off, to that machine's view |
| Island (first in the bottom bar) or `I` | The whole island: Overview, Landing or River mouth |
| Walk in | Zoom through the doors of the terminal hall, the office lobby and the hangars; walls stop the camera |
| Drag / right-drag / wheel | Orbit / pan / zoom. The camera (and the drone) goes up and over whatever is in its way, never through or under it. |
| Section dock A–H (bottom) or keys `1`–`8` | Fly to a section, highlight its floor area and show its info panel |
| On load | Opens over the island and draws back until all of it is seen; the drone flies in, and the Virtual Tour starts by itself after 5 seconds. `?site=factory`, `office` or `airport` opens elsewhere. |
| Lake (bottom bar) or `L` | Fly to the lake and waterfall: Overview, Falls, Aerial, River or Source pond |
| Overview (`O` / `Esc`) | Isometric overview |
| Cinematic tour (`T`) | Looping tour of every section. Grabbing the view hands control back to you. |
| Follow a bottle (`B`) | Follows one bottle, then its carton, its pallet and its truck. You can still orbit around it. |
| Scroll journey | The mouse wheel or touch-drag moves the camera along a path through the plant |
| Virtual Tour (button over the bar when the island is picked, or `V`) | One unbroken flight of about two minutes: down from the sky to the foot of the waterfall, up along it to the spring, past the wildfire and its helicopter, then airport, office, factory and coast. The steps at the bottom jump to a section, `Space` pauses, `Esc` ends it. Drag or scroll at any time to look around; after 2 seconds without a touch the tour goes on from where it was. |
| Seasons (top-left) or `S` | Spring, Summer, Autumn or Winter. Changing season blends the trees, grass, ground, sky, fog, sunlight and weather over about 2 s. Spring brings fresh greens, blossom and drifting petals. Autumn brings gold/orange/red crowns, thinning leaves, straw grass and falling leaves. Winter brings bare twiggy broadleaf trees, snow-dusted spruces, snow cover, a low cold sun and snowfall. |
| Environment panel (sliders button next to the seasons) | **Time of day**: 0–24 h. The sun rises, crosses and sets on a season-dependent path: long high summer days, short low winter days. Dawn and dusk turn golden. At night there is moonlight, stars and lit street lamps with pools of light on the car parks. The clock button starts a time-lapse. **Wind**: from Calm through Breeze and Windy to Storm. It scales tree sway, travelling gusts and lean, and how hard petals, leaves and snow are blown. **Weather**: Sunny (clear sky, sun disc, crisp shadows), Cloudy (grey overcast sky, soft light) or Rain. Rain brings a dark sky, mist, wind-slanted rain streaks and wet paving, where puddles slowly gather, mirror what stands around them and dry up again afterwards (settings: `RAIN` at the top of `src/rain-ground.js`). In winter the Rain button becomes Snow and gives a snowstorm. |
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
src/site.js             surroundings: meadow and forest-floor terrain with hills, front road + forest road, truck yard,
                        front and side car parks (marked bays, accessible bays, wheel stops, kerbs, grass medians),
                        parked cars with per-instance paint, street lamps, park trees, sky dome
src/forest.js           plants the trees modelled in Blender, near and far versions, with wind sway; a seasonal shader adds autumn colour,
                        leaf fall, blossom and snow, and lets sunlight through the leaves
src/finish.js           the real finish (colour, roughness, metalness, surface) of every material that carries no picture of its own
src/shapes.js           rounded edges and the soft contact shade under the machines
src/coast.js, sea.js    outline of the island, level of the sea; swell, surf, coast rocks and landings
src/clouds.js           the sky: gradient, glow round the sun, drifting clouds
src/interiors.js        the terminal hall and the office lobby; src/rooms.js: where camera and drone may go in
src/life.js             people, the rowing boat, chimney smoke
src/cabin.js            the lake cabin
src/zoom.js             double-click: finds what is there and flies closer
src/forest-environment.js  the waterfall forest: puts the modules below together with woods, ferns, jetty, motes and fireflies
src/terrain.js          its landform and the river's course (one height function for ground, water, rocks and trees)
src/rock-formations.js  PBR rock shader (triplanar colour, normal, roughness; moss, wet stone, snow), cliffs, boulders
src/river.js            the water surface from spring to forest edge, with current, depth and foam per vertex
src/waterfall.js        the two falls: free-fall sheets, splash droplets, mist
src/water-shaders.js    GLSL and textures of the water
src/lighting.js         contact-hardening soft shadows (patches three's filter) and the volumetric light pass
src/seasons.js          environment: season presets (foliage / ground uniforms, sky, fog, light) with smooth
                        blending, time of day (sun path, dusk, moon, stars, lamps), weather (sunny / cloudy / rain,
                        wet surfaces), wind, GPU particles (petals, leaves, snow, rain) kept out of the building
src/birds.js            flocks over every section, wing beat baked from birds.glb by scripts/build-birds.mjs
src/global-light.js     one-bounce global illumination: a top-down map of the land's colour and height that every lit material reads
src/splat-map.js        texture splatting: earth, fallen leaves and moss, painted from the trees and the paths
src/surface.js          also marks the sharp edges of models (wearEdges) for the edge wear in its shader
src/fish.js             shoals in the lake, the ponds and the river; the fish is baked from school_of_herring.glb by scripts/build-fish.mjs
src/vehicles.js         airport ground vehicles: baggage tractor and carts, fuel truck, apron bus
src/areas.js            sections (lake, office, airport, factory): the lake loads first, each other one when it is picked or its border is
                        crossed, under a blurred still; draws only what is in view
src/camera-guard.js     height maps of everything standing, and the rule that lifts the camera over it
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
scripts/build-aircraft.mjs  makes the light aircraft from the downloaded models
scripts/compress-models.mjs  glTF-Transform: dedup, weld, quantize, meshopt
scripts/bake-*.mjs       pack the pictures made in Blender (leaves, ground, ocean) and the clouds into assets/textures/
scripts/soften.mjs       bevels the edges of the machine models when `npm run models` builds them
scripts/e2e.mjs         automated browser test
```

## Look

| Technique | Where |
|---|---|
| Displacement | Hill, cliffs and river bed from one height function, broken-stone boulders, billowing falls, trunk root flare |
| Procedural wood grain | `wood` preset in `src/surface.js`: solid growth rings on desks, tables, pallets and the jetty |
| Modelled ground | Meadow and forest floor are built blade by blade and leaf by leaf in Blender and photographed as tiles (`blender/ground.py`) |
| Modelled trees | Spruces with whorled branches, broadleaf trees with forked limbs; their boughs are modelled twig by twig (`blender/trees.py`, `leaves.py`) |
| Soft shadows | Sharp at the foot, softer with height, in both qualities |
| Planar reflection | The lake; 384 px every other frame in Fast, 1024 px every frame in High, only while in view |
| Flow map | The river's current carries ripples and foam downstream, round the stones and out of the pool |
| Waterfall | The pattern is sampled in fall time, so the water speeds up and stretches as it drops |
| Particles | Splash and mist at the falls; motes and fireflies at the lake; petals, leaves, snow and rain everywhere |
| Volumetric light | Sun and moon shafts marched through the shadow map; light cones under the street lamps |

### Waterfall settings

All in `FOREST` in `src/layout.js`: `bounds` (position and size), `terrainHeight`, `falls` (drop and width of each), `source` (the hilltop pond that overflows into the river), `river` (width, depth, flow speed), `treeDensity`, `rockDensity`, `foam`, `mist` and `quality` (`auto` follows the Fast / High switch, or `low` / `high`). The lake's place and size are in `POND`.

## Performance techniques

- Waterfall forest: stones and trees have near and far versions, droplets and mist thin out with distance, and the bottles in the plant are skipped from 240 m away.
- Forests are instanced per 90 m tile, so trees outside the view are culled.
- Instanced bottles, labels, cartons, pallets, rollers, legs, columns, trusses, racks and lamps.
- Slot pools: entity objects are never reused, and slots are recycled.
- Delta-time animation with fixed simulation substeps (at most 1/30 s), so the plant behaves the same at any frame rate and speed.
- Fast load: GLBs are meshopt-compressed (997 KB → 401 KB) and decoded with `MeshoptDecoder`. Quantised node transforms are baked back into metre-space geometry at load. Surface textures are generated in parallel Web Workers while the models download (1.45 s → 0.43 s, off the main thread). The reflection environment is a small unlit scene prefiltered at 128 px. The production build transfers about 0.7 MB.
- Low-quality mode: pixel ratio 1, 1K shadows, no GTAO, alpha glass instead of transmission.

## Downloaded aircraft

`node scripts/build-aircraft.mjs` turns the downloads in `assets/models/` (4 to 17 MB each) into the light copies the app loads (0.2 to 1 MB): fewer triangles, smaller WebP textures, separate rotors and landing gear. The downloads themselves are left out of the build by `vite.config.js`.

| In the scene | App file | Model and author | Licence |
|---|---|---|---|
| Police helicopter (helipads, hangar 3) | `heli_md500` | [MD 500](https://sketchfab.com/3d-models/md-500-8f3123774eb549cd80a84c6e3fc9359d) by [VTX](https://sketchfab.com/VTX_car) | [CC BY-NC-SA 4.0](http://creativecommons.org/licenses/by-nc-sa/4.0/): credit, **non-commercial**, share alike. Changed: simplified, textures reduced |
| Civilian helicopter; in red, the fire helicopter | `heli_civil` | [Animated civilian Helicopter](https://sketchfab.com/3d-models/animated-civilian-helicopter-f25c041a8d004eb092e4aa41d1dc33f4) by assetfactory | Sketchfab Standard |
| Big plane (stand S2) | `jet_dc8` | AFRC Douglas Aircraft DC-8 by [Boeing747-230B](https://sketchfab.com/Boeing747-230B) | Sketchfab Standard |
| Private jet (stand B1) | `jet_pc24` | Pilatus PC-24 by [helijah](https://sketchfab.com/helijah) | Sketchfab Standard |
| Fighter jet (stand B2; landing gear added) | `jet_rafale` | Rafale C by [rran81](https://sketchfab.com/rran81) | Sketchfab Standard |
| Fish (lake, ponds, river) | `fish.bin`, `fish.webp` | [School of Herring](https://sketchfab.com/3d-models/school-of-herring-9805dabc1d3f4cc1a09367fb5afad980) by [radiator](https://sketchfab.com/radiator) | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/): credit. Changed: one fish, simplified, texture reduced |

The aircraft fly in turn (`ROUND` in `src/airport.js`): each pushes back, takes off, comes round, lands and parks on its own stand again.

## Models made in Blender

| Script in `blender/` | Models | Then run |
|---|---|---|
| `ground.py -- meadow`, `ground.py -- floor` | Meadow and forest floor, 4 m tiles | `node scripts/bake-ground.mjs` |
| `leaves.py` | A leafy and a spruce bough | `node scripts/bake-leaves.mjs` |
| `trees.py` | Trees and bush | `node scripts/compress-models.mjs trees` |
| `coast.py` | Coast rocks, landings, ocean waves | compress `coast`, and `node scripts/bake-ocean.mjs` |
| `cabin.py`, `plants.py`, `life.py` | Cabin; ferns, grass, daisies, reeds; people, boat, chimney | compress the same name |
| `airport.py` | Terminal and control tower | compress `terminal control_tower` |
| `buildings.py` | Hangars, jet bridges, office windows, roof and door | compress `hangar jet_bridge bridge_link office_bay office_roof office_door` |
| `interiors.py` | Check-in hall and lobby | compress `terminal_hall office_lobby` |
| `machines.py` | Finer parts for furnace, forming machine and robots | compress `machine_details` |

```bash
blender -b --factory-startup --python blender/trees.py
node scripts/compress-models.mjs trees
```

To change a colour or finish everywhere, edit `FINISH` in `src/finish.js`.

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
