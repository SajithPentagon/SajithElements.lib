// The cabin by the lake: a small timber house with a shingled roof, a covered porch, lit windows, a lantern and a pot of flowers,
// on a footing of field stones. The house is modelled in Blender (blender/cabin.py -> assets/models/cabin.glb); stones, lantern and flowers are made here.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applySurface } from "./surface.js";
import { plastic } from "./toon.js";
import { rng } from "./forest.js";

/** Where it stands (its middle), which way the porch looks, and its size. */
export const CABIN = { x: 39.8, z: -284, yaw: 1.12, size: 1.3 };
const W = 4.4, D = 4.8, H = 2.5, FLOOR = 0.5, PORCH = 1.75;      // width, depth, walls, floor above the ground, porch: as in blender/cabin.py
const FX = Math.sin(CABIN.yaw), FZ = Math.cos(CABIN.yaw);
/** Metres from the cabin: to its front, and to its right. */
export const byCabin = (front, right) => [CABIN.x + FX * front + FZ * right, CABIN.z + FZ * front - FX * right];
/** < 0 where the cabin and its porch stand. */
export const cabinGap = (x, z) => {
  const dx = (x - CABIN.x) / CABIN.size, dz = (z - CABIN.z) / CABIN.size, a = dx * FX + dz * FZ, b = dx * FZ - dz * FX;
  return Math.max(Math.abs(b) - W / 2 - 0.4, -a - D / 2 - 0.4, a - D / 2 - PORCH - 1.1);
};

/** The house by material (wall, trim, deck, roof, door, iron, pane), filled by assets.js before the lake is built. */
const house = {};
export function readCabin(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = new THREE.BufferGeometry(), src = o.geometry.attributes;
    for (const [name, n] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) {
      const a = src[name], out = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = a.getComponent(i, k);
      g.setAttribute(name, new THREE.BufferAttribute(out, n));
    }
    g.setIndex(o.geometry.index);
    house[o.name] = g.applyMatrix4(o.matrixWorld);
  });
}

