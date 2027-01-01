# ME DO RE Tower flyover: source

`../index.html` is the finished page: the loading screen, which fetches the program `../app.js`. `../app.js`, `../rooms.js` (office, health floors, bath) and `../car.js` (supercar) belong to it and must be uploaded beside it. To rebuild it after a change:

1. `npm i three esbuild @jsquash/webp sharp @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`
2. Only if something in this list changed:
   - Tower, pool, nearby buildings: `blender -b --factory-startup -P build_assets.py -- "<this folder>"`, then `node compress.mjs`
   - Lobby and lift lobby: `blender -b --factory-startup -P lobby.py -- <work folder> 2048 72` (about 10 minutes, `1024 24` is a quick draft), `blender -b --factory-startup -P pack_lobby.py -- <work folder>`, then `node pack_lobby.mjs <work folder>`
   - Office and lift cabin: `blender -b --factory-startup -P office.py -- <work folder> 2048 64` (about 10 minutes, `1024 20` is a quick draft; environment `PACK=AABB`), `blender -b --factory-startup -P pack_lobby.py -- <work folder>`, then `node pack_lobby.mjs <work folder> office`
   - Gym, golf simulator, billiards, stone bath, sauna: `blender -b --factory-startup -P rooms.py -- <work folder> 2560 40 health` and `… 1536 64 bath` (`1024 6 health`, `768 24 bath` with `PACK=AABB` are quick drafts), then `pack_lobby.py` and `node pack_lobby.mjs <work folder> health` (or `bath`) as above. `rooms.py` uses the drawing tools of `office.py`
   - Cars in `Cars/`: `node compress_cars.mjs` (traffic) `node hero_car.mjs` (the Porsche that is followed) and `node studio_car.mjs` (the McLaren of the car studio)
   - People: `people.py` (Blender, needs the MakeHuman base files), then `node pack_people.mjs <folder>`. The three people in the gym: the same with the environment variable `SET=gym`, then `node pack_people.mjs <folder> gym`
3. `node bundle.mjs`

| File | What it controls |
| --- | --- |
| `compat.js` | Older browsers (old Macs): missing functions, WebP pictures decoded in the page. The last rules in the `<style>` of `template.html` do the same for the layout |
| `meshopt_reference.js` | Unpacks the models in plain JavaScript when a browser has no WebAssembly (MIT, meshoptimizer 1.3.0) |
| `lights.js` | Night: bulbs and light on the ground for street lamps, traffic signals and cars, lamps round the pool; strength under `lights` in config.js |
| `nearby.js` | Button Nearby Places in every outdoor view, list with distances and pins on the map; the places are under `nearby` in config.js |
| `pool.js` | Pool water: mirror (planar reflection) and flow map; look in `POOLTOP` and `FALL` of `shaders.js`, settings under `pool` in config.js |
| `config.js` | **All look and quality settings**, see below |
| `main.js` | Scene, traffic, camera tour, menu and controls |
| `lobby.js`, `lobby.py`, `pack_lobby.py`, `pack_lobby.mjs` | Lobby, lift lobby and glass entrance: materials, marble mirror, camera path (`LOBBY`), sliding doors (`doors`), model and ray-traced light |
| `office.js`, `office.py` | Office on the west side, 96 m up, and the cabin of the last lift: materials, camera path (`OFFICE`), model and ray-traced light |
| `rooms.js`, `rooms.py` | Sections "Health & Games" (gym, golf simulator, billiards) and "Bathroom" (stone bath, sauna): materials, camera paths (`HEALTH`, `BATH`), models and ray-traced light |
| `sound.js` | Road, engines and racing car, generated in the browser (no audio files) |
| `cars.js`, `bus.js`, `hero.js` | Traffic cars, buses, the followed Porsche |
| `crowd.js`, `people.py` | Walking and standing people: places, paths, clothes colours |
| `gymfolk.js`, `gym.min.bin`, `tex/gym.webp` | People in the gym: places (`PLACES`), light, mirror picture. Their moves (run, walk, lunges) are in `gym()` of `gait.py` |
| `studio.js`, `studio_car.mjs`, `studio.min.glb` | Car studio: the parked supercar rolls forward by itself, and the surroundings change into the studio while it rolls (`MIX` = from/to share of the way); menu, colours (`PAINT`, `RIMS`, `BRAKES`, `SEATS`, `FINISH`, `ROOMS`), views |
| `main.js`, floor lights | Lakefront view: a lit floor section rises to the top (also once while the opening flight goes round the tower) (`tower.floors` in config.js); pointing at a floor lights it, a click flies up to it and starts the office walk there (`setFloor` in office.js) |
| `later.js`, `part_rooms.js`, `part_car.js` | What is not needed for the first picture: fetched while the city is being built, put together once it is on screen (`addRooms`, `addCar` in `main.js`). Who enters a room earlier sees black and "Opening the room" |
| `floorplan.js` | Every outside view that shows 30% of the tower: tooltip of the pointed-at floor and its plan (`tex/floorplan.webp`): a click on a room zooms in and starts its walk; Exit inside goes back to the view the floor was chosen from |
| `drive.js` | Driving the supercar: keys and buttons, inside and outside view, where it may go (flat ground: `ways`, `OPEN`, `FLAT`, `AREAS`), what stops it (trees, posts, walls, raised kerbs, cars), where it is put when the drive begins (`drive.start` in config.js), pushed cars, tyre smoke and skid marks under hard braking |
| `studio` in `config.js` | Place and direction of the parked car, length of the drive, door angles, first colour, text of its label (`tag`), `inside`: the studio opens on the driver's seat |
| `gait.py`, `walks/` | The walk: one recorded stride per person (motion capture) put on the bodies, feet locked to the ground; also a standing and a sitting pose. `WHO` picks the recording, step length and arm distance. Run by `people.py` |
| `boats.js` | Motor boats on the lake: shape, people on board, route (`ROUTE`), wake |
| `layout.js` | City plan: roads, lake outline, canals, plots |
| `shaders.js` | Glass, façades, ground, roads, water |
| `plants.js`, `roads.js`, `post.js` | Trees and palms, carriageways and signals, motion blur, ambient occlusion and tone mapping |
| `build_assets.py` | Blender: tower, entrance, pool, nearby buildings, lakeside skyscraper |
| `bake_plants.py`, `bake_sky.py`, `pack_textures.py` | One-off preparation of the textures in `tex/` |

