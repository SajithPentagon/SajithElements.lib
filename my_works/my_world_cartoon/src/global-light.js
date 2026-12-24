// Global illumination, one bounce of it: light that reaches a surface by way of the ground, the trees and the water.
//  - The land is drawn once from straight above in even light, which leaves the colour everything reflects, and once more for
//    its height. Both are blurred over the few metres that light travels between neighbours and kept as one small map.
//  - Every lit material reads that map: undersides and walls take the colour of the ground beside them, places with higher
//    things around them see less sky and more of their neighbours. One texture read per pixel.
//  - The map holds colours, not light, so the time of day and the weather only change one uniform. It is drawn again when a
//    section has loaded or the season has changed.
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { BUILDING, OFFICE } from "./layout.js";
import { LOOK } from "./studio.js";

const MAP = { x0: -330, z0: -640, size: 1024 };          // metres covered
const LAYER = 10;                                        // the lights are on this layer too (areas.js)
const AMOUNT = 1.5;                                      // the later bounces, which are not followed

const PARS = /* glsl */ `
uniform sampler2D uGiMap; uniform vec3 uGiLight; uniform vec4 uGiHouse[2]; uniform vec2 uGiRoof; uniform float uLook;
`;
// seen from the factory, the land around it steps back (studio.js)
const CALM = /* glsl */ `
#ifndef STUDIO
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.46) * 0.9, uLook);
#endif
`;
const LIT = /* glsl */ `#include <lights_fragment_begin>
#if defined( RE_IndirectDiffuse )
{
  vec3 giP = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz, giN = inverseTransformDirection(geometryNormal, viewMatrix);
  vec2 giUv = (giP.xz + giN.xz * 4.0 - vec2(${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)})) / ${MAP.size.toFixed(1)};
  vec4 gi = texture2D(uGiMap, vec2(giUv.x, 1.0 - giUv.y));
  float closed = clamp((gi.a - giP.y - 0.8) / 15.0, 0.0, 1.0), below = 0.5 - 0.5 * giN.y;
  gi.rgb /= 0.28 + 2.2 * dot(gi.rgb, vec3(0.3, 0.6, 0.1));                    // dark woods bounce light many times over, pale paving is bright enough
  // indoors: the pale floor and walls of the room instead of the land outside
  vec2 h0 = step(uGiHouse[0].xy, giP.xz) * step(giP.xz, uGiHouse[0].zw), h1 = step(uGiHouse[1].xy, giP.xz) * step(giP.xz, uGiHouse[1].zw);
  float room = max(h0.x * h0.y * step(giP.y, uGiRoof.x), h1.x * h1.y * step(giP.y, uGiRoof.y));
  gi.rgb = mix(gi.rgb, vec3(0.13, 0.122, 0.11), room); closed *= 1.0 - room;
#ifdef STUDIO
  irradiance *= mix(1.0, mix(0.60, 1.0, smoothstep(0.0, 1.1, giP.y)), room * (1.0 - max(giN.y, 0.0)));      // less light reaches the foot of a machine
#endif
  irradiance = irradiance * (1.0 - 0.38 * closed) * (1.0 - 0.18 * below) + gi.rgb * uGiLight * (0.62 * below + 0.5 * closed);
}
#endif`;

