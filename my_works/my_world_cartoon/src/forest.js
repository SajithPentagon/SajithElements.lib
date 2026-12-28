// Cartoon vegetation: ball trees, bell-shaped firs, bushes with flowers and fat grass tufts, all solid shapes with a felt-like
// surface, their own colour and a soft sway. Everything is instanced: one draw call per (variant, LOD, part).
import * as THREE from "three";
import { plastic } from "./toon.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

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

// ---------------------------------------------------------------- shapes: everything is solid and round, like modelled clay
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

/** Finish a piece for the foliage material: shade (vertex colour) from y0 (dark) to y1 (light), one random number per piece. */
export function piece(g, rnd, shade = () => 1) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new Float32Array(p.count).fill(rnd);
  for (let i = 0; i < p.count; i++) { const v = shade(p.getX(i), p.getY(i), p.getZ(i)); c.set([v, v, v], i * 3); }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(k, 1));
  g.deleteAttribute("uv");
  return g;
}
/** A soft ball, a little uneven, darker underneath. */
export function ball(x, y, z, rx, ry, rz, detail, r, low = 0.62, lump = 0.015) {
  const g0 = new THREE.IcosahedronGeometry(1, detail); g0.deleteAttribute("uv");
  const g = mergeVertices(g0, 1e-4), p = g.attributes.position, n = g.attributes.normal, s = r() * 9, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + lump * Math.sin(v.x * 3.1 + s) * Math.cos(v.y * 2.7 - s) * Math.sin(v.z * 3.3 + s * 2);
    p.setXYZ(i, x + v.x * rx * k, y + v.y * ry * k, z + v.z * rz * k);
    v.set(v.x / rx, v.y / ry, v.z / rz).normalize(); n.setXYZ(i, v.x, v.y, v.z);
  }
  return piece(g, r(), (_, py) => low + (1 - low) * smoothstep(-0.9, 0.5, (py - y) / ry));
}
/** Trunk: a thick stem with soft rings, wider at the foot; curve(t) may bend it. */
export function trunkGeo(h, r0, r1, { rings = 5, sides = 9, curve = null, deep = 0.04 } = {}) {
  const g = new THREE.CylinderGeometry(1, 1, 1, sides, rings * 2, true), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, row = Math.round(t * rings * 2), k = (r0 + (r1 - r0) * t) * (1 + 0.5 * Math.pow(1 - t, 6)) * (row % 2 ? 1 + deep : 1 - deep), [ox, oz] = curve ? curve(t) : [0, 0], tone = row % 2 ? 1 : 1 - deep * 5;
    p.setXYZ(i, p.getX(i) * k + ox, t * h, p.getZ(i) * k + oz);
    c.set([tone, tone, tone], i * 3);
  }
  g.computeVertexNormals();
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  g.deleteAttribute("uv");
  return g;
}

