// Toy aircraft, modelled in code: a plump four-engined airliner, a small private jet, a fighter and two helicopters. Metres,
// nose along +x, wheels on y = 0. They are as long and wide as the real ones, so stands, hangars and routes fit unchanged.
// Every model is a group of meshes named after the part they belong to (body, gear, rotor, tail), see Assets.parts().
import * as THREE from "three";
import { Kit } from "./vehicles.js";
import { P, plastic } from "./toon.js";

const HALF = Math.PI / 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** A flat shape with round corners from [[a, b]…], t thick, its edges rounded; it lies in the xy plane around z = 0. */
function plate(pts, t, round = 0.5) {
  const s = new THREE.Shape(), n = pts.length, at = (i) => new THREE.Vector2(...pts[(i + n) % n]);
  for (let i = 0; i < n; i++) {
    const p = at(i), a = at(i - 1).sub(p), b = at(i + 1).sub(p), q = Math.min(round, a.length() / 2.1, b.length() / 2.1);
    const A = p.clone().add(a.setLength(q)), B = p.clone().add(b.setLength(q));
    if (i) s.lineTo(A.x, A.y); else s.moveTo(A.x, A.y);
    s.quadraticCurveTo(p.x, p.y, B.x, B.y);
  }
  s.closePath();
  const bevel = t * 0.42, g = new THREE.ExtrudeGeometry(s, { depth: t - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 5 });
  return g.translate(0, 0, -t / 2 + bevel);
}
/** The same lying flat: [[x, z]…]; tip lifts the outer end (dihedral, metres per metre). */
const wing = (pts, t, round, tip = 0) => {
  const g = plate(pts, t, round).rotateX(HALF), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.abs(p.getZ(i)) * tip);
  g.computeVertexNormals();
  return g;
};
/** A body of revolution along x. radius(k): 0 at the tail … 1 at the nose; sweep(x): how far the middle is raised there. */
function hull(x0, x1, radius, { from = 0, to = 1, sweep = () => 0, seg = 28, steps = 26, sy = 1 } = {}) {
  const pts = [];
  for (let i = 0; i <= steps; i++) { const k = from + ((to - from) * i) / steps; pts.push(new THREE.Vector2(Math.max(1e-3, radius(k)), x0 + (x1 - x0) * k)); }
  const g = new THREE.LatheGeometry(pts, seg).rotateZ(-HALF).scale(1, sy, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + sweep(p.getX(i)));
  return g;
}
const blob = (rx, ry, rz, d = 20) => new THREE.SphereGeometry(1, d, Math.round(d * 0.7)).scale(rx, ry, rz);

function materials() {
  const M = {
    white: plastic(P.white, 0.34), blue: plastic(P.blue, 0.34), orange: plastic(P.orange, 0.36), red: plastic(P.red, 0.36), yellow: plastic(P.yellow, 0.36), teal: plastic(P.teal, 0.36), indigo: plastic(P.indigo, 0.36),
    glass: plastic(0x2b5fae, 0.12, { envMapIntensity: 1.2 }), dark: plastic(P.dark, 0.5), tyre: plastic(P.tyre, 0.7), rim: plastic(P.silver, 0.4), fire: plastic(0xffb347, 0.4, { emissive: 0xff7a1a, emissiveIntensity: 0.9 }),
    livery: plastic(P.blue, 0.34),
  };
  for (const [k, m] of Object.entries(M)) m.name = k;
  return M;
}
/** Meshes of a kit, named after its part. */
const into = (root, part, kit) => { for (const m of [...kit.build(part).children]) { m.name = part; root.add(m); } };

