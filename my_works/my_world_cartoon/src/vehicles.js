// The airport's ground vehicles, modelled in code: a baggage tractor, a covered baggage cart with its luggage, an
// aviation fuel truck, an apron bus and four toy cars. Metres; forward is +x, the ground is y = 0, the origin is the middle.
// Each comes as one mesh per material, so pools and static instances of it stay cheap.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { P, plastic } from "./toon.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const HALF = Math.PI / 2;

/** Collects parts by material; build() merges them. */
export class Kit {
  constructor() { this.bins = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    g.translate(x, y, z);
    if (!this.bins.has(mat)) this.bins.set(mat, []);
    this.bins.get(mat).push(g);
    return this;
  }
  box(mat, x, y, z, w, h, d, r = 0.03) {
    r = Math.min(r, w / 2.05, h / 2.05, d / 2.05);
    return this.add(mat, r > 0.012 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d), x, y, z);
  }
  /** A side profile [[x, y]…] of the given width, its edges rounded. */
  profile(mat, pts, width, bevel = 0.05, z = 0) {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 6 });
    return this.add(mat, g, 0, 0, z - width / 2 + bevel);
  }
  rod(mat, a, b, r = 0.025) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    return this.add(mat, g, ...A.addScaledVector(d, 0.5).toArray());
  }
  disc(mat, x, y, z, r, h, axis = "z", seg = 20) {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    if (axis === "z") g.rotateX(HALF); else if (axis === "x") g.rotateZ(HALF);
    return this.add(mat, g, x, y, z);
  }
  /** Tyre with rounded shoulders, a dished rim and a hub. z: the wheel's outer face; side: which way that is. */
  wheel(M, x, z, r, w) {
    const side = Math.sign(z) || 1, c = z - side * w / 2;
    const sh = [[r * 0.58, -w / 2], [r * 0.9, -w / 2], [r * 0.98, -w * 0.36], [r, -w * 0.2], [r, w * 0.2], [r * 0.98, w * 0.36], [r * 0.9, w / 2], [r * 0.58, w / 2]];
    this.add(M.tyre, new THREE.LatheGeometry(sh.map(([a, b]) => new THREE.Vector2(a, b)), 24).rotateX(HALF), x, r, c);
    this.disc(M.rim, x, r, c, r * 0.6, w * 0.72);
    this.disc(M.dark, x, r, c + side * w * 0.33, r * 0.4, w * 0.12);
    this.disc(M.rim, x, r, c + side * w * 0.4, r * 0.17, w * 0.16, "z", 12);
    return this;
  }
  build(name) {
    const root = new THREE.Group();
    root.name = name;
    for (const [mat, list] of this.bins) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = !mat.transparent; m.receiveShadow = true;
      root.add(m);
    }
    return root;
  }
}

function materials() {
  const c = (color, rough = 0.4, more) => plastic(color, rough, more);
  return {
    white: c(P.white), yellow: c(P.amber), blue: c(P.blue), grey: c(P.slate), dark: c(P.dark, 0.5), black: c(P.tyre, 0.6), tyre: c(P.tyre, 0.7), rim: c(P.white), steel: c(P.silver),
    glass: c(0x3f86d8, 0.12, { envMapIntensity: 1.2 }), seat: c(P.navy, 0.6), canvas: c(P.orange, 0.55, { side: THREE.DoubleSide }), red: c(P.red),
    lamp: c(0xffffff, 0.3, { emissive: 0xfff2d8, emissiveIntensity: 0.6 }), tail: c(P.red, 0.3, { emissive: 0xff2a1c, emissiveIntensity: 0.4 }), amber: c(P.amber, 0.3, { emissive: 0xff8a00, emissiveIntensity: 0.6 }),
    bagA: c(P.blue), bagB: c(P.coral), bagC: c(P.yellow), bagD: c(P.teal),
    paint: Object.assign(c(0xffffff, 0.3), { name: "car_paint" }),
  };
}