/** Broadleaf trees of unit height: 0, 1: balls stacked like a clipped hedge; 2: a cloud of balls on a pale stem. */
function roundTree(kind, lod) {
  const r = rng(41 + kind * 13), d = lod ? 1 : 3, L = [];
  if (kind === 0) for (const [y, rad] of [[0.36, 0.215], [0.555, 0.19], [0.735, 0.155], [0.89, 0.115]]) L.push(ball((r() - 0.5) * 0.02, y, (r() - 0.5) * 0.02, rad, rad * 0.66, rad, d, r));
  else if (kind === 1) for (const [y, rad] of [[0.45, 0.26], [0.69, 0.215], [0.885, 0.15]]) L.push(ball((r() - 0.5) * 0.03, y, (r() - 0.5) * 0.03, rad, rad * 0.74, rad, d, r));
  else {
    L.push(ball(0, 0.69, 0, 0.235, 0.24, 0.235, d, r));
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + r() * 0.4, q = 0.145 + r() * 0.03; L.push(ball(Math.cos(a) * 0.185, 0.56 + (i % 2) * 0.13 + r() * 0.04, Math.sin(a) * 0.185, q, q * 0.95, q, lod ? 1 : 2, r)); }
    L.push(ball(0.03, 0.89, 0.02, 0.135, 0.11, 0.135, lod ? 1 : 2, r));
  }
  return { foliage: mergeGeometries(L), trunk: trunkGeo(0.46, 0.03, 0.021, { sides: lod ? 6 : 10 }) };
}
/** Fir of unit height: three or four plump bells, one over the other. */
function firTree(kind, lod) {
  const r = rng(11 + kind * 7), tiers = 3 + (kind % 2), prof = [], seg = lod ? 9 : 20, L = [];
  for (let i = 0; i < tiers; i++) {
    const y0 = 0.13 + i * (0.62 / tiers), rad = 0.235 * (1 - i * (0.62 / tiers)) + 0.015 * kind, h = (i === tiers - 1 ? 1.0 - y0 : 0.40), pts = [];
    for (const [a, b] of lod ? [[0.2, 0.06], [0.98, 0.0], [0.86, 0.22], [0.42, 0.66], [0.0, 1]] : [[0.2, 0.08], [0.78, -0.02], [0.96, 0.01], [1, 0.07], [0.94, 0.17], [0.76, 0.36], [0.52, 0.6], [0.28, 0.83], [0.1, 0.96], [0, 1]]) pts.push(new THREE.Vector2(rad * a, y0 + h * b));
    const g = new THREE.LatheGeometry(pts, seg);
    L.push(piece(g, r(), (x, y, z) => 0.5 + 0.5 * smoothstep(0.02, 0.6, (y - y0) / h * 0.75 + Math.hypot(x, z) / rad * 0.42)));
  }
  return { foliage: mergeGeometries(L), trunk: trunkGeo(0.3, 0.032, 0.026, { rings: 3, sides: lod ? 6 : 10 }) };
}
/** Bush: a heap of balls sitting on the ground, about as wide as it is high. */
function bushGeo() {
  const r = rng(71), L = [ball(0, 0.4, 0, 0.42, 0.42, 0.42, 2, r)];
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + r() * 0.5, q = 0.25 + r() * 0.07; L.push(ball(Math.cos(a) * 0.36, q * 0.8 + r() * 0.08, Math.sin(a) * 0.36, q, q, q, 2, r)); }
  return mergeGeometries(L);
}
/** The flowers of a bush: small daisies on its upper side. */
function flowersGeo() {
  const r = rng(72), L = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, up = 0.3 + r() * 0.6, d = V(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up));
    L.push(ball(d.x * 0.52, 0.3 + d.y * 0.5, d.z * 0.52, 0.055, 0.045, 0.055, 0, r, 0.9, 0));
  }
  return mergeGeometries(L);
}
/** A leaf that arches out from the middle: width along it, folded up a little at the edges. Two triangles per step. */
export function leafGeo(yaw, len, width, rise, drop, r, steps = 4, x = 0, y = 0, z = 0, teeth = 0) {
  const pos = [], nor = [], idx = [], c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, d = len * t, h = y + rise * t - drop * t * t, w = width * Math.pow(Math.sin(Math.PI * Math.min(0.999, 0.09 + 0.91 * t)), 0.7) * (teeth && i % 2 ? 1 - teeth : 1), sl = rise - 2 * drop * t, nl = Math.hypot(sl, len);
    for (const [k, up] of [[-1, 0], [0, 1], [1, 0]]) {
      pos.push(x + c * d - s * w * k, h + up * width * 0.24, z + s * d + c * w * k);
      const n = V((-sl / nl) * c - s * k * 0.55, len / nl, (-sl / nl) * s + c * k * 0.55).normalize(); nor.push(n.x, n.y, n.z);
    }
    if (i) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a - 3, a - 2, a, a - 2, a + 1, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return piece(g, r(), (px, py, pz) => 0.6 + 0.4 * smoothstep(0, 0.7, Math.hypot(px - x, pz - z) / len));
}
/** Grass tuft: a few fat blades, unit size. */
function tuftGeo() {
  const r = rng(5), L = [];
  for (let k = 0; k < 6; k++) L.push(leafGeo(k * 1.05 + r() * 0.4, 0.32 + r() * 0.16, 0.085, 1.15 + r() * 0.35, 0.45, r, 3));
  const g = mergeGeometries(L), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 1, n.getZ(i) * 0.3);
  return g;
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
const KIND = { needle: 0, leaf: 1, grass: 2, flower: 3 };