/** Round-nosed jet; the tail end takes the livery. o: x0, x1 (tail, nose), r, y (middle of the body), wing, engines… */
function jet(M, o) {
  const root = new THREE.Group(), b = new Kit(), g = new Kit(), { x0, x1, r, y } = o, L = x1 - x0;
  const radius = (k) => r * (k > 0.74 ? Math.sqrt(Math.max(0, 1 - ((k - 0.74) / 0.26) ** 2)) : k < 0.42 ? 0.2 + 0.8 * Math.sin((k / 0.42) * HALF) ** 0.9 : 1);
  const sweep = (x) => { const k = clamp01(1 - (x - x0) / (L * 0.42)); return k * k * r * 0.72; };
  b.add(M.white, hull(x0, x1, radius, { from: 0.3, sweep }), 0, y, 0);
  b.add(o.paint, hull(x0, x1, radius, { to: 0.3, steps: 14, sweep }), 0, y, 0);
  b.add(M.orange, hull(x0, x1, (k) => radius(k) + 0.03 * r, { from: 0.285, to: 0.315, steps: 2, sweep }), 0, y, 0);
  // windscreen: one big friendly pane round the nose, and round windows along the sides
  b.add(M.glass, blob(L * 0.075, r * 0.40, r * 0.80), x0 + L * 0.905, y + r * 0.40, 0);
  for (let i = 0; i < o.windows; i++) for (const s of [-1, 1]) {
    const x = x0 + L * (0.40 + (0.42 * i) / (o.windows - 1)), h = r * 0.24;
    b.add(M.glass, blob(o.pane * 0.8, o.pane, 0.09 * r, 12), x, y + h, s * Math.sqrt(r * r - h * h) * 0.985);
  }
  b.add(M.white, wing(o.wing, r * 0.24, r * 0.7, o.dihedral), 0, y - r * o.low, 0);
  b.add(M.white, wing(o.wing.map(([a, z]) => [a, -z]), r * 0.24, r * 0.7, o.dihedral), 0, y - r * o.low, 0);
  const wx = o.wing[1], tipZ = wx[1];
  for (const s of [-1, 1]) b.add(o.paint, plate([[-0.55, 0], [0.5, 0], [-0.1, 1.5], [-0.75, 1.5]].map(([a, c]) => [a * r * 0.9, c * r * 0.75]), r * 0.16, r * 0.25), (o.wing[1][0] + o.wing[2][0]) / 2, y - r * o.low + tipZ * o.dihedral, s * (tipZ - r * 0.12));      // winglets
  b.add(o.paint, plate(o.fin, r * 0.24, r * 0.6), 0, y, 0);
  b.add(M.orange, plate(o.fin.map(([a, c]) => [a, c]).map(([a, c]) => [a * 0.999, o.finTop - (o.finTop - c) * 0.24]), r * 0.27, r * 0.3), 0, y, 0);
  b.add(M.white, wing([...o.tail, ...o.tail.map(([a, z]) => [a, -z]).reverse()], r * 0.18, r * 0.4, 0.04), 0, y + o.tailY, 0);
  for (const [x, h, z, rad, len] of o.engines) for (const s of [-1, 1]) {
    const e = (k) => rad * (k > 0.85 ? 1 - ((k - 0.85) / 0.15) ** 2 * 0.14 : 0.62 + 0.38 * Math.sin((k / 0.85) * HALF));
    b.add(M.white, hull(-len / 2, len / 2, e, { seg: 18, steps: 10 }), x, h, s * z);
    b.add(M.orange, new THREE.TorusGeometry(rad * 0.86, rad * 0.16, 10, 22).rotateY(HALF), x + len / 2, h, s * z);
    b.disc(M.dark, x + len / 2 - 0.02, h, s * z, rad * 0.8, 0.06, "x", 20);
    b.add(M.white, blob(rad * 0.3, rad * 0.24, rad * 0.24, 10), x + len / 2, h, s * z);
    b.box(M.white, x - len * 0.05, h + (o.pylon ?? 0) / 2 + rad * 0.55, s * z, len * 0.5, Math.abs(o.pylon ?? 0) + rad * 0.5, rad * 0.24, rad * 0.1);
  }
  for (const [x, z, rad, w] of o.gear) for (const s of z ? [-1, 1] : [1]) {
    const h = y - r * 0.8, wheels = z ? [z + w * 0.62, z - w * 0.62] : [w * 0.62, -w * 0.62];
    g.rod(M.rim, [x, rad, s * z], [x, h, s * z], rad * 0.24);
    for (const c of wheels) g.add(M.tyre, new THREE.TorusGeometry(rad * 0.66, rad * 0.34, 10, 20), x, rad, s * c), g.disc(M.rim, x, rad, s * c, rad * 0.46, rad * 0.5, "z", 16);
  }
  into(root, "body", b); into(root, "gear", g);
  return root;
}
const airliner = (M) => jet(M, {
  x0: -18.2, x1: 17.05, r: 2.45, y: 4.35, paint: M.blue, windows: 12, pane: 0.36, low: 0.5, dihedral: 0.09,
  wing: [[5.2, 1.0], [-3.6, 16.6], [-6.6, 16.6], [-3.4, 1.0]], fin: [[-10.4, 1.7], [-15.6, 6.4], [-18.6, 6.4], [-17.4, 1.2]], finTop: 6.4,
  tail: [[-12.6, 0.4], [-16.4, 6.4], [-18.5, 6.4], [-17.2, 0.4]], tailY: 1.75, engines: [[2.4, 2.2, 5.6, 0.95, 3.6], [-0.8, 2.75, 10.4, 0.9, 3.3]], pylon: 0.5, gear: [[12.4, 0, 0.62, 0.42], [-1.2, 2.7, 0.8, 0.5]],
});
const privateJet = (M) => jet(M, {
  x0: -8.1, x1: 8.4, r: 1.22, y: 2.05, paint: M.teal, windows: 5, pane: 0.27, low: 0.6, dihedral: 0.08,
  wing: [[1.8, 0.5], [-1.9, 8.2], [-3.4, 8.2], [-2.5, 0.5]], fin: [[-4.7, 0.9], [-7.1, 3.2], [-8.6, 3.2], [-7.9, 0.6]], finTop: 3.2,
  tail: [[-6.6, 0.05], [-8.2, 3.1], [-9.2, 3.1], [-8.6, 0.05]], tailY: 3.12, engines: [[-4.6, 2.75, 1.65, 0.56, 2.3]], pylon: -0.3, gear: [[5.2, 0, 0.32, 0.22], [-1.0, 1.35, 0.38, 0.26]],
});

