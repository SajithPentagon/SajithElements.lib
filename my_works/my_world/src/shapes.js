// Shapes and shade for machines and building parts: boxes with a small round edge, as real sheet metal has, normals that let a bevel shade
// as one curve, and the soft dark patch under whatever stands on the factory floor.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { BUILDING } from "./layout.js";

// ---------------------------------------------------------------- shapes
const radius = (w, h, d) => { const s = Math.min(w, h, d), big = [w, h, d].sort((a, b) => b - a)[1]; return Math.min(s * 0.3, 0.006 + big * 0.02, 0.03); };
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
/** Teach the floor to read that patch (before it is compiled, on top of its surface detail); hand it the texture when there is one. */
export function contactFloor(mat) {
  const u = { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }, prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  u.value.needsUpdate = true;
  mat.onBeforeCompile = (sh, rn) => {
    prev(sh, rn);
    sh.uniforms.tContact = u;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vContact;").replace("#include <begin_vertex>", `#include <begin_vertex>
vec3 contactP = (modelMatrix * vec4(position, 1.0)).xyz; vContact = vec2((contactP.x - ${AREA.x0.toFixed(2)}) / ${(AREA.x1 - AREA.x0).toFixed(2)}, (contactP.z - ${AREA.z0.toFixed(2)}) / ${(AREA.z1 - AREA.z0).toFixed(2)});`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vContact; uniform sampler2D tContact;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(1.0, 0.42, smoothstep(0.0, 0.6, texture2D(tContact, vContact).r));");
  };
  mat.customProgramCacheKey = () => key() + "|contact";
  return (tex) => { u.value = tex; };
}
