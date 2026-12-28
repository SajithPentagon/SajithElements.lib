// The waterfall forest's landform: one height function (hill, two cliffs, river valley) and the river's course.
// Everything else (ground mesh, water, rocks, trees, drone and helicopter) reads the same functions, so water and
// ground always fit together. Heights are metres above the yard level.
import * as THREE from "three";
import { FOREST, POND, YARD_Y } from "./layout.js";
import { fbm2, noise2 } from "./forest.js";

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const F = FOREST, [BX0, BZ0, BX1, BZ1] = F.bounds;

// ---------------------------------------------------------------- levels
export const LEVEL = { pool: -0.35 };
LEVEL.mid = LEVEL.pool + F.falls.main.drop;
LEVEL.up = LEVEL.mid + F.falls.upper.drop;
LEVEL.source = LEVEL.up + 3.6;
const HM = F.falls.main.width / 2, HU = F.falls.upper.width / 2, RW = F.river.width / 2;

// ---------------------------------------------------------------- the river's course: [x, z, half width, level, bank blend]
const REACHES = [
  // upstream, from the spring on the hill to the first lip
  // upstream: over the sill of the source pond, down a few steps and on to the first lip
  [[66, -380.5, 2.6, LEVEL.source, 2.5], [66, -378, 2.3, LEVEL.source - 0.12, 2.5], [65.6, -374, 2.8, LEVEL.source - 1.5, 3.5], [64.5, -368, RW * 0.8, LEVEL.source - 1.9, 6], [59, -356, RW * 0.8, LEVEL.up + 0.9, 7], [63.5, -341, RW * 0.85, LEVEL.up + 0.25, 5], [64, -326, HU, LEVEL.up, 2.5]],
  // the small pool between the falls
  [[64.5, -323.2, HU + 0.5, LEVEL.mid, 2], [67, -316, HU + 2.4, LEVEL.mid, 2.5], [70.5, -310, HM - 0.2, LEVEL.mid, 2.5], [71, -306.5, HM, LEVEL.mid, 2]],
  // plunge pool, then the river through the forest
  [[71, -303.4, HM + 0.6, LEVEL.pool, 2], [69, -292, 11, LEVEL.pool, 2.6], [61, -280.5, 6.5, LEVEL.pool - 0.02, 4], [51, -268.5, RW * 1.1, -0.75, 6], [33, -259.5, RW, -1.15, 7], [8, -262, RW * 1.15, -1.5, 7], [-20, -252.5, RW, -2.0, 7], [-46, -261, RW * 1.1, -2.6, 7], [-66, -258, RW * 1.2, -3.7, 6], [-84, -257, RW * 1.5, -4.95, 5], [-104, -258, RW * 2, -5.3, 5]],
];
/** Course samples about a metre apart: { x, z, w, y, b, tx, tz, slope, reach }. */
export const COURSE = [];
REACHES.forEach((pts, reach) => {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < pts.length - 1; i++) {
    const n = Math.max(3, Math.ceil(Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])));
    for (let k = i ? 1 : 0; k <= n; k++) {
      const f = k / n, u = (i + f) / (pts.length - 1), g = f * f * (3 - 2 * f);
      curve.getPoint(u, p); curve.getTangent(u, t);
      const l = Math.hypot(t.x, t.z) || 1;
      COURSE.push({ x: p.x, z: p.z, w: mix(pts[i][2], pts[i + 1][2], g), y: mix(pts[i][3], pts[i + 1][3], f), b: mix(pts[i][4], pts[i + 1][4], f), tx: t.x / l, tz: t.z / l, slope: (pts[i][3] - pts[i + 1][3]) / n, reach });
    }
  }
});
/** The falls: lip centre, flow direction, half width, top and bottom level. */
export const FALLS = [
  { x: 64.1, z: -324.9, dx: 0.1, dz: 0.995, hw: HU, y0: LEVEL.up, y1: LEVEL.mid },
  { x: 71, z: -305.2, dx: 0, dz: 1, hw: HM, y0: LEVEL.mid, y1: LEVEL.pool },
];

