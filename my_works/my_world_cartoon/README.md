# My World (calm miniature)

The same world as [`my_world`](../my_world) (lake and waterfall, office, airport, working glass factory), drawn as a calm miniature: natural material colours (wood, stone, steel, painted metal) under a soft misty sky, smooth, naturally shaped trees, palms and a straw hut on the lake. Aircraft and vehicles are the realistic ones of `my_world`. It is a separate copy: nothing in it is shared with `my_world`, and saved settings are kept apart.

"Lumen" is a fictional brand.

## Run it

```bash
npm install
npm run dev          # http://localhost:5181
```

| Command | What it does |
|---|---|
| `npm run build:live` | Production build to `live/`, which is the folder the static site serves. Run it after any change. |
| `npm run test:e2e` | Headless-Chrome test of every production stage and camera mode. Needs the dev server running, or pass a URL. |
| `npm run models` | Rebuild the machine models from `forma/*.sculta`. |

URL options: `?season=winter` (also `spring`, `summer`, `autumn`), `?time=18.5`, `?wind=0.8`, `?weather=rain`, `?site=factory` (also `office`, `airport`), `?mode=tour` (also `follow`, `scroll`), `?quality=low` or `high`.

## Where the look is made

| File | What it holds |
|---|---|
| `src/toon.js` | The palette `P`, `plastic()` for a toy material, `paintAll()` which recolours every model, and the soft light round the edges |
| `src/texgen.js`, `src/textures.js` | Flat painted textures: grass, sand, asphalt, floor, walls, roof |
| `blender/trees.py` | Models the trees and the bush in Blender, their crowns made of many small hanging sprays, for close by and far off (`blender/trees.blend` is the result, to look at) |
| `src/forest.js` | Plants those trees: their colours in each season, snow, wind, grass and flowers |
| `blender/cabin.py` | Models the lake cabin in Blender: lapped planks, roof tiles, window frames, shutters, door, porch (`blender/cabin.blend` is the result, to look at) |
| `blender/airport.py` | Models the airport terminal and the control tower (`blender/airport.blend`) |
| `blender/machines.py` | Finer parts for the furnace, the forming machine and the robots (`blender/machines.blend`); `src/assets.js` joins them to the machines from `forma/` |
| `blender/buildings.py` | Models the hangars, the jet bridges and the windows, roof and entrance of the office tower (`blender/buildings.blend`) |
| `blender/interiors.py` | Models what is behind the doors: the check-in hall of the terminal, the lobby of the office tower, and their door leaves (`blender/interiors.blend`) |
| `blender/leaves.py` | Models a leafy and a spruce bough, twig by twig, and takes their pictures; `scripts/bake-leaves.mjs` packs these into `assets/textures/bough_*.webp`, which every spray of the trees shows |
| `blender/plants.py` | Models the palms, ferns, grass, daisies and fallen leaves of the lake (`blender/plants.blend`) |
| `blender/coast.py` | Models the rocks of the coast and the stone landings (`blender/coast.blend`), and works out the waves of the sea with the Ocean modifier; `scripts/bake-ocean.mjs` packs these into `assets/textures/ocean.webp` |
| `blender/life.py` | Models the people, the rowing boat and the cabin's chimney (`blender/life.blend`) |
| `blender/kit.py` | Bevelled boxes, pipes, bolts and glass used by those |
| `src/life.js` | People who stand and walk, the boat on the water, the smoke of the cabin's chimney and, much thicker, of the factory's |
| `src/rooms.js` | Where the camera and the drone may go in, through doors and open sides: walls stop them, low things lift them over. A new room is added here |
| `src/interiors.js` | Puts the hall and the lobby in place, with their people, the departures board and doors that open by themselves |
| `scripts/bake-clouds.mjs` | Works the clouds out once, all round the horizon, and saves them as `assets/textures/clouds.webp` |
| `src/cabin.js` | Places the cabin: wood grain, snow, lit windows, lantern, flowers, footing stones |
| `src/beach.js` | Plants the palms and builds the straw hut |
| `src/clouds.js` | The sky: its gradient, the glow round the sun and those clouds, drifting |
| `src/vehicles.js` | Airport vehicles. `realPaint()` in `src/materials.js` leaves aircraft and vehicles their own colours |
| `src/coast.js` | The outline of the island (`OUTLINE`), the level of the sea, and where the roads end |
| `src/sea.js` | The sea with its swell and surf, the rocks along the coast, the landings |
| `src/zoom.js` | Double-click or double-tap: finds what is there and flies the camera closer |
| `src/world-tour.js` | The Virtual Tour: every shot of it is a line in `CHAPTERS` (camera, target, seconds, caption); `PACE` sets how fast it goes |
| `src/factory.js` | The building, with its three smoking chimneys |
| `src/water-shaders.js` | Aqua water with a pale light net, foam and falls |
| `src/seasons.js` | Colours of each season, day and night |

