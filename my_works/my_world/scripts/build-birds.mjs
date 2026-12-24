// Bakes one bird of assets/models/birds.glb (Zacxophone, Sketchfab; it stays as it is and out of the build) into
// assets/models/bird.bin: its wing beat as a few frames of vertex positions, so a flock is one instanced draw.
// Output: wings along z, beak along +x, wingspan 1. Layout: Uint16 [vertices, frames, body vertices, 0], then
// Int16 x, y, z per vertex, frame after frame, over ±2.
//   node scripts/build-birds.mjs [out]
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "models"), FRAMES = 16;
globalThis.self ??= globalThis;
const buf = readFileSync(join(dir, "..", "..", "model-originals", "birds.glb"));
const gltf = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), "");
const skins = []; gltf.scene.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
const [body, beak] = skins;                                     // the first bird: its body and wings, and its beak
const mixer = new THREE.AnimationMixer(gltf.scene), clip = gltf.animations[0];
mixer.clipAction(clip).play();
const frames = [];
for (let f = 0; f < FRAMES; f++) {
  mixer.setTime((f / FRAMES) * clip.duration * 0.9999);
  gltf.scene.updateMatrixWorld(true);
  const out = [];
  for (const m of [body, beak]) {
    m.skeleton.update();
    const n = m.geometry.index.count;
    for (let i = 0; i < n; i++) out.push(m.getVertexPosition(m.geometry.index.getX(i), new THREE.Vector3()).applyMatrix4(m.matrixWorld));
  }
  frames.push(out);
}
const nb = body.geometry.index.count, n = frames[0].length, mean = (l) => l.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(l.length);
const all = frames.flat(), c = mean(all), fwd = mean(frames.flatMap((f) => f.slice(nb))).sub(c).setY(0).normalize(), side = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
let span = 0; for (const v of all) span = Math.max(span, Math.abs(v.clone().sub(c).dot(side)) * 2);
const head = new Uint16Array([n, FRAMES, nb, 0]), data = new Int16Array(n * 3 * FRAMES), lo = [9, 9, 9], hi = [-9, -9, -9];
frames.forEach((f, k) => f.forEach((v, i) => {
  const d = v.clone().sub(c).divideScalar(span);
  [d.dot(fwd), d.y, d.dot(side)].forEach((x, a) => { data[(k * n + i) * 3 + a] = Math.round((x / 2) * 32767); lo[a] = Math.min(lo[a], x); hi[a] = Math.max(hi[a], x); });
}));
writeFileSync(process.argv[2] ?? join(dir, "bird.bin"), Buffer.concat([Buffer.from(head.buffer), Buffer.from(data.buffer)]));
console.log({ n, nb, FRAMES, span, fwd: fwd.toArray(), lo, hi, wingY: frames.map((f) => (Math.max(...f.map((v) => v.y)) - c.y) / span).map((x) => +x.toFixed(2)).join() });