/** Rocks on the lips of the falls, a big one in the middle of the upper fall and small ones on the main fall: which fall, metres from its middle, metres in front of the edge, size. The water climbs over them. */
export const LIP_ROCKS = [[1, -3.1, -0.3, 0.72], [1, -3.95, -0.5, 0.4], [1, 0.15, -0.25, 0.55], [1, 4.3, -0.35, 0.85], [1, 3.35, -0.15, 0.42], [0, 0.1, -0.35, 1.05]]
  .map(([i, a, b, s]) => { const f = FALLS[i]; return { f, a, x: f.x + f.dz * a + f.dx * b, z: f.z - f.dx * a + f.dz * b, s, h: s * 0.4 }; });
/** How far these rocks lift the water at a point (metres). */
export const lipLift = (x, z) => {
  let y = 0;
  for (const o of LIP_ROCKS) y = Math.max(y, o.h * Math.exp(-(((x - o.x) / o.s) ** 2) * 0.9 - ((z - o.z) / o.s) ** 2 * 0.5));
  return y;
};

export const inForest = (x, z) => x > BX0 && x < BX1 && z > BZ0 && z < BZ1;
// two still waters: the pond on the hilltop, filled by a spring until it runs over, and the lake the main fall pours into
export const SOURCE = { ...F.source, w: 10, y: LEVEL.source, b: 3.5, tx: 0, tz: 1, slope: 0, reach: 0, pool: true, source: true };
const POOLS = [SOURCE, { x: POND.x, z: POND.z, rx: POND.rx, rz: POND.rz, w: 13, y: LEVEL.pool, b: 3.5, tx: -0.5, tz: 0.85, slope: 0, reach: 2, pool: true }];
const hit = { sd: 1e9, c: COURSE[0] };
/** Signed distance to the water's edge (< 0 in the water) and the nearest course sample. The result is reused. */
export function water(x, z) {
  let best = 1e9, c = COURSE[0];
  for (let i = 0; i < COURSE.length; i++) {
    const q = COURSE[i], dx = x - q.x, dz = z - q.z, d2 = dx * dx + dz * dz, lim = best + q.w;
    if (lim < 0 || d2 > lim * lim) continue;
    const d = Math.sqrt(d2) - q.w;
    if (d < best) { best = d; c = q; }
  }
  for (const P of POOLS) {
    if (Math.abs(x - P.x) > 60 || Math.abs(z - P.z) > 50) continue;
    const u = (x - P.x) / P.rx, v = (z - P.z) / P.rz, k = Math.hypot(u, v), d = k < 1e-3 ? -P.rz : (k * (k - 1)) / Math.hypot(u / P.rx, v / P.rz);
    if (d < best) { best = d; c = P; }
  }
  // a wandering shoreline (kept straight at the lips, where the water has to meet the falls)
  hit.sd = best + (noise2(x * 0.45 + 7, z * 0.45) - 0.5) * 1.1 * Math.min(1, Math.abs(z + 305) / 6 + Math.abs(x - 71) / 40);
  hit.c = c;
  return hit;
}

