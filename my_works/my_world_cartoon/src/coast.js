// The outline of the island: everything else (ground, trees, roads, sea, rocks, cameras) asks coast(x, z) how far a spot is from the
// water's edge. The outline runs just inside the forests that surround the lake, the airport, the office and the factory.
import * as THREE from "three";
import { YARD_Y } from "./layout.js";
import { fbm2, noise2 } from "./forest.js";

export const SEA = -5, SEA_Y = YARD_Y + SEA;                  // level of the sea: below the yard, and in world metres
export const MIDDLE = [185, -185];
const OUTLINE = [[-204, 10], [-190, -78], [-150, -140], [-108, -196], [-86, -256], [-92, -322], [-94, -400], [-70, -472], [-8, -524], [66, -540], [140, -524], [196, -482], [226, -412], [250, -350], [300, -322], [372, -308], [440, -272], [498, -214], [530, -146], [538, -84], [552, -26],
  [577, 42], [580, 108], [556, 172], [500, 218], [424, 224], [344, 180], [262, 160], [188, 152], [126, 180], [60, 212], [-10, 220], [-82, 202], [-142, 164], [-186, 94]];

/** Points along the water's edge, clockwise from the west, about 3 m apart: { x, z, nx, nz } with the normal to the sea. */
export const EDGE = (() => {
  const c = new THREE.CatmullRomCurve3(OUTLINE.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal"), n = 860, P = c.getSpacedPoints(n).slice(0, n), out = [];
  const nrm = (p, a, b) => { const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; let nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l; if (nx * (p.x - MIDDLE[0]) + nz * (p.z - MIDDLE[1]) < 0) { nx = -nx; nz = -nz; } return [nx, nz]; };
  for (let i = 0; i < n; i++) {       // small bays and points
    const p = P[i], [nx, nz] = nrm(p, P[(i + n - 1) % n], P[(i + 1) % n]), d = (fbm2(p.x * 0.028 + 40, p.z * 0.028 + 40) - 0.47) * 22 + (noise2(p.x * 0.13, p.z * 0.13) - 0.5) * 3.4;
    out.push({ x: p.x + nx * d, z: p.z + nz * d });
  }
  out.forEach((p, i) => { [p.nx, p.nz] = nrm(p, out[(i + n - 1) % n], out[(i + 1) % n]); });
  return out;
})();

const CELL = 5, X0 = -290, Z0 = -625, NX = 194, NZ = 188;
const grid = (() => {
  const g = new Float32Array(NX * NZ), n = EDGE.length;
  for (let j = 0; j < NZ; j++) {
    const z = Z0 + j * CELL, cuts = [];
    for (let i = 0; i < n; i++) { const a = EDGE[i], b = EDGE[(i + 1) % n]; if (a.z > z !== b.z > z) cuts.push(a.x + ((z - a.z) / (b.z - a.z)) * (b.x - a.x)); }
    for (let k = 0; k < NX; k++) {
      const x = X0 + k * CELL;
      let best = 1e12, inside = false;
      for (const c of cuts) if (c < x) inside = !inside;
      for (let i = 0; i < n; i++) { const p = EDGE[i], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (d < best) best = d; }
      g[j * NX + k] = Math.sqrt(best) * (inside ? 1 : -1);
    }
  }
  return g;
})();
/** Metres from the water's edge: > 0 on the island, < 0 at sea. */
export function coast(x, z) {
  const cx = Math.min(X0 + (NX - 1.001) * CELL, Math.max(X0, x)), cz = Math.min(Z0 + (NZ - 1.001) * CELL, Math.max(Z0, z));
  const u = (cx - X0) / CELL, v = (cz - Z0) / CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * NX + i;
  const d = (grid[k] * (1 - a) + grid[k + 1] * a) * (1 - b) + (grid[k + NX] * (1 - a) + grid[k + NX + 1] * a) * b;
  return cx === x && cz === z ? d : d - Math.hypot(x - cx, z - cz);
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Ground height (above the yard) once the coast has cut into land of height h. */
export function shoreHeight(x, z, h) {
  const s = coast(x, z);
  const wide = 8 + Math.min(30, Math.max(0, h) * 1.25);        // high land comes down to the sea over a longer slope
  if (s > wide) return h;
  const bed = SEA - 0.9 - Math.min(9, Math.max(0, -s) * 0.16);
  return bed + (h - bed) * smooth(-3.5, wide, s);
}

/** The round landings where the roads meet the sea: centre, direction of the sea, yaw. */
export const LANDINGS = [[-150, 43, -1, 0], [500, 43, 1, 0], [-8.5, 150, 0, 1]].map(([x, z, dx, dz]) => {
  while (coast(x, z) > 14.5) { x += dx * 0.5; z += dz * 0.5; }
  return { x, z, dx, dz, yaw: Math.atan2(dx, dz) };
});
export const LAND = { x0: -240, z0: -620, w: 864, d: 892, nx: 216, nz: 223 };       // the ground mesh of site.js
