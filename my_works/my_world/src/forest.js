// Vegetation: spruces, broadleaf trees, birches, bushes, grass. The trees are modelled in Blender (blender/trees.py): real branches that carry
// flat sprays, on which the picture of a leafy or a needled bough is laid (blender/leaves.py). Light shines through the leaves, wind moves
// them, seasons colour and drop them. Everything is instanced: one draw call per (variant, LOD, part).
import * as THREE from "three";
import { matte } from "./finish.js";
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

// ---------------------------------------------------------------- shapes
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

/**
 * Trees and bush, modelled in Blender (blender/trees.py -> assets/models/trees.glb), one unit high: spruce0-2, broadleaf0-2 (2 is the birch) and bush,
 * each `_0` for close by or `_1` for far off, trunks with `_stem`. Filled by assets.js before any place is built.
 */
export const treeShapes = {};
export function readTrees(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const { position: p, normal: n, color: k, uv } = o.geometry.attributes, N = p.count, g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), shade = new Float32Array(N * 3), tone = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3); nor.set([n.getX(i), n.getY(i), n.getZ(i)], i * 3);
      shade.fill(k.getX(i), i * 3, i * 3 + 3); tone[i] = k.getY(i);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(o.geometry.index);
    g.applyMatrix4(o.matrixWorld);
    g.setAttribute("color", new THREE.BufferAttribute(shade, 3)); g.setAttribute("aRnd", new THREE.BufferAttribute(tone, 1));
    if (uv && !o.name.endsWith("_stem")) {      // where on its spray: across, along; along 0: not a spray to cut
      const q = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { q[i * 2] = uv.getX(i) * 2 - 1; q[i * 2 + 1] = 1 - uv.getY(i); }
      g.setAttribute("aLeaf", new THREE.BufferAttribute(q, 2));
    }
    if (uv && o.name.endsWith("_stem")) {
      const q = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) { q[i * 2] = uv.getX(i); q[i * 2 + 1] = uv.getY(i); }
      g.setAttribute("uv", new THREE.BufferAttribute(q, 2));
    }
    treeShapes[o.name] = g;
  });
}
/** The flowers of a bush, on its upper side. */
function flowersGeo() {
  const r = rng(72), L = [];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, up = 0.3 + r() * 0.6, d = V(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up));
    L.push(ball(d.x * 0.50, 0.28 + d.y * 0.42, d.z * 0.50, 0.022, 0.018, 0.022, 0, r, 0.9, 0));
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
/** Grass tuft: a sheaf of narrow blades, unit size. */
function tuftGeo() {
  const r = rng(5), L = [];
  for (let k = 0; k < 13; k++) L.push(leafGeo(k * 2.4 + r() * 0.4, 0.16 + r() * 0.34, 0.016 + r() * 0.012, 0.75 + r() * 0.65, 0.12 + r() * 0.45, r, 3, (r() - 0.5) * 0.22, 0, (r() - 0.5) * 0.22));
  const g = mergeGeometries(L), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.35, 1, n.getZ(i) * 0.35);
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