export function createCabin({ y, detailTex, snowy }) {
  const root = new THREE.Group(), r = rng(2718), R = (a) => (r() - 0.5) * 2 * a;
  root.name = "cabin";
  root.position.set(CABIN.x, y, CABIN.z); root.rotation.y = CABIN.yaw; root.scale.setScalar(CABIN.size);

  // ---- the house itself comes from Blender: one mesh per material, grain along every board
  const wood = (color, more) => snowy(plastic(color, 0.7, { vertexColors: true, map: grain(), ...more }));
  const M = {
    wall: wood(0x9c7650), trim: wood(0xf0e9dc, { map: null, roughness: 0.6 }), deck: wood(0xa3845f), door: wood(0x2f6068),
    roof: wood(0x50555a, { map: slate(), roughness: 0.8 }), iron: new THREE.MeshStandardMaterial({ color: 0x26221f, roughness: 0.5, metalness: 0.6 }),
    pane: new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.2, emissive: 0xffffff, emissiveIntensity: 1, emissiveMap: windowGlow() }),
  };
  for (const name of ["wall", "trim", "deck", "door", "roof"]) M[name].color.multiplyScalar(M[name].map ? 1.75 : 1.25);      // the shade in the model is stored divided by 1.25, and grain and flecks darken it
  const glow = M.pane, half = W / 2, pz = D / 2 + PORCH, y0 = FLOOR, V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const [name, geo] of Object.entries(house)) {
    const mesh = new THREE.Mesh(geo, M[name]);
    mesh.castShadow = name !== "pane"; mesh.receiveShadow = true;
    root.add(mesh);
  }
  // what shows behind the boards
  root.add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, H, D - 0.12).translate(0, y0 + H / 2, 0), plastic(0x6b4a2c, 0.9)));

  // ---- footing of field stones, and flat ones to walk on
  const stone = snowy(applySurface(plastic(0xffffff, 0.8), "concrete", detailTex)), spots = [];
  const line = (x0, z0, x1, z1) => {
    const l = Math.hypot(x1 - x0, z1 - z0);
    for (let row = 0; row < 3; row++) for (let a = (row % 2) * 0.14; a < l; a += 0.3 + r() * 0.08) spots.push([x0 + ((x1 - x0) * a) / l + R(0.02), -0.12 + row * 0.22 + R(0.02), z0 + ((z1 - z0) * a) / l + R(0.02), 0.19 + r() * 0.04, 0.135, 0.16]);
  };
  line(-W / 2, -D / 2, W / 2, -D / 2); line(-W / 2, -D / 2, -W / 2, D / 2); line(W / 2, -D / 2, W / 2, D / 2); line(-W / 2, D / 2, W / 2, D / 2);
  for (const x of [-half + 0.08, half - 0.08]) spots.push([x, 0.1, pz - 0.08, 0.2, 0.26, 0.2]);
  [[0.1, 1.35], [-0.2, 2.05], [0.25, 2.75], [0.0, 3.4]].forEach(([x, z]) => spots.push([x, 0.0, pz + z, 0.34 + r() * 0.06, 0.07, 0.25 + r() * 0.05]));
  const sg = new THREE.IcosahedronGeometry(1, 2), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i), k = 1 + 0.1 * Math.sin(x * 3.1 + z * 2.3) * Math.cos(y * 2.7 + x); sp.setXYZ(i, x * k, y * k, z * k); }
  sg.computeVertexNormals();
  const stones = new THREE.InstancedMesh(sg, stone, spots.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  spots.forEach(([x, y, z, a, b, c], i) => {
    const flat = b < 0.1;
    stones.setMatrixAt(i, m4.compose(V(x, y, z), q.setFromEuler(e.set(flat ? 0 : R(0.2), flat ? r() * 6 : (Math.abs(Math.abs(x) - W / 2) < 0.06 ? Math.PI / 2 : 0) + R(0.2), flat ? 0 : R(0.2))), V(a, b, c)));
    stones.setColorAt(i, col.setHSL(0.03, 0.06 + r() * 0.05, 0.36 + r() * 0.16));
  });
  stones.castShadow = stones.receiveShadow = true;
  root.add(stones);

  // ---- lantern beside the door, a pot of flowers on the porch
  const iron = new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.55, metalness: 0.6 }), lamp = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffa448, emissiveIntensity: 1.5 });
  const lx = 0.78, ly = y0 + 1.82, lz = D / 2 + 0.22, bits = [[0.03, 0.03, 0.2, 0, 0.17, -0.1], [0.16, 0.03, 0.16, 0, 0.12, 0], [0.13, 0.025, 0.13, 0, -0.13, 0]];
  for (const a of [-1, 1]) for (const b of [-1, 1]) bits.push([0.014, 0.25, 0.014, a * 0.055, 0, b * 0.055]);
  root.add(new THREE.Mesh(mergeGeometries(bits.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(lx + x, ly + y, lz + z))), iron));
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.17, 10).translate(lx, ly, lz), lamp));
  const px = 1.55, pzz = pz - 0.5, pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.18, 0.27], [0.21, 0.27], [0.21, 0.33], [0.17, 0.33], [0.16, 0.28], [0, 0.28]].map(([a, b]) => new THREE.Vector2(a, b)), 18).translate(px, FLOOR, pzz), plastic(0xff8a2b, 0.5));
  const leaf = [], bloom = [], ball = (s, x, y, z) => new THREE.IcosahedronGeometry(s, 0).scale(1, 0.75, 1).rotateY(r() * 6).translate(px + x, FLOOR + 0.4 + y, pzz + z);
  for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.23, y = 0.2 * (1 - (d / 0.23) ** 2) * (0.5 + r() * 0.6); leaf.push(ball(0.05 + r() * 0.025, Math.cos(a) * d, y, Math.sin(a) * d)); if (i % 2) bloom.push(ball(0.032 + r() * 0.014, Math.cos(a) * d * 1.08, y + 0.05, Math.sin(a) * d * 1.08)); }
  const flowers = new THREE.Mesh(mergeGeometries(bloom), plastic(0xd0525f, 0.6));
  const green = new THREE.Mesh(mergeGeometries(leaf), plastic(0x5d8a45, 0.7));
  for (const o of [pot, green, flowers]) { o.castShadow = o.receiveShadow = true; root.add(o); }

  return {
    root,
    /** Somebody is home: a warm light by day, brighter when it gets dark. winter: 0 … 1, no flowers then. */
    update(night, winter) {
      glow.emissiveIntensity = 0.95 + 1.3 * night; lamp.emissiveIntensity = 1.6 + 3.2 * night;
      flowers.visible = green.visible = winter < 0.5;
    },
  };
}

