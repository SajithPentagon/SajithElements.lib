// Procedural vegetation: spruces, broadleaf trees, bushes and grass tufts built from alpha-tested
// cards (generated needle / leaf / grass textures), with soft "volume" normals, per-instance tint and
// a light wind sway. Everything is instanced: one draw call per (variant, LOD, part).
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------- tiny deterministic helpers
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash2 = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
/** Smooth 2D value noise in [0, 1]. */
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm2 = (x, z) => noise2(x, z) * 0.6 + noise2(x * 2.1 + 5.2, z * 2.1 - 3.1) * 0.3 + noise2(x * 4.3 - 1.7, z * 4.3 + 8.4) * 0.1;

/** Poisson disk sampling (Bridson): points spread at random over a rectangle, never closer than dist, with no gaps. */
export function poissonDisk(x0, z0, w, d, dist, r, tries = 14) {
  const c = dist / Math.SQRT2, nx = Math.ceil(w / c), nz = Math.ceil(d / c), grid = new Int32Array(nx * nz).fill(-1), pts = [], live = [];
  const add = (x, z) => { grid[Math.floor(z / c) * nx + Math.floor(x / c)] = pts.length; live.push(pts.length); pts.push([x, z]); };
  const free = (x, z) => {
    if (x < 0 || z < 0 || x >= w || z >= d) return false;
    const i = Math.floor(x / c), j = Math.floor(z / c);
    for (let b = Math.max(0, j - 2); b <= Math.min(nz - 1, j + 2); b++) for (let a = Math.max(0, i - 2); a <= Math.min(nx - 1, i + 2); a++) {
      const q = grid[b * nx + a];
      if (q >= 0 && (pts[q][0] - x) ** 2 + (pts[q][1] - z) ** 2 < dist * dist) return false;
    }
    return true;
  };
  add(r() * w * 0.999, r() * d * 0.999);
  while (live.length) {
    const k = (r() * live.length) | 0, [px, pz] = pts[live[k]];
    let found = false;
    for (let t = 0; t < tries && !found; t++) {
      const a = r() * 6.2832, l = dist * (1 + r()), x = px + Math.cos(a) * l, z = pz + Math.sin(a) * l;
      if (free(x, z)) { add(x, z); found = true; }
    }
    if (!found) { live[k] = live[live.length - 1]; live.pop(); }
  }
  return pts.map(([x, z]) => [x + x0, z + z0]);
}
/** The same rule for points that come one by one (dart throwing): true, and remembered, if nothing taken is closer than dist. */
export function spaced(dist) {
  const cells = new Map();
  return (x, z) => {
    const i = Math.floor(x / dist), j = Math.floor(z / dist);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(`${i + a},${j + b}`) ?? []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < dist * dist) return false;
    const k = `${i},${j}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push([x, z]);
    return true;
  };
}

// ---------------------------------------------------------------- card geometry builder
export class Cards {
  constructor(seed = 1) { this.p = []; this.n = []; this.uv = []; this.i = []; this.c = []; this.k = []; this.r = rng(seed * 7 + 3); }
  /** Quad a-b-c-d (counter-clockwise), uv per corner, normals from nrm(vertex), ambient occlusion from ao(vertex). */
  quad(a, b, c, d, uvs, nrm, ao = () => 1) {
    const base = this.p.length / 3;
    const rnd = this.r();                     // one random per card (seasonal leaf colour / leaf fall)
    for (const [k, v] of [a, b, c, d].entries()) {
      this.p.push(v.x, v.y, v.z);
      const nn = nrm(v);
      this.n.push(nn.x, nn.y, nn.z);
      this.uv.push(uvs[k * 2], uvs[k * 2 + 1]);
      const o = ao(v);
      this.c.push(o, o, o);
      this.k.push(rnd);
    }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute("aRnd", new THREE.Float32BufferAttribute(this.k, 1));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Spruce of unit height: drooping branch sprays in whorls + dense core + leader. */
function spruceGeo(seed, lod) {
  const r = rng(seed), C = new Cards(seed);
  const whorls = lod ? 12 : 24, per = lod ? 6 : 8;
  const crownBase = 0.08 + r() * 0.06, Rmax = 0.2 + r() * 0.06;
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls;
    const y = crownBase + t * (0.97 - crownBase);
    const R = Rmax * Math.pow(1 - t, 0.9) + 0.034;
    const off = w * 2.399 + r();
    for (let k = 0; k < per; k++) {
      const a = off + (k / per) * Math.PI * 2 + (r() - 0.5) * 0.4;
      const pitch = 0.18 + r() * 0.3 + (1 - t) * 0.15 - t * t * 0.6;   // lower branches droop, the top ones reach up
      const len = (R * (0.85 + r() * 0.3)) / Math.cos(pitch);
      const d = V(Math.cos(a) * Math.cos(pitch), -Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
      const side = V(-Math.sin(a), 0, Math.cos(a));
      const roll = (r() - 0.5) * 0.9;
      const wv = side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(UP, Math.sin(roll)).normalize();
      const h = len * 0.4;
      const b0 = V(0, y, 0).addScaledVector(d, 0.01), tip = b0.clone().addScaledVector(d, len);
      const nrm = (v) => V(v.x, 0, v.z).normalize().multiplyScalar(0.8).add(V(0, 0.75 - t * 0.2, 0)).normalize();
      const ao = (v) => (0.45 + 0.55 * Math.min(1, Math.hypot(v.x, v.z) / (R + 1e-3))) * (0.78 + 0.32 * t);
      C.quad(b0.clone().addScaledVector(wv, -h * 0.5), tip.clone().addScaledVector(wv, -h), tip.clone().addScaledVector(wv, h), b0.clone().addScaledVector(wv, h * 0.5),
        [0, 0, 1, 0, 1, 1, 0, 1], nrm, ao);
    }
  }
  // the leader: crossed upright sprays close the tip
  for (let k = 0; k < 2; k++) {
    const a = k * Math.PI / 2 + r(), s = V(Math.cos(a) * 0.034, 0, Math.sin(a) * 0.034);
    C.quad(V(0, 0.84, 0).sub(s), V(0, 1.02, 0).sub(s), V(0, 1.02, 0).add(s), V(0, 0.84, 0).add(s), [0, 0, 1, 0, 1, 1, 0, 1], (v) => V(v.x * 8, 0.6, v.z * 8).normalize(), () => 1);
  }
  // dense core: a few vertical crossed cards along the trunk (blocks see-through, reads as a dark interior)
  for (let k = 0; k < 0; k++) {   // (core cards disabled: they read as flat sheets)
    const a = (k / 3) * Math.PI + r();
    const s = V(Math.cos(a), 0, Math.sin(a)), Rc = Rmax * 0.5;
    const nrm = (v) => V(v.x, 0.4, v.z).normalize();
    const ao = (v) => 0.4 + 0.3 * v.y;
    C.quad(V(0, crownBase, 0).addScaledVector(s, -Rc), V(0, crownBase, 0).addScaledVector(s, Rc), V(0, 1, 0).addScaledVector(s, 0.01), V(0, 1, 0).addScaledVector(s, -0.01),
      [0.25, 0.25, 0.25, 0.75, 0.95, 0.52, 0.95, 0.48], nrm, ao);
  }
  return C.geometry();
}

/** Bush crown: leaf-cluster cards on an irregular ellipsoid. */
function bushCrownGeo(seed) {
  const r = rng(seed), C = new Cards(seed);
  const cy = 0.6 + r() * 0.06, rx = 0.26 + r() * 0.06, ry = 0.26 + r() * 0.05, rz = rx * (0.85 + r() * 0.3);
  const n = 80;
  // a few sub-lobes make the crown irregular
  const lobes = Array.from({ length: 4 }, () => V((r() - 0.5) * rx, cy + (r() - 0.3) * ry * 0.8, (r() - 0.5) * rz));
  for (let i = 0; i < n; i++) {
    const lobe = lobes[i % lobes.length];
    const u = r() * 2 - 1, phi = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    const dir = V(s * Math.cos(phi), Math.abs(u) * (u > -0.4 ? 1 : -0.6), s * Math.sin(phi)).normalize();
    const k = 0.45 + r() * 0.55;
    const c = V(lobe.x + dir.x * rx * k * 0.85, lobe.y + dir.y * ry * k * 0.8, lobe.z + dir.z * rz * k * 0.85);
    const size = 0.17 * (0.8 + r() * 0.4);
    const nrmCard = dir.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.2)).normalize();
    const t1 = V(0, 1, 0).cross(nrmCard); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize();
    const t2 = nrmCard.clone().cross(t1).normalize();
    const rot = r() * Math.PI * 2, ca = Math.cos(rot) * size, sa = Math.sin(rot) * size;
    const ax = t1.clone().multiplyScalar(ca).addScaledVector(t2, sa), ay = t1.clone().multiplyScalar(-sa).addScaledVector(t2, ca);
    const crownC = V(0, cy, 0);
    const nrm = (v) => v.clone().sub(crownC).normalize().add(V(0, 0.35, 0)).normalize();
    const ao = (v) => {
      const q = v.clone().sub(crownC);
      const rad = Math.min(1.15, Math.hypot(q.x / rx, q.y / ry, q.z / rz));
      return Math.min(1.1, 0.42 + 0.5 * rad + 0.18 * (q.y / ry));
    };
    C.quad(c.clone().sub(ax).sub(ay), c.clone().add(ax).sub(ay), c.clone().add(ax).add(ay), c.clone().sub(ax).add(ay), [0, 0, 1, 0, 1, 1, 0, 1], nrm, ao);
  }
  return C.geometry();
}

/** Wood of one branch: a tapered tube from a to b. The trunk also gets a root flare and bark ridges (displaced). */
function limbGeo(a, b, r0, r1, sides, trunk = false) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, sides, trunk ? 5 : 1, true);
  g.translate(0, len / 2, 0);
  if (trunk) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / len, ang = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.75 * Math.pow(1 - y, 5) * (1 + 0.45 * Math.cos(ang * 5)) + 0.1 * Math.sin(ang * 3 + y * 5);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
  }
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()));
  g.translate(a.x, a.y, a.z);
  return g;
}

/**
 * Fractal broadleaf tree of unit height. One rule, applied to its own result: a branch splits into two or
 * three thinner, shorter copies of itself, turned by the golden angle and bent towards the light. The leaf
 * cards grow on the last generations, so the crown follows the branches (and winter shows them bare).
 */
function fractalTreeGeo(seed, lod) {
  const r = rng(seed), depth = lod ? 2 : 4, limbs = [], tips = [];
  const spread = 0.6 + r() * 0.16;
  const grow = (from, dir, len, rad, gen, spin) => {
    const to = from.clone().addScaledVector(dir, len);
    const end = rad * (gen === 0 ? 0.68 : 0.6);
    limbs.push([from, to, rad, end, gen]);
    if (gen >= depth - 1) tips.push([to, gen]);
    if (gen === depth) return;
    const n = gen < 2 ? 3 : 2;
    const side = V(1, 0, 0).cross(dir); if (side.lengthSq() < 1e-3) side.set(0, 0, 1); side.normalize();
    for (let i = 0; i < n; i++) {
      const az = spin + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
      const d = dir.clone().applyAxisAngle(side.clone().applyAxisAngle(dir, az), spread * (0.75 + r() * 0.5));
      d.y += 0.16; d.normalize();
      // children leave the parent a little below its end, so the forks are staggered
      grow(from.clone().lerp(to, 1 - r() * (gen === 0 ? 0.25 : 0.12)), d, len * (gen === 0 ? 0.62 : 0.74) * (0.85 + r() * 0.3), end * 0.86, gen + 1, az + 2.399);
    }
  };
  grow(V(0, 0, 0), V((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08).normalize(), 0.36, 0.024, 0, r() * 6);

  // scale to unit height (crown included)
  const card = lod ? 0.2 : 0.13;
  const k = (1 - card * 0.8) / Math.max(...tips.map(([p]) => p.y));
  const sides = lod ? [6, 4, 3] : [10, 6, 5, 4, 3];
  const trunk = mergeGeometries(limbs.map(([a, b, r0, r1, gen]) => limbGeo(a.clone().multiplyScalar(k), b.clone().multiplyScalar(k), r0, r1, sides[gen], gen === 0 && !lod)));
  const uv = trunk.attributes.uv, p = trunk.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, p.getY(i) * 16);   // ~1 m bark tile on a 16 m tree

  const pts = tips.map(([q]) => q.clone().multiplyScalar(k));
  const box = new THREE.Box3().setFromPoints(pts), mid = box.getCenter(V(0, 0, 0)), half = box.getSize(V(0, 0, 0)).multiplyScalar(0.5).addScalar(card * 0.6);
  const C = new Cards(seed), per = lod ? 3 : 1.6;
  const nrm = (v) => v.clone().sub(mid).normalize().add(V(0, 0.35, 0)).normalize();
  const ao = (v) => {
    const q = v.clone().sub(mid);
    return Math.min(1.1, 0.42 + 0.5 * Math.min(1.15, Math.hypot(q.x / half.x, q.y / half.y, q.z / half.z)) + 0.18 * (q.y / half.y));
  };
  for (const q of pts) for (let i = 0; i < per; i++) {
    if (per - i < 1 && r() > per - i) break;
    const size = card * (0.8 + r() * 0.45);
    const c = q.clone().add(V(r() - 0.5, r() - 0.4, r() - 0.5).multiplyScalar(card * 0.9));
    const face = q.clone().sub(mid).normalize().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.2)).normalize();
    const t1 = V(0, 1, 0).cross(face); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize();
    const t2 = face.clone().cross(t1).normalize();
    const rot = r() * Math.PI * 2, ca = Math.cos(rot) * size, sa = Math.sin(rot) * size;
    const ax = t1.clone().multiplyScalar(ca).addScaledVector(t2, sa), ay = t1.clone().multiplyScalar(-sa).addScaledVector(t2, ca);
    C.quad(c.clone().sub(ax).sub(ay), c.clone().add(ax).sub(ay), c.clone().add(ax).add(ay), c.clone().sub(ax).add(ay), [0, 0, 1, 0, 1, 1, 0, 1], nrm, ao);
  }
  return { foliage: C.geometry(), trunk };
}

/** Spruce trunk (bark UVs: u around, v in metres / 1 m tile once scaled). */
function spruceTrunkGeo() {
  const g = new THREE.CylinderGeometry(0.003, 0.02, 0.88, 7, 1, true);
  g.translate(0, 0.44, 0);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, p.getY(i) * 16);
  return g;
}

/** Grass tuft / fern: three crossed vertical cards, unit size. */
function tuftGeo() {
  const C = new Cards(5);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const s = V(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
    const nrm = () => V(0, 1, 0);
    C.quad(s.clone().negate(), s.clone(), s.clone().add(V(0, 1, 0)), s.clone().negate().add(V(0, 1, 0)), [0, 1, 1, 1, 1, 0, 0, 0], nrm, (v) => 0.7 + 0.3 * v.y);
  }
  return C.geometry();
}

// ---------------------------------------------------------------- materials
export const windUniform = { value: 0 };          // wind phase (advances faster in strong wind)
/** Wind strength 0 (calm) … 1 (storm); 0.3 is a light breeze. */
export const windAmp = { value: 0.3 };

/** Seasonal look per foliage kind (driven by seasons.js): tint, autumn colour, leaf fall, blossom, snow. */
const seasonSet = () => ({ uTint: { value: new THREE.Color(1, 1, 1) }, uDry: { value: 0 }, uBare: { value: 0 }, uBloom: { value: 0 }, uSnow: { value: 0 } });
export const foliageSeason = { needle: seasonSet(), leaf: seasonSet(), grass: seasonSet() };
/** Trees that always turn golden yellow in autumn, by where they stand (x, z). */
export const goldenTrees = { value: [new THREE.Vector2(1e6, 0), new THREE.Vector2(1e6, 0)] };
const KIND = { needle: 0, leaf: 1, grass: 2 };

export function foliageMaterial({ map, alphaMap }, { flutter = 0, sway = 0.012, alphaTest = 0.45, kind = "leaf" } = {}) {
  const S = foliageSeason[kind];
  const m = new THREE.MeshStandardMaterial({ map, alphaMap, alphaTest, vertexColors: true, side: THREE.DoubleSide, roughness: 0.88, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windUniform;
    sh.uniforms.uWindAmp = windAmp;
    sh.uniforms.uGolden = goldenTrees;
    Object.assign(sh.uniforms, S);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;\nuniform float uWindAmp;\nuniform float uBare;\nuniform vec2 uGolden[2];\nvarying float vGold;\nattribute float aRnd;\nvarying float vRnd;\nvarying float vThin;\nvarying float vInst;\nvarying float vUp;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
#else
  vec2 ip = vec2(0.0);
#endif
  float ph = dot(ip, vec2(0.13, 0.17));
  // gusts roll across the forest as a travelling wave; strength scales sway, flutter and a steady lean
  float gust = 0.75 + 0.45 * sin(uWind * 0.35 - dot(ip, vec2(0.045, 0.03)));
  float amp = (0.25 + uWindAmp * 2.5) * gust;
  float sw = (sin(uWind * 0.9 + ph) * 0.65 + sin(uWind * 2.3 + ph * 1.7) * 0.25) * amp;
  float hh = transformed.y * transformed.y;
  float lean = uWindAmp * uWindAmp * gust * 1.6;
  transformed.x += (sw + lean) * ${sway.toFixed(4)} * hh;
  transformed.z += (sw * 0.6 + lean * 0.35) * ${sway.toFixed(4)} * hh;
  transformed += normal * sin(uWind * 5.0 + position.x * 41.0 + position.z * 37.0 + ph) * ${flutter.toFixed(4)} * (0.4 + uWindAmp * 3.0);
  vRnd = aRnd;
  vGold = step(min(distance(ip, uGolden[0]), distance(ip, uGolden[1])), 0.3);
  vInst = fract(sin(dot(ip, vec2(12.9898, 78.233))) * 43758.5453);
  vUp = normal.y;
  vThin = clamp(color.r * 1.25 - 0.35, 0.0, 1.0);          // the outer leaves have the least behind them
  if (aRnd < uBare) transformed = vec3(0.0);   // fallen leaves: the card collapses (degenerate, never rasterised)`);
    // the same soft "volume" normal on both faces of a card (no dark back faces)
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define SEASON_KIND ${KIND[kind]}
#define SOFT_LEAF
uniform vec3 uTint;
uniform float uDry, uBare, uBloom, uSnow;
varying float vThin;
varying float vGold;
varying float vRnd;
varying float vInst;
varying float vUp;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  {
    vec3 c = diffuseColor.rgb * uTint;
    float lum = dot(c, vec3(0.299, 0.587, 0.114));
  #if SEASON_KIND == 1
    // autumn: each tree gets its own mix of gold, orange, red and brown; a few turn late
    float p = fract(vInst * 2.7 + vRnd * 0.45);
    if (vGold > 0.5) p = vRnd < 0.84 ? 0.7 : 0.1;
    vec3 a = p < 0.3 ? vec3(1.0, 0.55, 0.08) : p < 0.55 ? vec3(0.92, 0.22, 0.06) : p < 0.85 ? vec3(0.96, 0.76, 0.16) : vec3(0.55, 0.3, 0.12);
    float dry = uDry * smoothstep(0.0, 0.3, max(vInst, vGold) + vRnd * 0.25);
    c = mix(c, a * (lum * 2.3 + 0.04), dry);
    // spring: blossom on some trees (pink or white)
    float bl = uBloom * step(0.55, vInst) * step(0.45, vRnd);
    c = mix(c, mix(vec3(1.0, 0.8, 0.87), vec3(1.0, 0.97, 0.94), step(0.8, vInst)) * (lum * 1.35 + 0.3), bl * 0.9);
    // winter: what stays on the bare crown reads as twigs and dead leaves
    c = mix(c, vec3(0.24, 0.2, 0.17) * (lum * 1.6 + 0.45), smoothstep(0.5, 0.9, uBare));
  #elif SEASON_KIND == 2
    c = mix(c, vec3(0.8, 0.67, 0.4) * (lum * 1.8 + 0.16), uDry * (0.55 + 0.45 * vRnd));   // straw
  #endif
    // snow lies on the upward-facing sprays; each tree carries a different load, the lit texels take it first
    float sn = uSnow * smoothstep(0.32, 0.7, vUp + (vRnd - 0.5) * 0.6) * (0.55 + 0.45 * vInst) * smoothstep(0.01, 0.1, lum);
    c = mix(c, vec3(0.9, 0.93, 0.98) * (0.85 + lum * 0.6), clamp(sn, 0.0, 0.85));
    diffuseColor.rgb = c;
  }`)
      // subsurface scattering: a leaf is thin, so sunlight that lands on its far side comes through, warmer and yellower
      .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float wrap = saturate( 0.35 - 0.65 * dot( geometryNormal, directLight.direction ) );
  float glow = pow( saturate( dot( geometryViewDir, - normalize( directLight.direction + geometryNormal * 0.3 ) ) ), 3.0 );
  vec3 leaf = material.diffuseColor * vec3( 1.2, 1.12, 0.5 );
  reflectedLight.directDiffuse += directLight.color * leaf * RECIPROCAL_PI * ( wrap * 0.55 + glow * 2.6 ) * ( 0.25 + 0.75 * vThin ) * ( 1.0 - 0.7 * uSnow );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`)
      .replace("#include <normal_fragment_begin>",
        THREE.ShaderChunk.normal_fragment_begin.replace("float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;", "float faceDirection = 1.0;"));
  };
  m.customProgramCacheKey = () => `foliage${flutter}${sway}${alphaTest}${kind}`;
  return m;
}

