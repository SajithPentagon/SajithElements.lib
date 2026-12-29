// blender/out/*.glb and *_light.png -> assets/models (meshopt) and assets/textures (webp), with the scale of every light map in assets/models/light.json
//   node scripts/compress.mjs [name ...]
import { Logger, NodeIO } from "@gltf-transform/core"; import { ALL_EXTENSIONS } from "@gltf-transform/extensions"; import { dedup, weld, quantize, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer"; import { execFileSync } from "node:child_process"; import { existsSync, readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.ERROR)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder }), S = "blender/out", J = "assets/models/light.json", light = existsSync(J) ? JSON.parse(readFileSync(J)) : {}, pick = process.argv.slice(2);
for (const n of readdirSync(S).filter((f) => f.endsWith(".glb")).map((f) => f.slice(0, -4)).filter((n) => !pick.length || pick.includes(n))) {
  const d = await io.read(`${S}/${n}.glb`); await d.transform(dedup({ keepUniqueNames: true }), weld(), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16 }), meshopt({ encoder: MeshoptEncoder, level: "high", quantizePosition: 16, quantizeTexcoord: 16, quantizeNormal: 10 }), prune({ keepAttributes: true })); await io.write(`assets/models/${n}.glb`, d);
  if (existsSync(`${S}/${n}_light.png`)) { execFileSync("python", ["-c", "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], quality=99, method=6)", `${S}/${n}_light.png`, `assets/textures/${n}_light.webp`]); light[n] = JSON.parse(readFileSync(`${S}/${n}.json`)).scale; }
  console.log(n, (statSync(`assets/models/${n}.glb`).size / 1024).toFixed(0), "KB");
}
writeFileSync(J, JSON.stringify(light));