/** Toy cars: a round body, a bubble of glass under a painted roof, fat wheels. The paint takes each car's own colour. */
function car(M, name, { L, body = 0.62, cab, cabX = -0.1, cabH = 0.78, bed = false }) {
  const k = new Kit(), W = 1.86, y0 = 0.34, top = y0 + body;
  k.box(M.paint, 0, y0 + body / 2, 0, L, body, W, 0.27);
  k.box(M.dark, 0, y0 + 0.08, 0, L * 0.98, 0.2, W * 0.96, 0.09);
  k.box(M.glass, cabX, top + cabH / 2 - 0.12, 0, cab, cabH, W * 0.86, 0.26);
  k.box(M.paint, cabX, top + cabH - 0.13, 0, cab * 0.8, 0.2, W * 0.8, 0.095);
  for (const s of [-1, 1]) k.box(M.paint, cabX, top + cabH / 2 - 0.1, s * W * 0.405, 0.16, cabH * 0.86, 0.12, 0.05);                 // door posts
  if (bed) { k.box(M.dark, -L * 0.3, top + 0.0, 0, L * 0.34, 0.1, W * 0.74, 0.04); for (const s of [-1, 1]) k.box(M.paint, -L * 0.3, top + 0.08, s * W * 0.43, L * 0.38, 0.26, 0.2, 0.09); k.box(M.paint, -L * 0.47, top + 0.08, 0, 0.2, 0.26, W * 0.9, 0.09); }
  for (const x of [L * 0.31, -L * 0.31]) for (const s of [-1, 1]) {
    k.add(M.tyre, new THREE.TorusGeometry(0.27, 0.15, 10, 20).scale(1, 1, 1.05), x, 0.42, s * (W / 2 - 0.1)); k.disc(M.rim, x, 0.42, s * (W / 2 - 0.06), 0.2, 0.16, "z", 16); k.disc(M.yellow, x, 0.42, s * (W / 2 + 0.01), 0.08, 0.06, "z", 12);
  }
  for (const s of [-1, 1]) {
    k.disc(M.lamp, L / 2 - 0.03, y0 + body * 0.58, s * 0.6, 0.15, 0.1, "x", 18); k.disc(M.tail, -L / 2 + 0.03, y0 + body * 0.6, s * 0.62, 0.11, 0.1, "x", 14);
    k.box(M.paint, cabX + cab * 0.42, top + 0.16, s * (W / 2 + 0.06), 0.16, 0.18, 0.16, 0.07);
  }
  k.box(M.white, L / 2, y0 + 0.14, 0, 0.16, 0.16, W * 0.82, 0.07); k.box(M.white, -L / 2, y0 + 0.14, 0, 0.16, 0.16, W * 0.82, 0.07);
  return k.build(name);
}

