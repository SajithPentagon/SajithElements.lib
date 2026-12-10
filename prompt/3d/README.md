# Prompt-to-GLB 3D workspace

Describe a 3D model in plain English to Claude Code. Claude writes it as a short
[Sculta](https://github.com/wrong-nebula/sculta) script, checks that the geometry is watertight,
and exports a `.glb` you can drop into any Three.js site. A local viewer lets you inspect the result.

> **Forma is now Sculta.** The repository `wrong-nebula/forma` redirects to
> `wrong-nebula/sculta`, and the npm package is `sculta-3d`. The release binaries are Linux-only,
> so on Windows this workspace uses the official cross-platform npm/WebAssembly build.
> It needs no Rust, GPU or admin rights.

## What's installed

| Item | Version | Where |
|---|---|---|
| Node.js / npm | 24.21 / 11.19 | system (already present) |
| `sculta-3d` (CLI + MCP server, WASM) | 0.4.6 | `node_modules/` (local, pinned) |
| `three` | 0.187.0 | `node_modules/` (served to the viewer) |
| Sculta agent skill | from repo `main` | `.claude/skills/sculta/SKILL.md` |
| Claude Code MCP config | project scope | `.mcp.json` |

## Folder layout

```
prompt/3d/
├── .mcp.json                 Claude Code MCP server config (sculta)
├── .claude/skills/sculta/    Sculta language skill for Claude
├── CLAUDE.md                 Workflow rules Claude follows in this folder
├── models/                   Source scripts, one file per model (*.sculta)
│   └── refrigerator.sculta
├── output/                   Generated files
│   ├── <name>.glb            Model for Three.js
│   ├── <name>.png            4-view studio preview (front/right/top/iso)
│   ├── <name>-iso.png        Single isometric preview
│   ├── <name>.svg            Dimensioned blueprint (with --svg)
│   └── models.json           List the viewer reads
├── viewer/index.html         Three.js viewer (orbit, zoom, lights, drag & drop)
├── scripts/
│   ├── build.mjs             models/*.sculta -> output/*
│   ├── serve.mjs             Local static server
│   └── mcp-check.mjs         MCP server health check
└── package.json
```

## Quick start

From this folder (`prompt/3d`):

```powershell
npm install          # only needed after a fresh clone
npm run build        # build every model in models/
npm run serve        # then open http://localhost:5173/viewer/
```

## Claude Code setup (one-time)

1. Open Claude Code **in this folder** (`prompt/3d`) so it reads `.mcp.json`, `CLAUDE.md` and the skill.
   - VS Code: *File → Open Folder… → prompt/3d*. Terminal: `cd prompt/3d` then `claude`.
2. The first time, Claude Code asks you to approve the project MCP server **sculta**. Approve it,
   or run `/mcp` and enable it.
3. Check it: `/mcp` should list `sculta · connected` with 4 tools (`eval`, `inspect`, `tx`, `export`).
   Outside Claude Code you can run `npm run mcp:check`, which should print `PASS`.

To have the server in **every** project instead, add it at user scope:
`claude mcp add --scope user sculta -- node "D:/NEW WORKS/3D ELEMENTS/0 Elements  -  All/prompt/3d/node_modules/sculta-3d/bin/sculta-mcp.mjs"`

## Generating a model from a prompt

Ask Claude Code in plain English. Concrete sizes, materials and the parts you want give the best results:

> Make a mid-century armchair, 0.8 m wide, walnut legs, mustard fabric cushions. Save it as `armchair`.

> Create a modern table lamp, 45 cm tall, brushed brass stem, white glowing shade, and export a GLB.

Claude will:
1. write `models/armchair.sculta`,
2. evaluate it through the MCP server, making sure every part reports `WT=ok NM=0`,
3. look at the PNG preview and fix anything that looks wrong,
4. run `npm run build -- armchair` to write `output/armchair.glb` plus previews.

Then open `http://localhost:5173/viewer/?model=armchair`.

## Modifying a model

Each model is a short, readable parametric script. You can edit it yourself or ask Claude:

> Make the refrigerator 10 cm taller, switch the handles to brushed steel and add a water dispenser.

To edit by hand, change the parameters at the top of `models/refrigerator.sculta` (for example
`W`, `H`, `FZ`) or a `mat(...)` line, then rebuild:

```powershell
npm run build -- refrigerator
```

and refresh the viewer. The basics of the language:

```sculta
body   = box(0.6, 0.4, 0.9, z0=0) | bevel(vertical, 0.02, segs=3)
         | mat("oak", color=(0.62, 0.45, 0.28), roughness=0.6)
handle = cyl(0.012, 0.3, axis=x, at=(0, -0.23, 0.8)) | mat("chrome", color=(0.9,0.9,0.92), metallic=1, roughness=0.15)
_hole  = cyl(0.05, 1)            # names starting with _ are helpers, not exported
```

- Units are metres, Z is up and the front faces -Y. The GLB comes out Y-up with the front facing +Z,
  which matches Three.js.
- Each named line is a separate part (and a separate named node in the GLB), with its own material.
- `npx sculta spec` prints the full language reference. `npx sculta spec --topic curves` (also
  `deform`, `uv`, `remesh`, `scene`) shows the advanced features.

## Previewing

- `npm run serve` starts `http://localhost:5173/viewer/` (set `PORT=8080` to use another port).
- The model picker lists everything in `output/`. `?model=<name>` deep-links to one model.
- Drag to rotate, scroll to zoom, right-drag to pan. There are also sliders for the environment and
  key light, plus toggles for auto-rotate, wireframe and grid, *Reset view* and *Save PNG*.
- You can drag and drop any `.glb` file (not only Sculta ones) onto the page.

## Exporting

| Want | Command |
|---|---|
| GLB + PNG previews for all models | `npm run build` |
| One model | `npm run build -- refrigerator` |
| Also a dimensioned SVG blueprint | `npm run build -- refrigerator --svg` |
| Other formats (STL, OBJ, 3MF, STEP) | `npx sculta eval --scene --out output/refrigerator.stl models/refrigerator.sculta` |
| A single camera angle | `npx sculta render --scene --view front --size 1024 --out output/front.png models/refrigerator.sculta` |

Always include `--scene` for multi-part models. Without it, only the last part is exported.

## Using a GLB in your Three.js site

Copy `output/<name>.glb` into your site's assets folder, then:

```js
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; // metals need reflections
new GLTFLoader().load("/assets/refrigerator.glb", (gltf) => {
  scene.add(gltf.scene);
  gltf.scene.getObjectByName("fridge_door"); // every part is a named node you can animate
});
```

Sizes are real-world metres, so a 1.78 m fridge is 1.78 units tall.

## Troubleshooting

| Problem | Fix |
|---|---|
| `/mcp` doesn't show `sculta` | Make sure Claude Code was opened in `prompt/3d`. Approve the server, then restart Claude Code. |
| MCP server fails to start | Run `npm install`, then `npm run mcp:check`. |
| Build exits with code 3 | The geometry isn't watertight. Overlap joined solids slightly (about 2 mm) and make cutters taller than what they cut. Don't use `--no-strict`. |
| `lint[WARN|FLOATING_SHELL]` | This is only a note when one part contains several separate pieces (for example 4 feet). It's fine when intended. |
| Viewer is blank | Open it through `npm run serve`, not by double-clicking the HTML file. Also run `npm run build` once so `output/models.json` exists. |

## Sample: refrigerator

`models/refrigerator.sculta` is a 0.76 × 0.73 × 1.78 m bottom-freezer refrigerator with 11 parts:
graphite-steel cabinet, stainless doors with rounded edges, satin-black bar handles on stand-offs,
a black-glass control panel with a glowing display, hinges, a vented toe-kick and levelling feet.
All parts are `WT=ok NM=0`. The GLB is 64 KB with about 1.8k triangles.