/** Pictures of a leafy and of a spruce bough (blender/leaves.py), laid on every spray. All times alpha; red: how light a leaf is, green: light and shade, blue: leaf 1, wood 0. */
const boughs = { leaf: { value: null }, needle: { value: null } };
export async function loadBoughs() {
  await Promise.all(Object.keys(boughs).map(async (k) => {
    const t = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/bough_${k}.webp`);
    t.anisotropy = 4; boughs[k].value = t;
  }));
}
// cuts a spray out along its bough; sets `stroke`, the light and dark on it, how light each leaf is, and where there is wood
const BOUGH = `  float stroke = 1.0, leafTone = 0.5, wood = 0.0;
#ifdef CUT
  {
    vec2 at = vec2(vLeaf.x / 1.92 + 0.5, (vLeaf.y - 0.115) / 0.8475);
    if (fract(vRnd * 7.0) < 0.5) at.x = 1.0 - at.x;
    vec4 bough = texture2D(uBough, at);
    vec2 px = dFdx(at) * 1024.0, py = dFdy(at) * 1024.0;
    float lod = max(0.0, 0.5 * log2(max(max(dot(px, px), dot(py, py)), 1e-6)));
    if (vLeaf.y > 0.05) {
      if (bough.a * (1.0 + lod * 0.2) < 0.5) discard;                       // from far off the gaps between the leaves would eat them up
      bough.rgb /= max(bough.a, 0.05);
      leafTone = bough.r; wood = 1.0 - smoothstep(0.3, 0.7, bough.b);
      stroke = pow(clamp(bough.g / 0.70, 0.0, 1.5), 1.25) * mix(0.62, 1.22, leafTone);
    }
  }
#endif
`;
/** The shadow of a cut crown falls through its gaps too. */
function boughShadow(kind) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.defines = { CUT: 1 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBough = boughs[kind]; sh.uniforms.uBare = foliageSeason[kind].uBare;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uBare;\nattribute float aRnd;\nattribute vec2 aLeaf;\nvarying float vRnd;\nvarying vec2 vLeaf;").replace("#include <begin_vertex>", "#include <begin_vertex>\n  vRnd = aRnd; vLeaf = aLeaf; if (aRnd < uBare) transformed = vec3(0.0);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D uBough;\nvarying float vRnd;\nvarying vec2 vLeaf;").replace("#include <map_fragment>", BOUGH);
  };
  m.customProgramCacheKey = () => "bough-shadow";
  return m;
}

/** Foliage: instance colour, the picture of a bough on every spray (cut), light through the leaves, season colours, leaf fall, snow, wind. */
export function foliageMaterial({ sway = 0.012, kind = "leaf", side = THREE.FrontSide, cut = false, depth = false } = {}) {
  const S = foliageSeason[kind === "flower" ? "grass" : kind];
  const m = depth ? new THREE.MeshBasicMaterial({ vertexColors: true, side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }) : new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 0.72, metalness: 0, envMapIntensity: 0.45 });
  m.userData.leafy = !depth;
  if (cut) m.defines = { ...m.defines, CUT: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, S, { uWind: windUniform, uWindAmp: windAmp, uGolden: goldenTrees });
    if (cut) sh.uniforms.uBough = boughs[kind];
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;\nuniform float uWindAmp;\nuniform vec2 uGolden[2];\nvarying float vGold;\nattribute float aRnd;\n#ifdef CUT\nattribute vec2 aLeaf;\nvarying vec2 vLeaf;\nvarying vec3 vCore;\n#endif\nvarying float vRnd;\nvarying float vShade;\nvarying float vInst;\nvarying float vUp;\nuniform float uBare;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
#else
  vec2 ip = vec2(0.0);
#endif
  float ph = dot(ip, vec2(0.13, 0.17));
  // gusts roll across the forest as a travelling wave; leaves flutter on their twigs
  float gust = 0.75 + 0.45 * sin(uWind * 0.35 - dot(ip, vec2(0.045, 0.03)));
  float amp = (0.25 + uWindAmp * 2.5) * gust;
  float sw = (sin(uWind * 0.9 + ph) * 0.65 + sin(uWind * 2.3 + ph * 1.7) * 0.25) * amp;
  float hh = transformed.y * transformed.y;
  float lean = uWindAmp * uWindAmp * gust * 1.6;
  transformed.x += (sw + lean) * ${sway.toFixed(4)} * hh;
  transformed.z += (sw * 0.6 + lean * 0.35) * ${sway.toFixed(4)} * hh;
#ifdef CUT
  vLeaf = aLeaf; vCore = position;
#ifdef USE_INSTANCING
  vCore *= length(instanceMatrix[1].xyz);
#endif
  transformed += normal * sin(uWind * 5.0 + aRnd * 40.0 + ph) * 0.0022 * vLeaf.y * (0.4 + uWindAmp * 3.0);
#endif
  vRnd = aRnd;
  vGold = step(min(distance(ip, uGolden[0]), distance(ip, uGolden[1])), 0.3);
  vInst = fract(sin(dot(floor(ip * 10.0), vec2(12.9898, 78.233))) * 43758.5453);
  vUp = normal.y;
  vShade = color.r;${cut ? "\n  if (aRnd < uBare) transformed = vec3(0.0);           // fallen leaves: the spray collapses and is never drawn" : ""}`);
    if (depth) {
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vRnd;\n#ifdef CUT\nuniform sampler2D uBough;\nvarying vec2 vLeaf;\n#endif").replace("#include <color_fragment>", BOUGH);
      return;
    }
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
#define SOFT_LEAF
uniform vec3 uTint;
uniform float uDry, uBare, uBloom, uSnow;
varying float vShade, vGold, vRnd, vInst, vUp;
#ifdef CUT
uniform sampler2D uBough;
varying vec2 vLeaf;
varying vec3 vCore;
#endif`)
      .replace("#include <color_fragment>", `#include <color_fragment>
${BOUGH}
#ifdef CUT
  if (vLeaf.y <= 0.05) {                       // the closed inside of the crown, where it shows between the branches: boughs in the shade, darkness between them
    vec2 h = vec2(abs(vCore.x) > abs(vCore.z) ? vCore.z : vCore.x, -vCore.y) * 0.55 + vRnd * 3.0; h.x += floor(h.y) * 0.37;
    vec2 gx = dFdx(vCore.xy + vCore.z) * 0.55, gy = dFdy(vCore.xy + vCore.z) * 0.55;
    vec4 b = textureGrad(uBough, fract(h) * 0.86 + 0.07, gx, gy); float on = smoothstep(0.3, 0.7, b.a); b.rgb /= max(b.a, 0.05);
    stroke = mix(${kind === "needle" ? "0.35" : "0.55"}, pow(clamp(b.g / 0.70, 0.0, 1.5), 1.25) * mix(${kind === "needle" ? "0.55, 1.05" : "0.75, 1.2"}, b.r), on); leafTone = mix(0.2, b.r, on);
  }
#endif
  {
    vec3 c = diffuseColor.rgb / max(vShade, 0.05) * uTint;
  #if ${KIND[kind]} == 1
    // autumn: every tree turns in its own time, gold, copper, russet or still green, and no two boughs of it are quite alike
    float p = fract(vInst * 7.31 + (vRnd - 0.5) * 0.03);
    vec3 a = p < 0.24 ? c * vec3(1.25, 1.02, 0.7) : p < 0.52 ? vec3(0.300, 0.165, 0.022) : p < 0.70 ? vec3(0.245, 0.092, 0.018) : p < 0.80 ? vec3(0.155, 0.036, 0.018) : p < 0.92 ? vec3(0.200, 0.170, 0.030) : vec3(0.130, 0.070, 0.030);
    if (vGold > 0.5) a = mix(vec3(0.430, 0.255, 0.024), vec3(0.330, 0.150, 0.018), smoothstep(0.55, 1.0, vRnd) * 0.5);
    c = mix(c, a, uDry * smoothstep(0.0, 0.35, 0.95 * vInst + vRnd * 0.12 + vGold));
    c = mix(c, mix(vec3(0.66, 0.42, 0.48), vec3(0.76, 0.68, 0.66), step(0.8, vInst)), uBloom * step(0.62, vInst) * step(0.35, vRnd) * 0.9);     // spring: some are in blossom
    c = mix(c, vec3(0.105, 0.072, 0.045), smoothstep(0.5, 0.9, uBare));                                                                        // what stays on in winter is dead
  #elif ${KIND[kind]} == 2
    c = mix(c, vec3(0.215, 0.175, 0.095), uDry * (0.25 + 0.6 * vRnd));                       // straw
  #endif
  #ifdef CUT
    c *= mix(vec3(0.86, 0.98, 1.05), vec3(1.16, 1.06, 0.72), leafTone);                    // some leaves yellower, some bluer
    c = mix(c, vec3(0.105, 0.075, 0.052), wood * 0.85);
  #endif
    c *= (0.90 + 0.20 * vRnd) * stroke;
    c *= mix(vec3(0.30, 0.33, 0.34), vec3(1.08, 1.05, 0.98), smoothstep(0.25, 1.0, vShade));      // little light reaches the inside of a crown
    float sn = uSnow * smoothstep(0.40, 0.85, vUp + (vRnd - 0.5) * 0.5 + (leafTone - 0.76) * 0.9 + (clamp(stroke, 0.75, 1.3) - 1.0) * 0.5) * (0.6 + 0.4 * vInst);      // it lies on the upper sprays, twig by twig
    c = mix(c, vec3(0.86, 0.90, 0.95) * (0.70 + 0.3 * vShade) * mix(1.0, clamp(stroke, 0.55, 1.05), 0.6), sn * 0.92);
    diffuseColor.rgb = c;
  }`)
      // a leaf is thin: sunlight that lands on its far side comes through, warmer and yellower
      .replace("#include <lights_physical_pars_fragment>", `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float wrap = saturate( 0.35 - 0.65 * dot( geometryNormal, directLight.direction ) );
  float glow = pow( saturate( dot( geometryViewDir, - normalize( directLight.direction + geometryNormal * 0.3 ) ) ), 3.0 );
  vec3 leaf = material.diffuseColor * vec3( 1.2, 1.12, 0.5 );
  reflectedLight.directDiffuse += directLight.color * leaf * RECIPROCAL_PI * ( wrap * 0.55 + glow * ${kind === "needle" ? "0.9" : "2.2"} ) * ( 0.15 + 0.85 * smoothstep( 0.4, 1.0, vShade ) ) * ( 1.0 - 0.7 * uSnow );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`)
      .replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));      // a spray is lit like the crown it lies on, from both sides
  };
  m.customProgramCacheKey = () => `foliage${sway}${kind}${cut}${depth}`;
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
  constructor(geo, mat, { shadow = false } = {}) { this.geo = geo; this.mat = mat; this.shadow = shadow; this.items = []; }      // mat.userData.first: crowns, laid down as bare depth before they are lit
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
      if (this.mat.userData.shadow) im.customDepthMaterial = this.mat.userData.shadow;
      im.receiveShadow = this.shadow;
      im.computeBoundingSphere();
      if (this.mat.userData.leafy) leafy.push(im);
      parent.add(im);
      if (this.mat.userData.first) {      // many sprays lie over each other: with their depth known, only the front one of each pixel is lit
        const d = new THREE.InstancedMesh(this.geo, this.mat.userData.first, items.length);
        d.instanceMatrix = im.instanceMatrix; d.boundingSphere = im.boundingSphere; d.renderOrder = -1;
        d.userData.noCollide = d.userData.noAO = true;
        parent.add(d);
      }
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
export function createVegetation({ tex, y0, outside, isGrass, height, ornamental = [], center = [0, 10], radius = 215, nearRadius = 85, tufts = 4200, tuftBox = [center[0] - 95, center[1] - 70, 190, 150], density = 1, shadowRadius = 0, clear = () => false, conifers = 0.42, focus = center }) {
  const group = new THREE.Group();
  group.name = "vegetation";
  const cutNeedle = foliageMaterial({ sway: 0.01, kind: "needle", side: THREE.DoubleSide, cut: true }), cutLeaf = foliageMaterial({ sway: 0.014, kind: "leaf", side: THREE.DoubleSide, cut: true });      // close by
  for (const [m, o] of [[cutNeedle, { sway: 0.01, kind: "needle", cut: true }], [cutLeaf, { sway: 0.014, cut: true }]]) m.userData.first = foliageMaterial({ side: THREE.DoubleSide, depth: true, ...o });
  cutNeedle.userData.shadow = boughShadow("needle"); cutLeaf.userData.shadow = boughShadow("leaf");
  const matTuft = foliageMaterial({ sway: 0.05, kind: "grass", side: THREE.DoubleSide });
  const matFlower = foliageMaterial({ sway: 0.014, kind: "flower" });
  const bark = tex.bark;
  bark.repeat(1, 1);
  const matBark = matte(0xd6c8b8, 1, { ...bark.props(0.8), vertexColors: true });
  const matBirch = matte(0xe9e6de, 0.9, { ...bark.props(0.5), vertexColors: true });

  const variants = { spruce: [], broadleaf: [] };
  for (let v = 0; v < 3; v++) for (const lod of [0, 1]) {
    for (const kind of ["spruce", "broadleaf"]) (variants[kind][v] ||= [])[lod] = { foliage: treeShapes[`${kind}${v}_${lod}`], trunk: treeShapes[`${kind}${v}_${lod}_stem`], birch: kind === "broadleaf" && v === 2 };
  }
  const bush = treeShapes.bush_0, flowers = flowersGeo();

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
      batch("bush", bush, cutLeaf, shadow).add(M4.clone(), col(0.235 + hue * 0.07, 0.34, 0.27 + warm * 0.08));
      if (hue > 0.8) batch("flowers", flowers, matFlower, false).add(M4.clone(), warm < 0.6 ? new THREE.Color(0xf0c84a) : warm < 0.8 ? new THREE.Color(0xf2f2ee) : new THREE.Color(0xd9879b));
      return;
    }
    if (!skip) trees.push({ x, z, h, kind });
    const v = (r() * 3) | 0, vv = variants[kind][v][lod];
    S.set(h * (0.9 + r() * 0.25), h, h * (0.9 + r() * 0.25));
    M4.compose(P.set(x, y, z), Q, S);
    const tint = kind === "spruce" ? col(0.25 + r() * 0.08, 0.17 + r() * 0.08, 0.225 + r() * 0.07) : vv.birch ? col(0.22 + r() * 0.04, 0.36, 0.36 + r() * 0.06) : col(0.215 + r() * 0.06, 0.30 + r() * 0.09, 0.27 + r() * 0.08);
    batch(`${kind}${v}f${lod}`, vv.foliage, kind === "spruce" ? cutNeedle : cutLeaf, shadow).add(M4.clone(), tint);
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
    batch("tuft", tg, matTuft, false).add(M4.clone(), (onGrass ? col(0.21 + r() * 0.06, 0.34, 0.26 + r() * 0.08) : col(0.22 + r() * 0.06, 0.30, 0.23 + r() * 0.08)));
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