/** Baggage tractor: a low heavy body, bonnet in front, an open cab under a roof on four posts. */
function tractor(M) {
  const k = new Kit();
  k.profile(M.white, [[-1.42, 0.36], [1.42, 0.36], [1.46, 0.5], [1.44, 0.86], [1.3, 0.98], [0.42, 1.06], [0.36, 0.62], [-0.52, 0.62], [-0.58, 0.98], [-1.34, 0.98], [-1.44, 0.86]], 1.26, 0.06);
  k.box(M.dark, 0, 0.4, 0, 2.96, 0.2, 1.34, 0.05);                                       // bumper skirt all round
  k.box(M.yellow, 0, 0.56, 0, 2.92, 0.05, 1.3, 0.012);
  for (const x of [0.92, -0.95]) for (const s of [-1, 1]) {
    k.wheel(M, x, s * 0.7, x > 0 ? 0.29 : 0.34, 0.22);
    const R = x > 0 ? 0.37 : 0.42, arch = new THREE.TorusGeometry(R, 0.045, 6, 14, Math.PI);
    k.add(M.dark, arch, x, x > 0 ? 0.29 : 0.34, s * 0.64);
  }
  // bonnet: grille, louvres, lamps
  k.box(M.black, 1.45, 0.68, 0, 0.05, 0.2, 0.62, 0.012);
  for (let i = 0; i < 4; i++) k.box(M.steel, 1.475, 0.61 + i * 0.047, 0, 0.02, 0.014, 0.6, 0);
  for (const s of [-1, 1]) {
    k.disc(M.steel, 1.43, 0.72, s * 0.46, 0.098, 0.08, "x"); k.disc(M.lamp, 1.46, 0.72, s * 0.46, 0.08, 0.05, "x");
    k.box(M.tail, -1.45, 0.76, s * 0.48, 0.04, 0.11, 0.17, 0.012);
    for (let i = 0; i < 4; i++) k.box(M.black, 0.72 + i * 0.11, 0.84, s * 0.625, 0.055, 0.12, 0.02, 0);
    // cab posts, step, grab rail, mirror
    k.rod(M.dark, [0.42, 1.0, s * 0.56], [0.24, 1.86, s * 0.54], 0.032);
    k.rod(M.dark, [-0.6, 0.95, s * 0.56], [-0.6, 1.86, s * 0.54], 0.032);
    k.box(M.black, -0.08, 0.46, s * 0.69, 0.62, 0.05, 0.14, 0.012);
    k.rod(M.steel, [0.35, 1.38, s * 0.57], [0.5, 1.42, s * 0.74], 0.012); k.box(M.black, 0.5, 1.46, s * 0.77, 0.04, 0.2, 0.13, 0.016);
  }
  const screen = new THREE.BoxGeometry(0.02, 0.74, 1.04); screen.rotateZ(0.205); k.add(M.glass, screen, 0.335, 1.45, 0);
  k.box(M.white, -0.18, 1.9, 0, 1.08, 0.08, 1.26, 0.035);
  k.disc(M.dark, -0.18, 1.96, 0, 0.075, 0.05, "y"); k.disc(M.amber, -0.18, 2.03, 0, 0.06, 0.11, "y", 14);
  // seat, wheel, dash
  k.box(M.seat, -0.3, 0.78, 0, 0.46, 0.16, 0.86, 0.05);
  const back = new RoundedBoxGeometry(0.12, 0.52, 0.86, 2, 0.05); back.rotateZ(0.16); k.add(M.seat, back, -0.54, 1.06, 0);
  k.box(M.dark, 0.36, 1.04, 0, 0.2, 0.14, 1.06, 0.04);
  const sw = new THREE.TorusGeometry(0.17, 0.017, 8, 20); sw.rotateY(HALF); sw.rotateZ(0.55); k.add(M.black, sw, 0.14, 1.16, 0.2);
  k.rod(M.dark, [0.14, 1.16, 0.2], [0.32, 1.02, 0.2], 0.018);
  k.box(M.steel, -1.52, 0.42, 0, 0.18, 0.06, 0.16, 0.012); k.disc(M.steel, -1.57, 0.47, 0, 0.03, 0.18, "y", 10);     // hitch
  return k.build("tug");
}