/** The hill before the river cuts into it. */
function hill(x, z) {
  const dx = x - 69, ax = Math.abs(dx), env = 1 - smooth(85, 205, Math.abs(x - 78));
  const wob = Math.min(1, Math.max(0, ax - 7) / 8);
  // two cliffs: sheer behind the falls, easing into wooded slopes further out
  const k = 1 - smooth(24, 74, ax + (noise2(x * 0.06, 3) - 0.5) * 16);
  const zc = -305.4 + Math.min(16, dx * dx * 0.0055) + (fbm2(x * 0.11, 5.5) - 0.5) * 9 * wob;
  const a1 = smooth(0, 1, (zc - z) / mix(46, 2.4, k) + 0.12);
  const d2 = x - 64, zc2 = -325 + Math.min(13, d2 * d2 * 0.006) + (fbm2(x * 0.13, 11.5) - 0.5) * 8 * Math.min(1, Math.max(0, Math.abs(d2) - 4) / 7);
  const a2 = smooth(0, 1, (zc2 - z) / mix(40, 2.2, k) + 0.12);
  const back = smooth(-328, -372, z) * (1 - 0.6 * smooth(-420, -560, z)), rough = smooth(-318, -350, z) + (1 - k) * a1;
  let h = (F.falls.main.drop + 0.5) * a1 + F.falls.upper.drop * a2 + F.terrainHeight * (5.2 * back + (fbm2(x * 0.021 + 4, z * 0.021) - 0.47) * 15 * Math.min(1, rough));
  h += (fbm2(x * 0.09, z * 0.09) - 0.45) * 2.6 * Math.min(1, a1 + 0.35) + (noise2(x * 0.55, z * 0.55) - 0.5) * 0.35;
  return h * env * smooth(BZ0 + 5, BZ0 + 80, z);
}
/** Ground height in the forest; base is the surrounding land's height there. */
export function forestHeight(x, z, base) {
  if (!inForest(x, z)) return base;
  const rim = smooth(0, 14, Math.min(x - BX0, BX1 - x, z - BZ0, BZ1 - z));
  let land = base + hill(x, z) * rim;
  // the hilltop lies just above the source pond, which is brim-full, and falls away round it
  const top = Math.hypot((x - SOURCE.x) / SOURCE.rx, (z - SOURCE.z) / SOURCE.rz);
  if (top < 4) land = mix(LEVEL.source + 0.55 + (fbm2(x * 0.13, z * 0.13) - 0.4) * 1.5 - 1.2 * Math.max(0, top - 1.6), land, smooth(1.7, 3.6, top) * smooth(-330, -345, z) + 1 - smooth(-330, -345, z));
  const { sd, c } = water(x, z);
  if (sd > c.b + 8) return land;
  const e = Math.min(...POOLS.map((P) => Math.hypot((x - P.x) / P.rx, (z - P.z) / P.rz)));
  const bed = c.y - F.river.depth * (1 + 1.1 * smooth(1.05, 0.5, e)) * smooth(0.2, -Math.min(c.w, 5) * 0.8, sd) + (noise2(x * 1.3, z * 1.3) - 0.5) * 0.18;
  const bank = bed + 0.42 * smooth(-0.1, 1.6, sd);
  return mix(bank, land, smooth(0.5, c.b + 1.5, sd) );
}

/** Grid lines: fine inside [a, b], coarser with distance from it. */
function axis(lo, hi, a, b, fine, coarse) {
  const v = [lo];
  for (let x = lo; x < hi;) { const d = Math.max(a - x, x - b, 0); x = Math.min(hi, x + Math.min(coarse, fine + d * 0.055)); v.push(x); }
  return v;
}
export const GRID = { x: axis(BX0, BX1, 42, 100, 0.85, 4), z: axis(BZ0, BZ1, -402, -252, 0.85, 4.5) };

/** Ground mesh. Also cuts the coarse site terrain away underneath it. */
export function createTerrain({ height, outside, terrain, material }) {
  const { x: X, z: Z } = GRID, nx = X.length, nz = Z.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), forest = new Float32Array(nx * nz), shore = new Float32Array(nx * nz), idx = [];
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) {
    const x = X[k], z = Z[j];
    pos.set([x, height(x, z) + 0.05, z], i * 3);
    uv.set([x / 4, -z / 4], i * 2);
    const { sd, c } = water(x, z);
    forest[i] = Math.min(1, Math.max(0, (Math.min(outside(x, z), sd - 5) + 3) / 9));
    shore[i] = pos[i * 3 + 1] - c.y + Math.max(0, sd - 1.5) * 0.5;           // height above the water, for gravel and wetness
    if (j && k) idx.push(i - nx - 1, i - 1, i, i - nx - 1, i, i - nx);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aForest", new THREE.BufferAttribute(forest, 1));
  g.setAttribute("aShore", new THREE.BufferAttribute(shore, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material);
  mesh.position.y = YARD_Y - 0.04;
  mesh.receiveShadow = true;
  mesh.name = "forest-ground";
  mesh.renderOrder = 1;                          // after everything that stands on it

  const p = terrain.geometry.attributes.position, old = terrain.geometry.index.array, keep = [];
  const inside = (i) => inForest(p.getX(i), p.getZ(i));
  for (let i = 0; i < old.length; i += 3) if (!(inside(old[i]) && inside(old[i + 1]) && inside(old[i + 2]))) keep.push(old[i], old[i + 1], old[i + 2]);
  terrain.geometry.setIndex(keep);
  return mesh;
}
