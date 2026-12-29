// Wildfire on the northern outskirts, in the forest beyond the runway.
//  - A burn scar (charcoal and ash with glowing embers) laid on the terrain grid, blackened tree crowns inside it
//    and scorched ones just beyond the front.
//  - A flame front along the downwind edge (with trees torching), smouldering spots in the scar, sparks, and a
//    smoke plume that rises, spreads and leans downwind with the wind strength.
//  - An orange glow light that lights the forest and the smoke at night.
// It burns in every season but winter: it fades in when winter ends, dies back in the rain and goes out when winter comes.
import * as THREE from "three";
import { YARD_Y } from "./layout.js";
import { fbm2, rng } from "./forest.js";
import { LAND } from "./coast.js";

const Y = YARD_Y;
export const C = { x: 186, z: -242 };       // centre of the burnt area (north-west of the runway, outside the fence)
const RX = 44, RZ = 21;              // burnt area half-extents (it runs downwind, west → east)
const WIND = new THREE.Vector3(0.94, 0, -0.34).normalize();   // the fire spreads and the smoke drifts this way
const TERRAIN = { x0: LAND.x0, z0: LAND.z0, dx: LAND.w / LAND.nx, dz: LAND.d / LAND.nz };   // the site terrain grid (site.js)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Normalised distance from the fire's centre: < 1 inside the burnt area (with a ragged edge). */
function burnt(x, z) {
  const u = (x - C.x) / RX, v = (z - C.z) / RZ;
  const a = Math.atan2(v, u);
  const ragged = 1 + 0.34 * (fbm2(Math.cos(a) * 1.7 + 11, Math.sin(a) * 1.7 + 4) - 0.5);
  return Math.hypot(u, v) / ragged;
}
/** A point on the edge of the burnt area at angle a (0 = downwind, the head of the fire). */
export function edge(a, k = 1) {
  let lo = 0, hi = 2;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (burnt(C.x + Math.cos(a) * RX * m, C.z + Math.sin(a) * RZ * m) < k) lo = m; else hi = m;
  }
  return [C.x + Math.cos(a) * RX * lo, C.z + Math.sin(a) * RZ * lo];
}

const FOG = /* glsl */ `
  uniform vec3 uFogColor; uniform float uFogNear, uFogFar;
  float fogOf(float d) { return smoothstep(uFogNear, uFogFar, d); }`;
