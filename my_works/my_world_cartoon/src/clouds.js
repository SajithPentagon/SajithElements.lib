// The sky: a smooth gradient, a warm glow round the sun, and a ring of cumulus clouds that was worked out beforehand
// (scripts/bake-clouds.mjs) and drifts slowly round the horizon. One lookup per pixel.
import * as THREE from "three";

const url = new URL("../assets/textures/clouds.webp", import.meta.url).href;
const u = {
  uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uShade: { value: new THREE.Color() },
  uDrift: { value: 0 }, uCloud: { value: 0 }, uClouds: { value: null },
};

export function skyDome() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(650, 32, 16), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
#include <common>
uniform vec3 uTop, uMid, uHor, uSunDir, uGlow, uLit, uShade; uniform float uDrift, uCloud; uniform sampler2D uClouds;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, 0.0);
  vec3 col = h > 0.14 ? mix(uMid, uTop, min(1.0, (h - 0.14) / 0.56)) : mix(uHor, uMid, smoothstep(0.0, 0.14, h));
  float s = max(dot(d, uSunDir), 0.0), halo = pow(s, 5.0) * 0.22 + pow(s, 40.0) * 0.35;
  col += uGlow * halo;
  float el = asin(clamp(d.y, -1.0, 1.0)) * 1.145916;           // 50 degrees up = 1
  if (el > 0.0 && el < 1.0 && uCloud > 0.0) {
    float az = atan(d.z, d.x);
    vec3 c = texture2D(uClouds, vec2(az * 0.15915494 + uDrift, el)).rgb;
    float side = dot(normalize(vec2(-d.z, d.x)), normalize(uSunDir.xz + 1e-4)) * 0.5 + 0.5;     // which flank the sun is on
    float lit = smoothstep(0.30, 0.86, mix(c.b, c.g, side));
    vec3 cl = mix(uShade, uLit, lit) + uGlow * halo * (1.0 - c.r) * 1.6;                          // thin edges light up against the sun
    float a = c.r * uCloud * smoothstep(0.0, 0.10, el);
    col = mix(col, mix(cl, uHor, 0.45 * (1.0 - smoothstep(0.05, 0.35, el))), a);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }));
  m.renderOrder = -1; m.name = "sky"; m.userData.noCollide = true;
  /** Recolour the gradient: zenith, mid sky, horizon. */
  const set = (top, mid, hor) => { u.uTop.value.copy(top); u.uMid.value.copy(mid); u.uHor.value.copy(hor); };
  set(new THREE.Color(0x6f9ccc), new THREE.Color(0xb6cde0), new THREE.Color(0xdfe7ea));
  return { mesh: m, set };
}

export async function loadClouds() {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  u.uClouds.value = t; u.uCloud.value = 1;
}

export function createClouds({ seasons, sun }) {
  const dull = new THREE.Color();
  let t = 0;
  return { update(dt) {
    t += dt;
    const { day, night } = seasons.light, grey = seasons.weather === "sunny" ? 0 : seasons.weather === "rain" ? 1 : 0.6;
    u.uDrift.value = (t * 0.00009) % 1;
    u.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
    u.uGlow.value.copy(sun.color).multiplyScalar(day * (1 - grey * 0.85));
    // lit by the sun, shaded in the colour of the sky; under a grey sky the two draw together
    u.uLit.value.copy(sun.color).lerp(dull.setRGB(1, 1, 1), 0.62).multiplyScalar(0.05 + 1.12 * day * (1 - 0.38 * grey));
    u.uShade.value.copy(u.uMid.value).lerp(dull.setRGB(0.52, 0.56, 0.61), 0.55 * day).multiplyScalar((0.80 - 0.14 * grey) * (1 - 0.35 * night));
  } };
}
