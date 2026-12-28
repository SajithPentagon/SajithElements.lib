// The river: one surface built from the river's course on the same grid as the ground, from the spring on the hill
// through both pools to the edge of the forest, broken only where the falls take over.
import { SEA } from "./coast.js";
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { FOREST, POND, YARD_Y } from "./layout.js";
import { FALLS, GRID, SOURCE, LEVEL, lipLift, water } from "./terrain.js";
import { riverShader } from "./water-shaders.js";
import { V0 } from "./waterfall.js";

const Y = YARD_Y, F = FOREST.river;
export const WATER_Y = Y + LEVEL.pool;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const SPRING = { x: SOURCE.x - 3, z: SOURCE.z - 3 };      // where the water wells up
/** Current (vx, vz), foam and turbulence at a point of the water. */
function current(x, z, sd, c, stones, out) {
  let vx, vz, foam = 0, turb = 0;
  const still = c.reach === 1 || c.source ? 1 : c.reach === 2 ? smooth(-272, -286, z) : 0;
  let px = 0, pz = 0;
  if (still > 0) {
    // pools: the fall drives the water outwards, the outlet draws it in
    const f = c.source ? SPRING : c.reach === 1 ? FALLS[0] : FALLS[1], [ex, ez] = c.source ? [SOURCE.x, SOURCE.z + SOURCE.rz] : c.reach === 1 ? [71, -304] : [59, -277];
    const ax = x - f.x, az = z - f.z + 1, a = Math.hypot(ax, az) + 1, bx = ex - x, bz = ez - z, b = Math.hypot(bx, bz) + 1;
    const push = 1.7 * Math.exp(-a / 7), pull = 0.16 + 0.9 * Math.exp(-b / 5);
    px = (ax / a) * push + (bx / b) * pull; pz = (az / a) * push + (bz / b) * pull;
  }
  {
    const s = F.flowSpeed * (0.75 + c.slope * 22) * Math.min(1.9, F.width / 2 / c.w) * (0.35 + 0.65 * smooth(0, -1.4, sd));
    vx = c.tx * s * (1 - still) + px * still; vz = c.tz * s * (1 - still) + pz * still;
    foam = smooth(0.012, 0.06, c.slope) * 0.2 + smooth(0.9, 2.2, s) * 0.2;
    foam *= 1 - still;       // steep or narrow: white water
    turb = foam * 0.25;
  }
  foam += smooth(0.08, 0.36, c.slope) * 0.6; turb += smooth(0.08, 0.36, c.slope) * 0.6;       // the overflow tumbling down the steps
  if (c.source) { const d = Math.hypot(x - SPRING.x, z - SPRING.z); turb += 0.8 * Math.exp(-d / 2.2); foam += 0.42 * Math.exp(-d / 1.6); }
  const front = [z - FALLS[0].z, z - FALLS[1].z];
  FALLS.forEach((f, i) => {
    const side = Math.max(0, Math.abs(x - f.x) - f.hw * 0.85), d = Math.hypot(side * 1.7, Math.max(0, front[i] - 3.1)), H = (f.y0 - f.y1) / 16;
    if (front[i] > 0 && front[i] < 40 && Math.abs(c.y - f.y1) < 0.6) { foam += 1.42 * Math.exp(-d / (1.65 + 2.4 * H)); turb += 1.2 * Math.exp(-d / (3 + 4.5 * H)); }
    else if (front[i] <= 0 && front[i] > -3 && Math.abs(c.y - f.y0) < 0.6) { vz += 2.2 * (1 + front[i] / 3); foam += 0.34 * (1 + front[i] / 3); }     // drawn over the lip
  });
  const l = Math.hypot(vx, vz) || 1;
  for (const o of stones) {
    const dx = x - o.x, dz = z - o.z;
    if (Math.abs(dx) + Math.abs(dz) > 9) continue;
    let a = (dx * vx + dz * vz) / l; const b = Math.abs(dx * vz - dz * vx) / l;
    a = a > 0 ? a / (1 + l * 1.6) : a * 1.5;                                        // a wake trails downstream
    foam += (1 - smooth(o.s * 0.8, o.s * 1.25 + 0.75, Math.hypot(a, b))) * Math.min(0.75, 0.2 + l * 0.45);
  }
  out[0] = vx; out[1] = vz; out[2] = Math.min(1.5, foam); out[3] = Math.min(1.2, turb);
}

export function createRiver({ height, stones, shared }) {
  const { x: X, z: Z } = GRID, nx = X.length, nz = Z.length, sd = new Float32Array(nx * nz), ids = new Int32Array(nx * nz).fill(-1), cs = [];
  for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) { const w = water(X[k], Z[j]); sd[i] = w.sd; cs.push(w.c); }
  const pos = [], flow = [], depth = [], idx = [], out = [0, 0, 0, 0];
  const vert = (i) => {
    if (ids[i] >= 0) return ids[i];
    const x = X[i % nx], z = Z[(i / nx) | 0], c = cs[i];
    current(x, z, sd[i], c, stones, out);
    pos.push(x, Y + c.y + (FALLS.some((f) => Math.abs(c.y - f.y0) < 0.6) ? lipLift(x, z) : 0), z); flow.push(...out); depth.push(c.y - height(x, z));
    return (ids[i] = pos.length / 3 - 1);
  };
  for (let j = 0; j < nz - 1; j++) for (let k = 0; k < nx - 1; k++) {
    const a = j * nx + k, q = [a, a + nx, a + nx + 1, a + 1];
    if (Math.min(...q.map((i) => sd[i])) > 0.7 || Math.min(...q.map((i) => cs[i].y)) < SEA) continue;     // from there it is sea
    const ys = q.map((i) => cs[i].y);
    if (Math.max(...ys) - Math.min(...ys) > 0.6) continue;                          // the falls take over here
    const [p0, p1, p2, p3] = q.map(vert);
    idx.push(p0, p1, p2, p0, p2, p3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));      // flat: for the ambient-occlusion pass
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 4));
  g.setAttribute("aDepth", new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);

  // the mirror plane at the pool's level: never drawn itself, only rendered from by update()
  const plane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 384, textureHeight: 384, multisample: 0, clipBias: 0.002 });
  plane.rotation.x = -Math.PI / 2; plane.position.set(POND.x, WATER_Y, POND.z);
  plane.updateMatrixWorld();
  const inv = plane.matrixWorld.clone().invert(), uniforms = {
    ...shared, tMirror: { value: plane.getRenderTarget().texture }, uMirrorMat: { value: new THREE.Matrix4() }, uMirror: { value: 1 }, uPoolY: { value: WATER_Y },
    uFoot: { value: FALLS.map((f) => new THREE.Vector4(f.x, f.z + V0 * Math.sqrt((2 * (f.y0 - f.y1)) / 9.8) + 0.2, f.hw * 0.9, Y + f.y1)) }, uForce: { value: FALLS.map((f) => Math.sqrt((f.y0 - f.y1) / 16)) },
  };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: "RiverWater", uniforms, defines: { FALL_COUNT: FALLS.length }, ...riverShader, transparent: true, depthWrite: false }));
  mesh.name = "river";
  mesh.renderOrder = 1;
  return {
    mesh, uniforms,
    setMirrorSize(n) { plane.getRenderTarget().setSize(n, n); },
    renderMirror(renderer, scene, camera) {
      plane.onBeforeRender(renderer, scene, camera);
      uniforms.uMirrorMat.value.copy(plane.material.uniforms.textureMatrix.value).multiply(inv);
    },
  };
}
