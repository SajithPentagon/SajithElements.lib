// Double-click or double-tap: the camera flies in on whatever is there.
//  - What was tapped is found by drawing that one pixel of the scene again, with the distance as its colour, so only the few things
//    under it are drawn, however many trees there are.
//  - It flies in along the line of sight, which is free by nature; if there is no room for the camera there, it looks from a little higher up.
//  - Tapped on the production line from further off, it goes to that machine's own view (see ui.js).
import * as THREE from "three";
import { SEA_Y, coast } from "./coast.js";
import { FALLS } from "./terrain.js";

const FAR = 1500, LAYER = 10;
const TAP = 10, TWICE = 380, NEAR_MOUSE = 14, NEAR_TOUCH = 36;      // px a tap may slip; ms between two; px between two

export function createZoom({ renderer, scene, camera, controls, canvas, director, guard, busy = () => false, onSpot = () => false }) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: `varying vec3 vP;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  p = modelViewMatrix * p; vP = p.xyz;
  gl_Position = projectionMatrix * p;
}`,
    fragmentShader: `varying vec3 vP;
void main() {
  float v = floor(clamp(length(vP) / ${FAR.toFixed(1)}, 0.0, 1.0) * 16777214.0) + 1.0;             // 0: nothing here
  gl_FragColor = vec4(floor(v / 65536.0), mod(floor(v / 256.0), 256.0), mod(v, 256.0), 255.0) / 255.0;
}`,
  });
  const rt = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const eye = new THREE.PerspectiveCamera(), px = new Uint8Array(4), clear = new THREE.Color(), ndc = new THREE.Vector3();

  /** The spot in the world that is seen at a place of the canvas, or null (the sky). */
  const pick = (clientX, clientY) => {
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    camera.updateMatrixWorld();
    eye.copy(camera, false); eye.far = FAR;
    eye.setViewOffset(r.width, r.height, x - 0.5, y - 0.5, 1, 1);                         // also updates the projection
    eye.layers.set(LAYER);
    const on = [];
    scene.traverseVisible((o) => {
      if (!o.isMesh || o.name === "sky" || o.userData.noCollide) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || m.isShaderMaterial || m.colorWrite === false || (m.transparent && m.opacity < 0.05)) return;
      o.layers.enable(LAYER); on.push(o);
    });
    const old = { rt: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), auto: renderer.shadowMap.autoUpdate, needs: renderer.shadowMap.needsUpdate, bg: scene.background, fog: scene.fog, over: scene.overrideMaterial };
    renderer.getClearColor(clear);
    try {
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      scene.background = null; scene.fog = null; scene.overrideMaterial = mat;
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
      renderer.render(scene, eye);
      renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px);
    } finally {
      for (const o of on) o.layers.disable(LAYER);
      scene.background = old.bg; scene.fog = old.fog; scene.overrideMaterial = old.over;
      renderer.shadowMap.autoUpdate = old.auto; renderer.shadowMap.needsUpdate = old.needs;
      renderer.setRenderTarget(old.rt); renderer.setClearColor(clear, old.alpha);
    }
    const v = px[0] * 65536 + px[1] * 256 + px[2];
    const dir = ndc.set((x / r.width) * 2 - 1, 1 - (y / r.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    let far = v && v < 16777000 ? ((v - 1) / 16777214) * FAR : Infinity;
    if (dir.y < 0) {                                                                     // the sea lies over its bed
      const d = (SEA_Y - camera.position.y) / dir.y;
      if (d < far && coast(camera.position.x + dir.x * d, camera.position.z + dir.z * d) < 12) far = d;
    }
    return far < 2 * FAR ? camera.position.clone().addScaledVector(dir, far) : null;
  };

  /** Where to look at p from: closer along the line of sight, higher up if something stands there. */
  const place = (p) => {
    const from = camera.position, dist = from.distanceTo(p), room = guard.rooms.locate(from);
    const near = Math.min(dist, Math.max(room ? 2.2 : FALLS.some((f) => Math.hypot(p.x - f.x, p.z - f.z) < f.hw + 7) ? 24 : 5, Math.min(dist > 500 ? 170 : 45, dist * 0.35)));
    const s = new THREE.Spherical().setFromVector3(from.clone().sub(p)), at = new THREE.Vector3(), q = new THREE.Vector3();
    s.phi = Math.min(s.phi, controls.maxPolarAngle - 0.02);
    const phi = s.phi;
    s.radius = near;
    if (room) return at.setFromSpherical(s).add(p);
    const free = () => {
      at.setFromSpherical(s).add(p);
      if (guard.need(at.x, at.z) > at.y) return false;
      for (let k = 0.25; k < 1; k += 0.15) { q.lerpVectors(p, at, k); if (guard.need(q.x, q.z) - 1.4 > q.y + 0.5 && k > 0.4) return false; }
      return true;
    };
    for (const out of [1, 1.4, 1.9]) for (let up = 0; up < 6; up++) {
      s.radius = Math.min(dist, near * out); s.phi = Math.max(0.25, phi - up * 0.17);
      if (free()) return at;
    }
    s.radius = near; s.phi = phi;
    at.setFromSpherical(s).add(p);
    at.y = Math.max(at.y, guard.need(at.x, at.z) + 0.2);
    return at;
  };

  const zoomAt = (clientX, clientY) => {
    const p = pick(clientX, clientY);
    if (!p) return null;
    if (onSpot(p, camera.position.distanceTo(p))) return p;
    const to = place(p), far = camera.position.distanceTo(to);
    director.zoomTo(to.toArray(), p.toArray(), Math.min(2.4, 0.9 + far / 90));
    return p;
  };

  // two short taps of one finger (or clicks of the left button) at the same spot; browsers do not all send "dblclick" for touches
  let down = null, first = null;
  const fingers = new Set();
  canvas.addEventListener("pointerdown", (e) => {
    fingers.add(e.pointerId);
    down = fingers.size === 1 && e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null;
    if (!down) first = null;
  });
  const gone = (e) => fingers.delete(e.pointerId);
  addEventListener("pointercancel", gone, true);
  addEventListener("pointerup", (e) => { gone(e); if (e.target !== canvas) first = null; }, true);
  canvas.addEventListener("pointerup", (e) => {
    const d = down; down = null;
    if (!d || busy() || e.timeStamp - d.t > 350 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP) { first = null; return; }
    const near = e.pointerType === "mouse" ? NEAR_MOUSE : NEAR_TOUCH;
    if (first && d.t - first.t < TWICE && Math.hypot(d.x - first.x, d.y - first.y) < near) { first = null; zoomAt(e.clientX, e.clientY); }
    else first = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  });
  return { pick, zoomAt };
}
