// Keeps every camera out of things: if it is about to run into something, or end up under it, it goes up and over.
//  - Whenever a section has loaded, the world is drawn straight down into height maps: the top of whatever stands at each spot (ground,
//    trees, rocks, buildings, masts…). The plant and the opened office floor, which the camera does go into, have their
//    own finer maps, so there it only clears the machines and the furniture.
//  - need() reads from them how high the camera has to be at a spot; moving things (aircraft, cars, trucks) are looked
//    up where they are right now.
//  - Buildings can be entered through their doors and open sides: there rooms.js moves the camera (and the drone) instead.
//  - arc() plans a flight that climbs over what lies between two views; follow-up per frame is apply(), which looks a
//    second ahead along the camera's own motion so it rises before it arrives.
import * as THREE from "three";
import { BUILDING as B, OFFICE, YARD_Y } from "./layout.js";
import { water } from "./terrain.js";
import { SEA_Y, coast } from "./coast.js";
import { createRooms, defineRooms } from "./rooms.js";

const WORLD = { x0: -774, z0: -1024, size: 2048 };                                      // the whole land, seen from above
const PLANT = { x0: B.x0 - 2, x1: B.x1 + 2, z0: B.z0 - 2, z1: B.z1 + 2 };
const FLOOR = { x0: OFFICE.origin[0] - 4, x1: OFFICE.origin[0] + 47, z0: OFFICE.origin[1] - 4, z1: OFFICE.origin[1] + 36 };
const TRUSS = 18, ROOF = 22.5;                                                         // the plant's open roof steel lies between these
const Y0 = -20, YS = 300;                                                              // heights are packed into 16 bits over this range
const CLEAR = 1.4, CLEAR_IN = 0.45;                                                    // air left under the camera, outside / inside
const AHEAD = [0.15, 0.3, 0.5, 0.75, 1.0];                                             // seconds looked ahead
const within = (R, x, z) => x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1;
const inPlant = (p) => p.x > B.x0 && p.x < B.x1 && p.z > B.z0 && p.z < B.z1 && p.y < TRUSS + 1.5;

