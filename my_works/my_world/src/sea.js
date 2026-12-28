// The sea round the island: long swells that roll in from all sides, break and run up the rocks. The small waves on it were worked out
// in Blender (blender/coast.py), like the broken rocks along the coast and the stone landings at the ends of the roads.
import * as THREE from "three";
import { YARD_Y } from "./layout.js";
import { rng } from "./forest.js";
import { finishOf, matte } from "./finish.js";
import { applySurface } from "./surface.js";
import { edgeOf, rockMaterial, rockUniforms } from "./rock-formations.js";
import { water } from "./terrain.js";
import { EDGE, LANDINGS, MIDDLE, SEA, SEA_Y, coast } from "./coast.js";

const Y = YARD_Y;
let shapes = null, waves = null;
export function readCoast(root) { shapes = {}; for (const o of root.children) { const [name, mat] = o.name.split("__"); (shapes[name] ||= {})[mat] = o.geometry; } }
export async function loadOcean() {
  waves = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/ocean.webp`);
  waves.wrapS = waves.wrapT = THREE.RepeatWrapping; waves.anisotropy = 4;
}

// shared by both stages. off: metres from the shore; returns how far up its crest a swell is there (0…1), and which part of it has gone by
const SWELL = /* glsl */ `
uniform float uTime, uWind; uniform sampler2D tNoise;
varying vec3 vW; varying float vOff, vD;
vec3 swell(vec2 p, float off) {
  vec3 n = texture2D(tNoise, p * 0.0043).rga;
  float ph = (off + (n.x - 0.5) * 46.0) / 23.0 + uTime * 0.105 + n.y * 0.8, f = fract(ph);           // it comes closer as time goes on
  float w = smoothstep(0.0, 0.16, f) * (1.0 - smoothstep(0.16, 0.75, f));                            // steep in front, long behind
  float gust = smoothstep(0.30, 0.62, texture2D(tNoise, p * 0.0075 + floor(ph) * 0.37).r);           // no wave is as high all along
  return vec3(w * (0.35 + 0.65 * gust), f, gust);
}`;

export function createSea({ tex, noise, ground, snowy, height }) {
  const root = new THREE.Group(); root.name = "sea";

  // ---------------------------------------------------------------- the water: rings that follow the coast, close together near it
  const A = 900, off = [-18, -11, -6, -2, 1, 3.5, 6, 8.5, 11, 13.5, 16, 19, 22, 25, 28, 32, 36, 41, 47, 54, 64, 78, 98, 130, 190, 300, 520, 950, 1900, 3900], N = off.length;
  const pos = new Float32Array(A * N * 3), away = new Float32Array(A * N), idx = [];
  for (let i = 0; i < A; i++) {
    const a = (i / A) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a), at = (r) => coast(MIDDLE[0] + dx * r, MIDDLE[1] + dz * r);
    let R = 640; while (at(R) < 0) R -= 3;
    let lo = R, hi = R + 3; for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (at(m) > 0) lo = m; else hi = m; }
    for (let j = 0; j < N; j++) {
      const r = lo + off[j], x = MIDDLE[0] + dx * r, z = MIDDLE[1] + dz * r, k = j * A + i;
      pos.set([x, SEA_Y, z], k * 3); away[k] = -coast(x, z);
      if (j) { const b = (j - 1) * A, c = j * A, n = (i + 1) % A; idx.push(b + i, b + n, c + i, b + n, c + n, c + i); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aOff", new THREE.BufferAttribute(away, 1)); g.setIndex(idx);
  const u = { uTime: { value: 0 }, uWind: { value: 0.3 }, uDay: { value: 1 }, tNoise: { value: noise }, tWaves: { value: waves }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uFogColor: { value: new THREE.Color() }, uFog: { value: new THREE.Vector2(100, 800) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    name: "Sea", uniforms: u, side: THREE.DoubleSide,
    vertexShader: `attribute float aOff;${SWELL}
void main() {
  vec3 p = position; vOff = aOff;
  float near = 1.0 - smoothstep(34.0, 110.0, aOff);
  if (aOff > -3.0 && near > 0.0) p.y += (swell(p.xz, aOff).x * (0.55 + 0.7 * uWind) * smoothstep(-2.0, 9.0, aOff) + 0.18 * smoothstep(8.0, 0.0, aOff) * sin(uTime * 0.66 + p.x * 0.05)) * near;
  vW = (modelMatrix * vec4(p, 1.0)).xyz;
  vec4 mv = viewMatrix * vec4(vW, 1.0); vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `${SWELL}
uniform sampler2D tWaves; uniform float uDay; uniform vec3 uSunDir, uSun, uSky, uFogColor; uniform vec2 uFog;
void main() {
  vec2 p = vW.xz;
  float haze = smoothstep(uFog.x, uFog.y, vD);
  if (haze > 0.996) { gl_FragColor = vec4(uFogColor, 1.0); return; }
  vec3 v = normalize(cameraPosition - vW);
  // the open sea at three sizes, each drifting its own way, so that nothing is seen to repeat
  vec3 a = texture2D(tWaves, p / 61.0 + uTime * vec2(0.010, 0.013)).rgb - 0.5, b = texture2D(tWaves, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 23.0 + uTime * vec2(-0.026, 0.021)).rgb - 0.5, c = texture2D(tWaves, vec2(p.y, -p.x) / 187.0 + uTime * vec2(0.004, -0.005)).rgb - 0.5;
  b.xy = vec2(b.x * 0.8 + b.y * 0.6, b.y * 0.8 - b.x * 0.6); c.xy = vec2(-c.y, c.x);
  float up = smoothstep(160.0, 700.0, vD), slow = texture2D(tNoise, p * 0.0017 + uTime * 0.0003).r - 0.5;            // from high above only the broad patches of wind are left
  a *= 1.0 - 0.72 * up; b *= 1.0 - 0.9 * up; c *= 1.0 - 0.55 * up;
  vec2 s = (a.xy * 0.9 + b.xy * 0.55 + c.xy * 0.8) * (0.55 + 0.6 * uWind);
  vec4 n1 = texture2D(tNoise, p * 0.021), n2 = texture2D(tNoise, p * 0.083 + (a.xy + b.xy) * 0.05), n3 = texture2D(tNoise, p * 0.23 + uTime * vec2(0.006, -0.004));
  vec3 w = swell(p, vOff);
  float near = 1.0 - smoothstep(26.0, 58.0, vOff + (n1.r - 0.5) * 26.0);
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
  // deep blue-green, turquoise over the shallows; light shines through the tops of the waves
  float shoal = 1.0 - smoothstep(1.0, 40.0, vOff + (n1.r - 0.5) * 30.0 + c.z * 14.0);
  vec3 col = mix(vec3(0.0085, 0.066, 0.112), vec3(0.022, 0.205, 0.235), shoal);
  col = mix(col, vec3(0.085, 0.385, 0.385), shoal * shoal * 0.62);
  col *= 1.0 + (a.z * 0.7 + b.z * 0.35 + c.z * 0.55) + slow * (0.35 + 0.75 * up);
  col += vec3(0.02, 0.15, 0.15) * w.x * near * 0.75;
  col *= 0.06 + 0.94 * uDay;
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  col = mix(col, uSky, min(fres, 0.62) * 0.8);
  col += mix(uSun, vec3(dot(uSun, vec3(0.333))), 0.6) * pow(max(dot(n, normalize(uSunDir + v)), 0.0), 240.0) * 0.16;
  // foam: the breaking crest, the lace it leaves behind, and the wash that runs up the rocks and back
  float grain = n2.r * 0.55 + n3.r * 0.45, web = max(texture2D(tNoise, p * 0.052 + (n3.rg - 0.5) * 0.10 + a.xy * 0.05).b, texture2D(tNoise, p * 0.137 + (n2.rg - 0.5) * 0.16).b * 0.9), torn = smoothstep(0.36, 0.62, n2.r * 0.6 + n1.g * 0.4), lace = web * (0.35 + 0.65 * torn);
  float zone = smoothstep(46.0, 14.0, vOff + (n1.g - 0.5) * 34.0) * smoothstep(0.1, 0.75, w.z + shoal * 0.35);
  float crest = smoothstep(0.05, 0.12, w.y) * (1.0 - smoothstep(0.13, 0.32, w.y + (grain - 0.5) * 0.55)) * zone;
  float trail = (1.0 - smoothstep(0.12, 0.85, w.y)) * step(0.1, w.y) * zone * smoothstep(0.50, 0.80, lace * 0.45 + grain * 0.58);
  float run = 5.6 + 3.2 * sin(uTime * 0.66 + n1.r * 9.0) + (n1.b - 0.5) * 7.0 + (n2.r - 0.5) * 9.0;
  float wash = (1.0 - smoothstep(run * 0.35, run, vOff)) * smoothstep(0.20, 0.62, grain * 0.75 + lace * 0.30 + 0.14 * (1.0 - vOff / 9.0));
  float old = (1.0 - smoothstep(6.0, 27.0, vOff + (n1.r - 0.5) * 22.0)) * smoothstep(0.56, 0.90, lace * 0.62 + grain * 0.42) * 0.55;
  float cap = smoothstep(0.62, 0.86, a.z + b.z * 0.5 + c.z * 0.6 + (n2.g - 0.5) * 0.5) * (0.25 + 0.75 * uWind) * (1.0 - haze);
  float foam = clamp(max(max(crest, trail * 0.8), max(max(wash, old), cap * 0.75)), 0.0, 1.0);
  col = mix(col, (vec3(0.80, 0.85, 0.87) * (0.07 + 0.93 * uDay) + uSun * 0.03) * (0.86 + 0.14 * grain), foam * 0.94);
  gl_FragColor = vec4(mix(col, uFogColor, haze), 1.0);
}` }));
  mesh.name = "sea-water"; mesh.renderOrder = 2; mesh.frustumCulled = false;      // last: what land and trees hide is not worked out
  mesh.castShadow = false; mesh.userData.noAO = true;
  root.add(mesh);

  // ---------------------------------------------------------------- broken rocks along the whole coast
  const r = rng(808), TILES = 48, GROUP = 4, tiles = Array.from({ length: TILES }, () => []);
  const steps = (x, z, more = 0) => LANDINGS.some((l) => { const a = (x - l.x) * l.dx + (z - l.z) * l.dz, b = Math.abs((x - l.x) * l.dz - (z - l.z) * l.dx); return a > 0 && a < 26 && b < 4.4 + more; });
  const put = (t, kind, x, y, z, sx, sy, sz) => { if (!steps(x, z, sx * 0.7)) tiles[t].push({ kind, x, y, z, sx, sy, sz, yaw: r() * 6.28, tx: (r() - 0.5) * 0.35, tz: (r() - 0.5) * 0.35 }); };
  EDGE.forEach((e, i) => {
    const t = Math.floor((i / EDGE.length) * TILES), at = (d) => [e.x - e.nx * d + (r() - 0.5) * 2, e.z - e.nz * d + (r() - 0.5) * 2];
    const mouth = water(e.x, e.z).sd;
    if (mouth > 3.5) {
      const land0 = (d) => height(e.x - e.nx * d, e.z - e.nz * d);
      const land = Math.min(20, height(e.x - e.nx * 34, e.z - e.nz * 34));
      for (let y = SEA + 1.0, d = 0.6, k = 0; y < Math.max(land, 0) - 0.6 && k < 9; y += 3.0, d += 0.4, k++) {      // as many tiers as the land is high, each where the slope is that high
        if (k) while (d < 34 && land0(d) < y - 0.6) d += 0.5;
        if (k && r() < (k > 2 ? 0.55 : 0.28)) continue;
        const [x, z] = at(d + (r() - 0.5) * 2.4), s = 2.1 + r() * r() * 3.4;
        put(t, (r() * 4) | 0, x, y + (r() - 0.5) * 1.2, z, s, 2.0 + s * (0.35 + r() * 0.3), s * (0.75 + r() * 0.4));
      }
    }
    if (r() < 0.75) { const [x, z] = at(-(1.5 + r() * 4)), s = 0.8 + r() * r() * 2.3; if (mouth > 1) put(t, (r() * 5) | 0, x, SEA - 0.1 + r() * 0.3, z, s, s * (0.6 + r() * 0.4), s); }
    if (r() < 0.16) { const [x, z] = at(-(5 + r() * 9)), s = 0.9 + r() * r() * 3.0; if (mouth > 4) put(t, (r() * 5) | 0, x, SEA - 0.2, z, s, s * (0.55 + r() * 0.5), s * (0.7 + r() * 0.5)); }
  });
  const rock = rockMaterial(rockUniforms(tex, ground)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const build = (list, suffix, shadow) => {
    const group = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const some = list.filter((o) => o.kind === k), shape = shapes[`crag${k}${suffix}`].rock;
      if (!some.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", shape.attributes.position); geo.setAttribute("normal", shape.attributes.normal); geo.setAttribute("aEdge", shape.attributes.aEdge ?? edgeOf(shape)); geo.setIndex(shape.index);
      geo.setAttribute("aWater", new THREE.InstancedBufferAttribute(new Float32Array(some.length).fill(SEA_Y + 0.75), 1));
      const im = new THREE.InstancedMesh(geo, rock, some.length);
      some.forEach((o, i) => im.setMatrixAt(i, M.compose(P.set(o.x, Y + o.y, o.z), Q.setFromEuler(E.set(o.tx, o.yaw, o.tz)), S.set(o.sx, o.sy, o.sz))));
      im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); group.add(im);
    }
    root.add(group);
    return group;
  };
  const parts = [];
  for (let k = 0; k < TILES; k += GROUP) {
    const mine = tiles.slice(k, k + GROUP), mids = mine.filter((l) => l.length).map((l) => new THREE.Vector3(l.reduce((s, o) => s + o.x, 0) / l.length, SEA_Y, l.reduce((s, o) => s + o.z, 0) / l.length));
    parts.push({ mids, near: mine.map((l) => build(l, "", true)), far: build(mine.flat(), "_far", false) });
  }

  // ---------------------------------------------------------------- the landings
  for (const [m, geo] of Object.entries(shapes.landing)) {
    const im = new THREE.InstancedMesh(geo, snowy(applySurface(matte(finishOf(m)[0], finishOf(m)[1], { vertexColors: true }), "concrete", tex.surf.detail)), LANDINGS.length);
    LANDINGS.forEach((l, i) => im.setMatrixAt(i, M.compose(P.set(l.x, Y + 0.05, l.z), Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, l.yaw), S.set(1, 1, 1))));
    im.castShadow = m === "coast_wall" || m === "coast_border"; im.receiveShadow = true; im.computeBoundingSphere(); root.add(im);
  }

  return {
    root, mesh,
    update(dt, { camera, seasons, sun, fog }) {
      u.uTime.value = (u.uTime.value + dt) % 3600;
      u.uWind.value = seasons.wind; u.uDay.value = seasons.light.day;
      u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize(); u.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * 0.5);
      u.uSky.value.copy(fog.color); u.uFogColor.value.copy(fog.color); u.uFog.value.set(fog.near, fog.far);
      for (const p of parts) { const near = p.mids.some((m) => m.distanceTo(camera.position) < 135); for (const n of p.near) n.visible = near; p.far.visible = !near; }
    },
  };
}