/** Solid foliage: instance colour, a felt-like surface, season colours, snow, wind. */
export function foliageMaterial({ sway = 0.012, kind = "leaf", fuzz = 1, side = THREE.FrontSide } = {}) {
  const S = foliageSeason[kind === "flower" ? "grass" : kind];
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 0.9, metalness: 0, envMapIntensity: 0.7 });
  m.userData.toon = m.userData.leafy = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, S, { uWind: windUniform, uWindAmp: windAmp, uGolden: goldenTrees });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;\nuniform float uWindAmp;\nuniform vec2 uGolden[2];\nvarying float vGold;\nattribute float aRnd;\nvarying float vRnd;\nvarying float vShade;\nvarying float vInst;\nvarying float vUp;\nvarying vec3 vFelt;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  vFelt = position * length(instanceMatrix[1].xyz);
#else
  vec2 ip = vec2(0.0);
  vFelt = position;
#endif
  float ph = dot(ip, vec2(0.13, 0.17));
  // gusts roll across the forest as a travelling wave; everything bounces a little, like rubber
  float gust = 0.75 + 0.45 * sin(uWind * 0.35 - dot(ip, vec2(0.045, 0.03)));
  float amp = (0.25 + uWindAmp * 2.5) * gust;
  float sw = (sin(uWind * 0.9 + ph) * 0.65 + sin(uWind * 2.3 + ph * 1.7) * 0.25) * amp;
  float hh = transformed.y * transformed.y;
  float lean = uWindAmp * uWindAmp * gust * 1.6;
  transformed.x += (sw + lean) * ${sway.toFixed(4)} * hh;
  transformed.z += (sw * 0.6 + lean * 0.35) * ${sway.toFixed(4)} * hh;
  transformed.y *= 1.0 + sin(uWind * 1.7 + ph * 2.0 + position.y * 3.0) * 0.006 * amp;
  vRnd = aRnd;
  vGold = step(min(distance(ip, uGolden[0]), distance(ip, uGolden[1])), 0.3);
  vInst = fract(sin(dot(floor(ip * 10.0), vec2(12.9898, 78.233))) * 43758.5453);
  vUp = normal.y;
  vShade = color.r;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define SOFT_LEAF