export function createCameraGuard({ renderer, scene, camera, controls, height, factory, office, open = [], moving = [], skip = [], reveal = () => () => {}, lite = false }) {
  // ---------------------------------------------------------------- the maps
  const topMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false, uniforms: { uCut: { value: -1e3 } },      // uCut: a thing cut open there is solid up to it
    vertexShader: `varying float vY;
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  p = modelMatrix * p;
  vY = p.y;
  gl_Position = projectionMatrix * viewMatrix * p;
}`,
    fragmentShader: `varying float vY; uniform float uCut;
void main() {
  float y = gl_FrontFacing || uCut < -900.0 ? vY : uCut;
  float v = floor(clamp((y - ${Y0.toFixed(1)}) / ${YS.toFixed(1)}, 0.0, 1.0) * 65534.0) + 1.0;   // 0: nothing here
  gl_FragColor = vec4(floor(v / 256.0) / 255.0, mod(v, 256.0) / 255.0, 0.0, 1.0);
}`,
  });
  const LAYER = 9;
  const movers = new Set();
  for (const root of moving) root?.traverse((o) => { if (o.isMesh) movers.add(o); });
  scene.traverse((o) => { if (o.isMesh && o.userData.moving) movers.add(o); });
  const skipped = (o) => { for (; o; o = o.parent) if (skip.includes(o)) return true; return false; };   // neither stands still nor worth dodging

  const pause = () => new Promise((r) => setTimeout(r, 0));
  /** Draw the tops of what `pick` chooses over a rectangle, w × h cells, nothing above `cap`; read them back without
   *  holding up the frames. */
  const draw = async (pick, R, w, h, cap, r, { cut = false, parked = false } = {}) => {
    const cam = new THREE.OrthographicCamera((R.x0 - R.x1) / 2, (R.x1 - R.x0) / 2, (R.z1 - R.z0) / 2, (R.z0 - R.z1) / 2, 0, cap + 30);
    cam.position.set((R.x0 + R.x1) / 2, cap, (R.z0 + R.z1) / 2);
    cam.up.set(0, 0, -1);
    cam.lookAt(cam.position.x, cap - 1, cam.position.z);
    cam.updateMatrixWorld();
    cam.layers.set(LAYER);
    const rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });

    // everything that stays where it is, for the moment of this one drawing
    const hide = reveal(), was = [], show = (o) => { if (!o.visible) { was.push(o); o.visible = true; } };
    for (const root of open) root.traverse(show);                                        // parts hidden for distance still count
    show(factory.walls); show(office.upper); show(office.floor);
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const list = [];
    scene.traverse((o) => {
      if (!o.isMesh || !o.geometry || o.name === "sky" || o.userData.noCollide || (movers.has(o) && !parked) || !shown(o) || skipped(o) || under(o, factory.roof)) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || m.isShaderMaterial || (m.transparent && m.opacity < 0.05 && !under(o, office.upper))) return;
      if (pick(under(o, factory.walls) ? "wall" : under(o, office.upper) ? "tower" : "rest")) list.push(o);
    });
    const old = {
      rt: renderer.getRenderTarget(), clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(),
      auto: renderer.shadowMap.autoUpdate, needs: renderer.shadowMap.needsUpdate, bg: scene.background, fog: scene.fog, over: scene.overrideMaterial,
    };
    try {
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
      scene.background = null; scene.fog = null; scene.overrideMaterial = topMat;
      for (const o of list) o.layers.enable(LAYER);
      topMat.uniforms.uCut.value = cut ? cap : -1e3;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, cam);
    } finally {
      for (const o of list) o.layers.disable(LAYER);
      scene.background = old.bg; scene.fog = old.fog; scene.overrideMaterial = old.over;
      renderer.shadowMap.autoUpdate = old.auto; renderer.shadowMap.needsUpdate = old.needs;
      renderer.setRenderTarget(old.rt); renderer.setClearColor(old.clear, old.alpha);
      for (const o of was) o.visible = false;
      hide();
    }

    const px = new Uint8Array(w * h * 4), a = new Float32Array(w * h), t = new Float32Array(w * h);
    await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h, px);
    rt.dispose();
    // unpack, then widen every top by r cells (a square maximum filter, one axis at a time), some rows at a time
    const rows = async (fn) => { for (let j = 0; j < h; j++) { fn(j); if (j % 128 === 127) await pause(); } };
    await rows((j) => {                                                                  // rows come bottom (z1) first
      const o = (h - 1 - j) * w;
      for (let i = 0; i < w; i++) { const k = (j * w + i) * 4, v = px[k] * 256 + px[k + 1]; a[o + i] = v ? ((v - 1) / 65534) * YS + Y0 : -1e3; }
    });
    await rows((j) => {
      const o = j * w;
      for (let i = 0; i < w; i++) { let m = -1e9; for (let k = Math.max(0, i - r), e = Math.min(w - 1, i + r); k <= e; k++) if (a[o + k] > m) m = a[o + k]; t[o + i] = m; }
    });
    await rows((j) => {
      const o = j * w, e = Math.min(h - 1, j + r);
      for (let i = 0; i < w; i++) { let m = -1e9; for (let k = Math.max(0, j - r); k <= e; k++) { const v = t[k * w + i]; if (v > m) m = v; } a[o + i] = m; }
    });
    const sx = w / (R.x1 - R.x0), sz = h / (R.z1 - R.z0);
    return (x, z) => {
      const i = Math.floor((x - R.x0) * sx), j = Math.floor((z - R.z0) * sz);
      return i < 0 || j < 0 || i >= w || j >= h ? -1e3 : a[j * w + i];
    };
  };

  const under = (o, root) => { for (; o; o = o.parent) if (o === root) return true; return false; };
  const none = () => -1e3;
  const maps = { world: none, plant: none, machines: none, walls: none, floor: none };    // until build() is done: the ground only
  let ready = false, version = 0;
  /** Make the maps from what is loaded by now. */
  const build = async () => {
    const n = lite ? 1024 : 2048, W = { x0: WORLD.x0, x1: WORLD.x0 + WORLD.size, z0: WORLD.z0, z1: WORLD.z0 + WORLD.size };
    const fine = (R, k) => [Math.round((R.x1 - R.x0) * k), Math.round((R.z1 - R.z0) * k)];
    const rest = (k) => k === "rest", got = {};
    got.world = await draw((k) => k !== "wall", W, n, n, 270, lite ? 1 : 2);
    got.plant = await draw(rest, PLANT, ...fine(PLANT, 8), TRUSS, 3);
    got.machines = await draw(rest, PLANT, ...fine(PLANT, 8), 5.2, 3);
    got.walls = await draw((k) => k === "wall", PLANT, ...fine(PLANT, 8), 60, 4);
    got.floor = await draw(rest, FLOOR, ...fine(FLOOR, 8), 60, 3);
    for (const r of list) {
      const size = fine(r.R, r.cells), more = { cut: true, parked: !!r.parked };
      const map = await draw(rest, r.R, ...size, r.cap, Math.round(r.cells * 0.36), more);
      if (r.over) r.mapOver = await draw(rest, r.R, ...size, r.over, Math.round(r.cells * 0.36), more);
      r.map = map;
    }
    Object.assign(maps, got);
    ready = true; version++;
  };

  // ---------------------------------------------------------------- how high must the camera be?
  const groundY = (x, z) => {
    let y = YARD_Y + height(x, z);
    const w = water(x, z);
    if (w.sd < 1 && w.c) y = Math.max(y, w.c.y);
    if (coast(x, z) < 1) y = Math.max(y, SEA_Y + 1);                                    // the tops of the waves
    return y;
  };
  const list = defineRooms({ factory, office }), rooms = createRooms({ rooms: list, ground: groundY });
  /** Lowest camera height at (x, z). `inside`: the camera is in the plant already, under its roof if that is on.
   *  `low`: a guided view of the line, which may pass below the ducts and walkways but not through the machines. */
  const need = (x, z, inside = false, low = false) => {
    const g = groundY(x, z) + CLEAR_IN;
    if (within(PLANT, x, z)) {
      const tall = maps.world(x, z);
      if (tall > ROOF) return tall + CLEAR;                                             // the stack, above the roof
      if (factory.roof.visible && !inside) return ROOF + CLEAR;
      return Math.max(g, (low ? maps.machines : maps.plant)(x, z) + CLEAR_IN, factory.walls.visible ? maps.walls(x, z) + CLEAR_IN : -1e3);
    }
    if (within(FLOOR, x, z) && office.isOpen) return Math.max(g, maps.floor(x, z) + CLEAR_IN);
    return Math.max(g + CLEAR - CLEAR_IN, maps.world(x, z) + CLEAR);
  };

  const im = new THREE.Matrix4(), inv = new THREE.Matrix4(), q = new THREE.Vector3();
  const moverList = [...movers];
  for (const o of moverList) if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  /** Top of a moving thing the point is in or right beside, or -Infinity. One flying well overhead does not count. */
  const moverTop = (p) => {
    let top = -Infinity;
    for (const o of moverList) {
      const b = o.geometry.boundingBox, n = o.isInstancedMesh ? o.count : 1;
      const reach = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z, b.max.y) * 1.5 + 3;
      let seen;
      for (let i = 0; i < n; i++) {
        if (o.isInstancedMesh) { o.getMatrixAt(i, im); im.premultiply(o.matrixWorld); } else im.copy(o.matrixWorld);
        const e = im.elements;
        if (Math.abs(e[12] - p.x) > reach || Math.abs(e[14] - p.z) > reach || Math.abs(e[13] - p.y) > reach || Math.abs(e[0]) + Math.abs(e[2]) < 0.01) continue;
        if (seen === undefined) { seen = true; for (let a = o; a; a = a.parent) if (!a.visible) seen = false; }
        if (!seen) break;
        q.copy(p).applyMatrix4(inv.copy(im).invert());
        if (q.x < b.min.x - 1 || q.x > b.max.x + 1 || q.z < b.min.z - 1 || q.z > b.max.z + 1 || q.y < b.min.y - 1 || q.y > b.max.y + 1) continue;
        q.y = b.max.y;
        top = Math.max(top, q.applyMatrix4(im).y + 1);
      }
    }
    return top;
  };

  /** Extra height along a straight flight a → b (as a function of its progress 0…1) that takes it over everything
   *  in between; `base(k)` is the arc the flight has anyway. Nothing is added at either end. */
  const arc = (a, b, base = () => 0) => {
    const N = Math.min(1600, Math.max(64, Math.ceil(a.distanceTo(b) * 2.5)));
    const inside = inPlant(a) || inPlant(b), L = new Float32Array(N + 1);
    let lack = [];
    for (let i = 1; i < N; i++) {
      const k = i / N, y = a.y + (b.y - a.y) * k + base(k);
      const d = need(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, inside) - y;
      if (d > 0) lack.push([i, d + 0.3]);
    }
    if (!lack.length) return null;
    lack = lack.filter(([, d], n) => n % 4 === 0 || d > (lack[n - 1]?.[1] ?? 0) || d > (lack[n + 1]?.[1] ?? 0));   // peaks, and a few between
    const ease = (t) => t * t * (3 - 2 * t);
    for (let i = 1; i < N; i++) for (const [j, d] of lack) {
      const v = d * ease(i < j ? i / j : (N - i) / (N - j));
      if (v > L[i]) L[i] = v;
    }
    for (const [j, d] of lack) for (const i of [j - 1, j + 1]) if (i > 0 && i < N) L[i] = Math.max(L[i], d);
    return (k) => { const t = Math.min(1, Math.max(0, k)) * N, i = Math.min(N - 1, Math.floor(t)); return L[i] + (L[i + 1] - L[i]) * (t - i); };
  };

  /** The camera is never lower than this, whatever moves it: above the ground and the water, at the spot and just around it. */
  const floorY = (x, z) => {
    let y = groundY(x, z);
    for (const [a, b] of [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) y = Math.max(y, groundY(x + a, z + b));
    return y + (within(PLANT, x, z) ? CLEAR_IN : 0.9);
  };

  let caught = false;
  const q2 = new THREE.Vector3();
  /** How much to rise in the next dt at p, moving at v (m/s), so as to be over whatever is ahead when it gets there. */
  const rise = (p, v, dt, low = false) => {
    const inside = inPlant(p);
    let up = 0;
    const door = v.lengthSq() > 0.01 ? rooms.entry(p, q2.copy(p).add(v)) : null;                 // from there on the room decides
    for (const t of AHEAD) {
      if (door && t >= door.k) break;
      const d = need(p.x + v.x * t, p.z + v.z * t, inside, low) - p.y;
      if (d > 0) up = Math.max(up, (d / Math.max(t, dt)) * dt);
    }
    const here = door?.k === 0 ? 0 : need(p.x, p.z, inside, low) - p.y;
    // it only starts out under something when a set view stands there: then up gently, and only once it is moved
    const start = caught;
    caught = here > 0.01 && (caught || v.lengthSq() < 0.01);
    if (caught || (start && here > 0)) return v.lengthSq() < 0.01 ? 0 : Math.max(up, here * (1 - Math.exp(-dt * 5)));
    return Math.max(up, here > 0.6 ? here * (1 - Math.exp(-dt * 9)) : here);              // a quick glide, not a jump
  };

  // ---------------------------------------------------------------- per frame, for the orbit camera
  const last = new THREE.Vector3().copy(camera.position), vel = new THREE.Vector3(), v = new THREE.Vector3();
  const aim = new THREE.Vector3().copy(controls.target);
  const self = { room: null }, d3 = new THREE.Vector3(), r3 = new THREE.Vector3();
  let own = false;
  /** The camera in a building, or about to go in: it is moved by the rules of the room, and what it looks at along with it. */
  const indoors = (dt) => {
    const p = camera.position;
    if (!own || p.distanceTo(last) > 100) { self.room = rooms.locate(own ? p : last); if (own) return !!self.room; }
    r3.copy(last);
    if (self.room && self.room.active && !self.room.active()) self.room = null;
    if (!self.room) {
      const e = rooms.entry(last, p);
      if (!e) return false;
      const n = Math.ceil(last.distanceTo(p) * e.k);
      for (let i = 1; i < n; i++) { const k = (i / n) * e.k, x = last.x + (p.x - last.x) * k, z = last.z + (p.z - last.z) * k; if (need(x, z, inPlant(last)) - (last.y + (p.y - last.y) * k) > 0.6) return false; }
      self.room = e.room; r3.set(e.x, e.y, e.z);
    }
    const room = self.room;
    rooms.walk(self, r3, d3.copy(p).sub(r3), 0.35);
    controls.target.add(d3.copy(r3).sub(p)); p.copy(r3);
    if (!room.parked) { const top = moverTop(p); if (top > p.y && top < p.y + 6) { const y = p.y; rooms.walk(self, p, d3.set(0, (top - p.y) * (1 - Math.exp(-dt * 8)), 0), 0.35); controls.target.y += p.y - y; } }
    // zooming in goes on for ever: the point it turns around moves ahead before it is reached
    if (room.door && p.distanceTo(controls.target) < 2.4) controls.target.sub(p).setLength(7).add(p);
    return true;
  };
  let boost = 0, shownY = NaN, climb = -Infinity, climbing = 0;
  /** Scrolling, panning or turning into something: a single wheel step can be many metres, far more than looking ahead
   *  covers. The camera then waits where it was and climbs until the way over is free, instead of passing through. */
  const wait = (dt) => {
    const p = camera.position, far = Math.hypot(p.x - last.x, p.z - last.z);
    if (far > 1e-4 && far < 100) {
      // steps as long as a map cell, so nothing between the two spots is missed
      const n = Math.min(100, Math.ceil(far)), had = Math.max(0, need(last.x, last.z, inPlant(last)) - last.y);
      let top = -Infinity;
      for (let i = 1; i <= n; i++) {
        const k = i / n, x = last.x + (p.x - last.x) * k, z = last.z + (p.z - last.z) * k, y = last.y + (p.y - last.y) * k;
        q.set(x, y, z);
        const lowest = need(x, z, inPlant(last) || inPlant(q));
        if (lowest - y > had + 0.6) top = Math.max(top, lowest);
      }
      if (top > -Infinity) {
        p.x = last.x; p.z = last.z; p.y = Math.max(p.y, last.y);
        controls.target.copy(aim);
        climb = top; climbing = 0.6;
      }
    }
    if (climbing <= 0) return;
    climbing -= dt;
    if (climb > p.y) { p.y += Math.min(climb - p.y, (climb - p.y) * (1 - Math.exp(-dt * 9)) + dt * 2); settle(); }
    else climbing = 0;
  };
  /** Up to the floor at once. The user's own view keeps its direction: the point it turns around rises along. */
  const stay = (own) => {
    const d = floorY(camera.position.x, camera.position.z) - camera.position.y;
    if (d <= 0) return;
    camera.position.y += d;
    if (own) controls.target.y += d;
    settle();
  };
  /** Before the camera is moved: take back the height lent to a scripted move that has not moved on by itself. */
  const before = () => { if (boost && camera.position.y === shownY) camera.position.y -= boost; };
  /** After it is moved. mode: "free" the user has it, "path" a scripted move sets it every frame, "flight" a planned
   *  flight (already goes over things), "off" leave it alone. */
  const apply = (dt, mode, riding = false) => {
    move(dt, mode, riding);
    if (mode !== "off") {
      const y = camera.position.y;
      stay(mode === "free");
      if (mode !== "free" && camera.position.y > y) { boost += camera.position.y - y; shownY = camera.position.y; }
    }
    if (mode === "free") last.copy(camera.position);
    aim.copy(controls.target);
  };
  /** The camera has been put somewhere else on purpose: nothing lies between the two spots. */
  const jump = () => { own = false; last.copy(camera.position); aim.copy(controls.target); climbing = 0; };
  const move = (dt, mode, riding) => {
    const p = camera.position;
    if (mode === "free" && !riding && dt > 0) {
      const in_ = indoors(dt);
      own = true;
      if (in_) { vel.set(0, 0, 0); boost = 0; shownY = NaN; climbing = 0; last.copy(p); return void settle(); }
    } else own = false;
    v.copy(p).sub(last).divideScalar(Math.max(dt, 1e-3));
    if (mode === "free") v.y = 0;
    if (v.length() > 400 || !(dt > 0)) v.set(0, 0, 0);                                  // a cut, not a move
    vel.lerp(v, 1 - Math.exp(-dt * 12));
    if (mode === "free" && !riding) wait(dt); else climbing = 0;
    last.copy(p);
    const y = p.y;
    if (mode === "off") boost *= Math.exp(-dt * 3);
    else {
      if (mode === "free") boost = 0; else p.y += boost;
      let up = mode === "flight" ? 0 : rise(p, vel, dt, mode === "path");
      const m = moverTop(p) - p.y;
      if (m > 0) up = Math.max(up, m * (1 - Math.exp(-dt * 8)));
      if (mode === "free") { if (up > 0) p.y += up; p.y = Math.min(p.y, 1000); return void (up > 0.001 && settle()); }
      boost = up > 0 ? boost + up : boost * Math.exp(-dt * 1.5);
      p.y = y;
      if (up <= 0 && mode === "path") boost = Math.max(boost, Math.min(need(p.x, p.z, inPlant(p), true) - y, 60), 0);
    }
    if (boost < 0.002) { boost = 0; shownY = NaN; return; }
    p.y = y + boost;
    shownY = p.y;
    settle();
  };
  /** The drone: in a building, or about to go in, it is moved by v · dt there and this returns true. st keeps its room. */
  const fly = (st, p, v, dt) => {
    d3.copy(v).multiplyScalar(dt);
    if (st.room?.active && !st.room.active()) st.room = null;
    if (!st.room) {
      const e = rooms.entry(p, q2.copy(p).add(d3));
      if (!e) return false;
      st.room = e.room; d3.sub(r3.set(e.x, e.y, e.z).sub(p)); p.set(e.x, e.y, e.z);
    }
    r3.copy(p);
    rooms.walk(st, p, d3, 0.4);
    // a wall takes the speed out of the move against it
    if (dt > 0) for (const k of ["x", "y", "z"]) { const got = (p[k] - r3[k]) / dt; if (Math.abs(got) < Math.abs(v[k]) * 0.5) v[k] = got; }
    return true;
  };
  const settle = () => { camera.lookAt(controls.target); camera.updateMatrixWorld(); };

  return { build, get ready() { return ready; }, get version() { return version; }, need, arc, rise, moverTop, before, apply, jump, floorY, maps, fly, rooms, way: rooms.way, get room() { return self.room; } };
}
