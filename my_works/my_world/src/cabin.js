// The cabin by the lake: a small timber house with a shingled roof, a covered porch, lit windows, a lantern and a pot of flowers,
// on a footing of field stones. Everything is built from single boards, so the grain runs along each of them.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { applySurface, wearEdges } from "./surface.js";
import { rng } from "./forest.js";

/** Where it stands (its middle), which way the porch looks, and its size. */
export const CABIN = { x: 39.8, z: -284, yaw: 1.12, size: 1.3 };
const W = 4.4, D = 4.8, H = 2.5, RISE = 1.75, FLOOR = 0.5, PORCH = 1.75;      // width, depth, walls, gable, floor above the ground, porch
const FX = Math.sin(CABIN.yaw), FZ = Math.cos(CABIN.yaw);
/** Metres from the cabin: to its front, and to its right. */
export const byCabin = (front, right) => [CABIN.x + FX * front + FZ * right, CABIN.z + FZ * front - FX * right];
/** < 0 where the cabin and its porch stand. */
export const cabinGap = (x, z) => {
  const dx = (x - CABIN.x) / CABIN.size, dz = (z - CABIN.z) / CABIN.size, a = dx * FX + dz * FZ, b = dx * FZ - dz * FX;
  return Math.max(Math.abs(b) - W / 2 - 0.4, -a - D / 2 - 0.4, a - D / 2 - PORCH - 1.1);
};