// ---------------------------------------------------------------- instancing
const TILE = 90;   // metres
const leafy = [];
/** Nearest trees first, so that what they hide is skipped. (three takes every tile for equally far: their origin is the same.) */
export function orderTrees(eye) {
  for (const o of leafy) o.renderOrder = -0.9 + Math.min(0.8, Math.max(0, o.boundingSphere.center.distanceTo(eye) - o.boundingSphere.radius) * 1e-3);
}
export class Batch {
  constructor(geo, mat, { shadow = false } = {}) { this.geo = geo; this.mat = mat; this.shadow = shadow; this.items = []; }
  add(m, color) { this.items.push([m, color]); }
  build(parent) {
    // one mesh per tile of ground, so the woods outside the view are culled instead of drawn
    const tiles = new Map();
    for (const it of this.items) {
      const e = it[0].elements, k = `${Math.floor(e[12] / TILE)},${Math.floor(e[14] / TILE)}`;
      if (!tiles.has(k)) tiles.set(k, []);
      tiles.get(k).push(it);
    }
    for (const items of tiles.values()) {
      const im = new THREE.InstancedMesh(this.geo, this.mat, items.length);
      items.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (c) im.setColorAt(i, c); });
      im.castShadow = this.shadow;
      im.receiveShadow = this.shadow;
      im.computeBoundingSphere();
      if (this.mat.alphaTest) leafy.push(im);
      parent.add(im);
    }
  }
}

