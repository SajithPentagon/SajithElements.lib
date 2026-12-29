// Environment: season, time of day, sunshine and wind.
//  - One preset per season drives the foliage (tint, autumn colour, leaf fall, blossom, snow), the ground
//    (grass / forest-floor tint, snow cover), sky, fog, light, day length and the weather particles
//    (blossom petals, falling leaves, snow). Changing season blends every value smoothly.
//  - Time of day moves the sun (sunrise → noon → sunset, with season-dependent day length and height),
//    colours the sky at dawn / dusk, and at night swaps to moonlight, stars and lit street lamps.
//  - Weather: sunny (clear sky), cloudy (overcast, soft light) or rain (dark overcast, mist, wind-slanted rain
//    streaks, wet paving with puddles, see rain-ground.js). In winter, rain falls as heavy snow.
//  - Wind strength drives the tree sway, gusts and lean, and how hard the weather particles drift.
import * as THREE from "three";
import { RAIN as RAIN_SETTINGS } from "./rain-ground.js";
import { BUILDING } from "./layout.js";

const C = (hex) => new THREE.Color(hex);
const T = (r, g, b) => new THREE.Color(r, g, b);

export const SEASONS = {
  spring: {
    label: "Spring",
    leaf: { tint: T(1.1, 1.2, 0.82), dry: 0, bare: 0.12, bloom: 1, snow: 0 },
    needle: { tint: T(1.06, 1.12, 0.9), dry: 0, bare: 0, bloom: 0, snow: 0 },
    grass: { tint: T(1.08, 1.16, 0.84), dry: 0, bare: 0, bloom: 0, snow: 0 },
    ground: { grass: T(1.06, 1.14, 0.86), litter: T(0.95, 1.02, 0.9), snow: 0 },
    sky: [C(0x3f7dbd), C(0x92bade), C(0xd3e2ea)],
    fog: { color: C(0xc6d6e0), near: 140, far: 440 }, bg: C(0xcad8e2),
    sun: { color: C(0xfff6e6), intensity: 2.0, rise: 6, set: 19.5, high: 52 },
    hemi: { sky: C(0xe6efff), ground: C(0x6f6a55), intensity: 0.62 },
    exposure: 0.97, env: 0.42,
    fx: { petals: 1, leaves: 0, snow: 0 },
  },
  summer: {
    label: "Summer",
    leaf: { tint: T(1, 1, 1), dry: 0, bare: 0, bloom: 0, snow: 0 },
    needle: { tint: T(1, 1, 1), dry: 0, bare: 0, bloom: 0, snow: 0 },
    grass: { tint: T(1, 1, 1), dry: 0, bare: 0, bloom: 0, snow: 0 },
    ground: { grass: T(1, 1, 1), litter: T(1, 1, 1), snow: 0 },
    sky: [C(0x3c76b6), C(0x8fb5d8), C(0xcfdee8)],
    fog: { color: C(0xc1d1dc), near: 135, far: 430 }, bg: C(0xc9d3de),
    sun: { color: C(0xfff1dc), intensity: 2.0, rise: 5, set: 21, high: 60 },
    hemi: { sky: C(0xe4ecff), ground: C(0x6d6457), intensity: 0.6 },
    exposure: 0.95, env: 0.42,
    fx: { petals: 0, leaves: 0, snow: 0 },
  },
  autumn: {
    label: "Autumn",
    leaf: { tint: T(1, 1, 1), dry: 1, bare: 0.28, bloom: 0, snow: 0 },
    needle: { tint: T(0.9, 0.92, 0.82), dry: 0, bare: 0, bloom: 0, snow: 0 },
    grass: { tint: T(1.05, 1.0, 0.8), dry: 0.75, bare: 0, bloom: 0, snow: 0 },
    ground: { grass: T(1.10, 1.0, 0.84), litter: T(0.92, 0.97, 0.93), snow: 0 },
    sky: [C(0x4a7cb0), C(0x9dbbd2), C(0xd9dedd)],
    fog: { color: C(0xc9d2d6), near: 125, far: 410 }, bg: C(0xd2cdc4),
    sun: { color: C(0xffd5a0), intensity: 1.75, rise: 7, set: 18.5, high: 38 },
    hemi: { sky: C(0xf0e6d6), ground: C(0x6a5544), intensity: 0.58 },
    exposure: 0.95, env: 0.4,
    fx: { petals: 0, leaves: 1, snow: 0 },
  },
  winter: {
    label: "Winter",
    leaf: { tint: T(0.9, 0.9, 0.9), dry: 0.6, bare: 0.93, bloom: 0, snow: 0.6 },
    needle: { tint: T(0.82, 0.88, 0.86), dry: 0, bare: 0, bloom: 0, snow: 1 },
    grass: { tint: T(0.9, 0.9, 0.85), dry: 1, bare: 0.9, bloom: 0, snow: 1 },
    ground: { grass: T(0.95, 0.95, 0.9), litter: T(0.9, 0.9, 0.9), snow: 1 },
    sky: [C(0x8b9fb4), C(0xc7d1da), C(0xe5e9ed)],
    fog: { color: C(0xd3dbe2), near: 85, far: 310 }, bg: C(0xd5dce3),
    sun: { color: C(0xe8eeff), intensity: 1.3, rise: 8, set: 16.5, high: 24 },
    hemi: { sky: C(0xeef3ff), ground: C(0xaab3bd), intensity: 0.85 },
    exposure: 0.88, env: 0.5,
    fx: { petals: 0, leaves: 0, snow: 1 },
  },
};
export const SEASON_ORDER = ["spring", "summer", "autumn", "winter"];

