// Shaders and textures shared by the river, the pools and the falls. Everything works in scene-linear light, takes
// the season's sun, sky and fog, and is animated from one clock (the existing render loop drives it).
import * as THREE from "three";
import { rng } from "./forest.js";

/** Uniforms every water material shares by reference. */
export function waterUniforms(turbulence) {
  return {
    uTime: { value: 0 }, uDay: { value: 1 }, uIce: { value: 0 }, uWind: { value: 0.3 }, uFoam: { value: 1 }, uMist: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() }, uFog: { value: new THREE.Vector2(100, 300) },
    tRipple: { value: rippleTexture() }, tNoise: { value: noiseTexture() }, tTurb: { value: turbulence },
  };
}

const wrapTex = (d, n) => {
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
};
/** Tiling ripples: RG = slope, B = height. */
function rippleTexture() {
  const N = 256, r = rng(77), h = new Float32Array(N * N), d = new Uint8Array(N * N * 4), waves = [];
  for (let i = 0; i < 40; i++) {
    const a = r() * 6.283, f = 2 + r() * r() * 22, kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f);
    if (kx || ky) waves.push([kx, ky, r() * 6.283, 1 / Math.pow(Math.hypot(kx, ky), 1.05)]);
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (const [kx, ky, p, a] of waves) s += a * Math.sin(((kx * x + ky * y) / N) * 6.28318 + p); h[y * N + x] = s; }
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)], b = (v) => Math.min(255, Math.max(0, v * 127 + 128));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d.set([b((at(x + 1, y) - at(x - 1, y)) * 2.6), b((at(x, y + 1) - at(x, y - 1)) * 2.6), b(at(x, y) * 0.45), 255], (y * N + x) * 4);
  return wrapTex(d, N);
}
/** Tiling noise: R = clouds, G = streaks (fine across, long down), B = cells of foam, A = fine grain. */
function noiseTexture() {
  const N = 256, r = rng(99), lat = Array.from({ length: 4 }, () => Float32Array.from({ length: 4096 }, r)), d = new Uint8Array(N * N * 4);
  const s = (t) => t * t * (3 - 2 * t);
  const val = (L, u, v, fx, fy) => {
    const x = u * fx, y = v * fy, xi = Math.floor(x), yi = Math.floor(y), a = s(x - xi), b = s(y - yi), g = (i, j) => L[((j % fy) * 67 + (i % fx) * 131 + fx * 7) % 4096];
    return (g(xi, yi) * (1 - a) + g(xi + 1, yi) * a) * (1 - b) + (g(xi, yi + 1) * (1 - a) + g(xi + 1, yi + 1) * a) * b;
  };
  const fbm = (L, u, v, fx, fy) => val(L, u, v, fx, fy) * 0.52 + val(L, u, v, fx * 2, fy * 2) * 0.27 + val(L, u, v, fx * 4, fy * 4) * 0.14 + val(L, u, v, fx * 8, fy * 8) * 0.07;
  const pts = Array.from({ length: 90 }, () => [r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N;
    let f1 = 9, f2 = 9;
    for (const [px, py] of pts) { let dx = Math.abs(u - px), dy = Math.abs(v - py); if (dx > 0.5) dx = 1 - dx; if (dy > 0.5) dy = 1 - dy; const q = dx * dx + dy * dy; if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q; }
    const cell = Math.min(1, (Math.sqrt(f2) - Math.sqrt(f1)) * 16);
    d.set([fbm(lat[0], u, v, 4, 4) * 255, fbm(lat[1], u, v, 16, 2) * 255, (1 - cell) * 255, fbm(lat[3], u, v, 24, 24) * 255], (y * N + x) * 4);
  }
  return wrapTex(d, N);
}

const COMMON = /* glsl */ `
uniform float uTime, uDay, uIce, uWind, uFoam, uMist;
uniform vec3 uSunDir, uSun, uSky, uFogColor; uniform vec2 uFog;
uniform sampler2D tRipple, tNoise;
vec3 foamLight() { return vec3(0.90, 0.94, 0.96) * (0.07 + 0.93 * uDay) + uSun * max(uSunDir.y, 0.0) * 0.03; }
`;

/** The river and pools: clear turquoise in soft steps, a white light net dragged along by the current, crisp foam. */
export const riverShader = {
  vertexShader: /* glsl */ `
    uniform mat4 uMirrorMat;
    attribute vec4 aFlow;      // current (xz, m/s), foam, turbulence
    attribute float aDepth;
    varying vec4 vRef, vFlow; varying vec3 vW; varying float vD, vDepth;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xyz; vFlow = aFlow; vDepth = aDepth;
      vRef = uMirrorMat * w;
      vec4 mv = viewMatrix * w; vD = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: COMMON + /* glsl */ `
    uniform sampler2D tMirror; uniform float uMirror, uPoolY;
    uniform vec4 uFoot[FALL_COUNT]; uniform float uForce[FALL_COUNT];      // where each fall lands: x, z, half its width, water level; how hard
    varying vec4 vRef, vFlow; varying vec3 vW; varying float vD, vDepth;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
    /** Rings of single drops: each cell has one that spreads and dies, then another somewhere else in the cell.
     *  xy = slope, z = crest. */
    vec3 dropRings(vec2 p, float px) {
      vec2 id = floor(p); float h = hash(id), t = uTime * (0.55 + 0.4 * h) + h * 9.0, n = floor(t), q = t - n;
      vec2 o = fract(p) - 0.5 - (vec2(hash(id + n), hash(id - n)) - 0.5) * 0.4;
      float l = length(o), e = (l - q * 0.3) * 44.0, a = exp(-e * e * 0.12) * (1.0 - q) * smoothstep(0.0, 0.1, q) * (1.0 - smoothstep(0.03, 0.09, px));
      return vec3(o / max(l, 0.01) * cos(e) * a, max(sin(e + 1.57), 0.0) * a);
    }
    void main() {
      float ice = uIce * (1.0 - smoothstep(0.35, 0.95, length(vFlow.xy) + vFlow.z));       // only still water freezes
      vec2 vel = vFlow.xy * (1.0 - ice);
      // flow mapping: two copies of the pattern are dragged along the current, half a cycle apart, and each fades
      // out before its stretching shows
      float c = uTime * 0.55 + texture2D(tNoise, vW.xz * 0.031).r * 1.6;
      float p0 = fract(c), p1 = fract(c + 0.5), k = abs(1.0 - 2.0 * p0);
      vec2 d0 = vW.xz - vel * (p0 - 0.5) * 1.8, d1 = vW.xz - vel * (p1 - 0.5) * 1.8 + 13.7;
      vec3 rip = mix(texture2D(tRipple, d0 * 0.16).rgb, texture2D(tRipple, d1 * 0.16).rgb, k);
      vec3 fine = mix(texture2D(tRipple, d0 * 0.53).rgb, texture2D(tRipple, d1 * 0.53).rgb, k);
      vec4 nz = mix(texture2D(tNoise, d0 * 0.21), texture2D(tNoise, d1 * 0.21), k);
      vec4 nf = mix(texture2D(tNoise, d0 * 0.67), texture2D(tNoise, d1 * 0.67), k);
      float rough = 0.26 + 0.35 * uWind + 0.35 * min(length(vel), 2.0) + vFlow.w * 0.9;
      vec2 s = ((rip.rg - 0.5) * 1.5 + (fine.rg - 0.5) * 0.8) * rough * mix(1.0, 0.1, ice);
      // where a fall lands: white rings roll away from its foot, and single drops set small ones among them
      float crest = 0.0;
      vec2 at = vW.xz; float cell = max(length(dFdx(at)), length(dFdy(at)));
      for (int i = 0; i < FALL_COUNT; i++) {
        vec4 ft = uFoot[i]; float force = uForce[i];
        vec2 to = vec2(at.x - clamp(at.x, ft.x - ft.z, ft.x + ft.z), at.y - ft.y);
        float d = length(to), reach = exp(-d / (6.0 * force)) * step(abs(vW.y - ft.w), 0.5) * (1.0 - ice);
        if (reach < 0.03) continue;
        float len = 1.5 + 0.9 * force, ph = (d / len - uTime * 0.42) * 6.28318 + (nz.r - 0.5) * 2.0 + (texture2D(tNoise, at * 0.045).r - 0.5) * 6.0;
        float gust = smoothstep(0.36, 0.6, texture2D(tNoise, vec2(at.x * 0.05, (d - uTime * 0.42 * len) * 0.05)).r);
        crest += smoothstep(0.80 - 0.1 * reach, 0.93, sin(ph)) * smoothstep(0.05, 0.3, reach) * gust;
        crest += dropRings(at * 0.55, cell * 0.55).z * smoothstep(0.1, 0.45, reach) * 1.6;
      }
      vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), v = normalize(cameraPosition - vW);
      float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0), lit = 0.1 + 0.9 * uDay;
      // three clear blues by depth, their borders wavering a little
      float dep = vDepth + (nz.r - 0.5) * 0.35;
      vec3 body = mix(vec3(0.456, 0.730, 0.723), vec3(0.188, 0.503, 0.565), smoothstep(0.12, 0.75, dep));
      body = mix(body, vec3(0.068, 0.323, 0.418), smoothstep(0.8, 1.9, dep));
      body = mix(body, vec3(0.314, 0.610, 0.665), clamp(vFlow.w * 0.7, 0.0, 0.7));
      // the light net that plays over the water, as drawn with a white brush
      float net = mix(texture2D(tNoise, d0 * 0.043 + (rip.rg - 0.5) * 0.05).b, texture2D(tNoise, d1 * 0.043 + (rip.rg - 0.5) * 0.05).b, k);
      float far = 1.0 - smoothstep(0.10, 0.5, cell);
      body = mix(body, vec3(0.610, 0.823, 0.839), smoothstep(0.60, 0.82, net) * 0.5 * mix(0.35, 1.0, far) * smoothstep(0.1, 0.5, vDepth));
      body = mix(body, vec3(0.708, 0.776, 0.815), ice * 0.85) * lit;
      float level = uMirror * (1.0 - smoothstep(0.5, 1.9, abs(vW.y - uPoolY)));
      vec3 mirror = mix(uSky, texture2D(tMirror, clamp(vRef.xy / vRef.w - s * vec2(0.05, 0.1), 0.002, 0.998)).rgb, level);
      vec3 col = mix(body, mirror, 0.10 + 0.42 * fres);
      col += uSun * smoothstep(0.55, 0.75, pow(max(dot(n, normalize(uSunDir + v)), 0.0), 160.0)) * 0.22;      // a round glint
      // foam with a clean edge: along the shore in two slow bands, round stones and where the current is broken
      float edgeW = vDepth + (nf.r - 0.5) * 0.09 + (nz.r - 0.5) * 0.08, swell = 0.5 + 0.5 * sin(uTime * 0.7 + nz.r * 5.0);
      float shore = 1.0 - smoothstep(0.085, 0.12, edgeW - swell * 0.03);
      float band = smoothstep(0.035, 0.015, abs(edgeW - 0.23 - swell * 0.07)) * smoothstep(0.35, 0.55, nz.g + 0.1);
      float want = clamp(vFlow.z * uFoam, 0.0, 1.35);
      float white = smoothstep(1.0 - want * 0.62, 1.08 - want * 0.62, nz.r * 0.75 + nf.r * 0.25 + 0.12 * nz.b) * smoothstep(0.05, 0.2, want);
      float foam = clamp(max(max(shore, band * 0.75), max(white, min(crest, 1.0) * 0.85)) * (1.0 - ice), 0.0, 1.0);
      col = mix(col, foamLight() * (0.93 + 0.07 * nf.r), foam * 0.96);
      float alpha = clamp(smoothstep(-0.03, 0.02, vDepth) * (0.50 + 0.46 * smoothstep(0.05, 0.8, vDepth)) + foam * smoothstep(-0.06, 0.0, vDepth), 0.0, 1.0);
      gl_FragColor = vec4(mix(col, uFogColor, smoothstep(uFog.x, uFog.y, vD)), alpha);
    }`,
};

/** A falling sheet. aFall = metres across from the middle, seconds since the lip, 0…1 across, 0…1 down. */
export const fallShader = {
  vertexShader: /* glsl */ `
    uniform float uTime, uLayer, uHalf; uniform sampler2D tNoise;
    attribute vec4 aFall; attribute float aLip;      // aLip: 0…1, behind a rock on the edge
    varying vec4 vFall; varying vec3 vN, vW; varying float vD, vLip;
    void main() {
      vFall = aFall; vLip = aLip;
      // billows travel down with the water
      float t = aFall.y - uTime * 1.12, air = smoothstep(0.0, 0.7, aFall.y);
      vec3 p = position;
      float b = texture2D(tNoise, vec2(aFall.x * 0.05 + uLayer * 0.37, t * 0.28)).r - 0.5;
      float b2 = texture2D(tNoise, vec2(aFall.x * 0.13 + 0.4, t * 0.6 + uLayer * 0.21)).r - 0.5;
      p += normal * (b * (1.35 + uLayer * 0.7) + b2 * 0.45) * air;          // it falls in heaving bursts
      vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vec4 mv = viewMatrix * w; vD = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: COMMON + /* glsl */ `
    uniform float uLayer, uHalf;
    varying vec4 vFall; varying vec3 vN, vW; varying float vD, vLip;
    void main() {
      // the pattern is sampled in fall time: it leaves the lip slowly and stretches as gravity speeds it up
      float t = vFall.y - uTime * 1.12, x = vFall.x + (texture2D(tNoise, vec2(vFall.x * 0.08, (vFall.y - uTime * 1.12) * 0.5)).r - 0.5) * 0.6 * smoothstep(0.1, 0.9, vFall.y), air = smoothstep(-0.1, 0.75, vFall.y), down = vFall.w;
      float seed = uLayer * 0.31 + uHalf * 0.13;
      float a = texture2D(tNoise, vec2(x * 0.105 + seed, t * 0.34)).g;                       // ropes of water
      float b = texture2D(tNoise, vec2(x * 0.31 + seed * 2.0 + 0.02 * sin(t * 3.0), t * 0.62 + 0.4)).g;   // strands
      float f = texture2D(tNoise, vec2(x * 0.42 + seed, t * 1.25)).a;                         // broken drops
      float cl = texture2D(tNoise, vec2(x * 0.045 + seed, t * 0.21)).r;                       // surges
      float body = (a * 0.46 + b * 0.36 + f * 0.18 - 0.5) * 2.9 + (cl - 0.5) * 1.5 + 0.55;       // 0…1
      // ledges in the rock behind split the sheet into strands that stay where they are
      float split = texture2D(tNoise, vec2(x * 0.062 + uHalf * 0.21, 0.31)).g + (b - 0.5) * 0.35;
      // the sheet tears open on its way down, first at the edges
      float side = 1.0 - abs(vFall.z * 2.0 - 1.0);
      float edge = smoothstep(0.0, 0.16, side + ((b - 0.5) * 0.4 + (cl - 0.5) * 0.34) * air - 0.03 - 0.05 * air);
      float cover = mix(1.0, smoothstep(-0.12 + 0.3 * uLayer, 0.5 + 0.28 * uLayer, body), air * (0.86 + 0.14 * min(uLayer, 1.0)))
        * mix(1.0, smoothstep(0.34, 0.5, split), air * 0.66 * (1.0 - down * 0.6));
      // below a rock on the edge the sheet is parted; it closes again further down, and foams along the parting
      float gap = vLip * smoothstep(0.02, 0.22, vFall.y) * (1.0 - smoothstep(0.12, 0.62, down + (cl - 0.5) * 0.35));
      cover *= 1.0 - smoothstep(0.3, 0.75, gap + (b - 0.5) * 0.7) * 0.9;
      float froth = smoothstep(0.1, 0.4, vLip) * (1.0 - smoothstep(0.6, 0.95, vLip)) * smoothstep(-0.5, 0.05, vFall.y) * (1.0 - smoothstep(0.2, 0.7, down));
      // painted water: three flat tones with soft steps, white where it breaks
      float w = clamp(froth * 0.6 + body * (0.35 + 0.65 * air) + down * 0.28 + (a - 0.5) * 0.9, 0.0, 1.4);
      vec3 col = mix(vec3(0.175, 0.445, 0.527), vec3(0.407, 0.672, 0.716), smoothstep(0.26, 0.36, w));
      col = mix(col, vec3(0.745, 0.815, 0.839), smoothstep(0.50, 0.60, w));
      col = mix(col, vec3(1.0), smoothstep(0.80, 0.90, w)) * (0.08 + 0.92 * uDay);
      col = mix(col, vec3(0.80, 0.88, 0.92) * (0.1 + 0.9 * uDay), uIce * 0.6);
      float alpha = smoothstep(0.32, 0.5, edge * cover) * 0.96 * smoothstep(1.0, 0.96, down + (f - 0.5) * 0.05) * smoothstep(-1.15, -0.5, vFall.y);
      if (alpha < 0.012) discard;
      gl_FragColor = vec4(mix(col, uFogColor, smoothstep(uFog.x, uFog.y, vD)), alpha);
    }`,
};