uniform vec3 uTint;
uniform float uDry, uBare, uBloom, uSnow;
varying float vShade, vGold, vRnd, vInst, vUp;
varying vec3 vFelt;
float feltHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float feltNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(feltHash(i), feltHash(i + vec3(1, 0, 0)), f.x), mix(feltHash(i + vec3(0, 1, 0)), feltHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(feltHash(i + vec3(0, 0, 1)), feltHash(i + vec3(1, 0, 1)), f.x), mix(feltHash(i + vec3(0, 1, 1)), feltHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float feltH = 0.0;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  {
    vec3 c = diffuseColor.rgb / max(vShade, 0.05) * uTint;
  #if ${KIND[kind]} == 1
    // autumn: most trees stay sage, the others turn olive, straw or a dusty tan, each tree one colour
    float p = fract(vInst * 7.31);
    vec3 a = p < 0.62 ? c * vec3(1.05, 1.0, 0.94) : p < 0.76 ? vec3(0.266, 0.292, 0.175) : p < 0.88 ? vec3(0.434, 0.371, 0.275) : p < 0.94 ? vec3(0.392, 0.323, 0.262) : vec3(0.258, 0.314, 0.195);
    if (vGold > 0.5) a = vec3(0.552, 0.456, 0.262);
    c = mix(c, a, uDry * (0.9 + 0.1 * vRnd));
    c = mix(c, mix(vec3(0.610, 0.456, 0.456), vec3(0.745, 0.651, 0.631), step(0.8, vInst)), uBloom * step(0.55, vInst) * 0.92);     // spring: pink trees
    c = mix(c, vec3(0.423, 0.479, 0.509), smoothstep(0.5, 0.9, uBare) * 0.55);
  #elif ${KIND[kind]} == 2
    c = mix(c, vec3(0.451, 0.440, 0.283), uDry * (0.25 + 0.35 * vRnd));
  #endif
    // felt: tufts of a lighter and a darker tone, finer ones close up
    ${fuzz ? `float w = max(length(dFdx(vFelt)), length(dFdy(vFelt)));
    float n1 = feltNoise(vFelt * 2.6), k1 = 1.0 - smoothstep(0.12, 0.34, w), k2 = 1.0 - smoothstep(0.03, 0.09, w);
    float n2 = k2 > 0.0 ? feltNoise(vFelt * 11.0) : 0.5;
    feltH = (n1 - 0.5) * 0.16 * k1 + (n2 - 0.5) * 0.07 * k2;
    c *= 1.0 + (n1 - 0.5) * 0.34 * k1 + (n2 - 0.5) * 0.42 * k2;` : ""}
    c *= mix(vec3(0.55, 0.62, 0.64), vec3(1.05, 1.03, 0.97), smoothstep(0.45, 1.0, vShade));                                  // shade turns cool, never black
    float sn = uSnow * smoothstep(0.0, 0.45, vUp + (vRnd - 0.5) * 0.3 + feltH);
    c = mix(c, vec3(0.92, 0.94, 0.96) * (0.8 + 0.2 * vShade), sn * 0.95);
    diffuseColor.rgb = c;
  }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  ${fuzz ? `{
    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
    float det = dot(px, r1) * faceDirection;
    normal = normalize(abs(det) * normal - sign(det) * (dFdx(feltH) * r1 + dFdy(feltH) * r2) * ${fuzz.toFixed(2)});
  }` : ""}`);
  };
  m.customProgramCacheKey = () => `felt${sway}${kind}${fuzz}`;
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
      if (this.mat.userData.leafy) leafy.push(im);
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
export function createVegetation({ tex, y0, outside, isGrass, height, ornamental = [], center = [0, 10], radius = 215, nearRadius = 85, tufts = 2600, tuftBox = [center[0] - 95, center[1] - 70, 190, 150], density = 1, shadowRadius = 0, clear = () => false, conifers = 0.42, focus = center }) {
  const group = new THREE.Group();
  group.name = "vegetation";
  const matNeedle = foliageMaterial({ sway: 0.01, kind: "needle", fuzz: 0 });
  const matLeaf = foliageMaterial({ sway: 0.014, kind: "leaf", fuzz: 0 });
  const matTuft = foliageMaterial({ sway: 0.05, kind: "grass", fuzz: 0, side: THREE.DoubleSide });
  const matFlower = foliageMaterial({ sway: 0.014, kind: "flower", fuzz: 0 });
  const matBark = plastic(0x8d7f70, 0.75, { vertexColors: true });
  const matBirch = plastic(0xd9d6cc, 0.75, { vertexColors: true });

  // variants (geometry is built once per variant + LOD)
  const variants = { spruce: [], broadleaf: [], bush: [] };
  for (let v = 0; v < 3; v++) for (const lod of [0, 1]) {
    (variants.spruce[v] ||= [])[lod] = firTree(v, lod);
    (variants.broadleaf[v] ||= [])[lod] = { ...roundTree(v, lod), birch: v === 2 };
  }
  const bush = bushGeo(), flowers = flowersGeo();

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
  const col = (h, s, l) => new THREE.Color().setHSL(h, s, l, THREE.SRGBColorSpace);
  const place = (kind, x, z, h, r, lod, shadow, keep = false) => {
    skip = !keep && clear(x, z);
    const y = y0 + height(x, z) - 0.05;
    Q.setFromAxisAngle(UP, r() * Math.PI * 2);
    if (kind === "bush") {
      S.set(h * (0.9 + r() * 0.4), h, h * (0.9 + r() * 0.4));
      M4.compose(P.set(x, y, z), Q, S);
      const hue = r(), warm = r();
      batch("bush", bush, matLeaf, shadow).add(M4.clone(), col(0.27 + hue * 0.06, 0.14, 0.38 + warm * 0.08));
      if (hue > 0.45) batch("flowers", flowers, matFlower, false).add(M4.clone(), warm < 0.6 ? new THREE.Color(0xe6d9b0) : warm < 0.8 ? new THREE.Color(0xf2f2ee) : new THREE.Color(0xd8bdbd));
      return;
    }
    if (!skip) trees.push({ x, z, h, kind });
    const v = (r() * 3) | 0, vv = variants[kind][v][lod];
    S.set(h * (0.9 + r() * 0.25), h, h * (0.9 + r() * 0.25));
    M4.compose(P.set(x, y, z), Q, S);
    const tint = kind === "spruce" ? col(0.37 + r() * 0.05, 0.14 + r() * 0.05, 0.345 + r() * 0.06) : vv.birch ? col(0.28 + r() * 0.04, 0.15, 0.45 + r() * 0.05) : col(0.33 + r() * 0.05, 0.14 + r() * 0.05, 0.39 + r() * 0.07);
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
    batch("tuft", tg, matTuft, false).add(M4.clone(), (onGrass ? col(0.26 + r() * 0.05, 0.12, 0.56 + r() * 0.08) : col(0.27 + r() * 0.06, 0.10, 0.50 + r() * 0.08)));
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