/** Baggage cart: a railed deck under a canopy, curtains tied back at the corners, loaded with cases. */
function cart(M) {
  const k = new Kit();
  k.box(M.grey, 0, 0.5, 0, 2.6, 0.1, 1.44, 0.03);
  k.box(M.dark, 0, 0.42, 0, 2.3, 0.08, 0.5, 0.012);
  for (const x of [0.85, -0.85]) {
    k.rod(M.dark, [x, 0.22, -0.56], [x, 0.22, 0.56], 0.035);
    for (const s of [-1, 1]) { k.wheel(M, x, s * 0.66, 0.22, 0.15); k.rod(M.dark, [x, 0.22, s * 0.45], [x, 0.46, s * 0.45], 0.03); }
  }
  k.rod(M.yellow, [1.25, 0.4, 0.3], [1.72, 0.36, 0], 0.03); k.rod(M.yellow, [1.25, 0.4, -0.3], [1.72, 0.36, 0], 0.03);
  k.disc(M.steel, 1.76, 0.36, 0, 0.06, 0.03, "y", 12);
  for (const x of [-1.25, 1.25]) {
    for (const s of [-1, 1]) {
      k.rod(M.steel, [x, 0.52, s * 0.67], [x, 1.78, s * 0.67], 0.024);
      const c = new THREE.CylinderGeometry(0.055, 0.1, 1.1, 9, 4); c.scale(1.25, 1, 0.7); k.add(M.canvas, c, x - Math.sign(x) * 0.1, 1.2, s * 0.67);   // the curtain, gathered
      k.box(M.steel, x - Math.sign(x) * 0.1, 1.12, s * 0.67, 0.2, 0.03, 0.14, 0);
    }
    k.box(M.canvas, x, 1.16, 0, 0.02, 1.2, 1.3, 0);
  }
  // a gently vaulted roof
  const roof = new THREE.CylinderGeometry(1.75, 1.75, 2.7, 16, 1, true, -0.44, 0.88); roof.rotateZ(HALF); roof.rotateX(-HALF);
  roof.computeBoundingBox(); roof.translate(0, -roof.boundingBox.max.y, 0); k.add(M.canvas, roof, 0, 1.95, 0);
  for (const s of [-1, 1]) { k.box(M.steel, 0, 1.785, s * 0.7, 2.66, 0.05, 0.04, 0); k.box(M.steel, 0, 0.72, s * 0.7, 2.5, 0.03, 0.02, 0); k.box(M.red, -1.31, 0.5, s * 0.55, 0.02, 0.07, 0.16, 0); }
  // luggage
  const mats = [M.bagA, M.bagB, M.bagC, M.bagD];
  const cases = [[-0.95, -0.35, 0.42, 0.62, 0.55], [-0.95, 0.32, 0.5, 0.5, 0.6], [-0.42, -0.3, 0.5, 0.72, 0.6], [-0.42, 0.34, 0.44, 0.44, 0.56], [0.1, -0.34, 0.46, 0.5, 0.52], [0.1, 0.3, 0.5, 0.66, 0.6], [0.62, -0.3, 0.46, 0.6, 0.6], [0.62, 0.35, 0.42, 0.46, 0.5], [1.02, 0, 0.24, 0.7, 0.9]];
  cases.forEach(([x, z, w, h, d], i) => {
    const m = mats[(i * 3 + 1) % 4];
    k.box(m, x, 0.56 + h / 2, z, w, h, d, 0.05); k.box(M.black, x, 0.57 + h, z, 0.05, 0.03, 0.2, 0);
    if (i % 2) k.box(mats[(i + 2) % 4], x + 0.02, 0.56 + h + 0.14, z, w * 0.9, 0.26, d * 0.85, 0.05);
  });
  return k.build("baggage_cart");
}