/** Fighter: a pointed nose, bubble canopy, delta wing, canards and a glowing tailpipe. */
function fighter(M) {
  const root = new THREE.Group(), b = new Kit(), y = 1.95, r = 0.98;
  const radius = (k) => r * (k > 0.5 ? Math.max(0.02, 1 - ((k - 0.5) / 0.5) ** 2.1) : 0.72 + 0.28 * Math.sin((k / 0.5) * HALF));
  b.add(M.white, hull(-7.0, 7.9, radius, { sy: 0.92, from: 0, to: 0.86 }), 0, y, 0);
  b.add(M.red, hull(-7.0, 7.9, radius, { sy: 0.92, from: 0.855, steps: 8 }), 0, y, 0);
  b.add(M.glass, blob(1.9, 0.78, 0.62), 2.7, y + 0.62, 0);
  b.add(M.indigo, blob(0.5, 0.2, 0.64, 14), 0.95, y + 0.86, 0);
  for (const s of [-1, 1]) {
    b.add(M.indigo, wing([[2.2, 0.5], [-3.9, 5.3], [-5.9, 5.3], [-6.2, 0.5]].map(([a, z]) => [a, s * z]), 0.26, 0.5), 0, y - 0.1, 0);
    b.add(M.orange, wing([[-3.55, 4.55], [-4.2, 5.35], [-6.0, 5.35], [-6.0, 4.55]].map(([a, z]) => [a, s * z]), 0.29, 0.2), 0, y - 0.1, 0);
    b.add(M.orange, wing([[3.9, 0.6], [2.6, 2.3], [1.9, 2.3], [2.3, 0.6]].map(([a, z]) => [a, s * z]), 0.16, 0.25), 0, y + 0.3, 0);
    b.add(M.indigo, hull(-1.4, 1.3, () => 0.44, { seg: 16, steps: 3 }), 0.9, y - 0.35, s * 0.86); b.disc(M.dark, 2.2, y - 0.35, s * 0.86, 0.38, 0.06, "x", 16);
    b.add(M.orange, hull(-1.1, 1.0, (k) => 0.2 * Math.sqrt(Math.max(0, 1 - Math.max(0, (k - 0.6) / 0.4) ** 2)), { seg: 12, steps: 8 }), -3.4, y - 0.2, s * 5.3);
    b.add(M.dark, new THREE.TorusGeometry(0.42, 0.13, 10, 20).rotateY(HALF), -7.0, y, s * 0.36); b.disc(M.fire, -6.98, y, s * 0.36, 0.36, 0.1, "x", 18);
  }
  b.add(M.indigo, plate([[-2.6, 0.7], [-5.6, 3.3], [-7.2, 3.3], [-6.9, 0.5]], 0.24, 0.45), 0, y, 0);
  b.add(M.orange, plate([[-5.0, 2.62], [-5.75, 3.36], [-7.3, 3.36], [-7.3, 2.62]], 0.27, 0.2), 0, y, 0);
  into(root, "body", b);
  return root;
}