export function createGlobalLight({ scene, renderer, sun, hemi, fill, reveal, roots }) {
  const u = {
    uGiMap: { value: null }, uGiLight: { value: new THREE.Color(0, 0, 0) },
    uGiHouse: { value: [new THREE.Vector4(BUILDING.x0, BUILDING.z0, BUILDING.x1, BUILDING.z1), new THREE.Vector4(OFFICE.origin[0] - 1, OFFICE.origin[1] - 1, OFFICE.origin[0] + 43.2, OFFICE.origin[1] + 32.7)] },
    uGiRoof: { value: new THREE.Vector2(BUILDING.wallH, 45) },
  };
  const target = (n, type, filter) => new THREE.WebGLRenderTarget(n, n, { type, minFilter: filter, magFilter: filter, generateMipmaps: false });
  const map = target(256, THREE.HalfFloatType, THREE.LinearFilter);
  map.depthBuffer = false;
  u.uGiMap.value = map.texture;

  /** Teach every lit material of the scene to read the map; call before they are compiled. */
  const adopt = () => {
    const done = new Set();
    scene.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of [].concat(o.material)) {
        if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial) || done.has(m) || m.userData.gi) continue;
        done.add(m); m.userData.gi = true;
        const prev = m.onBeforeCompile, key = m.customProgramCacheKey();         // the key as it was: it may be made from the old function
        m.onBeforeCompile = (sh, r) => {
          prev.call(m, sh, r);
          Object.assign(sh.uniforms, u, LOOK);
          if (m.userData.studio) sh.fragmentShader = "#define STUDIO\n" + sh.fragmentShader;
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>" + PARS).replace("#include <lights_fragment_begin>", LIT)
            .replace(/#include <lights_(physical|lambert)_fragment>/, (t) => CALM + t);
        };
        m.customProgramCacheKey = () => key + "|gi" + (m.userData.studio ? "s" : "");
      }
    });
  };

  const tall = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: `varying float vY;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  p = modelMatrix * p; vY = p.y;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: `varying float vY; void main() { gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }`,
  });
  const blur = new THREE.ShaderMaterial({
    uniforms: { tColour: { value: null }, tHeight: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
uniform sampler2D tColour, tHeight; varying vec2 vUv;
void main() {
  vec4 sum = vec4(0.0); float n = 0.0;
  for (int i = 0; i < 48; i++) {                                              // a disc of about 11 m, denser in the middle
    float k = (float(i) + 0.5) / 48.0, a = float(i) * 2.39996;
    vec2 q = vUv + vec2(cos(a), sin(a)) * k * ${(11 / MAP.size).toFixed(6)};
    vec4 h = texture2D(tHeight, q);
    if (h.a < 0.5) continue;
    sum += vec4(min(texture2D(tColour, q).rgb, vec3(0.9)), h.r); n += 1.0;
  }
  gl_FragColor = n > 0.0 ? sum / n : vec4(0.12, 0.13, 0.1, -10.0);
}`,
  });
  const quad = new FullScreenQuad(blur);

  const cam = new THREE.OrthographicCamera(-MAP.size / 2, MAP.size / 2, MAP.size / 2, -MAP.size / 2, 1, 330);
  cam.position.set(MAP.x0 + MAP.size / 2, 300, MAP.z0 + MAP.size / 2);
  cam.up.set(0, 0, -1);
  cam.lookAt(cam.position.x, 0, cam.position.z);
  cam.updateMatrixWorld();
  cam.layers.set(LAYER);

  let due = false, season = null, wait = 0;
  /** Draw the map from what is there now. */
  const bake = () => {
    due = false;
    const hide = reveal(), list = [], colour = target(1024, THREE.HalfFloatType, THREE.LinearFilter), high = target(1024, THREE.HalfFloatType, THREE.NearestFilter);
    for (const root of roots()) (function walk(o) {
      if (!o.visible || o.userData.asset || o.userData.noCollide) return;
      if (o.isMesh && o.name !== "sky" && !(o.material.isShaderMaterial && o.name !== "river") && !(o.material.transparent && o.name !== "river")) list.push(o);
      o.children.forEach(walk);
    })(root);
    const old = { rt: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.shadowMap.autoUpdate, needs: renderer.shadowMap.needsUpdate,
      bg: scene.background, over: scene.overrideMaterial, near: scene.fog.near, far: scene.fog.far, env: scene.environmentIntensity, sun: sun.intensity, fill: fill.intensity, hemi: hemi.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), light: u.uGiLight.value.clone() };
    const was = list.map((o) => o.layers.mask);
    try {
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      scene.background = null;
      // even white light: what comes back is the colour of the surface. (Fog is pushed away, not removed: that would mean new shaders)
      scene.fog.near = 1e5; scene.fog.far = 2e5; scene.environmentIntensity = 0; sun.intensity = fill.intensity = 0;
      hemi.intensity = Math.PI; hemi.color.set(0xffffff); hemi.groundColor.set(0xffffff);
      u.uGiLight.value.setRGB(0, 0, 0); u.uGiMap.value = null;
      for (const o of list) o.layers.enable(LAYER);
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(colour); renderer.clear(); renderer.render(scene, cam);
      scene.overrideMaterial = tall;
      renderer.setRenderTarget(high); renderer.clear(); renderer.render(scene, cam);
      scene.overrideMaterial = null;
      blur.uniforms.tColour.value = colour.texture; blur.uniforms.tHeight.value = high.texture;
      renderer.setRenderTarget(map); quad.render(renderer);
    } finally {
      list.forEach((o, i) => { o.layers.mask = was[i]; });
      scene.background = old.bg; scene.overrideMaterial = old.over; scene.fog.near = old.near; scene.fog.far = old.far; scene.environmentIntensity = old.env;
      sun.intensity = old.sun; fill.intensity = old.fill; hemi.intensity = old.hemi; hemi.color.copy(old.sky); hemi.groundColor.copy(old.ground);
      u.uGiLight.value.copy(old.light); u.uGiMap.value = map.texture;
      renderer.shadowMap.autoUpdate = old.auto; renderer.shadowMap.needsUpdate = old.needs;
      renderer.setRenderTarget(old.rt); renderer.setClearColor(old.clear, old.alpha);
      colour.dispose(); high.dispose();
      hide();
    }
  };

  const tmp = new THREE.Color();
  return {
    adopt, bake, map, uniforms: u, amount: 1,
    /** Draw the map again soon (when nothing is blending any more). */
    refresh() { due = true; wait = 0.2; },
    update(dt, name) {
      if (season !== name) { if (season) { due = true; wait = 3.8; } season = name; }          // once the season's colours have settled
      const up = Math.max(0, sun.position.y - sun.target.position.y) / (sun.position.distanceTo(sun.target.position) || 1);
      u.uGiLight.value.copy(sun.color).multiplyScalar(sun.intensity * up * 0.65).add(tmp.copy(hemi.color).multiplyScalar(hemi.intensity * 0.8)).multiplyScalar(AMOUNT * this.amount);
      if (due && (wait -= dt) <= 0) { due = false; bake(); }
    },
  };
}