// ---------------------------------------------------------------- weather particles
const PARTICLE_VS = /* glsl */ `
uniform float uTime, uSize, uFall, uScale, uSpin;
uniform vec3 uCenter, uBox;
uniform vec2 uDrift;         // accumulated wind drift (m)
uniform vec4 uHole;          // building footprint (x0, z0, x1, z1): no weather indoors
uniform float uHoleTop;
attribute vec4 aSeed;
varying float vAlpha;
varying float vRot;
varying float vTone;
varying float vSize;
void main() {
  float w = aSeed.w;
  vec3 p = aSeed.xyz * uBox;
  p.y -= uTime * uFall * (0.7 + w * 0.6);
  p.x += sin(uTime * 0.6 + w * 31.0) * 1.4 + uDrift.x * (0.7 + w * 0.6);   // carried by the wind
  p.z += cos(uTime * 0.45 + w * 17.0) * 1.1 + uDrift.y * (0.7 + w * 0.6);
  vec3 lo = uCenter - uBox * 0.5;
  p = lo + mod(p - lo, uBox);                                  // wrap into a box that follows the camera
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(uSize * (0.75 + w * 0.5) * uScale / max(d, 0.1), 1.0, 64.0);
  vSize = gl_PointSize;
  float inside = step(uHole.x, p.x) * step(p.x, uHole.z) * step(uHole.y, p.z) * step(p.z, uHole.w) * step(p.y, uHoleTop);
  float edge = min(min(p.y - lo.y, lo.y + uBox.y - p.y), 6.0) / 6.0;   // fade at the box top / bottom
  vAlpha = (1.0 - inside) * clamp(edge, 0.0, 1.0) * smoothstep(0.3, 1.5, d);
  vRot = uTime * uSpin * (w - 0.5) * 6.0 + w * 40.0;
  vTone = fract(w * 7.13);
}`;
const PARTICLE_FS = /* glsl */ `
uniform vec3 uColorA, uColorB;
uniform float uAmount, uShape, uLight, uSlant;
varying float vAlpha;
varying float vSize;
varying float vRot;
varying float vTone;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a;
  if (uShape < 0.5) {
    a = smoothstep(0.5, 0.15, length(q));                     // snowflake: soft round dot
  } else if (uShape > 1.5) {
    // rain: a thin streak (about one pixel wide) along the fall direction, slanted by the wind
    q.x += q.y * uSlant;
    float hw = 0.75 / vSize;
    a = (1.0 - smoothstep(hw * 0.4, hw, abs(q.x))) * smoothstep(0.5, 0.2, abs(q.y)) * 0.55;
  } else {
    float c = cos(vRot), s = sin(vRot);
    q = mat2(c, -s, s, c) * q;
    q.y *= 0.55 + 0.45 * abs(sin(vRot * 0.7));               // tumbling leaf / petal seen edge-on at times
    float r = length(q * vec2(1.0, 1.9));
    if (uShape > 1.1) r *= 1.12 - 0.3 * cos(atan(q.y * 1.9, q.x) * 5.0);    // autumn leaves: five lobes
    a = smoothstep(0.42, 0.3, r);
  }
  a *= vAlpha * uAmount;
  if (a < 0.02) discard;
  gl_FragColor = vec4(mix(uColorA, uColorB, vTone) * uLight, a);
  #include <colorspace_fragment>
}`;