/**
 * Build the vegetation.
 *  outside(x, z): signed distance outside the cleared site (> 0 = forest)
 *  isGrass(x, z): true on open grass (cleared, unpaved)
 *  height(x, z):  terrain height offset (forest hills)
 *  nearRadius:    detailed trees up to here, simpler ones beyond; tufts: how many grass tufts to try
 *  clear(x, z):   true where nothing may grow (the rest of the forest stays as it is); ornamental ones marked `keep` do
 *  ornamental:    [{ x, z, kind: "broadleaf" | "spruce" | "bush", h }] park trees near the buildings (cast shadows)
 */
export function createVegetation({ tex, y0, outside, isGrass, height, ornamental = [], center = [0, 10], radius = 215, nearRadius = 85, tufts = 4200, tuftShade = 1, tuftBox = [center[0] - 95, center[1] - 70, 190, 150], density = 1, shadowRadius = 0, clear = () => false, conifers = 0.42, focus = center }) {
  const group = new THREE.Group();
  group.name = "vegetation";
  const needles = tex.needles, leaves = tex.leaves, tuftT = tex.tuft;
  for (const set of [needles, leaves, tuftT]) for (const t of [set.map, set.alphaMap]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; }
  const bark = tex.bark;
  bark.repeat(2, 1);

  const matNeedle = foliageMaterial(needles, { sway: 0.01, kind: "needle" });
  const matLeaf = foliageMaterial(leaves, { flutter: 0.0025, sway: 0.014, kind: "leaf" });
  const matTuft = foliageMaterial(tuftT, { sway: 0.05, alphaTest: 0.4, kind: "grass" });
  const matBark = new THREE.MeshStandardMaterial({ ...bark.props(0.8), color: 0xb8aa9a, roughness: 1 });
  const matBirch = new THREE.MeshStandardMaterial({ ...bark.props(0.5), color: 0xe9e6de, roughness: 0.9 });

  // variants (geometry is built once per variant + LOD)
  const variants = { spruce: [], broadleaf: [], bush: [] };
  for (let v = 0; v < 3; v++) {
    for (const lod of [0, 1]) {
      const f = spruceGeo(11 + v * 7, lod);
      (variants.spruce[v] ||= [])[lod] = { foliage: f, trunk: spruceTrunkGeo() };
    }
  }
  for (let v = 0; v < 3; v++) {
    for (const lod of [0, 1]) {
      (variants.broadleaf[v] ||= [])[lod] = { ...fractalTreeGeo(41 + v * 13, lod), birch: v === 2 };
    }
  }
  const bushGeo = (() => {
    const g = bushCrownGeo(71);
    g.translate(0, -0.3, 0);   // crown sits on the ground
    g.scale(1.6, 1.6, 1.6);
    return g;
  })();

  const batches = new Map(), trees = [];
  const nowhere = { add() {} };
  let skip = false;
  const batch = (key, geo, mat, shadow) => {
    if (skip) return nowhere;
    const k = key + (shadow ? ":s" : "");
    if (!batches.has(k)) batches.set(k, new Batch(geo, mat, { shadow }));
    return batches.get(k);
  };
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const col = (h, s, l) => new THREE.Color().setHSL(h, s, l);
  const place = (kind, x, z, h, r, lod, shadow, keep = false) => {
    skip = !keep && clear(x, z);
    const y = y0 + height(x, z) - 0.05;
    Q.setFromAxisAngle(UP, r() * Math.PI * 2);
    if (kind === "bush") {
      S.set(h * (0.9 + r() * 0.4), h, h * (0.9 + r() * 0.4));
      M4.compose(P.set(x, y, z), Q, S);
      batch("bush", bushGeo, matLeaf, shadow).add(M4.clone(), col(0.24 + r() * 0.06, 0.25 + r() * 0.2, 0.62 + r() * 0.2));
      return;
    }
    if (!skip) trees.push({ x, z, h, kind });
    const v = (r() * 3) | 0, vv = variants[kind][v][lod];
    S.set(h * (0.9 + r() * 0.25), h, h * (0.9 + r() * 0.25));
    M4.compose(P.set(x, y, z), Q, S);
    const tint = kind === "spruce" ? col(0.3 + r() * 0.05, 0.2 + r() * 0.2, 0.58 + r() * 0.2) : vv.birch ? col(0.2 + r() * 0.05, 0.35, 0.7 + r() * 0.15) : col(0.22 + r() * 0.08, 0.3 + r() * 0.2, 0.62 + r() * 0.2);
    batch(`${kind}${v}f${lod}`, vv.foliage, kind === "spruce" ? matNeedle : matLeaf, shadow).add(M4.clone(), tint);
    batch(`${kind}${v}t${lod}`, vv.trunk, vv.birch ? matBirch : matBark, shadow).add(M4.clone(), null);
  };

  // ---- forest: Poisson disk (even but never in rows, no two trunks in one spot), organic edge from outside() + noise
  const r = rng(2024);
  const step = 5.6 / Math.sqrt(density);
  const [cx, cz] = center;
  {
    for (const [px, pz] of poissonDisk(cx - radius, cz - radius, radius * 2, radius * 2, step * 0.83, r)) {
      if (Math.hypot(px - cx, pz - cz) > radius) continue;
      const dc = Math.min(...(focus[0].length ? focus : [[...focus, 0]]).map(([fx, fz, far]) => Math.hypot(px - fx, pz - fz) + far));      // detail and shadows fall off from here
      const d = outside(px, pz) + (fbm2(px * 0.05, pz * 0.05) - 0.5) * 14;
      if (d < 1) continue;
      const lod = dc < nearRadius ? 0 : 1;
      if (dc > 125 && r() < 0.3) continue;       // thinner far away (the haze closes the gaps)
      if (d < 7) {                                // forest edge: bushes, young trees, birches
        const k = r();
        if (k < 0.4) place("bush", px, pz, 1.4 + r() * 1.4, r, 0, false);
        else if (k < 0.75) place("broadleaf", px, pz, 7 + r() * 7, r, lod, dc < shadowRadius);
        else place("spruce", px, pz, 8 + r() * 8, r, lod, dc < shadowRadius);
        if (r() < 0.5) place("bush", px + (r() - 0.5) * 3, pz + (r() - 0.5) * 3, 1.0 + r() * 1.2, r, 0, false);
        continue;
      }
      if (r() < 0.1) continue;                    // small glades
      const mix = fbm2(px * 0.02 + 30, pz * 0.02);  // stands of spruce vs broadleaf
      if (mix > conifers || r() < 0.25) place("spruce", px, pz, 13 + r() * 11, r, lod, dc < shadowRadius);
      else place("broadleaf", px, pz, 11 + r() * 8, r, lod, dc < shadowRadius);
      if (lod === 0 && r() < 0.18) place("bush", px + (r() - 0.5) * 4, pz + (r() - 0.5) * 4, 0.9 + r(), r, 0, false);
    }
  }
  // ---- park trees near the buildings (they cast shadows)
  for (const o of ornamental) place(o.kind, o.x, o.z, o.h, r, 0, true, o.keep);

  // ---- grass tufts on the open grass, ferns / tufts along the forest floor edge
  const tg = tuftGeo();
  // Poisson disk again, set closer than needed and then thinned in patches, so the grass stands in loose clumps
  for (const [x, z] of poissonDisk(...tuftBox, Math.sqrt((0.7 * tuftBox[2] * tuftBox[3]) / (tufts * 1.9)), r, 8)) {
    if (r() > smoothstep(0.3, 0.72, noise2(x * 0.17 + 9, z * 0.17)) * 1.05) continue;
    const d = outside(x, z);
    const onGrass = isGrass(x, z), onEdge = d > 0 && d < 30;
    if (!onGrass && !onEdge) continue;
    const s = onGrass ? 0.25 + r() * 0.35 : 0.35 + r() * 0.45;
    Q.setFromAxisAngle(UP, r() * Math.PI);
    M4.compose(P.set(x, y0 + height(x, z) - 0.02, z), Q, S.set(s * (1 + r() * 0.6), s, s * (1 + r() * 0.6)));
    skip = clear(x, z, true);
    batch("tuft", tg, matTuft, false).add(M4.clone(), (onGrass ? col(0.22 + r() * 0.06, 0.35, 0.6 + r() * 0.25) : col(0.25 + r() * 0.05, 0.3, 0.45 + r() * 0.2)).multiplyScalar(tuftShade));
  }

  for (const b of batches.values()) b.build(group);
  let last = null;
  return {
    group, trees,
    update(t) {
      const dt = last === null ? 0 : Math.min(0.1, t - last);
      last = t;
      windUniform.value += dt * (0.55 + windAmp.value * 1.9);
    },
  };
}
