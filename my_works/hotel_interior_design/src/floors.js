// Pointing at a storey from outside: finds it, lights it up from wall to wall and writes its name beside it.
import * as THREE from "three";
// every part: corner in Blender metres (x, y), its turn, how far it reaches, and its storeys (lowest edge, height, how many)
const PARTS = [
  { x: 0, y: 0, a: 0, from: [-2.7, -2.7], to: [24.6, 20.4], base: 6.9, rise: 3.5, n: 13, name: "Balcony Tower", go: "suite", top: 3.6 },
  { x: 41, y: -5, a: 27, from: [-0.3, -1.3], to: [18.5, 27.3], base: 5.6, rise: 3.45, n: 14, name: "Glass Tower", go: "suite" },
  { x: -8.5, y: 21.4, a: 0, from: [-0.3, -0.3], to: [15.3, 18.3], base: 5, rise: 3.5, n: 13, name: "Garden Tower", go: "suite" },
  { x: 0, y: 0, a: 0, from: [-6.5, -6.4], to: [27.7, 24.2], base: 0.08, rise: 6.4, n: 1, ground: "Restaurant and lounge", go: "restaurant" },
  { x: 0, y: 0, a: 0, from: [23.9, -15.6], to: [47.6, 4.2], base: 0.08, rise: 6.25, n: 1, ground: "Main entrance and lobby", go: "lobby" },
  { x: 0, y: 0, a: 0, from: [-8.7, 24.3], to: [6.7, 39.6], base: 0.08, rise: 4.92, n: 1, ground: "Garden entrance", go: "lobby" },
].map((p) => {
  const a = (p.a * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), mx = (p.from[0] + p.to[0]) / 2, my = (p.from[1] + p.to[1]) / 2, half = [(p.to[0] - p.from[0]) / 2, (p.to[1] - p.from[1]) / 2], high = p.base + p.rise * p.n + (p.top ?? 0);
  return { ...p, c, s, mid: new THREE.Vector3(p.x + mx * c - my * s, 0, -(p.y + mx * s + my * c)), half, box: new THREE.Box3(new THREE.Vector3(-half[0], p.base, -half[1]), new THREE.Vector3(half[0], high, half[1])) };
});
export const floorUniforms = () => ({ uHiAt: { value: new THREE.Vector4() }, uHiBox: { value: new THREE.Vector4(1, 1, 0, 0) }, uHi: { value: 0 } });
/** Lets a material of the hotel answer to the pointer. */
export function litByFloor(sh, uniforms, name) {
  const add = { glass_dark: "0.13, 0.066, 0.022", glass: "0.0", crystal: "0.0" }[name] ?? "0.07, 0.038, 0.014";      // dark panes have nothing to brighten: they get a glow of their own
  Object.assign(sh.uniforms, { uHiAt: uniforms.uHiAt, uHiBox: uniforms.uHiBox, uHi: uniforms.uHi });
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHi;").replace("#include <project_vertex>", "#include <project_vertex>\n{ vec4 hp = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n hp = instanceMatrix * hp;\n#endif\n vHi = ( modelMatrix * hp ).xyz; }");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHi; uniform vec4 uHiAt, uHiBox; uniform float uHi;").replace("#include <opaque_fragment>", `if ( uHi > 0.0 && vHi.y > uHiBox.z && vHi.y < uHiBox.w ) { vec2 hd = vHi.xz - uHiAt.xy, hl = abs( vec2( hd.x * uHiAt.z - hd.y * uHiAt.w, hd.x * uHiAt.w + hd.y * uHiAt.z ) ); if ( hl.x < uHiBox.x && hl.y < uHiBox.y ) outgoingLight = outgoingLight * ( 1.0 + vec3( 2.6, 1.95, 1.25 ) * uHi ) + vec3( ${add} ) * uHi; }
#include <opaque_fragment>`);
}
export function createFloors(camera, uniforms, label) {
  const ray = new THREE.Raycaster(), local = new THREE.Ray(), hit = new THREE.Vector3(), v = new THREE.Vector3(), title = label.querySelector("b"), sub = label.querySelector("span"), hint = label.querySelector("em"), pointer = new THREE.Vector2(); let on = false, touch = false, now = null, k = 0;
  const all = PARTS.slice(0, 3).reduce((a, p) => a.add(p.mid), new THREE.Vector3()).divideScalar(3).setY(25);
  // into the frame of a part and back, both about its middle
  const turn = (p, o, x, z) => o.set(x * p.c - z * p.s, o.y, x * p.s + z * p.c), back = (p, o, x, z) => o.set(p.mid.x + x * p.c + z * p.s, o.y, p.mid.z - x * p.s + z * p.c);
  function find() {
    ray.setFromCamera(pointer, camera); let best = null, near = Infinity;
    for (const p of PARTS) {
      local.copy(ray.ray); turn(p, local.origin, local.origin.x - p.mid.x, local.origin.z - p.mid.z); turn(p, local.direction, local.direction.x, local.direction.z);
      if (p.box.containsPoint(local.origin) || !local.intersectBox(p.box, hit)) continue; const d = hit.distanceTo(local.origin); if (d >= near) continue; near = d; const at = ray.ray.at(d, new THREE.Vector3());
      const f = Math.max(0, Math.floor((hit.y - p.base) / p.rise - 1e-4)), roof = f >= p.n; best = { p, at, f: Math.min(f, p.n), roof, key: `${PARTS.indexOf(p)}-${Math.min(f, p.n)}` };
    }
    return best;
  }
  const project = (p, sx, sz, y) => { v.y = y; back(p, v, sx * p.half[0], sz * p.half[1]); v.applyMatrix4(camera.matrixWorldInverse); if (v.z > -0.5) return null; v.applyMatrix4(camera.projectionMatrix); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; };
  return {
    get current() { return now && { key: now.key, title: title.textContent, sub: sub.textContent, go: now.go, at: now.at, high: now.y0 }; },
    point(x, y, finger) { touch = !!finger; pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); on = true; }, leave() { on = false; }, at() { return find(); },
    update(dt, active) {
      camera.updateMatrixWorld(); const f = on && active ? find() : null;
      if (f && f.key !== now?.key) {
        const { p } = f, y0 = p.base + p.rise * f.f; f.y0 = y0; f.y1 = f.roof ? y0 + p.top : y0 + p.rise; k = Math.min(k, 0.25);
        uniforms.uHiAt.value.set(p.mid.x, p.mid.z, p.c, p.s); uniforms.uHiBox.value.set(p.half[0], p.half[1], y0 - 0.04, f.y1 - 0.04); title.textContent = p.ground ? "Ground floor" : f.roof ? "Rooftop" : `Floor ${f.f + 1}`; sub.textContent = p.ground ?? p.name; f.go = f.roof ? null : p.go; hint.textContent = f.go ? `${touch ? "Tap again" : "Click"} to see the ${f.go}` : ""; f.w = label.offsetWidth;
      }
      else if (f) { f.y0 = now.y0; f.y1 = now.y1; f.w = now.w; f.go = now.go; }
      now = f; k += ((f ? 1 : 0) - k) * (1 - Math.exp(-dt * 11)); if (k < 0.004) k = 0; uniforms.uHi.value = k * (now?.p.ground ? 0.4 : 1); label.classList.toggle("in", !!f); if (!f) return;
      // beside the storey, on the side that looks away from the other towers
      const y = (f.y0 + f.y1) / 2, ends = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(f.p, a, b, y)).filter(Boolean); if (!ends.length) return;
      const w = f.w + 34, m = v.copy(f.p.mid).setY(25).project(camera).x, right0 = m >= v.copy(all).project(camera).x, l = ends.reduce((a, b) => (b[0] < a[0] ? b : a)), r = ends.reduce((a, b) => (b[0] > a[0] ? b : a));
      const fitsR = r[0] + w < innerWidth - 12, fitsL = l[0] - w > 12, right = right0 ? fitsR || !fitsL : !fitsL && fitsR, e = right ? r : l, x = right ? Math.min(e[0], innerWidth - w - 12) : Math.max(e[0], w + 12);
      const over = !fitsL && !fitsR; label.classList.toggle("over", over);      // no room beside it: above the storey, so that it stays in sight
      if (over) { const top = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(f.p, a, b, f.y1)).filter(Boolean).map((q) => q[1])), c = (Math.max(0, l[0]) + Math.min(innerWidth, r[0])) / 2, h = label.offsetHeight / 2 + 10; label.style.transform = `translate(${Math.min(innerWidth - f.w / 2 - 8, Math.max(f.w / 2 + 8, c)).toFixed(1)}px, ${Math.max(80 + h, top - h).toFixed(1)}px) translate(-50%, -50%)`; return; }
      label.classList.toggle("left", !right); label.style.transform = `translate(${x.toFixed(1)}px, ${Math.min(innerHeight - 40, Math.max(90, e[1])).toFixed(1)}px)${right ? "" : " translateX(-100%)"} translateY(-50%)`;
    },
  };
}
