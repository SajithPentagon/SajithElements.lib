// The look of the glass factory: a calm, softly rounded industrial miniature. About 70 % neutrals, 20 % blue and green,
// 10 % safety yellow. The rest of the world has the same calm colours in toon.js.
//  - S is the palette, soft() makes a material from it, studioPaint() gives the models theirs by the names of their materials.
//  - rounded() and roundedMerge() make the boxes of the building; softNormals() lets a few facets shade as one round edge.
//  - LOOK.uLook is the strength of the filmic tones and of the quieter glow, everywhere (1 = full, 0 = the old bright cartoon light).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { BUILDING } from "./layout.js";

// White machine bodies, brushed steel, machine blue, fire-brick, safety yellow, dark mechanics. Filmic tones
// deepen the middle colours, so the paint itself is a little lighter than what is to be seen.
export const S = {
  body: 0xeceff1, metal: 0xb9c0c5, blue: 0x496a86, green: 0x8fa58a, accent: 0xd3a956, mech: 0x3b4248, floor: 0xf4f5f6,
  panel: 0xd9dee1, wall: 0xdfe3e5, kraft: 0xc79d6c, wood: 0xb98a57, woodDark: 0x8a6340,
};
export const LOOK = { uLook: { value: 1 } };

/** Matte paint by default; metal: how much of it is bare metal. */
export function soft(color, roughness = 0.55, metalness = 0.04, more = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.9, ...more });
  m.userData.toon = m.userData.studio = true;
  return m;
}
export const clear = (opacity = 0.2, more = {}) => {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xe3ecef, metalness: 0, roughness: 0.05, ior: 1.5, specularIntensity: 1, transparent: true, opacity, envMapIntensity: 1.7, depthWrite: false, side: THREE.DoubleSide, ...more });
  m.userData.toon = m.userData.studio = true;
  return m;
};

// first match wins: [name, colour, roughness, metalness]
const NAMES = [
  [/^(cab_glass|hmi_dark|lens|dark_panel)$/, 0x2c3840, 0.22, 0.1],
  [/^(cylinder_steel|chute_steel|burner_steel|shear_steel|peel_steel|fan_steel|stack_steel|hopper_steel|roller_steel|bolt_steel|rib_steel|fork_steel|rim_steel|mould_steel|gripper_alu|rail_alu|tank_alu|stainless|section_grey|structural_blue|chimney_brick|painted_blue|frame_blue_dark|lamp_white)$/, S.metal, 0.36, 0.55],
  [/^(machine_blue|brand_blue|frame_blue|feeder_blue|charger_blue|pedestal_blue|rack_blue|drive_blue|vacuum_plate|valve_blue|cab_blue|carton_print)$/, S.blue, 0.5, 0.08],
  [/^(refractory)$/, 0xa68c78, 0.8, 0],
  [/^(bin_yellow)$/, S.green, 0.6, 0],
  [/^(rack_orange|frame_yellow|agv_yellow|robot_accent|label_gold|livery_gold|light_stand|plate_yellow)$/, S.accent, 0.5, 0.05],
  [/^(panel_inset)$/, 0x6483a0, 0.5, 0.08],
  [/^(panel_soft)$/, S.panel, 0.55, 0.04],
  [/^(robot_white|cabinet_white|cabinet_grey|hood_white|panel_white|wrapper_white|box_white|cab_white|truss_white|silo_white|lehr_panel|section_white)$/, S.body, 0.46, 0.05],
  [/^(robot_dark|agv_dark|camera_body|lidar|frame_dark|chassis_black|bumper_dark|cabinet_dark|handle_dark|grille_dark|lamp_housing_dark|seam_dark|motor_grey|turntable_grey|plate_grey|mould_iron|mesh_belt|fan_hub|fan_blade)$/, S.mech, 0.55, 0.15],
  [/^(tyre|rubber.*|gripper_rubber)$/, 0x2c343a, 0.8, 0],
  [/^(concrete_plinth)$/, 0xc9cfd2, 0.8, 0],
  [/^(pallet_wood)$/, S.wood, 0.75, 0], [/^(pallet_block|cargo_floor)$/, S.woodDark, 0.78, 0],
  [/^(kraft|core_card)$/, S.kraft, 0.78, 0], [/^tape$/, 0xe4d8bf, 0.55, 0], [/^label_paper$/, 0xf0eadc, 0.7, 0], [/^grille_bar$/, S.metal, 0.4, 0.3],
];
const KEEP = /^(glow_|screen|beacon_|lamp_|headlight|taillight|reflex_|cullet_glass)/;
const hsl = {};
export function studioPaint(m, model) {
  if (!m?.isMeshStandardMaterial || m.userData.studio) return m;
  m.userData.toon = m.userData.studio = true;
  m.envMapIntensity = 0.9;
  const n = m.name || "";
  if (m.transparent) { m.color.setHex(0xe3ecef); m.roughness = 0.05; m.metalness = 0; m.opacity = /film/.test(n) ? 0.5 : 0.17; m.envMapIntensity = 1.7; return m; }
  let hit = NAMES.find(([re]) => re.test(n));
  if (model === "erector" && n === "machine_blue") hit = NAMES.find(([re]) => re.test("cabinet_white"));       // the big housings are neutral
  if (hit) { m.color.setHex(hit[1]); m.roughness = hit[2]; m.metalness = hit[3]; }
  else if (KEEP.test(n)) { m.metalness = 0; m.emissiveIntensity = Math.min(m.emissiveIntensity, /^glow_/.test(n) ? 1.8 : 1.1); }
  else { m.color.getHSL(hsl, THREE.SRGBColorSpace); m.color.setHSL(hsl.h, hsl.s * 0.45, 0.25 + hsl.l * 0.6, THREE.SRGBColorSpace); m.metalness = 0.05; }
  return m;
}
/** Whatever is left under a root (materials made inside the stations). */
export function studioPaintAll(root) {
  root.traverse((o) => { if (o.isMesh || o.isInstancedMesh) for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial && !m.userData.studio && !m.isMeshPhysicalMaterial) { m.userData.toon = m.userData.studio = true; m.envMapIntensity = 0.9; } });
}

