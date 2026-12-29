// Rain on the paving: roads, car parks, footpaths, the runway, taxiways, apron and helipads. Nothing else changes in the rain:
// grass, trees, buildings and vehicles keep the materials they have, they only appear as reflections in the water.
//  - wetGround(material) teaches a paving material two masks, worked out per pixel from where it lies in the world, so they never move:
//      wetness  the whole open surface: a little darker and smoother, with a faint blurred reflection at low angles
//      puddles  irregular pools in the low spots, mostly along edges, in corners and round drains: nearly smooth water, a clear reflection
//    Reflections follow Fresnel: hardly any when you look straight down, strong at a grazing angle.
//  - A map of the site, made once, says how far every spot is from the edge of the paving, where the drains are and what is under a roof.
//  - One mirror picture at the level of the paving serves every puddle; its smaller copies (mipmaps) are the blurred reflections. It is
//    drawn in every other frame, and only while there is water and paving in view.
//  - Drops draw rings on standing water and throw up small splashes. In winter it snows instead and the paving stays dry.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { YARD_Y } from "./layout.js";
import { rng } from "./forest.js";

/** Everything that can be tuned, in one place. Also live, in the console: __factory.rain.settings.coverage = 0.5 */
export const RAIN = {
  intensity: 1,              // how hard it rains: streaks, rings and splashes (0 … 1)
  wetness: 1,                // how wet the open paving gets (0 … 1)
  coverage: 0.45,            // how much of it carries puddles (0 … 1)
  puddleSize: 7,             // metres across, roughly
  reflection: 1,             // strength of the reflections (0 … 1.5)
  wetRoughness: 0.5,         // wet asphalt: 0.35 … 0.65, also how blurred its reflection is
  waterRoughness: 0.07,      // standing water: 0.03 … 0.12
  ripples: 1,                // strength of the rings (0 … 2)
  wetting: 5,                // seconds until the paving is wet
  filling: 14,               // seconds until the puddles have filled
  drying: 16,                // seconds the wet paving takes to dry
  draining: 28,              // seconds the puddles take to shrink away
};

const Y = YARD_Y, CELL = 0.75, REACH = 8;           // the map: metres per pixel, and the distance from the edge that it can tell
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
const U = {
  uRainWet: { value: 0 }, uRainWater: { value: 0 }, uRainFall: { value: 0 }, uRainT: { value: 0 }, uRainSky: { value: new THREE.Color() },
  uRainA: { value: new THREE.Vector4() }, uRainB: { value: new THREE.Vector4() },       // coverage, puddle size, reflection, ripples; wet roughness, water roughness
  tRainMap: { value: blank }, uRainBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  tRainMirror: { value: blank }, uRainMat: { value: new THREE.Matrix4() }, uRainMirror: { value: 0 },
};
let raining = 0;                                     // how hard it rains, as the seasons last said
export const setRain = (k) => { raining = k; };