export function createCabin({ y, detailTex, snowy }) {
  const root = new THREE.Group(), r = rng(2718), R = (a) => (r() - 0.5) * 2 * a;
  root.name = "cabin";
  root.position.set(CABIN.x, y, CABIN.z); root.rotation.y = CABIN.yaw; root.scale.setScalar(CABIN.size);

  const wood = (color, roughness = 0.78) => snowy(applySurface(new THREE.MeshStandardMaterial({ color, roughness, vertexColors: true }), "wood", detailTex));
  const M = { wall: wood(0x7c5b38), trim: wood(0x62482e, 0.82), deck: wood(0x9f784d), roof: wood(0x86776a, 0.94), door: wood(0x6b4a29, 0.7) };

  // ---- boards: size along their own length, height, depth; every one a little lighter or darker
  const sets = new Map(), box = (l, h, d, tone = 0.12) => {
    const g = new THREE.BoxGeometry(l, h, d), v = 1 + R(tone), warm = 1 + R(0.03), n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.set([v * warm, v, v / warm], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    return g;
  };
  const put = (mat, axis, g) => { const k = mat + axis; if (!sets.has(k)) sets.set(k, { mat, axis, list: [] }); sets.get(k).list.push(g); };
  // modelled lying along x (the grain), each set is then turned as a whole; x, y, z: the board's middle in the house
  const X = (m, x, y, z, l, h, d, t) => put(m, "x", box(l, h, d, t).translate(x, y, z));
  const Z = (m, x, y, z, l, h, d, t) => put(m, "z", box(l, h, d, t).translate(z, y, -x));
  const UP = (m, x, y, z, l, w, d, t) => put(m, "y", box(l, w, d, t).translate(y, -x, z));

  // ---- walls: weatherboards, a hair of shadow between them
  const y0 = FLOOR, step = 0.2, slope = RISE / (W / 2);
  const holes = { front: [[0, 0.98, 0, 2.05], [-1.42, 0.86, 0.85, 1.9], [1.42, 0.86, 0.85, 1.9]], left: [[0, 1.1, 0.85, 1.95]], right: [[0, 1.1, 0.85, 1.95]], back: [[0, 1.1, 0.85, 1.95]] };   // middle, width, from, to
  const rows = (list, half, y, put1) => {                                   // one course, broken by the openings it meets
    let at = [[-half, half]];
    for (const [m, w, a, b] of list) if (y + step * 0.5 > a && y - step * 0.5 < b) at = at.flatMap(([p, q]) => [[p, Math.min(q, m - w / 2)], [Math.max(p, m + w / 2), q]].filter(([s, e]) => e - s > 0.03));
    for (const [p, q] of at) put1((p + q) / 2, q - p);
  };
  for (let y = step / 2; y < H; y += step) {
    rows(holes.front, W / 2, y, (m, l) => X("wall", m, y0 + y, D / 2, l, step - 0.012, 0.09));
    rows(holes.back, W / 2, y, (m, l) => X("wall", m, y0 + y, -D / 2, l, step - 0.012, 0.09));
    rows(holes.left, D / 2, y, (m, l) => Z("wall", -W / 2, y0 + y, m, l, step - 0.012, 0.09));
    rows(holes.right, D / 2, y, (m, l) => Z("wall", W / 2, y0 + y, m, l, step - 0.012, 0.09));
  }
  for (let y = H + step / 2; y < H + RISE - 0.1; y += step) for (const s of [-1, 1]) {
    const half = (H + RISE - y - 0.06) / slope;
    if (half > 0.1) rows(s > 0 ? [[0, 0.5, H + 0.45, H + 0.95]] : [], half, y, (m, l) => X("wall", m, y0 + y, s * D / 2, l, step - 0.012, 0.09));
  }
  for (const s of [-1, 1]) {                                                  // the gable behind the boards, up to the roof
    const g = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-W / 2, 0), new THREE.Vector2(W / 2, 0), new THREE.Vector2(0, RISE)]));
    if (s < 0) g.rotateY(Math.PI);
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.82), 3));
    put("wall", "x", g.translate(0, y0 + H, s * (D / 2 - 0.02)));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) UP("trim", sx * W / 2, y0 + H / 2, sz * D / 2, H, 0.17, 0.17);
  // what shows between the boards and behind the windows
  const inside = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, H, D - 0.12).translate(0, y0 + H / 2, 0), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1 }));
  root.add(inside);

  // ---- windows and door
  const glow = new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 0.25, emissive: 0xffffff, emissiveIntensity: 1, emissiveMap: windowGlow() });
  const panes = [];
  const windowAt = (side, m, w, a, b) => {
    const mid = y0 + (a + b) / 2, h = b - a, front = side === "front" || side === "back", s = side === "front" || side === "right" ? 1 : -1, at = (front ? D : W) / 2 * s;
    const bar = (u, v, l, hh, d, out) => (front ? X("trim", m + u, mid + v, at + s * out, l, hh, d) : Z("trim", at + s * out, mid + v, m + u, l, hh, d));
    const post = (u, l, wd, d, out) => (front ? UP("trim", m + u, mid, at + s * out, l, wd, d) : UP("trim", at + s * out, mid, m + u, l, d, wd));
    const g = new THREE.PlaneGeometry(w, h);
    if (front) g.rotateY(s > 0 ? 0 : Math.PI).translate(m, mid, at + s * 0.01); else g.rotateY(s * Math.PI / 2).translate(at + s * 0.01, mid, m);
    panes.push(g);
    bar(0, h / 2 + 0.05, w + 0.24, 0.1, 0.12, 0.05); bar(0, -h / 2 - 0.05, w + 0.3, 0.09, 0.2, 0.08);
    post(-w / 2 - 0.05, h, 0.1, 0.12, 0.05); post(w / 2 + 0.05, h, 0.1, 0.12, 0.05);
    bar(0, 0, w, 0.045, 0.05, 0.03); post(0, h, 0.045, 0.05, 0.03);
  };
  for (const [side, list] of Object.entries(holes)) list.forEach(([m, w, a, b], i) => { if (side !== "front" || i) windowAt(side, m, w, a, b); });
  windowAt("front", 0, 0.5, H + 0.45, H + 0.95);
  const lit = new THREE.Mesh(mergeGeometries(panes), glow);
  root.add(lit);
  for (let i = 0; i < 6; i++) UP("door", -0.4 + i * 0.16, y0 + 1.0, D / 2 + 0.01, 2.0, 0.152, 0.06);
  for (const y of [0.3, 1.0, 1.72]) X("door", 0, y0 + y, D / 2 + 0.05, 0.92, 0.12, 0.03);
  for (const s of [-1, 1]) UP("trim", s * 0.54, y0 + 1.04, D / 2 + 0.05, 2.1, 0.12, 0.13);
  X("trim", 0, y0 + 2.12, D / 2 + 0.05, 1.24, 0.13, 0.14);

  // ---- porch: deck, posts, rail, steps
  const pz = D / 2 + PORCH, half = W / 2;
  for (let x = -half + 0.07; x < half; x += 0.147) Z("deck", x, FLOOR - 0.03, D / 2 + PORCH / 2 + 0.04, PORCH + 0.08, 0.06, 0.137, 0.16);
  X("trim", 0, FLOOR - 0.15, pz, W, 0.18, 0.08);
  for (const s of [-1, 1]) Z("trim", s * half, FLOOR - 0.15, D / 2 + PORCH / 2, PORCH, 0.18, 0.08);
  const eave = 2.14;                                                          // porch posts
  for (const x of [-half + 0.08, half - 0.08]) UP("trim", x, FLOOR + eave / 2, pz - 0.08, eave, 0.15, 0.15);
  X("trim", 0, FLOOR + eave + 0.06, pz - 0.08, W + 0.24, 0.16, 0.13);
  for (const s of [-1, 1]) Z("trim", s * (half - 0.08), FLOOR + eave + 0.06, D / 2 + PORCH / 2, PORCH, 0.14, 0.11);
  const gate = 0.72;                                                          // half the way in
  for (const s of [-1, 1]) {
    UP("trim", s * gate, FLOOR + 0.46, pz - 0.08, 0.92, 0.11, 0.11);
    const l = half - gate - 0.1, m = s * (gate + l / 2 + 0.02);
    for (const [y, h] of [[0.86, 0.07], [0.16, 0.06]]) { X("trim", m, FLOOR + y, pz - 0.08, l, h, 0.09); Z("trim", s * (half - 0.08), FLOOR + y, D / 2 + PORCH / 2, PORCH - 0.1, h, 0.09); }
    for (let i = 1; i < 10; i++) UP("trim", s * (gate + (l * i) / 10), FLOOR + 0.51, pz - 0.08, 0.66, 0.045, 0.045);
    for (let i = 1; i < 11; i++) UP("trim", s * (half - 0.08), FLOOR + 0.51, D / 2 + (PORCH * i) / 11, 0.66, 0.045, 0.045);
  }
  for (let i = 0; i < 3; i++) {
    const top = FLOOR - 0.16 * (i + 1) + 0.02, z = pz + 0.16 + i * 0.29;
    for (const d of [-0.075, 0.075]) X("deck", 0, top, z + d, 1.36, 0.05, 0.142, 0.16);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) UP("trim", s * 0.6, (FLOOR - 0.16 * (i + 1)) / 2 - 0.1, pz + 0.16 + i * 0.29, FLOOR - 0.16 * (i + 1) + 0.2, 0.07, 0.24);

  // ---- roofs: courses of shingles, each course lying on the one below
  const shingles = (from, down, along, length, width) => {                    // from: middle of the top edge; down, along: unit vectors
    const list = [], course = 0.27, n = Math.ceil(length / course);
    for (let i = 0; i < n; i++) for (let z = -width / 2 - (i % 2 ? 0.12 : 0); z < width / 2;) {
      const w = 0.17 + r() * 0.13, a = Math.max(z, -width / 2), b = Math.min(z + w, width / 2);
      if (b - a > 0.04) list.push(box(course + 0.13 + R(0.015), 0.03, b - a - 0.01, 0.24).rotateZ(-0.075).translate((i + 0.5) * course, 0.045 + R(0.004), (a + b) / 2));
      z += w;
    }
    list.push(box(length, 0.05, width - 0.06).translate(length / 2, -0.01, 0));
    const mesh = new THREE.Mesh(mergeGeometries(list), M.roof), nrm = along.clone().cross(down).normalize();
    mesh.matrixAutoUpdate = false;
    mesh.matrix.makeBasis(down, nrm, along).setPosition(from);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), over = 0.42, top = y0 + H + RISE + 0.08, L = Math.hypot(W / 2, RISE), run = L + over;
  for (const s of [-1, 1]) {
    // the normal has to point up on both sides: turn the ridge direction with the side
    shingles(V(0, top, 0), V((s * W) / 2, -RISE, 0).normalize(), V(0, 0, s), run, D + 0.7);
    for (const e of [-1, 1]) {                                                // barge boards along the gables
      const g = box(run, 0.17, 0.06).rotateZ(-s * Math.atan2(RISE, W / 2)), c = V((s * W) / 2, -RISE, 0).normalize().multiplyScalar(run / 2);
      put("trim", "x", g.translate(c.x, top + c.y - 0.05, e * (D / 2 + 0.33)));
    }
  }
  Z("trim", 0, top + 0.07, 0, D + 0.74, 0.09, 0.2);
  const pd = V(0, -0.52, PORCH + 0.28), lean = pd.length() + 0.1;
  shingles(V(0, FLOOR + eave + 0.72, D / 2 + 0.02), pd.normalize(), V(-1, 0, 0), lean, W + 0.5);

  for (const { mat, axis, list } of sets.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(list), M[mat]);
    if (axis === "z") mesh.rotation.y = -Math.PI / 2; else if (axis === "y") mesh.rotation.z = Math.PI / 2;
    mesh.geometry = wearEdges(mesh.geometry);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }

  // ---- footing of field stones, and flat ones to walk on
  const stone = snowy(applySurface(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), "concrete", detailTex)), spots = [];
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
    stones.setColorAt(i, col.setHSL(0.09, 0.08 + r() * 0.06, 0.13 + r() * 0.1));
  });
  stones.castShadow = stones.receiveShadow = true;
  root.add(stones);

  // ---- lantern beside the door, a pot of flowers on the porch
  const iron = new THREE.MeshStandardMaterial({ color: 0x1d1a18, roughness: 0.55, metalness: 0.6 }), lamp = new THREE.MeshStandardMaterial({ color: 0x3a2a18, emissive: 0xffa448, emissiveIntensity: 1.5 });
  const lx = 0.78, ly = y0 + 1.82, lz = D / 2 + 0.22, bits = [[0.03, 0.03, 0.2, 0, 0.17, -0.1], [0.16, 0.03, 0.16, 0, 0.12, 0], [0.13, 0.025, 0.13, 0, -0.13, 0]];
  for (const a of [-1, 1]) for (const b of [-1, 1]) bits.push([0.014, 0.25, 0.014, a * 0.055, 0, b * 0.055]);
  root.add(new THREE.Mesh(mergeGeometries(bits.map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(lx + x, ly + y, lz + z))), iron));
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.17, 10).translate(lx, ly, lz), lamp));
  const px = 1.55, pzz = pz - 0.5, pot = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.13, 0], [0.18, 0.27], [0.21, 0.27], [0.21, 0.33], [0.17, 0.33], [0.16, 0.28], [0, 0.28]].map(([a, b]) => new THREE.Vector2(a, b)), 18).translate(px, FLOOR, pzz), new THREE.MeshStandardMaterial({ color: 0x8a4a2c, roughness: 0.9 }));
  const leaf = [], bloom = [], ball = (s, x, y, z) => new THREE.IcosahedronGeometry(s, 0).scale(1, 0.75, 1).rotateY(r() * 6).translate(px + x, FLOOR + 0.4 + y, pzz + z);
  for (let i = 0; i < 34; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.23, y = 0.2 * (1 - (d / 0.23) ** 2) * (0.5 + r() * 0.6); leaf.push(ball(0.05 + r() * 0.025, Math.cos(a) * d, y, Math.sin(a) * d)); if (i % 2) bloom.push(ball(0.032 + r() * 0.014, Math.cos(a) * d * 1.08, y + 0.05, Math.sin(a) * d * 1.08)); }
  const flowers = new THREE.Mesh(mergeGeometries(bloom), new THREE.MeshStandardMaterial({ color: 0xc02a22, roughness: 0.8 }));
  const green = new THREE.Mesh(mergeGeometries(leaf), new THREE.MeshStandardMaterial({ color: 0x35521f, roughness: 0.9 }));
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