/** Helicopter: an egg with a big window, a thin boom, a ring of a tail and skids. mast, tail: where the rotors sit. */
function helicopter(M, { paint, trim, len, r, y, mast, tail, blade, blades }) {
  const root = new THREE.Group(), b = new Kit(), rot = new Kit(), tr = new Kit(), back = tail[0] + 0.1, by = tail[1];
  b.add(paint, blob(len, r, r * 0.94, 28), 0.3, y, 0);
  b.add(M.glass, blob(len * 0.72, r * 0.80, r * 0.86, 28), 0.3 + len * 0.37, y + r * 0.11, 0);
  b.add(trim, blob(len * 0.62, r * 0.42, r * 0.6), -0.15, y + r * 0.72, 0);
  b.add(trim, hull(back, -len * 0.35, (k) => 0.14 + 0.34 * k * k * r, { seg: 14, steps: 8, sweep: (x) => (by - y - 0.1) * clamp01((-len * 0.35 - x) / (-len * 0.35 - back)) ** 0.8 }), 0, y + 0.1, 0);
  b.add(paint, plate([[0.7, -0.25], [-0.35, 1.25], [-1.0, 1.25], [-0.5, -0.25]], 0.2, 0.3), back, by, 0);
  b.add(paint, plate([[0.35, 0.1], [-0.3, -0.75], [-0.75, -0.75], [-0.35, 0.1]], 0.18, 0.25), back, by, 0);
  b.add(paint, wing([[0.5, -1.15], [0.5, 1.15], [-0.25, 1.35], [-0.25, -1.35]], 0.15, 0.2), back + 1.5, by - 0.05, 0);
  b.rod(M.dark, [mast[0], y + r * 0.8, 0], [mast[0], mast[1] + 0.05, 0], 0.13);
  b.rod(M.dark, [tail[0], tail[1], 0], [tail[0], tail[1], tail[2]], 0.07);
  for (const s of [-1, 1]) {
    const z = s * r * 0.92, R = 0.1;
    b.rod(trim, [-1.35, R, z], [1.55, R, z], R); b.add(trim, blob(R * 1.2, R * 1.2, R * 1.2, 10), -1.35, R, z); b.rod(trim, [1.55, R, z], [1.95, R + 0.3, z], R); b.add(trim, blob(R * 1.2, R * 1.2, R * 1.2, 10), 1.95, R + 0.3, z);
    for (const x of [-0.75, 0.95]) b.rod(M.dark, [x, R, z], [x * 0.8, y - r * 0.75, z * 0.55], 0.07);
    b.add(trim, blob(0.32, 0.3, 0.08, 12), -len * 0.42, y + 0.1, s * r * 0.80);
  }
  rot.disc(trim, 0, 0, 0, 0.34, 0.24, "y", 18); rot.add(trim, blob(0.26, 0.18, 0.26, 14), 0, 0.14, 0);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2, arm = new Kit();
    rot.add(M.dark, plate([[0.25, -0.1], [blade * 0.35, -0.21], [blade * 0.83, -0.21], [blade * 0.83, 0.21], [blade * 0.35, 0.21], [0.25, 0.1]], 0.08, 0.1).rotateX(HALF).rotateY(a), 0, 0.03, 0);
    rot.add(M.orange, plate([[blade * 0.82, -0.215], [blade, -0.215], [blade, 0.215], [blade * 0.82, 0.215]], 0.085, 0.14).rotateX(HALF).rotateY(a), 0, 0.03, 0);
  }
  tr.disc(trim, 0, 0, 0, 0.16, 0.14, "z", 14);
  for (let i = 0; i < 3; i++) tr.add(M.dark, plate([[0.05, -0.09], [0.88, -0.13], [0.88, 0.13], [0.05, 0.09]], 0.06, 0.1).rotateZ((i / 3) * Math.PI * 2), 0, 0, 0);
  into(root, "body", b); into(root, "rotor", rot); into(root, "tail", tr);
  Object.assign(root.userData, { mast, tail });
  return root;
}

export function createAircraft() {
  const M = materials();
  return {
    jet_dc8: airliner(M), jet_pc24: privateJet(M), jet_rafale: fighter(M),
    heli_md500: helicopter(M, { paint: M.yellow, trim: M.orange, len: 2.15, r: 1.18, y: 1.45, mast: [0, 2.85, 0], tail: [-5.0, 1.95, -0.33], blade: 4.0, blades: 5 }),
    heli_civil: helicopter(M, { paint: M.livery, trim: M.white, len: 2.75, r: 1.45, y: 1.85, mast: [0, 3.6, 0], tail: [-7.0, 2.5, 0.42], blade: 5.0, blades: 4 }),
  };
}