const HASH = /* glsl */ `
vec3 rainHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`;
const PARS = /* glsl */ `
uniform float uRainWet, uRainWater, uRainFall, uRainT, uRainMirror; uniform vec3 uRainSky; uniform vec4 uRainA, uRainB, uRainBox;
uniform sampler2D tRainMirror, tRainMap; uniform mat4 uRainMat;
varying vec3 vRainW;
${HASH}
float rainNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rainHash(i).x, rainHash(i + vec2(1.0, 0.0)).x, f.x), mix(rainHash(i + vec2(0.0, 1.0)).x, rainHash(i + vec2(1.0, 1.0)).x, f.x), f.y);
}
// how low the ground lies, 0 … 1: broad and small hollows, bent and turned so that no grid shows, deeper at edges and drains
float rainLow(vec2 g, vec4 map, float far) {
  float size = uRainA.y, d = map.r * ${REACH.toFixed(1)};
  vec2 p = mat2(0.829, 0.559, -0.559, 0.829) * g + (vec2(rainNoise(g * 0.11), rainNoise(g * 0.11 + 31.0)) - 0.5) * size;
  float fine = rainNoise(p / (size * 0.13) + 4.0);
  float low = rainNoise(p / size) * 0.55 + rainNoise(mat2(0.454, 0.891, -0.891, 0.454) * p / (size * 0.37) + 9.0) * 0.30 + mix(fine, 0.5, smoothstep(60.0, 160.0, far)) * 0.15;
  low += (rainNoise(g / 58.0 + 3.0) - 0.5) * 0.18;                          // some stretches hold more water than others
  low += 0.17 * (1.0 - smoothstep(0.6, 3.2, d)) + 0.24 * map.b;
  return low - 0.5 * (1.0 - smoothstep(0.0, 0.35 + 0.9 * fine, d));         // but the shore is never the straight edge of the paving
}
// rings running out from where drops hit: xy = slope of the water, z = the light they catch
vec3 rainRings(vec2 p, float size) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 q = p / size + float(i) * vec2(17.37, 17.61), cell = floor(q);
    float t = uRainT * 1.25 + rainHash(cell + 5.3).x * 7.0, n = floor(t), a = fract(t);
    vec3 h = rainHash(cell + n * vec2(1.7, 3.1));
    vec2 d = fract(q) - (0.34 + 0.32 * h.xy);
    float r = length(d), w = (r - 0.33 * a) / 0.032, w2 = (r - 0.33 * max(0.0, a - 0.22)) / 0.026, fade = (1.0 - a) * (1.0 - a);
    sum.xy += d / max(r, 0.001) * (w * exp(-w * w) + 0.6 * w2 * exp(-w2 * w2) * step(0.24, a)) * fade;
    sum.z += 0.6 * (1.0 - smoothstep(0.02, 0.07, r)) * (1.0 - smoothstep(0.0, 0.16, a)) + 0.35 * exp(-w * w) * fade;
  }
  return sum;
}`;