function particles(count, { size, fall, spin, shape, a, b, box }) {
  const g = new THREE.BufferGeometry();
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));   // unused; keeps three happy
  const B = BUILDING;
  const mat = new THREE.ShaderMaterial({
    vertexShader: PARTICLE_VS,
    fragmentShader: PARTICLE_FS,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: size }, uFall: { value: fall }, uSpin: { value: spin }, uScale: { value: 500 },
      uCenter: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...box) },
      uHole: { value: new THREE.Vector4(B.x0 - 0.5, B.z0 - 0.5, B.x1 + 0.5, B.z1 + 0.5) }, uHoleTop: { value: B.wallH + 5 },
      uColorA: { value: C(a) }, uColorB: { value: C(b) }, uAmount: { value: 0 }, uShape: { value: shape }, uLight: { value: 1 }, uSlant: { value: 0 }, uDrift: { value: new THREE.Vector2() },
    },
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.visible = false;
  pts.renderOrder = 2;
  return pts;
}

// ---------------------------------------------------------------- sky objects: sun disc, moon, stars
function glowTexture(stops) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) gr.addColorStop(o, col);
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function skySprite(tex, size) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  m.scale.setScalar(size);
  m.renderOrder = -0.5;
  return m;
}
function stars() {
  const n = 900, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 0.92 + 0.08, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    p.set([Math.cos(a) * r * 540, u * 540, Math.sin(a) * r * 540], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  m.renderOrder = -0.6;
  m.frustumCulled = false;
  return m;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NOON_AZ = Math.atan2(22, 30);   // noon sun comes from the front-right of the plant (+x, +z)

// ---------------------------------------------------------------- controller
export function createSeasons({ scene, renderer, camera, sun, hemi, fill, site, initial = "summer" }) {
  const S = site.season;
  const fx = {
    snow: particles(9000, { size: 0.09, fall: 1.1, spin: 0, shape: 0, a: 0xffffff, b: 0xe8f0ff, box: [110, 50, 110] }),
    leaves: particles(1400, { size: 0.10, fall: 1.4, spin: 1.2, shape: 1.25, a: 0xa8743a, b: 0x7d4422, box: [110, 40, 110] }),
    petals: particles(1100, { size: 0.08, fall: 0.6, spin: 1.6, shape: 1, a: 0xffd6e2, b: 0xfff6f2, box: [100, 34, 100] }),
    rain: particles(14000, { size: 0.55, fall: 11, spin: 0, shape: 2, a: 0xc9d4de, b: 0xaebccb, box: [100, 44, 100] }),
  };
  for (const p of Object.values(fx)) scene.add(p);
  const sunDisc = skySprite(glowTexture([[0, "rgba(255,255,255,1)"], [0.07, "rgba(255,250,235,1)"], [0.11, "rgba(255,230,190,0.55)"], [0.35, "rgba(255,210,150,0.12)"], [1, "rgba(255,200,140,0)"]]), 230);
  const moon = skySprite(glowTexture([[0, "rgba(235,240,255,1)"], [0.1, "rgba(225,232,250,1)"], [0.13, "rgba(190,205,240,0.25)"], [0.45, "rgba(150,170,230,0.05)"], [1, "rgba(0,0,0,0)"]]), 120);
  const starField = stars();
  scene.add(sunDisc, moon, starField);
  const skyDome = site.root.getObjectByName("sky");

  // the live (blended) state, starting from the initial preset
  const clone = (p) => ({
    leaf: { ...p.leaf, tint: p.leaf.tint.clone() }, needle: { ...p.needle, tint: p.needle.tint.clone() }, grass: { ...p.grass, tint: p.grass.tint.clone() },
    ground: { ...p.ground, grass: p.ground.grass.clone(), litter: p.ground.litter.clone() },
    sky: p.sky.map((c) => c.clone()), fog: { ...p.fog, color: p.fog.color.clone() }, bg: p.bg.clone(),
    sun: { ...p.sun, color: p.sun.color.clone() }, hemi: { ...p.hemi, sky: p.hemi.sky.clone(), ground: p.hemi.ground.clone() },
    exposure: p.exposure, env: p.env, fx: { ...p.fx },
  });
  let name = SEASONS[initial] ? initial : "summer";
  const cur = clone(SEASONS[name]);
  let target = SEASONS[name];
  let blending = true, blendT = 0;
  let time = 0;
  const listeners = [];
  // time of day (hours), sunshine (clouds 0 = clear … 1 = overcast), wind (0 … 1)
  const env = { hour: 13, clouds: 0, cloudsTarget: 0, rain: 0, rainTarget: 0, weather: "sunny", timelapse: 0 };
  const drift = new THREE.Vector2();
  let dirty = true;

  const lerpSet = (c, t, k) => { c.tint.lerp(t.tint, k); for (const key of ["dry", "bare", "bloom", "snow"]) c[key] += (t[key] - c[key]) * k; };
  const L = (a, b, k) => a + (b - a) * k;
  const step = (k) => {
    lerpSet(cur.leaf, target.leaf, k); lerpSet(cur.needle, target.needle, k); lerpSet(cur.grass, target.grass, k);
    cur.ground.grass.lerp(target.ground.grass, k); cur.ground.litter.lerp(target.ground.litter, k); cur.ground.snow = L(cur.ground.snow, target.ground.snow, k);
    cur.sky.forEach((c, i) => c.lerp(target.sky[i], k));
    cur.fog.color.lerp(target.fog.color, k); cur.fog.near = L(cur.fog.near, target.fog.near, k); cur.fog.far = L(cur.fog.far, target.fog.far, k);
    cur.bg.lerp(target.bg, k);
    cur.sun.color.lerp(target.sun.color, k);
    for (const key of ["intensity", "rise", "set", "high"]) cur.sun[key] = L(cur.sun[key], target.sun[key], k);
    cur.hemi.sky.lerp(target.hemi.sky, k); cur.hemi.ground.lerp(target.hemi.ground, k); cur.hemi.intensity = L(cur.hemi.intensity, target.hemi.intensity, k);
    cur.exposure = L(cur.exposure, target.exposure, k); cur.env = L(cur.env, target.env, k);
    for (const key of Object.keys(cur.fx)) cur.fx[key] = L(cur.fx[key], target.fx[key], k);
  };

  // scratch colours
  const OVC = [C(0x9aa3ab), C(0xb9c0c6), C(0xd0d5d9)], RAIN = [C(0x5f6a74), C(0x7c868e), C(0x949da4)], DUSK = [C(0x5d6c9c), C(0xe2a68a), C(0xffa75e)], NIGHT = [C(0x040916), C(0x0a1226), C(0x172038)];
  const skyC = [new THREE.Color(), new THREE.Color(), new THREE.Color()], fogC = new THREE.Color();
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), tmp = new THREE.Color();
  const light = { day: 1, night: 0, sinE: 1 };

  /** Sun direction for the current hour and season (elevation < 0 at night). */
  const solar = () => {
    const { rise, set, high } = cur.sun;
    const h = env.hour, len = set - rise;
    let e, az;
    if (h >= rise && h <= set) {
      const f = (h - rise) / len;
      e = Math.sin(Math.PI * f) * THREE.MathUtils.degToRad(high);
      az = NOON_AZ + (f - 0.5) * 2 * THREE.MathUtils.degToRad(105);
    } else {
      const f = (((h - set) % 24) + 24) % 24 / (24 - len);
      e = -Math.sin(Math.PI * f) * THREE.MathUtils.degToRad(30);
      az = NOON_AZ + THREE.MathUtils.degToRad(105) + f * THREE.MathUtils.degToRad(150);
    }
    sunDir.set(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
    // the moon rides opposite, high in the night sky
    const me = THREE.MathUtils.degToRad(38), maz = az + Math.PI * 0.85;
    moonDir.set(Math.sin(maz) * Math.cos(me), Math.sin(me), Math.cos(maz) * Math.cos(me));
    return Math.sin(e);
  };

  const apply = () => {
    const rain = env.rain, snowy = Math.min(1, cur.ground.snow * 1.5);
    const wet = rain * (1 - snowy);                                   // rain wets the paving, see rain-ground.js; in winter it falls as snow
    for (const kind of ["leaf", "needle", "grass"]) {
      const u = S.foliage[kind], c = cur[kind];
      u.uTint.value.copy(c.tint); u.uDry.value = c.dry; u.uBare.value = c.bare; u.uBloom.value = c.bloom; u.uSnow.value = c.snow;
    }
    S.ground.uGrassTint.value.copy(cur.ground.grass); S.ground.uLitterTint.value.copy(cur.ground.litter); S.ground.uSnow.value = cur.ground.snow;
    S.setWet(wet);

    const sinE = solar();
    const c = Math.min(1, env.clouds + rain);
    const day = smooth(-0.1, 0.2, sinE);                               // daylight amount
    const warm = smooth(-0.1, 0.02, sinE) * (1 - smooth(0.04, 0.32, sinE)) * (1 - c * 0.6);   // golden hour
    const night = 1 - smooth(-0.16, 0.03, sinE);
    Object.assign(light, { day, night, sinE });

    // sky + fog: season colours → overcast → dawn / dusk → night
    for (let i = 0; i < 3; i++) skyC[i].copy(cur.sky[i]).lerp(OVC[i], c * 0.8).lerp(RAIN[i], rain * 0.75).lerp(DUSK[i], warm).lerp(NIGHT[i], night);
    S.sky(...skyC);
    fogC.copy(cur.fog.color).lerp(tmp.set(0xc5cacd), c * 0.7).lerp(tmp.set(0x8e979e), rain * 0.7).lerp(tmp.set(0xd6a789), warm * 0.7).lerp(tmp.set(0x121a2b), night);
    scene.fog.color.copy(fogC); scene.background.copy(fogC);
    scene.fog.near = cur.fog.near * (1 - 0.3 * c) * (1 - 0.3 * rain) + 25 * rain; scene.fog.far = cur.fog.far * (1 - 0.18 * c) * (1 - 0.22 * rain);   // rain mist

    // sun by day, moon by night (the switch happens while both are dark, below the horizon)
    const up = sinE > -0.02;
    const dir = up ? sunDir : moonDir;
    sun.position.copy(sun.target.position).addScaledVector(dir, 90);
    if (up) {
      sun.color.copy(cur.sun.color).lerp(tmp.set(0xff8f45), warm * 0.85);
      sun.intensity = cur.sun.intensity * smooth(-0.02, 0.12, sinE) * (1 - 0.8 * c);
    } else {
      sun.color.set(0x9fb6ff);
      sun.intensity = 0.62 * smooth(-0.02, -0.16, sinE) * (1 - 0.7 * c);
    }
    hemi.color.copy(cur.hemi.sky).lerp(tmp.set(0x2c3a5c), night).lerp(tmp.set(0xffc49a), warm * 0.3);
    hemi.groundColor.copy(cur.hemi.ground).lerp(tmp.set(0x0b0d14), night);
    hemi.intensity = cur.hemi.intensity * (0.36 + 0.64 * day) * (1 + 0.45 * c) * (1 - 0.25 * rain);
    if (fill) fill.intensity = 0.45 * (0.1 + 0.9 * day) * (1 - 0.3 * c);
    renderer.toneMappingExposure = cur.exposure * (1 + 0.3 * night);
    scene.environmentIntensity = cur.env * (0.12 + 0.88 * day) * (1 + 0.15 * c);

    // sky objects
    sunDisc.material.color.copy(sun.color);
    sunDisc.material.opacity = smooth(-0.05, 0.03, sinE) * (1 - c * 0.92);
    sunDisc.visible = sunDisc.material.opacity > 0.01;
    moon.material.opacity = night * (1 - c * 0.85);
    moon.visible = moon.material.opacity > 0.01;
    starField.material.opacity = night * (1 - c) * 0.9;
    starField.visible = starField.material.opacity > 0.01;

    // street lamps switch on at dusk (and stay on through heavy overcast twilight)
    S.setNight(Math.max(1 - smooth(-0.06, 0.09, sinE), c * (1 - smooth(0.05, 0.25, sinE))));
    dirty = false;
  };
  apply();

  const api = {
    get name() { return name; },
    get hour() { return env.hour; },
    get sunny() { return env.weather === "sunny"; },
    get weather() { return env.weather; },
    get wind() { return S.wind.value; },
    get timelapse() { return env.timelapse > 0; },
    light,
    /** Switch season; instant skips the blend. */
    set(next, { instant = false } = {}) {
      if (!SEASONS[next]) return;
      name = next;
      target = SEASONS[next];
      blending = true;
      blendT = 0;
      if (instant) { step(1); apply(); }
      for (const f of listeners) f("season", name);
    },
    /** Time of day in hours (0–24). */
    setHour(h) { env.hour = ((h % 24) + 24) % 24; dirty = true; for (const f of listeners) f("hour", env.hour); },
    /** Sunshine on (clear sky) or off (overcast). */
    setSunny(on, opts) { api.setWeather(on ? "sunny" : "cloudy", opts); },
    /** Weather: "sunny", "cloudy" or "rain" (heavy snow in winter). */
    setWeather(w, { instant = false } = {}) {
      if (!["sunny", "cloudy", "rain"].includes(w)) return;
      env.weather = w;
      env.cloudsTarget = w === "sunny" ? 0 : 1;
      env.rainTarget = w === "rain" ? 1 : 0;
      if (instant) { env.clouds = env.cloudsTarget; env.rain = env.rainTarget; }
      dirty = true;
      for (const f of listeners) f("weather", w);
    },
    /** Wind strength 0 (calm) … 1 (storm). */
    setWind(w) { S.wind.value = Math.min(1, Math.max(0, w)); for (const f of listeners) f("wind", S.wind.value); },
    /** Time-lapse: hours of day per real second (0 = off). */
    setTimelapse(hps) { env.timelapse = hps; for (const f of listeners) f("timelapse", hps > 0); },
    onChange(f) { listeners.push(f); },
    update(dt) {
      time += dt;
      if (env.timelapse) api.setHour(env.hour + dt * env.timelapse);
      if (Math.abs(env.clouds - env.cloudsTarget) > 1e-3) { env.clouds += (env.cloudsTarget - env.clouds) * (1 - Math.exp(-dt * 1.8)); dirty = true; }
      if (Math.abs(env.rain - env.rainTarget) > 1e-3) { env.rain += (env.rainTarget - env.rain) * (1 - Math.exp(-dt * 1.2)); dirty = true; }
      if (blending) {
        step(1 - Math.exp(-dt * 2.2));
        dirty = true;
        if ((blendT += dt) > 3.5) { step(1); blending = false; }   // settled: stop touching uniforms
      }
      if (dirty) apply();
      // sun, moon and stars sit at a fixed distance from the viewer (always inside the far plane)
      sunDisc.position.copy(camera.position).addScaledVector(sunDir, 560);
      moon.position.copy(camera.position).addScaledVector(moonDir, 560);
      starField.position.copy(camera.position);
      if (skyDome) skyDome.position.copy(camera.position);   // the dome must never reach the far plane
      // wind carries the weather particles (steady drift + gusts)
      const w = S.wind.value;
      const gust = 0.75 + 0.45 * Math.sin(time * 0.35);
      drift.x += dt * (0.3 + w * w * 14) * gust;
      drift.y += dt * (0.1 + w * w * 5) * gust;
      drift.set(drift.x % 1100, drift.y % 1100);   // a multiple of every particle box: wrapping is seamless
      const scale = (scene.userData.scale ?? 1) * renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      const snowy = Math.min(1, cur.ground.snow * 1.5);
      const amounts = { ...cur.fx, rain: env.rain * (1 - snowy) * RAIN_SETTINGS.intensity, snow: Math.max(cur.fx.snow, env.rain * snowy) };
      fx.snow.material.uniforms.uFall.value = 1.1 + env.rain * snowy * 0.9;   // a snowstorm falls faster
      fx.rain.material.uniforms.uSlant.value = -(0.08 + w * w * 0.9);
      for (const [key, pts] of Object.entries(fx)) {
        const amt = amounts[key];
        pts.visible = amt > 0.01 && !scene.userData.indoors;
        if (!pts.visible) continue;
        const u = pts.material.uniforms;
        u.uAmount.value = amt;
        u.uTime.value = time;
        u.uScale.value = scale;
        u.uLight.value = 0.22 + 0.78 * light.day;
        u.uDrift.value.copy(drift);
        u.uCenter.value.copy(camera.position);
      }
    },
  };
  return api;
}
