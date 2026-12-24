// Makes one light fish of assets/models/school_of_herring.glb (radiator, Sketchfab, CC BY 4.0; the download stays as it is
// and out of the build): assets/models/fish.bin (a straightened, simplified body) and fish.webp (its colours).
// Output: nose along +x, back along +y, length 1. Layout: Uint32 [vertices, indices], then per vertex Float32
// x, y, z, nx, ny, nz, u, v, then Uint16 indices. The swimming is done in the vertex shader (src/fish.js).
//   node scripts/build-fish.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "models"), TRIS = 620;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).readBinary(readFileSync(join(dir, "..", "..", "model-originals", "school_of_herring.glb")));
const meshes = doc.getRoot().listMeshes(), body = meshes[0].listPrimitives()[0], eyes = meshes[1].listPrimitives()[0];
const read = (p, name) => { const a = p.getAttribute(name); return Array.from({ length: a.getCount() }, (_, i) => a.getElement(i, [])); };
const P = read(body, "POSITION"), N = read(body, "NORMAL"), UV = read(body, "TEXCOORD_0"), mean = (l) => [0, 1, 2].map((a) => l.reduce((s, p) => s + p[a], 0) / l.length);
// turn it: the eyes tell where the head is
const c = mean(P), e = mean(read(eyes, "POSITION")), l = Math.hypot(e[0] - c[0], e[2] - c[2]), dx = (e[0] - c[0]) / l, dz = (e[2] - c[2]) / l;
const turn = ([x, y, z]) => [x * dx + z * dz, y, -x * dz + z * dx];
const pos = P.map((p) => turn(p.map((v, a) => v - c[a]))), nor = N.map(turn);
const lo = Math.min(...pos.map((p) => p[0])), len = Math.max(...pos.map((p) => p[0])) - lo;
// straighten it: take the sideways curve of its spine out
const BINS = 14, spine = Array.from({ length: BINS }, (_, k) => { const s = pos.filter((p) => Math.min(BINS - 1, Math.floor(((p[0] - lo) / len) * BINS)) === k).map((p) => p[2]); return (Math.min(...s) + Math.max(...s)) / 2; });
const soft = spine.map((_, k) => { const w = spine.slice(Math.max(0, k - 1), k + 2); return w.reduce((a, b) => a + b) / w.length; });
const v = new Float32Array(pos.length * 3), at = new Float32Array(pos.length * 5);
pos.forEach((p, i) => {
  const t = Math.min(BINS - 1.001, Math.max(0, ((p[0] - lo) / len) * BINS - 0.5)), k = Math.floor(t), mid = soft[k] + (soft[Math.min(BINS - 1, k + 1)] - soft[k]) * (t - k);
  v.set([(p[0] - lo) / len - 0.5, p[1] / len, (p[2] - mid) / len], i * 3);
  at.set([...UV[i], ...nor[i]], i * 5);
});
await MeshoptSimplifier.ready;
const [idx, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(body.getIndices().getArray()), v, 3, at, 5, [0.6, 0.6, 0.15, 0.15, 0.15], null, TRIS * 3, 0.2, []);
const ids = new Map(), out = [], index = Uint16Array.from(idx, (i) => { if (!ids.has(i)) { ids.set(i, ids.size); out.push(...v.subarray(i * 3, i * 3 + 3), ...at.subarray(i * 5 + 2, i * 5 + 5), at[i * 5], at[i * 5 + 1]); } return ids.get(i); });
writeFileSync(join(dir, "fish.bin"), Buffer.concat([Buffer.from(new Uint32Array([ids.size, index.length]).buffer), Buffer.from(new Float32Array(out).buffer), Buffer.from(index.buffer)]));
const img = await sharp(body.getMaterial().getBaseColorTexture().getImage()).resize(512, 512).webp({ quality: 80 }).toFile(join(dir, "fish.webp"));
console.log({ vertices: ids.size, triangles: index.length / 3, error, bin: 8 + out.length * 4 + index.length * 2, webp: img.size, spine: soft.map((x) => +(x / len).toFixed(3)).join() });
