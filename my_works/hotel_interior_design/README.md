# The Halden: a hotel at dusk

A realistic 3D hotel in the browser: the building and its gardens, the lobby, a suite and the restaurant, with an automatic tour. All of it is modelled and lit in Blender by scripts, and shown with Three.js.

    npm install
    npm run dev          # http://localhost:5200
    npm run build:live   # writes live/, the copy the library links to
    npm run test:e2e     # uses the page in Chrome as a visitor would (dev server must run)

`?place=lobby` (`suite`, `restaurant`, `hotel`) opens a place straight away; `&only` loads nothing else.

## Using it

- "Auto tour" starts the tour; it never starts by itself. Pause, stop, or jump to a chapter in the bar at the bottom.
- Outside, point at a storey (or tap it) to light it up and see its name; click it (or tap again) to fly there and stand in the suite at that height. The ground floor leads to the restaurant and the lobby. The parts and names are in `src/floors.js`.
- Drag to look round, wheel or two fingers to go nearer, W A S D or the arrows to walk.

## How it is made

| Where | What |
| --- | --- |
| `blender/textures.py` | paints every texture with numpy: marbles, woods, cloths, pictures, sky |
| `blender/kit.py`, `furniture.py` | building parts, lights, unwrapping, the light bake |
| `blender/lobby.py`, `suite.py`, `restaurant.py`, `hotel.py` | the four places |
| `blender/floor.py` | one storey of the balcony tower; the page stacks thirteen |
| `blender/palm.py`, `plants.py` | palm, tree, shrub, grass |
| `src/` | page: `stage.js` loads and draws, `materials.js` surfaces, `places.js` views, `tour.js` the tour, `garden.js` and `city.js` the surroundings |

The light of each place is computed once by Cycles and kept in one light map, so the page needs no lamps of its own. Reflections come from a picture taken in the middle of each room, and polished floors have a true mirror.

After a change in Blender scripts:

    sh scripts/bake.sh lobby --fast   # a rough bake in about a minute
    sh scripts/all.sh lobby           # full quality, then the light copies in assets/

The scripts start Blender through `blender-launcher.exe` (Windows Store version) and need Python with numpy and Pillow.