/** Aviation fuel truck: cab, chassis, an elliptical tank with bands and a catwalk, pump cabinet and hose reels. */
function fuelTruck(M) {
  const k = new Kit();
  // chassis and wheels
  for (const s of [-1, 1]) k.box(M.dark, -0.4, 0.82, s * 0.42, 7.6, 0.2, 0.1, 0.012);
  for (const x of [2.75, -1.55, -2.85]) for (const s of [-1, 1]) {
    k.wheel(M, x, s * 1.18, 0.5, 0.32);
    if (x < 0) k.wheel(M, x, s * 0.84, 0.5, 0.28);
    k.add(M.dark, new THREE.TorusGeometry(0.6, 0.05, 6, 16, Math.PI), x, 0.52, s * 1.02);
  }
  // cab
  k.profile(M.white, [[1.95, 0.72], [4.02, 0.72], [4.1, 0.95], [4.08, 1.55], [3.78, 2.62], [3.6, 2.76], [2.05, 2.76], [1.95, 2.66]], 2.36, 0.07);
  const ws = new RoundedBoxGeometry(0.04, 0.98, 2.04, 2, 0.018); ws.rotateZ(0.273); k.add(M.glass, ws, 3.945, 2.08, 0);
  k.box(M.black, 4.1, 1.18, 0, 0.05, 0.34, 1.3, 0.02);
  for (let i = 0; i < 4; i++) k.box(M.steel, 4.13, 1.07 + i * 0.075, 0, 0.02, 0.02, 1.24, 0);
  k.box(M.dark, 4.12, 0.68, 0, 0.24, 0.3, 2.34, 0.06);
  k.box(M.dark, 3.98, 2.76, 0, 0.36, 0.05, 1.9, 0.02);                                     // sun visor
  for (const s of [-1, 1]) {
    k.box(M.glass, 3.02, 2.1, s * 1.18, 1.0, 0.68, 0.03, 0.014);
    k.box(M.black, 2.46, 1.72, s * 1.185, 0.012, 1.7, 0.012, 0); k.box(M.black, 3.6, 1.5, s * 1.185, 0.012, 1.2, 0.012, 0);     // door shuts
    k.box(M.steel, 2.62, 1.55, s * 1.2, 0.18, 0.035, 0.03, 0);
    k.box(M.black, 3.1, 0.62, s * 1.1, 0.5, 0.06, 0.18, 0.012);
    k.box(M.lamp, 4.13, 0.95, s * 0.92, 0.06, 0.17, 0.32, 0.025); k.box(M.amber, 4.1, 0.95, s * 1.12, 0.08, 0.13, 0.08, 0.02);
    k.rod(M.black, [3.86, 2.4, s * 1.16], [3.98, 2.36, s * 1.42], 0.018); k.box(M.black, 3.98, 2.12, s * 1.44, 0.08, 0.5, 0.2, 0.03);
    k.box(M.tail, -4.3, 0.92, s * 0.96, 0.04, 0.14, 0.3, 0.012);
  }
  k.disc(M.dark, 2.7, 2.81, 0, 0.1, 0.06, "y"); k.disc(M.amber, 2.7, 2.9, 0, 0.08, 0.14, "y", 14);
  // tank: an elliptical shell with domed ends
  const ry = 0.82, rz = 1.16, y = 1.86, L = [-4.0, 1.62], prof = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * HALF; prof.push(new THREE.Vector2(Math.sin(a), L[0] - 0.0 + 0.28 * (1 - Math.cos(a)))); }
  for (let i = 6; i >= 0; i--) { const a = (i / 6) * HALF; prof.push(new THREE.Vector2(Math.sin(a), L[1] - 0.28 * (1 - Math.cos(a)))); }
  const shell = new THREE.LatheGeometry(prof, 36); shell.rotateZ(-HALF); shell.scale(1, ry, rz); shell.computeVertexNormals(); k.add(M.white, shell, 0, y, 0);
  for (const x of [-3.6, -2.35, -1.1, 0.15, 1.24]) { const b = new THREE.CylinderGeometry(1, 1, 0.07, 36, 1, true); b.rotateZ(HALF); b.scale(1, ry + 0.012, rz + 0.012); k.add(M.steel, b, x, y, 0); }
  for (const x of [-3.0, 0.7]) k.box(M.dark, x, 1.05, 0, 0.3, 0.3, 1.5, 0.03);              // saddles
  for (const s of [-1, 1]) {
    k.box(M.red, -1.2, 1.88, s * 1.155, 4.7, 0.16, 0.03, 0);                                // the stripe
    k.box(M.yellow, -0.4, 0.62, s * 1.08, 2.6, 0.08, 0.05, 0.012);                          // side guard
    k.box(M.yellow, -0.4, 0.42, s * 1.08, 2.6, 0.08, 0.05, 0.012);
    k.rod(M.steel, [-3.7, 2.98, s * 0.36], [1.3, 2.98, s * 0.36], 0.018);
    for (const x of [-3.7, -2.0, -0.3, 1.3]) k.rod(M.steel, [x, 2.62, s * 0.36], [x, 2.98, s * 0.36], 0.018);
  }
  k.box(M.grey, -1.2, 2.69, 0, 5.0, 0.03, 0.62, 0);
  for (const x of [-2.7, -0.9, 0.7]) { k.disc(M.steel, x, 2.75, 0, 0.23, 0.1, "y"); k.disc(M.dark, x, 2.81, 0, 0.15, 0.04, "y", 14); }
  // pump cabinet between cab and wheels, open on the working side: gauges, a hose reel
  k.box(M.white, 1.02, 0.98, 0, 1.34, 0.72, 2.3, 0.04);
  for (const s of [-1, 1]) {
    k.box(M.black, 1.02, 0.98, s * 1.15, 1.16, 0.56, 0.03, 0.012);
    k.add(M.dark, new THREE.TorusGeometry(0.19, 0.06, 8, 20), 0.74, 0.96, s * 1.18); k.disc(M.steel, 0.74, 0.96, s * 1.18, 0.08, 0.08);
    for (const x of [1.16, 1.4]) { k.disc(M.steel, x, 1.1, s * 1.175, 0.085, 0.03); k.disc(M.white, x, 1.1, s * 1.185, 0.068, 0.03); }
    k.box(M.red, 1.28, 0.82, s * 1.18, 0.3, 0.1, 0.04, 0.012);
  }
  for (const s of [-1, 1]) k.rod(M.steel, [-4.12, 0.75, s * 0.24], [-4.0, 2.72, s * 0.24], 0.02);   // ladder
  for (let i = 0; i < 7; i++) k.rod(M.steel, [-4.11 + i * 0.017, 0.95 + i * 0.27, -0.24], [-4.11 + i * 0.017, 0.95 + i * 0.27, 0.24], 0.014);
  k.box(M.dark, -4.22, 0.7, 0, 0.12, 0.2, 2.3, 0.03);
  return k.build("fuel_truck");
}