const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return 0.55 * vnoise(p) + 0.3 * vnoise(p * 2.1 + 7.3) + 0.15 * vnoise(p * 4.3 + 2.1); }`;

// ---------------------------------------------------------------- textures
function scarTextures() {
  const N = 512, b = scarBox();
  const cc = document.createElement("canvas"), ce = document.createElement("canvas");
  cc.width = cc.height = ce.width = ce.height = N;
  const gc = cc.getContext("2d"), ge = ce.getContext("2d");
  const ic = gc.createImageData(N, N), ie = ge.createImageData(N, N);
  const r = rng(913);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = b.x0 + (i / N) * (b.x1 - b.x0), z = b.z0 + (j / N) * (b.z1 - b.z0);
      const e = burnt(x, z);
      const ash = fbm2(x * 0.11, z * 0.11), grain = r();
      const a = 1 - smooth(0.9, 1.06, e + (ash - 0.5) * 0.12);
      const fresh = smooth(0.45, 1, e) * smooth(-0.2, 0.7, (x - C.x) / RX);     // near the head: still glowing
      // charcoal with grey ash drifts; a brown scorched rim at the edge
      const rim = smooth(0.82, 1.0, e);
      const g = 18 + ash * 60 + grain * 14 + (ash > 0.62 ? 70 : 0) * (1 - fresh);
      const k = (j * N + i) * 4;
      ic.data[k] = g + rim * 40; ic.data[k + 1] = g * 0.95 + rim * 22; ic.data[k + 2] = g * 0.9; ic.data[k + 3] = a * 255;
      // embers: hot specks, thick near the head of the fire
      const ember = grain > 0.985 - 0.05 * fresh ? 1 : 0;
      const hot = Math.min(1, ember * (0.25 + fresh) + fresh * 0.18 * smooth(0.5, 0.8, fbm2(x * 0.4, z * 0.4)));
      ie.data[k] = 255 * hot; ie.data[k + 1] = 90 * hot * hot; ie.data[k + 2] = 10 * hot; ie.data[k + 3] = 255;
    }
  }
  gc.putImageData(ic, 0, 0); ge.putImageData(ie, 0, 0);
  const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; };
  return { map: tex(cc, true), emissive: tex(ce, true) };
}
function scarBox() { return { x0: C.x - RX * 1.4, x1: C.x + RX * 1.4, z0: C.z - RZ * 1.6, z1: C.z + RZ * 1.6 }; }

/** Soft, lumpy smoke puff (alpha in the red channel). */
export function puffTexture() {
  const N = 128, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d"), im = g.createImageData(N, N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N - 0.5, v = j / N - 0.5, d = Math.hypot(u, v) * 2;
    const n = fbm2(i * 0.06 + 3, j * 0.06 + 9);
    const a = Math.max(0, 1 - smooth(0.25, 1, d + (n - 0.5) * 0.7)) * (0.6 + 0.4 * n);
    const k = (j * N + i) * 4;
    im.data[k] = im.data[k + 1] = im.data[k + 2] = 255 * a; im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------------------------------------------------------------- the fire
export function createWildfire({ scene, seasons, height }) {
  const root = new THREE.Group();
  root.name = "wildfire";
  const r = rng(4417);
  const ground = (x, z) => Y - 0.04 + height(x, z);
  const fogU = { uFogColor: { value: new THREE.Color() }, uFogNear: { value: 100 }, uFogFar: { value: 600 } };

  // ---- burn scar: the terrain's own grid cells (same vertices, same triangles), lifted a little
  const b = scarBox();
  const i0 = Math.floor((b.x0 - TERRAIN.x0) / TERRAIN.dx), i1 = Math.ceil((b.x1 - TERRAIN.x0) / TERRAIN.dx);
  const j0 = Math.floor((b.z0 - TERRAIN.z0) / TERRAIN.dz), j1 = Math.ceil((b.z1 - TERRAIN.z0) / TERRAIN.dz);
  const sg = new THREE.PlaneGeometry((i1 - i0) * TERRAIN.dx, (j1 - j0) * TERRAIN.dz, i1 - i0, j1 - j0);
  sg.rotateX(-Math.PI / 2);
  sg.translate(TERRAIN.x0 + (i0 + i1) / 2 * TERRAIN.dx, 0, TERRAIN.z0 + (j0 + j1) / 2 * TERRAIN.dz);
  const sp = sg.attributes.position, suv = sg.attributes.uv;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i);
    sp.setY(i, ground(x, z) + 0.08);
    suv.setXY(i, (x - b.x0) / (b.x1 - b.x0), (z - b.z0) / (b.z1 - b.z0));
  }
  sg.computeVertexNormals();
  const st = scarTextures();
  const scarMat = new THREE.MeshStandardMaterial({
    map: st.map, emissiveMap: st.emissive, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: 0,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const scar = new THREE.Mesh(sg, scarMat);
  scar.receiveShadow = true;
  root.add(scar);

  // ---- flames: camera-facing (upright) quads with a procedural flickering flame
  const flames = [];   // [x, y, z, width, height, seed]
  const addFlame = (x, z, w, h) => flames.push([x, ground(x, z), z, w, h, r()]);
  for (let i = 0; i < 210; i++) {                            // the front: thick at the head, thinner on the flanks
    const a = (r() - 0.5) * Math.PI * 1.3;
    if (r() > 0.25 + 0.75 * Math.max(0, Math.cos(a))) continue;
    const [x, z] = edge(a, 0.96 + r() * 0.08);
    const head = Math.max(0, Math.cos(a));
    addFlame(x + (r() - 0.5) * 3, z + (r() - 0.5) * 3, 5 + r() * 5, 7 + r() * 8 + head * 13);
  }
  for (let i = 0; i < 14; i++) {                             // trees torching just behind the front
    const a = (r() - 0.5) * Math.PI * 0.9;
    const [x, z] = edge(a, 0.88 + r() * 0.1);
    addFlame(x, z, 13 + r() * 7, 27 + r() * 13);
  }
  for (let i = 0; i < 80; i++) {                            // the backing fire on the upwind edge, and smouldering spots
    const a = Math.PI + (r() - 0.5) * Math.PI * 0.9;
    if (i < 28) { const [x, z] = edge(a, 0.97 + r() * 0.05); addFlame(x, z, 2 + r() * 1.4, 2 + r() * 3); continue; }
    const x = C.x + (r() * 2 - 1) * RX, z = C.z + (r() * 2 - 1) * RZ;
    const e = burnt(x, z);
    if (e > 0.85 || r() > 0.3 + smooth(-0.6, 0.8, (x - C.x) / RX)) continue;
    addFlame(x, z, 0.8 + r() * 1.2, 0.5 + r() * 1.5);
  }
  const quad = new THREE.PlaneGeometry(1, 1, 1, 8);            // rows, so that a flame can bend
  quad.translate(0, 0.5, 0);
  const fg = new THREE.InstancedBufferGeometry().copy(quad);
  fg.instanceCount = flames.length;
  fg.setAttribute("aBase", new THREE.InstancedBufferAttribute(new Float32Array(flames.flatMap((f) => f.slice(0, 3))), 3));
  fg.setAttribute("aParam", new THREE.InstancedBufferAttribute(new Float32Array(flames.flatMap((f) => f.slice(3))), 3));
  const flameU = { uTime: { value: 0 }, uLevel: { value: 0 }, uLean: { value: 0.3 }, uDay: { value: 1 }, uDrop: { value: new THREE.Vector4(0, 0, 1, 0) }, ...fogU };
  const flameMat = new THREE.ShaderMaterial({
    uniforms: flameU, transparent: true, depthWrite: false,
    // glowing, but with a body: what lies behind shows through less, and flames before flames do not add up to white
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      uniform float uTime, uLevel, uLean;
      uniform vec4 uDrop;   // x, z, radius, strength: where the helicopter's water has knocked the flames down
      attribute vec3 aBase, aParam;
      varying vec2 vUv; varying float vSeed, vFog, vTall;
      ${FOG}
      void main() {
        float s = aParam.z;
        float flick = 0.78 + 0.22 * sin(uTime * (6.0 + 4.0 * s) + s * 40.0) * sin(uTime * (2.3 + s) + s * 13.0);
        float doused = uDrop.w * (1.0 - smoothstep(uDrop.z * 0.45, uDrop.z, distance(aBase.xz, uDrop.xy)));
        float h = aParam.y * flick * uLevel * (1.0 - 0.85 * doused), w = aParam.x * (0.85 + 0.15 * flick) * (0.4 + 0.6 * uLevel);
        vec3 toCam = cameraPosition - aBase; toCam.y = 0.0;
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + 1e-5);
        vec3 p = aBase + right * position.x * w + vec3(0.0, position.y * h, 0.0);
        p.xz += vec2(${WIND.x.toFixed(3)}, ${WIND.z.toFixed(3)}) * position.y * position.y * h * uLean;   // the wind lays the flames over
        p += right * sin(uTime * (1.7 + s) + s * 30.0 - position.y * 4.0) * position.y * w * 0.12;                  // and they sway
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        vUv = uv; vSeed = s; vFog = fogOf(-mv.z); vTall = h / max(w, 0.01);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDay;
      varying vec2 vUv; varying float vSeed, vFog, vTall;
      ${FOG}
      ${NOISE}
      void main() {
        // measured in flame widths both ways, so the curls stay round however tall the flame is
        float y = vUv.y, t = uTime * (1.5 + 0.5 * vSeed);
        vec2 p = vec2(vUv.x - 0.5, y * vTall), o = vec2(vSeed * 37.0, vSeed * 91.0);
        vec2 curl = vec2(fbm(p * 2.1 + o - vec2(0.0, t)), fbm(p * 2.1 + o + 19.0 - vec2(0.0, t * 1.15))) - 0.5;
        float x = p.x + curl.x * (0.10 + 0.75 * y);
        float n = fbm(vec2(x * 5.0, p.y * 2.3 - t * 2.1) + curl * 1.8 + o) - 0.5;                       // the tongues, licking upwards
        float width = 0.40 * pow(max(0.0, 1.0 - y), 0.65) * (0.72 + 0.28 * smoothstep(0.0, 0.16, y));
        float f = 1.0 - abs(x) / max(width, 0.02);
        f = min(f, 0.9) + n * (0.9 + 2.4 * y) - y * 0.42;                                               // the higher, the more it is torn into shreds
        f *= smoothstep(0.0, 0.05, y) * smoothstep(0.0, 0.1, vUv.x) * smoothstep(1.0, 0.9, vUv.x) * smoothstep(1.0, 0.86, y);
        float a = smoothstep(0.04, 0.30, f);
        if (a < 0.01) discard;
        float heat = clamp(f * (1.12 - 0.62 * y) + n * 0.35, 0.0, 1.0);
        vec3 col = mix(vec3(0.34, 0.03, 0.0), vec3(0.95, 0.20, 0.015), smoothstep(0.05, 0.34, heat));     // dark red rims, orange, yellow at the heart
        col = mix(col, vec3(1.0, 0.50, 0.07), smoothstep(0.30, 0.58, heat));
        col = mix(col, vec3(1.0, 0.80, 0.32), smoothstep(0.58, 0.92, heat));
        a *= 1.0 - 0.85 * vFog;
        gl_FragColor = vec4(col * a * (1.0 + 0.45 * uDay), a * (0.45 + 0.35 * smoothstep(0.1, 0.6, heat)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const flameMesh = new THREE.Mesh(fg, flameMat);
  flameMesh.frustumCulled = false;
  flameMesh.renderOrder = 3;
  root.add(flameMesh);

  // ---- smoke: spherical billboards that rise from the front, swell, lean downwind and thin out
  const PUFFS = 150;
  const pBase = new Float32Array(PUFFS * 3), pSeed = new Float32Array(PUFFS * 4);
  for (let i = 0; i < PUFFS; i++) {
    const a = (r() - 0.5) * Math.PI * (r() < 0.75 ? 1.0 : 1.9);
    const [x, z] = edge(a * 0.7, 0.75 + r() * 0.2);
    pBase.set([x, ground(x, z), z], i * 3);
    pSeed.set([i / PUFFS + r() * 0.004, r(), r(), 0.7 + r() * 0.6 * (0.4 + 0.6 * Math.max(0, Math.cos(a)))], i * 4);
  }
  const pg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  pg.instanceCount = PUFFS;
  pg.setAttribute("aBase", new THREE.InstancedBufferAttribute(pBase, 3));
  pg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(pSeed, 4));
  const smokeU = {
    uTime: { value: 0 }, uLevel: { value: 0 }, uDrift: { value: 1 }, uLight: { value: 1 }, uGlow: { value: 0 },
    uSun: { value: new THREE.Color() }, uMap: { value: puffTexture() }, ...fogU,
  };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: smokeU, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime, uLevel, uDrift;
      attribute vec3 aBase; attribute vec4 aSeed;
      varying vec2 vUv; varying float vAge, vFog, vShade;
      ${FOG}
      const float LIFE = 54.0;
      void main() {
        float age = fract(uTime / LIFE + aSeed.x);
        float rise = 300.0 * pow(age, 0.85) * (0.8 + 0.4 * aSeed.y);
        vec3 wind = vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.z.toFixed(3)});
        vec3 side = vec3(-wind.z, 0.0, wind.x);
        float swirl = sin(uTime * 0.21 + aSeed.z * 30.0) * 14.0 * age;
        vec3 c = aBase + vec3(0.0, rise, 0.0)
               + wind * uDrift * (25.0 * age + 300.0 * age * age)
               + side * ((aSeed.z - 0.5) * 50.0 * age * age + swirl);
        float size = mix(5.0, 85.0, pow(age, 0.8)) * aSeed.w * (0.45 + 0.55 * uLevel);
        float ang = aSeed.y * 6.283 + age * (aSeed.z - 0.5) * 3.0;
        vec2 q = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * position.xy;
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec4 mv = viewMatrix * vec4(c + (right * q.x + up * q.y) * size, 1.0);
        gl_Position = projectionMatrix * mv;
        vUv = uv; vAge = age; vFog = fogOf(-mv.z);
        vShade = position.y + 0.5;   // 0 underside … 1 top of the puff
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uLevel, uLight, uGlow; uniform vec3 uSun;
      varying vec2 vUv; varying float vAge, vFog, vShade;
      ${FOG}
      void main() {
        float a = texture2D(uMap, vUv).r;
        a *= smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.45, 1.0, vAge)) * uLevel * 0.5;
        if (a < 0.004) discard;
        // thick brown-grey smoke low down, paler and thinner as it rises; lit from above by the sky and sun,
        // from below by the fire (strongest at night)
        vec3 col = mix(vec3(0.2, 0.17, 0.15), vec3(0.66, 0.63, 0.6), smoothstep(0.0, 0.6, vAge));
        col *= uLight * (0.75 + 0.35 * vShade) * mix(vec3(1.0), uSun, 0.35);
        col += vec3(1.0, 0.38, 0.08) * uGlow * (1.0 - smoothstep(0.0, 0.3, vAge)) * (1.0 - 0.6 * vShade);
        col = mix(col, uFogColor, vFog * 0.85);
        gl_FragColor = vec4(col, a * (1.0 - 0.5 * vFog));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const smoke = new THREE.Mesh(pg, smokeMat);
  smoke.frustumCulled = false;
  smoke.renderOrder = 2;
  root.add(smoke);

  // ---- sparks: tiny embers lifted on the heat and blown downwind
  const SPARKS = 350;
  const kb = new Float32Array(SPARKS * 3), ks = new Float32Array(SPARKS * 3);
  for (let i = 0; i < SPARKS; i++) {
    const a = (r() - 0.5) * Math.PI * 1.1;
    const [x, z] = edge(a, 0.92 + r() * 0.1);
    kb.set([x, ground(x, z) + 1, z], i * 3);
    ks.set([r(), r(), r()], i * 3);
  }
  const kg = new THREE.BufferGeometry();
  kg.setAttribute("position", new THREE.BufferAttribute(kb, 3));
  kg.setAttribute("aSeed", new THREE.BufferAttribute(ks, 3));
  const sparkU = { uTime: { value: 0 }, uLevel: { value: 0 }, uDrift: { value: 1 }, uScale: { value: 800 }, ...fogU };
  const sparkMat = new THREE.ShaderMaterial({
    uniforms: sparkU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uLevel, uDrift, uScale;
      attribute vec3 aSeed;
      varying float vA, vFog;
      ${FOG}
      void main() {
        float age = fract(uTime / (5.0 + 6.0 * aSeed.x) + aSeed.y);
        vec3 wind = vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.z.toFixed(3)});
        vec3 p = position + vec3(0.0, 85.0 * age * (0.5 + aSeed.z), 0.0) + wind * uDrift * 40.0 * age * age
               + vec3(sin(uTime * 2.0 + aSeed.x * 40.0), 0.0, cos(uTime * 1.7 + aSeed.y * 40.0)) * 3.0 * age;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(0.35 * uScale / -mv.z, 1.0, 4.0);
        vFog = fogOf(-mv.z);
        vA = uLevel * (1.0 - age) * (0.5 + 0.5 * sin(uTime * 20.0 + aSeed.z * 60.0)) * (1.0 - vFog);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vFog;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.2, 0.5, d)) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.15) * a * 2.0, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sparks = new THREE.Points(kg, sparkMat);
  sparks.frustumCulled = false;
  sparks.renderOrder = 4;
  root.add(sparks);

  // ---- glow: always in the scene (so no shader recompiles), dark when there is no fire
  const [hx, hz] = edge(0, 0.9);
  const glow = new THREE.PointLight(0xff7a2c, 0, 180, 1.6);
  glow.position.set(hx, ground(hx, hz) + 20, hz);
  scene.add(glow);   // outside root: hiding root must not change the light count

  // ---- trees: blacken the crowns inside the scar, scorch the ones just beyond the front
  const trees = [];   // { mesh, index, base colour, char 0..1, scorch 0..1 }
  const M4 = new THREE.Matrix4(), col = new THREE.Color();
  scene.traverse((o) => {
    if (!o.isInstancedMesh || !o.instanceColor || !/^felt[\d.]+(needle|leaf)/.test(o.material.customProgramCacheKey?.() || "")) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, M4);
      const x = M4.elements[12], z = M4.elements[14];
      if (Math.abs(x - C.x) > RX * 1.5 || Math.abs(z - C.z) > RZ * 1.7) continue;
      const e = burnt(x, z);
      if (e > 1.22) continue;
      o.getColorAt(i, col);
      trees.push({ mesh: o, index: i, base: col.clone(), char: 1 - smooth(0.86, 1.0, e), scorch: smooth(0.9, 1.0, e) * (1 - smooth(1.08, 1.22, e)) });
    }
  });
  const CHAR = new THREE.Color(0.07, 0.06, 0.055), SCORCH = new THREE.Color(0.62, 0.36, 0.16);
  let treeLevel = -1;
  const paintTrees = (k) => {
    const touched = new Set();
    for (const t of trees) {
      col.copy(t.base).lerp(SCORCH, t.scorch * k).lerp(CHAR, t.char * k);
      t.mesh.setColorAt(t.index, col);
      touched.add(t.mesh);
    }
    for (const m of touched) m.instanceColor.needsUpdate = true;
    treeLevel = k;
  };

  // ---------------------------------------------------------------- frame
  let time = 0, level = 0, forced = false;
  const drop = flameU.uDrop.value;
  root.visible = false;
  const fogC = new THREE.Color();
  return {
    root,
    get level() { return level; },
    center: C,
    /** The Virtual Tour lets it burn in any season while it passes. */
    force(on) { forced = on; },
    /** Water dropped at (x, z) over radius r: the flames there die down, then slowly come back. */
    douse(x, z, r = 16) { drop.set(x, z, r, 1); },
    update(dt) {
      time += dt;
      drop.w *= Math.exp(-dt / 22);
      const burns = seasons.name !== "winter";
      const target = forced ? 1 : burns ? (seasons.weather === "rain" ? 0.25 : 1) : 0;
      level += (target - level) * (1 - Math.exp(-dt * (target > level ? (forced ? 1.6 : 0.6) : 1.2)));
      if (level < 0.002 && target === 0) level = 0;
      // the scar and burnt trees stay until winter (even while rain damps the flames)
      const scarK = Math.min(1, level * 3);
      if (Math.abs(scarK - treeLevel) > 0.01 || (scarK === 0 && treeLevel !== 0)) paintTrees(scarK);
      root.visible = level > 0;
      glow.intensity = 0;
      if (!root.visible) return;

      const { day, night } = seasons.light;
      const wind = seasons.wind;
      const flick = 0.82 + 0.1 * Math.sin(time * 7.3) + 0.08 * Math.sin(time * 13.1 + 1.3);
      scarMat.opacity = scarK;
      scarMat.emissiveIntensity = level * (0.5 + 2.2 * night) * flick;
      glow.intensity = level * (150 + 1100 * night) * flick;

      const fog = scene.fog;
      fogC.copy(fog.color);
      fogU.uFogColor.value.copy(fogC); fogU.uFogNear.value = fog.near; fogU.uFogFar.value = fog.far;
      flameU.uTime.value = time; flameU.uLevel.value = level; flameU.uLean.value = 0.15 + 0.5 * wind; flameU.uDay.value = day;
      smokeU.uTime.value = time; smokeU.uLevel.value = level; smokeU.uDrift.value = 0.35 + 1.1 * wind;
      smokeU.uLight.value = 0.12 + 0.88 * day; smokeU.uGlow.value = level * (0.06 + 0.4 * night) * flick;
      smokeU.uSun.value.copy(fogC);
      sparkU.uTime.value = time; sparkU.uLevel.value = level; sparkU.uDrift.value = 0.35 + 1.1 * wind;
      sparkU.uScale.value = innerHeight;
    },
  };
}
