// Build Forma/Sculta sources (forma/*.sculta) into GLB assets for the Three.js scene.
//   npm run models              -> every asset
//   npm run models -- truck_cab -> selected assets
// Each asset is evaluated with --strict (watertight, manifold) and --scene (all named parts),
// exported to assets/models/<name>.glb (then meshopt-compressed), and gets a 4-view preview in forma/previews/<name>.png.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, rmSync, mkdirSync, statSync } from "node:fs";
import { softens, soften } from "./soften.mjs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "node_modules", "sculta-3d", "bin", "sculta.mjs");
const src = join(root, "forma");
const out = join(root, "assets", "models");
const prev = join(src, "previews");
mkdirSync(out, { recursive: true });
mkdirSync(prev, { recursive: true });

const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((a) => basename(a, ".sculta"));
const BLENDER = ["terminal", "control_tower", "hangar", "jet_bridge"];      // these are modelled in Blender now (blender/airport.py); their old sources would overwrite them
const all = readdirSync(src).filter((f) => f.endsWith(".sculta")).map((f) => basename(f, ".sculta")).filter((n) => !BLENDER.includes(n));
const names = wanted.length ? wanted : all;
const noPreview = process.argv.includes("--no-preview");

let failed = 0;
for (const name of names) {
  // the source with its edges rounded; shapes whose bevel does not come out clean stay sharp
  const file = join(src, `${name}.sculta`), raw = readFileSync(file, "utf8"), tmp = join(src, `.${name}.soft.sculta`), skip = new Set();
  const run = (text) => {
    writeFileSync(tmp, text);
    const args = ["eval", "--strict", "--scene", "--out", join(out, `${name}.glb`)];
    if (!noPreview) args.push("--render", join(prev, `${name}.png`), "--size", "512");
    const r = spawnSync(process.execPath, [cli, ...args, tmp], { cwd: root, encoding: "utf8" }), t = (r.stdout || "") + (r.stderr || "");
    return { r, text: t, bad: t.split("\n").filter((l) => /WT=(?!ok)|NM=[1-9]|ERR/.test(l)) };
  };
  const ok = (x) => x.r.status === 0 && !x.bad.length;
  let got;
  if (softens(name)) {
    const { count } = soften(raw);
    got = run(soften(raw).text);
    if (!ok(got)) {
      for (let i = 0; i < count; i++) if (!ok(run(soften(raw, new Set([...Array(count).keys()].filter((k) => k !== i))).text))) skip.add(i);
      got = run(soften(raw, skip).text);
      console.log(`     ${name}: ${skip.size} of ${count} shapes left sharp`);
    }
  }
  if (!got || !ok(got)) got = run(raw);
  rmSync(tmp, { force: true });
  const { r, text, bad } = got, head = text.split("\n").find((l) => /^(OK|ERR)/.test(l)) || text.trim().split("\n")[0];
  if (r.status !== 0 || bad.length) {
    failed++;
    console.log(`FAIL ${name.padEnd(20)} ${head}\n${bad.join("\n") || text}`);
  } else {
    const kb = (statSync(join(out, `${name}.glb`)).size / 1024).toFixed(1);
    console.log(`ok   ${name.padEnd(20)} ${head}  (${kb} KB)`);
  }
}
console.log(`\n${names.length - failed}/${names.length} assets built`);
// meshopt-compress the fresh exports for fast page loads
spawnSync(process.execPath, [join(root, "scripts", "compress-models.mjs"), ...names], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
process.exit(failed ? 1 : 0);