/** Apron bus: long and low, glass all round, wide double doors, a kneeling floor and air conditioning on the roof. */
function bus(M) {
  const k = new Kit(), L = 5.9, W = 2.9;
  k.profile(M.white, [[-L, 0.42], [L - 0.05, 0.42], [L + 0.05, 0.6], [L + 0.05, 1.2], [L - 0.16, 2.75], [L - 0.42, 2.98], [-L + 0.2, 2.98], [-L, 2.8]], W, 0.12);
  k.box(M.dark, 0, 0.36, 0, 2 * L - 0.5, 0.2, W - 0.3, 0.05);
  const front = new RoundedBoxGeometry(0.05, 1.42, W - 0.34, 2, 0.02); front.rotateZ(0.133); k.add(M.glass, front, L - 0.035, 1.93, 0);
  k.box(M.glass, -L - 0.005, 2.0, 0, 0.04, 0.95, W - 0.5, 0.018);
  k.box(M.black, L - 0.2, 2.8, 0, 0.12, 0.24, 1.7, 0.03); k.box(M.amber, L - 0.13, 2.8, 0, 0.02, 0.13, 1.4, 0);        // destination sign
  k.box(M.dark, L + 0.02, 0.5, 0, 0.16, 0.26, W - 0.16, 0.05); k.box(M.dark, -L, 0.5, 0, 0.14, 0.26, W - 0.16, 0.05);
  const doors = [3.0, 0, -3.1];
  for (const s of [-1, 1]) {
    k.box(M.glass, 0, 1.98, s * (W / 2 + 0.004), 2 * L - 0.72, 1.06, 0.03, 0.014);                                       // window band
    for (const x of [-4.95, -4.1, -2.0, -1.05, 1.05, 2.0, 4.1]) k.box(M.black, x, 1.98, s * (W / 2 + 0.016), 0.05, 1.06, 0.02, 0);
    k.box(M.blue, 0, 1.12, s * (W / 2 + 0.006), 2 * L - 0.4, 0.26, 0.02, 0); k.box(M.yellow, 0, 0.95, s * (W / 2 + 0.006), 2 * L - 0.4, 0.05, 0.02, 0);
    for (const x of doors) {
      for (const d of [-0.36, 0.36]) {
        k.box(M.black, x + d, 1.5, s * (W / 2 + 0.018), 0.71, 2.06, 0.03, 0.012); k.box(M.glass, x + d, 1.56, s * (W / 2 + 0.032), 0.57, 1.74, 0.02, 0);
        k.rod(M.steel, [x + d * 0.36, 1.1, s * (W / 2 + 0.06)], [x + d * 0.36, 1.8, s * (W / 2 + 0.06)], 0.014);
      }
      k.box(M.black, x, 0.44, s * (W / 2 - 0.02), 1.5, 0.05, 0.12, 0);
    }
    for (const x of [4.55, -4.55]) {
      k.disc(M.black, x, 0.5, s * (W / 2 - 0.08), 0.49, 0.2); k.add(M.dark, new THREE.TorusGeometry(0.58, 0.04, 6, 18, Math.PI), x, 0.5, s * (W / 2 + 0.01));
      k.wheel(M, x, s * (W / 2 + 0.03), 0.46, 0.3);
    }
    k.box(M.lamp, L + 0.06, 0.82, s * 1.05, 0.06, 0.18, 0.4, 0.028); k.box(M.amber, L + 0.03, 0.82, s * 1.33, 0.09, 0.14, 0.09, 0.02);
    k.box(M.tail, -L - 0.01, 1.1, s * 1.2, 0.05, 0.42, 0.16, 0.02);
    k.rod(M.black, [L - 0.2, 2.62, s * 1.36], [L + 0.18, 2.5, s * 1.6], 0.02); k.box(M.black, L + 0.2, 2.24, s * 1.62, 0.1, 0.5, 0.22, 0.03);
  }
  k.box(M.white, -1.6, 3.06, 0, 2.6, 0.26, 1.7, 0.09); k.box(M.white, 2.2, 3.05, 0, 1.6, 0.22, 1.6, 0.08);
  for (const x of [-2.2, -1.0]) { k.disc(M.dark, x, 3.19, 0, 0.42, 0.03, "y", 24); k.disc(M.grey, x, 3.2, 0, 0.1, 0.03, "y", 12); }
  k.disc(M.dark, 4.6, 3.0, 0, 0.1, 0.06, "y"); k.disc(M.amber, 4.6, 3.09, 0, 0.08, 0.14, "y", 14);
  return k.build("apron_bus");
}

/** { tug, baggage_cart, fuel_truck, apron_bus, car_sedan, car_hatch, car_suv, car_pickup } */
export function createVehicles() {
  const M = materials();
  return {
    tug: tractor(M), baggage_cart: cart(M), fuel_truck: fuelTruck(M), apron_bus: bus(M),
    car_sedan: car(M, "car_sedan", { L: 4.3, cab: 2.3 }), car_hatch: car(M, "car_hatch", { L: 3.7, cab: 2.3, cabX: -0.35, cabH: 0.84 }),
    car_suv: car(M, "car_suv", { L: 4.2, body: 0.74, cab: 2.8, cabX: -0.4, cabH: 0.84 }), car_pickup: car(M, "car_pickup", { L: 4.8, body: 0.7, cab: 1.55, cabX: 0.35, bed: true }),
  };
}