/** Splash droplets: each point flies its own throw over and over. */
export const splashShader = {
  vertexShader: /* glsl */ `
    uniform float uTime, uScale, uDay;
    attribute vec4 aVel;      // launch velocity, life
    attribute vec2 aSeed;     // phase, size
    varying float vA;
    void main() {
      float cyc = uTime / aVel.w + aSeed.x, t = fract(cyc) * aVel.w, n = fract(sin(floor(cyc) * 12.98 + aSeed.x * 78.2) * 43758.5);
      vec3 p = position + aVel.xyz * (0.7 + 0.6 * n) * t; p.y -= 4.9 * t * t;
      p.x += (n - 0.5) * 1.4;
      vec4 mv = viewMatrix * vec4(p, 1.0);
      float q = t / aVel.w;
      vA = smoothstep(0.0, 0.08, q) * (1.0 - smoothstep(0.55, 1.0, q)) * smoothstep(1.0, 3.0, -mv.z);
      float px = aSeed.y * uScale / max(0.2, -mv.z);
      vA *= min(1.0, px * 0.8);
      gl_PointSize = clamp(px * 1.9, 1.5, 30.0);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: COMMON + /* glsl */ `
    varying float vA;
    void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(foamLight() * mix(1.0, 0.86, smoothstep(0.2, 0.9, d * 0.6 + gl_PointCoord.y * 0.5)), vA * (1.0 - smoothstep(0.82, 1.0, d))); }`,
};

/** Mist: soft camera-facing puffs that rise from the foot of a fall and drift off. */
export const mistShader = {
  vertexShader: /* glsl */ `
    uniform float uTime, uWind;
    attribute vec4 aPuff;      // centre, size
    attribute vec3 aSeed;      // phase, chance, low fog: where across the fall it starts (0: a rising puff)
    varying vec2 vQ; varying float vA, vS, vD;
    void main() {
      float low = step(0.0001, abs(aSeed.z));
      float life = 7.0 + aSeed.y * 5.0, q = fract(uTime / life + aSeed.x);
      vec3 c = aPuff.xyz + vec3((aSeed.y - 0.5) * 3.0 + uWind * 3.0 * q, q * aPuff.w * 0.75, 1.0 + q * 5.0 * (0.4 + aSeed.y));
      // the falling water pushes the air out along the surface: the fog fans out, swells and hardly rises
      float out_ = 1.0 - (1.0 - q) * (1.0 - q);
      c = mix(c, aPuff.xyz + vec3(aSeed.z * out_ * 0.9 + uWind * 0.7 * q, 0.25 + q * 0.3, out_ * 1.15) * vec3(aPuff.w) * vec3(1.0, 0.8, 1.0), low);
      float s = aPuff.w * mix(0.45 + 0.75 * q, 0.7 + 1.1 * out_, low), an = aSeed.x * 6.28 + q * 0.5;
      vec4 mv = viewMatrix * vec4(c, 1.0);
      vec2 o = mat2(cos(an), -sin(an), sin(an), cos(an)) * position.xy * s;
      o.y *= mix(1.0, 0.55, low);                   // lying flat
      mv.xy += o;
      vQ = position.xy * 2.0; vS = aSeed.x; vD = -mv.z;
      vA = smoothstep(0.0, 0.2, q) * (1.0 - smoothstep(0.45, 1.0, q)) * smoothstep(1.5, 9.0, -mv.z) * mix(1.0, 1.7 * smoothstep(-0.5, 0.7, c.y + o.y - aPuff.y), low);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: COMMON + /* glsl */ `
    uniform sampler2D tTurb;
    varying vec2 vQ; varying float vA, vS, vD;
    void main() {
      float d = dot(vQ, vQ); if (d > 1.0) discard;
      float n = texture2D(tNoise, vQ * 0.16 + vec2(vS * 3.0, vS * 7.0 - uTime * 0.012)).r;
      // turbulence curls the puffs into wisps
      float w = texture2D(tTurb, vQ * 0.2 + vec2(vS * 5.0 + n * 0.12, vS * 3.0 - uTime * 0.021)).r;
      float a = smoothstep(1.0, 0.45, d + (n - 0.5) * 0.7 + (w - 0.5) * 0.25) * vA * 0.30 * uMist;
      gl_FragColor = vec4(mix(foamLight(), uFogColor, 0.1 + 0.9 * smoothstep(uFog.x, uFog.y, vD)), a);
    }`,
};