To change a colour everywhere, edit `P` in `src/toon.js`.

To change the shape of the trees, edit `blender/trees.py`, then run it and compress the result (the same goes for `cabin`, for `machines`, which writes `machine_details`, for `airport`, which writes `terminal` and `control_tower`, for `plants`, for `life`, for `interiors`, which writes `terminal_hall` and `office_lobby`, and for `buildings`, which writes `hangar`, `jet_bridge`, `bridge_link`, `office_bay`, `office_roof` and `office_door`):

```bash
blender -b --factory-startup --python blender/trees.py
node scripts/compress-models.mjs trees
```

## The factory look

The glass factory has its own calmer style: a softly rounded industrial miniature, white housings, brushed steel, machine blue, fire-brick and safety yellow, with filmic tones and little glow. The same light and filmic tones apply in every place.

| File | What it holds |
|---|---|
| `src/studio.js` | The palette `S`, the matte, metal and glass materials, rounded boxes, and the soft contact shade under the machines |
| `scripts/soften.mjs` | Bevels the edges of every machine model when `npm run models` builds them from `forma/` |
| `src/materials.js` | Floor, walls, glass, conveyor and other factory materials |
| `src/main.js`, `look()` | The light and tones of the look |

To change a factory colour everywhere, edit `S` in `src/studio.js`.

## Controls

| Control | Action |
|---|---|
| Double-click / double-tap | The camera flies closer to that spot; on a machine of the factory seen from further off, to that machine's view |
| Drag / right-drag / wheel | Orbit / pan / zoom. The camera (and the drone) goes up and over whatever is in its way, never through or under it. |
| Section dock A–H (bottom) or keys `1`–`8` | Fly to a section, highlight its floor area and show its info panel |
| On load | Loads the whole island, opens over the middle of it and draws back until all of it is seen. The Virtual Tour button then counts down 5 seconds and the tour starts by itself (moving the view starts the count again, picking a place calls it off). `?site=factory`, `office` or `airport` opens elsewhere. |
| Lake (bottom bar) or `L` | Fly to the lake and waterfall: Overview, Falls, Aerial, River or Source pond |
| Drone | Waits in the top right corner while a place is in view; flies off when the view draws far back and returns on arrival at a place. |
| Virtual Tour (button over the bar when the island is picked, or `V`) | One unbroken flight of about two minutes: down from the sky to the foot of the waterfall, up along it to the spring, past the wildfire and its helicopter, then airport, office, factory and coast. The steps at the bottom jump to a section, `Space` pauses, `Esc` ends it. Drag or scroll at any time to look around; after 2 seconds without a touch the tour goes on from where it was. |
| Overview (`O` / `Esc`) | Isometric overview |
| Cinematic tour (`T`) | Looping tour of every section. Grabbing the view hands control back to you. |
| Follow a bottle (`B`) | Follows one bottle, then its carton, its pallet and its truck. You can still orbit around it. |
| Scroll journey | The mouse wheel or touch-drag moves the camera along a path through the plant |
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

## Credits

The fish are baked from [School of Herring](https://sketchfab.com/3d-models/school-of-herring-9805dabc1d3f4cc1a09367fb5afad980) by [radiator](https://sketchfab.com/radiator), [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/): one fish, simplified, recoloured. The machine models were written in Sculta (`forma/`). Trees, airport vehicles, palms and hut are modelled in code. The aircraft are downloads, prepared by `scripts/build-aircraft.mjs` in `my_world`:

| In the scene | App file | Model and author | Licence |
|---|---|---|---|
| Police helicopter (helipads, hangar 3) | `heli_md500` | [MD 500](https://sketchfab.com/3d-models/md-500-8f3123774eb549cd80a84c6e3fc9359d) by [VTX](https://sketchfab.com/VTX_car) | [CC BY-NC-SA 4.0](http://creativecommons.org/licenses/by-nc-sa/4.0/): credit, **non-commercial**, share alike. Changed: simplified, textures reduced |
| Civilian helicopter; in red, the fire helicopter | `heli_civil` | [Animated civilian Helicopter](https://sketchfab.com/3d-models/animated-civilian-helicopter-f25c041a8d004eb092e4aa41d1dc33f4) by assetfactory | Sketchfab Standard |
| Big plane (stand S2) | `jet_dc8` | AFRC Douglas Aircraft DC-8 by [Boeing747-230B](https://sketchfab.com/Boeing747-230B) | Sketchfab Standard |
| Private jet (stand B1) | `jet_pc24` | Pilatus PC-24 by [helijah](https://sketchfab.com/helijah) | Sketchfab Standard |
| Fighter jet (stand B2; landing gear added) | `jet_rafale` | Rafale C by [rran81](https://sketchfab.com/rran81) | Sketchfab Standard |