/** A lamplit room behind the panes: bright in the middle, curtains to the sides. */
function windowGlow() {
  const N = 64, c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = N;
  const f = g.createRadialGradient(N * 0.5, N * 0.42, 4, N * 0.5, N * 0.5, N * 0.75);
  f.addColorStop(0, "#ffd98a"); f.addColorStop(0.5, "#f2a53f"); f.addColorStop(1, "#8a4712");
  g.fillStyle = f; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 5; i++) for (const s of [0, 1]) { g.fillStyle = `rgba(110,48,12,${0.16 + 0.1 * (i % 2)})`; const w = 11 - i * 1.6; g.fillRect(s ? N - w : 0, 0, w, N); }
  g.fillStyle = "rgba(90,40,10,0.35)"; g.fillRect(0, 0, N, 6); g.fillRect(0, N - 9, N, 9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Greyscale picture that repeats, for models whose uv is metres / 8. w, h: the metres it covers. */
function overlay(N, w, h, draw) {
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = N;
  g.fillStyle = "#f4f4f4"; g.fillRect(0, 0, N, N);
  draw(g, N, rng(99));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(8 / w, 8 / h); t.anisotropy = 8;
  return t;
}
/** Wood: long soft lines that wander a little, and a knot here and there. */
let grainMap = null;
const grain = () => (grainMap ||= overlay(512, 1.6, 0.4, (g, N, r) => {
  for (let i = 0; i < 130; i++) {
    const y = r() * N, a = 1 + r() * 4, p = r() * 6.28, k = 1 + ((r() * 2) | 0);
    g.strokeStyle = r() < 0.7 ? `rgba(70,45,25,${0.05 + r() * 0.16})` : `rgba(255,255,255,${0.1 + r() * 0.2})`; g.lineWidth = 0.8 + r() * 3.2;
    for (const o of [-N, 0, N]) { g.beginPath(); for (let x = 0; x <= N; x += 16) g.lineTo(x, y + o + a * Math.sin((x / N) * 6.2832 * k + p)); g.stroke(); }
  }
  for (let i = 0; i < 4; i++) { const x = 40 + r() * (N - 80), y = 40 + r() * (N - 80); for (let k = 3; k > 0; k--) { g.fillStyle = `rgba(60,36,18,${0.13})`; g.beginPath(); g.ellipse(x, y, 5 * k, 6.5 * k, 0, 0, 6.3); g.fill(); } }
}));
/** Slate: fine lighter and darker flecks along the tile. */
const slate = () => overlay(256, 0.8, 0.8, (g, N, r) => {
  for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.6 ? `rgba(20,24,30,${r() * 0.2})` : `rgba(255,255,255,${r() * 0.3})`; const w = 2 + r() * 7, h = 4 + r() * 22, x = r() * N, y = r() * N; for (const a of [0, N]) for (const b of [0, N]) { g.beginPath(); g.ellipse(x - a, y - b, w, h, 0, 0, 6.3); g.fill(); } }
});