/** Before the material is compiled, once. Only for flat, open paving. */
export function wetGround(mat) {
  if (mat.userData.rain === mat.uuid) return mat;                     // a copy carries the note of the original, but not its shader
  mat.userData.rain = mat.uuid;
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, rn) => {
    prev.call(mat, sh, rn);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRainW;").replace("#include <project_vertex>", `#include <project_vertex>
  vec4 rainW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    rainW = instanceMatrix * rainW;
  #endif
  vRainW = (modelMatrix * rainW).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>" + PARS)
      .replace("#include <lights_physical_fragment>", /* glsl */ `
  float rainPool = 0.0, rainFilm = 0.0; vec3 rainRing = vec3(0.0);
  if (uRainWet + uRainWater > 0.002) {
    vec4 map = texture2D(tRainMap, (vRainW.xz - uRainBox.xy) / uRainBox.zw);
    // open to the sky, facing up, and at the height of the paving (the floors indoors use the same paint)
    float open = map.g * (1.0 - smoothstep(0.15, 0.25, abs(vRainW.y - (${Y.toFixed(2)})))) * smoothstep(0.90, 0.97, inverseTransformDirection(normal, viewMatrix).y);
    if (open > 0.01) {
      float far = length(vViewPosition), low = rainLow(vRainW.xz, map, far), shore = 0.72 - 0.35 * uRainA.x + 0.34 * (1.0 - uRainWater);
      rainPool = open * smoothstep(shore, shore + 0.05, low) * smoothstep(0.0, 0.08, uRainWater);
      rainFilm = open * uRainWet * (0.72 + 0.28 * smoothstep(shore - 0.16, shore, low));                     // dampest round the water
      if (rainPool > 0.01 && far < 220.0) {                                                                  // the rings grow with the distance, up to a point, or they would only flicker
        float s = log2(clamp(far / 26.0, 1.0, 4.0)), s0 = floor(s);
        rainRing = mix(rainRings(vRainW.xz, 0.7 * exp2(s0)), rainRings(vRainW.xz, 0.7 * exp2(s0 + 1.0)), smoothstep(0.35, 0.65, s - s0)) * uRainFall * uRainA.w * (1.0 - smoothstep(110.0, 220.0, far));
      }
      diffuseColor.rgb *= (1.0 - 0.26 * rainFilm) * (1.0 - 0.24 * rainPool);
      roughnessFactor = mix(mix(roughnessFactor, min(roughnessFactor, uRainB.x), rainFilm), uRainB.y, rainPool);
    }
  }
#include <lights_physical_fragment>`)
      // the mirror picture takes the place of the studio light box in the water, which would show its lamps there
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= 1.0 - max(smoothstep(0.0, 0.25, rainPool), 0.85 * rainFilm);")
      .replace("#include <opaque_fragment>", /* glsl */ `
  if (rainPool + rainFilm > 0.01) {
    vec3 toEye = normalize(cameraPosition - vRainW);
    float graze = 1.0 - clamp(dot(toEye, normalize(vec3(-rainRing.x * 0.25, 1.0, -rainRing.y * 0.25))), 0.0, 1.0);
    vec4 q = uRainMat * vec4(vRainW, 1.0); vec2 at = q.xy / q.w;
    float pool = rainPool * (0.18 + 0.82 * pow(graze, 3.0)), film = rainFilm * (1.0 - rainPool) * 0.62 * (0.03 + 0.97 * pow(graze, 5.0));
    vec3 clear = uRainSky, soft = uRainSky;
    if (uRainMirror > 0.5) {
      vec2 wave = rainRing.xy * 0.03 + (vec2(rainNoise(vRainW.xz * 1.9 + uRainT * 0.9), rainNoise(vRainW.xz * 1.9 - uRainT * 0.8 + 7.0)) - 0.5) * 0.005 * uRainFall;
      clear = textureLod(tRainMirror, clamp(at + wave, 0.002, 0.998), uRainB.y * 7.0).rgb;
      float lod = 1.0 + uRainB.x * 6.0;                                     // rough stone draws a reflection out up and down
      soft = (textureLod(tRainMirror, clamp(at, 0.002, 0.998), lod).rgb * 2.0 + textureLod(tRainMirror, clamp(at + vec2(0.004, 0.03), 0.002, 0.998), lod).rgb + textureLod(tRainMirror, clamp(at - vec2(0.004, 0.03), 0.002, 0.998), lod).rgb) * 0.25;
    }
    outgoingLight = mix(mix(outgoingLight, soft, min(0.9, film * uRainA.z)), clear, min(0.95, pool * uRainA.z));
    outgoingLight += uRainSky * rainRing.z * 0.32 * rainPool;
  }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key + "|rain";
  return mat;
}

/** The map of the site. R: metres to the edge of the paving, G: open to the sky, B: drains. */
function siteMap(paving, islands, roofs) {
  const x0 = Math.min(...paving.map((a) => a[0])) - 3, z0 = Math.min(...paving.map((a) => a[1])) - 3;
  const W = Math.ceil((Math.max(...paving.map((a) => a[2])) + 3 - x0) / CELL), H = Math.ceil((Math.max(...paving.map((a) => a[3])) + 3 - z0) / CELL);
  const d = new Float32Array(W * H), fill = (rects, v) => {
    for (const [a, b, c, e] of rects) for (let j = Math.max(0, Math.round((b - z0) / CELL)); j < Math.min(H, Math.round((e - z0) / CELL)); j++) d.fill(v, j * W + Math.max(0, Math.round((a - x0) / CELL)), j * W + Math.min(W, Math.round((c - x0) / CELL)));
  };
  fill(paving, 1e3); fill(islands, 0);
  const near = (i, o, s) => { if (d[o] + s < d[i]) d[i] = d[o] + s; }, D = Math.SQRT2;      // distances, in two sweeps
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (d[k]) { near(k, k - 1, 1); near(k, k - W, 1); near(k, k - W - 1, D); near(k, k - W + 1, D); } }
  for (let j = H - 2; j > 0; j--) for (let i = W - 2; i > 0; i--) { const k = j * W + i; if (d[k]) { near(k, k + 1, 1); near(k, k + W, 1); near(k, k + W + 1, D); near(k, k + W - 1, D); } }
  const px = new Uint8Array(W * H * 4), r = rng(5150), STEP = 24;
  for (let i = 0; i < W * H; i++) { px[i * 4] = Math.min(255, (d[i] * CELL * 255) / REACH); px[i * 4 + 1] = 255; }
  for (const [a, b, c, e] of roofs) for (let j = 0; j < H; j++) {                              // dry under a roof, damp at its edge
    const z = z0 + (j + 0.5) * CELL, dz = Math.max(b - z, z - e);
    if (dz < 1.2) for (let i = 0; i < W; i++) { const x = x0 + (i + 0.5) * CELL, out = Math.max(a - x, x - c, dz); if (out < 1.2) px[(j * W + i) * 4 + 1] = Math.min(px[(j * W + i) * 4 + 1], Math.max(0, (out / 1.2) * 255)); }
  }
  for (let z = z0; z < z0 + H * CELL; z += STEP) for (let x = x0; x < x0 + W * CELL; x += STEP) {      // drains, about one every 24 m
    const cx = (x + r() * STEP - x0) / CELL, cz = (z + r() * STEP - z0) / CELL, rad = (2.2 + r() * 3) / CELL;
    for (let j = Math.max(0, Math.floor(cz - rad)); j < Math.min(H, cz + rad); j++) for (let i = Math.max(0, Math.floor(cx - rad)); i < Math.min(W, cx + rad); i++) {
      const k = 1 - Math.hypot(i - cx, j - cz) / rad;
      if (k > 0) px[(j * W + i) * 4 + 2] = Math.max(px[(j * W + i) * 4 + 2], k * k * (3 - 2 * k) * 255);
    }
  }
  const t = new THREE.DataTexture(px, W, H);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  U.tRainMap.value = t; U.uRainBox.value.set(x0, z0, W * CELL, H * CELL);
}

/** Small splashes in a box round a point on the ground, only on open paving; a new place for every drop. */
function splashes(count, box, size) {
  const seed = new Float32Array(count * 3), r = rng(count);
  for (let i = 0; i < seed.length; i++) seed[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(seed, 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: U.uRainT, uFall: U.uRainFall, uSky: U.uRainSky, tMap: U.tRainMap, uBox: U.uRainBox, uScale: { value: 500 }, uAt: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */ `
      uniform float uT, uFall, uScale; uniform vec2 uAt; uniform vec4 uBox; uniform sampler2D tMap;
      varying float vAge, vSeed;
      ${HASH}
      void main() {
        float t = uT * (1.5 + position.z * 0.7) + position.x * 9.0, n = floor(t);
        vec3 h = rainHash(vec2(position.x * 911.0 + n * 1.3, position.y * 733.0 + n * 2.7));
        vec2 p = h.xy * ${box.toFixed(1)}, lo = uAt - ${(box / 2).toFixed(1)};
        p = lo + mod(p - lo, ${box.toFixed(1)});
        vec2 at = (p - uBox.xy) / uBox.zw;
        vec4 map = texture2D(tMap, at);
        bool on = at.x > 0.0 && at.y > 0.0 && at.x < 1.0 && at.y < 1.0 && map.r > 0.02 && map.g > 0.9;
        vAge = fract(t) * 1.7; vSeed = h.z;                       // a splash, then a pause
        float s = ${size.toFixed(2)} * (0.6 + 0.8 * h.z);
        vec4 mv = viewMatrix * vec4(p.x, ${Y.toFixed(2)} + s * 0.5, p.y, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(s * uScale / max(0.1, -mv.z), 1.0, 32.0);
        if (!on || vAge > 1.0 || h.z > uFall * 1.2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSky; varying float vAge, vSeed;
      void main() {
        vec2 q = vec2(gl_PointCoord.x - 0.5, 1.0 - gl_PointCoord.y);
        float a = 0.0;
        for (int i = 0; i < 5; i++) {                             // five beads thrown up and falling back
          float k = float(i) - 2.0, up = 2.6 - 0.28 * k * k + 0.5 * sin(vSeed * 40.0 + k * 9.0);
          vec2 c = vec2(k * 0.19 * vAge, 0.08 + up * vAge - 2.7 * vAge * vAge);
          a = max(a, 1.0 - smoothstep(0.03, 0.08, length(q - c)));
        }
        a = max(a, (1.0 - smoothstep(0.02, 0.05, abs(q.x))) * (1.0 - smoothstep(0.0, 0.55 * (1.0 - vAge), q.y)) * 0.7);       // the jet in the middle
        a *= (1.0 - vAge * vAge) * 0.5;
        if (a < 0.03) discard;
        gl_FragColor = vec4(uSky * 1.1, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  m.name = "splashes"; m.frustumCulled = false; m.visible = false; m.renderOrder = 3;
  return m;
}

/** paving: what gets wet, islands: planted strips inside it, roofs: what keeps the rain off (x0, z0, x1, z1). hide(): what the mirror can leave out. */
export function createRainGround({ scene, renderer, camera, paving, islands, roofs, hide, mirror = true }) {
  siteMap(paving, islands, roofs);
  const root = new THREE.Group();
  root.name = "rain-ground";
  const near = splashes(1300, 46, 0.2), wide = splashes(1500, 150, 0.45);
  root.add(near, wide);
  const plane = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.002 });
  plane.rotation.x = -Math.PI / 2; plane.position.set(0, Y + 0.02, 0);
  plane.updateMatrixWorld();
  const target = plane.getRenderTarget(), inv = plane.matrixWorld.clone().invert();
  target.texture.generateMipmaps = true; target.texture.minFilter = THREE.LinearMipmapLinearFilter;
  const boxes = paving.map(([x0, z0, x1, z1]) => new THREE.Box3(new THREE.Vector3(x0, Y - 0.1, z0), new THREE.Vector3(x1, Y + 0.1, z1)));
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), dir = new THREE.Vector3();
  let time = 0, hq = false, first = true, tick = 0;
  const towards = (u, to, dt, up, down) => {                             // each settles in about the seconds given
    u.value += (to - u.value) * (1 - Math.exp((-3 * dt) / Math.max(0.1, to > u.value ? up : down)));
    if (Math.abs(to - u.value) < 0.003) u.value = to;
  };
  return {
    root, uniforms: U, settings: RAIN,
    setQuality(high) { hq = high; target.setSize(high ? 1024 : 512, high ? 1024 : 512); },
    /** turn: in Fast quality the mirror takes turns with the shadows. */
    update(dt, turn = true) {
      const R = RAIN, fall = raining * R.intensity, to = raining > 0.5 ? 1 : raining * 2 > U.uRainWater.value ? raining * 2 : 0;
      time = (time + dt) % 1000;
      if (first) { U.uRainWet.value = to * R.wetness; U.uRainWater.value = to; first = false; }           // opened in the rain: it has rained for a while
      towards(U.uRainWet, to * R.wetness, dt, R.wetting, R.drying);
      towards(U.uRainWater, to, dt, R.filling, R.draining);
      U.uRainFall.value = fall; U.uRainT.value = time; U.uRainSky.value.copy(scene.fog.color);
      U.uRainA.value.set(R.coverage, Math.max(1, R.puddleSize), R.reflection, R.ripples); U.uRainB.value.set(R.wetRoughness, R.waterRoughness, 0, 0);
      near.visible = wide.visible = false;
      if (fall > 0.03 && !scene.userData.indoors && camera.position.y > Y) {
        camera.getWorldDirection(dir);
        const up = camera.position.y - Y, t = dir.y < -0.03 ? up / -dir.y : 60;
        const scale = (scene.userData.scale ?? 1) * renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        for (const [m, reach, on] of [[near, 20, up < 30], [wide, 70, up < 90]]) {
          const far = Math.min(t, up + reach);
          m.visible = on;
          m.material.uniforms.uAt.value.set(camera.position.x + dir.x * far, camera.position.z + dir.z * far);
          m.material.uniforms.uScale.value = scale;
        }
      }
      if (!mirror || U.uRainWet.value + U.uRainWater.value < 0.02 || camera.position.y < Y + 0.05) return;
      if (U.uRainMirror.value && !(hq ? tick++ % 2 : turn)) return;
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      if (!boxes.some((b) => b.distanceToPoint(camera.position) < 500 && frustum.intersectsBox(b))) return;
      const hidden = [root, ...hide()].filter((o) => o?.visible);
      for (const o of hidden) o.visible = false;
      U.tRainMirror.value = blank;                                        // never read while it is drawn
      plane.onBeforeRender(renderer, scene, camera);
      U.tRainMirror.value = target.texture; U.uRainMirror.value = 1;
      U.uRainMat.value.copy(plane.material.uniforms.textureMatrix.value).multiply(inv);
      for (const o of hidden) o.visible = true;
    },
  };
}
