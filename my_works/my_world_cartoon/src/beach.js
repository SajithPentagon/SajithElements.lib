// The beach on the lake: palm trees with orange coconuts and an open hut with a straw roof.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Batch, ball, foliageMaterial, leafGeo, rng, trunkGeo } from "./forest.js";
import { P, plastic } from "./toon.js";

const HUT = { x: 95.6, z: -297.4, yaw: -0.45, size: 1.45 };
const PALMS = [[100.4, -300.2, 10.4, 0.4], [99.6, -292.4, 9.2, 5.6], [94.6, -284.6, 8.2, 1.2], [46.2, -296.8, 9.6, 5.2], [43.4, -293.6, 7.4, 4.1]];      // x, z, height, turn
/** Open sand: nothing grows by itself where these stand. */
export const onBeach = (x, z) => Math.hypot(x - HUT.x, z - HUT.z) < 5.8 || PALMS.some(([a, b]) => Math.hypot(x - a, z - b) < 2.6);

/** Palm of unit height: a bent ringed stem, two rows of toothed leaves, three coconuts. */
function palm(seed) {
  const r = rng(seed), bend = 0.2 + r() * 0.08, curve = (t) => [bend * t * t, 0], L = [], top = 0.8, x = bend * 0.99;
  for (let i = 0; i < 7; i++) L.push(leafGeo(i * 0.898 + r() * 0.2, 0.40 + r() * 0.05, 0.088, 0.20, 0.36, r, 10, x, top, 0, 0.36));
  for (let i = 0; i < 5; i++) L.push(leafGeo(i * 1.257 + 0.4 + r() * 0.2, 0.33 + r() * 0.04, 0.08, 0.36, 0.38, r, 10, x, top + 0.01, 0, 0.36));
  const nuts = [0.3, 2.3, 4.3].map((a) => ball(x + Math.cos(a) * 0.05, top - 0.05, Math.sin(a) * 0.05, 0.047, 0.049, 0.047, 2, r, 0.75, 0));
  return { leaves: mergeGeometries(L), stem: trunkGeo(top + 0.01, 0.046, 0.03, { rings: 9, sides: 12, curve, deep: 0.09 }), nuts: mergeGeometries(nuts) };
}

export function createBeach({ y: Y, height, snowy }) {
  const root = new THREE.Group(), r = rng(808), kinds = [palm(3), palm(8)];
  root.name = "beach";
  const leaf = foliageMaterial({ sway: 0.02, kind: "flower", fuzz: 0, side: THREE.DoubleSide }), bark = plastic(0x9d8c78, 0.7, { vertexColors: true }), nut = plastic(P.woodDark, 0.36);
  const sets = kinds.map((k) => ({ leaves: new Batch(k.leaves, leaf, { shadow: true }), stem: new Batch(k.stem, bark, { shadow: true }), nuts: new Batch(k.nuts, nut, { shadow: true }) }));
  PALMS.forEach(([x, z, h, turn], i) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, Y + height(x, z) - 0.15, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(h, h, h)), s = sets[i % 2];
    s.leaves.add(m, new THREE.Color().setHSL(0.275 + r() * 0.03, 0.20, 0.38 + r() * 0.05)); s.stem.add(m, null); s.nuts.add(m, null);
  });
  for (const s of sets) for (const b of Object.values(s)) b.build(root);

  // the hut: bamboo posts, two rails, a bench of poles and a steep roof of straw bundles
  const hut = new THREE.Group(), wood = [], straw = [], ridge = [];
  const rod = (list, a, b, rad, sides = 9) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), l = d.length(), g = new THREE.CapsuleGeometry(rad, Math.max(0.01, l - rad), 2, sides);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...A.addScaledVector(d, l / 2).toArray());
    list.push(g);
  };
  const W = 1.5, D = 1.15, H = 2.0;
  for (const x of [-W, W]) for (const z of [-D, D]) rod(wood, [x, -0.5, z], [x, H, z], 0.1);
  for (const h of [0.42, H]) { for (const z of [-D, D]) rod(wood, [-W - 0.15, h, z], [W + 0.15, h, z], 0.075); for (const x of [-W, W]) rod(wood, [x, h, -D - 0.12], [x, h, D + 0.12], 0.075); }
  for (let i = 0; i < 9; i++) rod(wood, [-W + 0.1 + i * 0.35, 0.5, -D], [-W + 0.1 + i * 0.35, 0.5, D], 0.06, 7);
  for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 22; i++) {      // from the ridge down, the lower rows underneath
    const x = -W - 0.4 + (i / 21) * (W * 2 + 0.8) + (r() - 0.5) * 0.08, t0 = row * 0.3, t1 = t0 + 0.42 + r() * 0.07, at = (t) => [x + (r() - 0.5) * 0.05, 3.25 - t * 1.5 - row * 0.03, s * (0.02 + t * 1.75)];
    rod(straw, at(t0), at(Math.min(1.1, t1)), 0.105 + r() * 0.02, 6);
  }
  for (const dz of [-0.12, 0.12]) rod(ridge, [-W - 0.55, 3.32, dz], [W + 0.55, 3.32, dz], 0.1);
  for (const x of [-1.2, 0, 1.2]) rod(ridge, [x, 3.42, -0.2], [x, 3.42, 0.2], 0.07);
  for (const [list, m] of [[wood, plastic(0xa8957b, 0.55)], [straw, snowy(plastic(0xcfc09e, 0.8))], [ridge, plastic(0xddd2b8, 0.6)]]) {
    const o = new THREE.Mesh(mergeGeometries(list), m); o.castShadow = o.receiveShadow = true; hut.add(o);
  }
  hut.position.set(HUT.x, Y + height(HUT.x, HUT.z) + 0.05, HUT.z); hut.rotation.y = HUT.yaw; hut.scale.setScalar(HUT.size);
  root.add(hut);
  return { root, hut };
}
