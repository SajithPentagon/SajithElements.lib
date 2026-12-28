// Shrink the exported GLBs for fast loading: dedupe, weld identical vertices, quantize
// positions/normals and apply EXT_meshopt_compression (decoded in the browser by three's
// MeshoptDecoder); JPEG and PNG pictures become WebP. Idempotent: already-compressed files are decoded and re-encoded.
//   node scripts/compress-models.mjs            -> every assets/models/*.glb
//   node scripts/compress-models.mjs furnace    -> selected models
//   --dir=path                                  -> models of another folder
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, weld, quantize, meshopt, prune, textureCompress } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { readdirSync, statSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const other = process.argv.find((a) => a.startsWith("--dir="))?.slice(6);
const dir = other ?? join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "models");
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--")).map((a) => basename(a, ".glb"));
const files = readdirSync(dir).filter((f) => f.endsWith(".glb") && (!wanted.length || wanted.includes(basename(f, ".glb"))));

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

let before = 0, after = 0;
for (const f of files) {
  const path = join(dir, f);
  const b0 = statSync(path).size;
  const doc = await io.read(path);
  await doc.transform(
    dedup({ keepUniqueNames: true }),      // the page paints by material name
    weld(),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14 }),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
    prune({ keepAttributes: f === "cabin.glb" || f === "trees.glb" }),      // their uv is for the wood grain and the needles, which the page adds
    textureCompress({ encoder: sharp, targetFormat: "webp", formats: /^image\/(jpeg|png)$/, quality: 88 }),
  );
  await io.write(path, doc);
  const b1 = statSync(path).size;
  before += b0;
  after += b1;
  console.log(`${f.padEnd(24)} ${(b0 / 1024).toFixed(1).padStart(7)} KB -> ${(b1 / 1024).toFixed(1).padStart(6)} KB`);
}
console.log(`\ntotal ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB`);
