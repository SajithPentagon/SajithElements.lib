// Build every models/*.sculta (or the names passed as arguments) into
// output/<name>.glb + output/<name>.png (4-view) + output/<name>-iso.png,
// then refresh output/models.json so the viewer can list them.
//
//   npm run build                 -> all models
//   npm run build -- refrigerator -> one model
//   npm run build -- --svg        -> also write a dimensioned blueprint SVG
import { spawnSync } from "node:child_process";
import { readdirSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cli = join(root, "node_modules", "sculta-3d", "bin", "sculta.mjs");
const modelsDir = join(root, "models");
const outDir = join(root, "output");
mkdirSync(outDir, { recursive: true });

const args = process.argv.slice(2);
const wantSvg = args.includes("--svg");
const names = args.filter((a) => !a.startsWith("--")).map((a) => basename(a, ".sculta"));
const all = readdirSync(modelsDir).filter((f) => f.endsWith(".sculta")).map((f) => basename(f, ".sculta"));
const targets = names.length ? names : all;

function sculta(cmdArgs) {
  const r = spawnSync(process.execPath, [cli, ...cmdArgs], { cwd: root, encoding: "utf8" });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

let failed = 0;
for (const name of targets) {
  const src = join(modelsDir, `${name}.sculta`);
  const out = (ext) => join(outDir, `${name}${ext}`);
  console.log(`\n=== ${name} ===`);

  const evalArgs = ["eval", "--strict", "--critique", "--scene", "--out", out(".glb"), "--render", out(".png"), "--size", "768"];
  if (wantSvg) evalArgs.push("--draw", out(".svg"));
  const r = sculta([...evalArgs, src]);
  console.log(r.out.trim());
  if (r.code !== 0) {
    console.error(`FAILED (${name}): exit ${r.code}`);
    failed++;
    continue;
  }
  const iso = sculta(["render", "--scene", "--view", "iso", "--size", "900", "--out", out("-iso.png"), src]);
  if (iso.code !== 0) console.error(iso.out);
  console.log(`-> output/${name}.glb (${(statSync(out(".glb")).size / 1024).toFixed(1)} KB), output/${name}.png, output/${name}-iso.png`);
}

// Manifest for the viewer's model picker
const glbs = readdirSync(outDir).filter((f) => f.endsWith(".glb")).sort();
writeFileSync(join(outDir, "models.json"), JSON.stringify(glbs.map((f) => basename(f, ".glb")), null, 2));
console.log(`\nmodels.json: ${glbs.length} model(s)`);
process.exit(failed ? 1 : 0);