// ---------------------------------------------------------------- shapes
const radius = (w, h, d) => { const s = Math.min(w, h, d), big = [w, h, d].sort((a, b) => b - a)[1]; return Math.min(s * 0.42, 0.02 + big * 0.07, 0.09); };
const made = new Map();
/** A box with round edges in proportion to its size; the same size is made once. */
export function rounded(w, h, d, seg = 2) {
  if (Math.min(w, h, d) < 0.024) return new THREE.BoxGeometry(w, h, d);
  const key = [w, h, d, seg].map((x) => x.toFixed(3)).join();
  if (!made.has(key)) made.set(key, new RoundedBoxGeometry(w, h, d, seg, radius(w, h, d)));
  return made.get(key);
}
/** Many of them, each at its own size, as one geometry: [x, y, z, sx, sy, sz, rotY]. */
export function roundedMerge(list, seg = 1) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  return mergeGeometries(list.map(([x, y, z, sx, sy, sz, r = 0]) => {
    const g = rounded(sx, sy, sz, seg);
    return (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r), one));
  }));
}
/** Normals weighted by the size of the faces around them: flat sides stay flat, the narrow facets between them shade as one curve. */
export function softNormals(geo, crease = 52) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), p = g.attributes.position, n = p.count, cos = Math.cos(THREE.MathUtils.degToRad(crease));
  const at = new Map(), key = new Array(n), F = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();        // per face: normal × area
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); F.set([b.x, b.y, b.z], i);
    for (let k = i; k < i + 3; k++) { const s = `${Math.round(p.getX(k) * 2000)},${Math.round(p.getY(k) * 2000)},${Math.round(p.getZ(k) * 2000)}`; key[k] = s; if (at.has(s)) at.get(s).push(i); else at.set(s, [i]); }
  }
  const N = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) {
    const i = k - (k % 3); a.fromArray(F, i); const la = a.length() || 1; c.set(0, 0, 0);
    for (const j of at.get(key[k])) { b.fromArray(F, j); if (b.dot(a) >= cos * la * b.length()) c.add(b); }
    c.normalize(); N.set([c.x, c.y, c.z], k * 3);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  return mergeVertices(g, 1e-4);
}