## Settings used most (`config.js`)

| Setting | Meaning |
| --- | --- |
| `autoplay` | What plays on load: `'entrance'` (the last steps to the entrance while the supercar drives in), `'drive'` (drive-in, then on to the entrance), `'lobby'` or `false` |
| `lobby` | `gold`: colour of the light, 0 white to 1 golden white, `speed` of the camera (1 = 25 s from the forecourt to the lifts, 2 = twice as fast), lamps, contrast, daylight and morning sun inside |
| `office` | Height of the floor, `speed` of the camera, lamps, contrast, daylight and morning sun |
| `rooms` | The same settings for `health` and `bath`; `height` is the floor of the lowest room of each set |
| `scenes` | `greet`: seconds the views of the menu stay open when a scene has ended; `wait`: every scene ends in a slow turn and shows the button to the next one (false: the outdoor tour runs on); `turn`, `mouse`: strength of the turn and of the answer to the mouse; `interiors`: buttons at the tower entrance; `next`: button with the name of the next section above the exit and on the lift; `names`: other names on the buttons, for example Gym & Play Area for Health; `enter`: text of the button into the tower beside the one to the next scene; `places`: more buttons in the lobby and the office after the interiors; `outside`: views of the group "Exterior" in the round menu; `greet`: seconds the inside views stay open by themselves at the entrance |
| `sound` | On or off at the start, volume, traffic, racing car. Browsers allow sound only after the first click or key |
| `drive` | Driving the supercar: `button` text, first `view` ('inside' or 'outside'), `top` speed in km/h, `pull` acceleration |
| `dragSpeed` | Direction and speed of turning the view with the mouse |
| `welcome` | Place and height of the word that hangs in the lobby |
| `cars.court` | Number of cars driving in the court (0 to 6) |
| `look.wheel` | Inside, the mouse wheel moves the camera forwards and back along its way; strength |
| `detail.fade` | Far trees, cars and people are simple models and melt into the full ones when the camera comes near; metres of that change |
| `scenes.skip` | Text of the button that skips the drive-in (the circles of the round menu pop out on opening, then stand still) |
| `tex/sections.webp`, `tex/hub.webp` | Pictures of the round menu: one 224 px tile per view in the order of `PICS` in main.js; big pictures Interior, Exterior |
| `court.js` | Side building, cars that drive in the court and in and out of the bays; outlines, lane and bays are in `layout.js` (`APRON`, `ISLES`, `LOOP`, `BAYS`, `WOODS`, `ANNEX`) |
| `welcome.py`, `pack_welcome.mjs`, `welcome.js` | Chrome WELCOME in the lobby: Blender model, compression, material and cables |
| `look.back` | Inside, a drag turns the view while the camera walks on; seconds until it turns back to the way ahead |
| `tower.depth`, `tower.dots`, `tower.twinkle` | Thickness of the side with the sign, brightness of the dotted lights, how fast each one switches on and off (0 = always on) |
| `driveIn` | Length, speed, repeat, shake, motion blur, Porsche colour depth |
| `cars`, `people` | Mix, density and distances; `people.count` is the number of people per place. Eight different people exist and each place has its own set (`buildWalkers` in `crowd.js`) |
| `boats` | Number and speed of the running boats, places of the moored ones |
| `nature`, `times`, `grade` | Plant and ground colours, light per time of day, final look |

Phones and weak graphics use the `low` tier in config.js: `dpr` is the sharpest picture, `pixels` the most pixels drawn at once, `dprMin` how far the sharpness may drop when the picture gets slow.

Test options for the page address: `?q=low`, `?q=medium`, `?q=high` (chosen automatically otherwise).

## Asset credits
Skies, surfaces and plants: Poly Haven (polyhaven.com), licence CC0. Skies: Kloofendal 43d Clear, Qwantani Late Afternoon, Belfast Sunset. Surfaces: Clean Asphalt, Leafy Grass, Rectangular Paving, Aerial Sand, Clay Roof Tiles, White Stucco, Palm Tree Bark. Plants: Jacaranda Tree, Shrub 03, Shrub 04.
People: MakeHuman bodies and clothes, CC0, assembled and animated in Blender.

Walks: the data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Free for research and commercial projects; BVH conversion by B. Hahne (cgspeed.com).

Cars (Sketchfab):
- **Not for commercial use (CC-BY-NC-SA-4.0):** Porsche 911 GT3 R by Ddiaz Design, BMW M3 E46 by OUTPISTON
- Sketchfab Standard licence: Audi R8 by amirbuilds2000; BMW M4, BMW X7 and Volvo V50 by KOElkastasbers / KOElkast1007; McLaren P1 by Meshava; Lamborghini by amir.saeed.anas