// ---------------------------------------------------------------- contact shade
const B = BUILDING, AREA = { x0: B.x0 - 1, x1: B.x1 + 1, z0: B.z0 - 1, z1: B.z1 + 1 };
/** The soft dark patch under and beside whatever stands on the floor: looked at once from below, blurred, and laid into the floor. */
export function createContactShade({ renderer, scene, roots, floor }) {
  const W = 1024, H = Math.round((W * (AREA.z1 - AREA.z0)) / (AREA.x1 - AREA.x0));
  const rt = () => new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const cam = new THREE.OrthographicCamera((AREA.x0 - AREA.x1) / 2, (AREA.x1 - AREA.x0) / 2, (AREA.z1 - AREA.z0) / 2, (AREA.z0 - AREA.z1) / 2, 0, 1.4);
  cam.position.set((AREA.x0 + AREA.x1) / 2, -0.015, (AREA.z0 + AREA.z1) / 2); cam.up.set(0, 0, 1); cam.lookAt(cam.position.x, 5, cam.position.z);       // seen from below, +z up
  cam.layers.set(11); cam.updateMatrixWorld();
  const near = new THREE.ShaderMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: `varying float vY; void main() { vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  p = modelMatrix * p; vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `varying float vY; void main() { float k = 1.0 - clamp(vY / 1.3, 0.0, 1.0); gl_FragColor = vec4(vec3(k), 1.0); }` });
  const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main() { float s = 0.0, w = 0.0; for (int i = -10; i <= 10; i++) { float k = float(i) / 10.0, g = exp(-3.2 * k * k); s += texture2D(t, vUv + d * k).r * g; w += g; } gl_FragColor = vec4(vec3(s / w), 1.0); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), list = [];
  quad.frustumCulled = false;
  const A = rt(), C = rt();
  for (const root of roots) root.traverse((o) => { if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial && o !== floor && o.name !== "slab" && !(o.geometry.type === "PlaneGeometry")) list.push(o); });
  const old = { rt: renderer.getRenderTarget(), over: scene.overrideMaterial, bg: scene.background, auto: renderer.shadowMap.autoUpdate, needs: renderer.shadowMap.needsUpdate, clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
  renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
  for (const o of list) o.layers.enable(11);
  scene.overrideMaterial = near; scene.background = null;
  renderer.setClearColor(0x000000, 1); renderer.setRenderTarget(A); renderer.clear(); renderer.render(scene, cam);
  scene.overrideMaterial = old.over; scene.background = old.bg;
  for (const o of list) o.layers.disable(11);
  const pass = (from, to, x, y) => { blur.uniforms.t.value = from.texture; blur.uniforms.d.value.set(x / (AREA.x1 - AREA.x0), y / (AREA.z1 - AREA.z0)); renderer.setRenderTarget(to); renderer.render(quad, flat); };
  pass(A, C, 0.8, 0); pass(C, A, 0, 0.8); pass(A, C, 0.25, 0); pass(C, A, 0, 0.25);
  renderer.setRenderTarget(old.rt); renderer.setClearColor(old.clear, old.alpha); renderer.shadowMap.autoUpdate = old.auto; renderer.shadowMap.needsUpdate = old.needs;
  C.dispose(); near.dispose(); blur.dispose(); quad.geometry.dispose();
  return A;
}
/** Teach the floor to read that patch (before it is compiled); hand it the texture when there is one. */
export function contactFloor(mat) {
  const u = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) };
  u.value.needsUpdate = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.tContact = u;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vContact;").replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 contactP = (modelMatrix * vec4(position, 1.0)).xyz; vContact = vec2((contactP.x - ${AREA.x0.toFixed(2)}) / ${(AREA.x1 - AREA.x0).toFixed(2)}, (contactP.z - ${AREA.z0.toFixed(2)}) / ${(AREA.z1 - AREA.z0).toFixed(2)});`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vContact; uniform sampler2D tContact;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.54, 0.58), smoothstep(0.0, 0.6, texture2D(tContact, vContact).r));");
  };
  mat.customProgramCacheKey = () => "contact-floor";
  return (tex) => { u.value = tex; };
}
