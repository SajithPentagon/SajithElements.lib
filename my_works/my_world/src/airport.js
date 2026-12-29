// Lumen Airport: a working miniature airport east of the plant, in the same scene, lit by the same sun and
// driven by the same frame loop. Runway 27 with markings and lights, a parallel taxiway, an apron with
// two jet-bridge stands, two business-jet stands and a remote stand, the terminal, an ATC tower with a
// turning radar, three open hangars, helipads, a perimeter security fence with a guarded entrance, a
// landside forecourt, roads, lamps and trees. Traffic: DC-8s, private jets and a fighter push back, taxi, take
// off and climb out over the forest; others approach from the east, land, vacate and taxi to a stand;
// a business jet is towed in and out of a hangar; helicopters spin up, lift off, hover and fly away, or
// arrive, hover and land; tugs with baggage trains circle the apron; cars drive in to the terminal.
// Entering the airport opens with a scene of its own: the fighter lands while a DC-8 rolls out to the runway. After that,
// one fixed-wing movement at a time holds the runway and taxiways, so aircraft never meet.
import * as THREE from "three";
import { wetGround } from "./rain-ground.js";
import { InstancedAsset, HIDDEN } from "./assets.js";
import { YARD_Y, AIRPORT } from "./layout.js";
import { createVegetation, rng } from "./forest.js";
import { applySurface } from "./surface.js";
import { snowOn } from "./finish.js";
import { createTyreSmoke, wheelSpots } from "./tyre-smoke.js";
import { createPeople } from "./life.js";
import { createHall } from "./interiors.js";
import { LANDINGS } from "./coast.js";

const Y = YARD_Y, SEASIDE = LANDINGS[1];      // where the road ends in the east
const CLEAR_AIR = 2.1;          // how much further you see than the seasons' base fog
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const yawOf = (dx, dz) => Math.atan2(-dz, dx);                  // model front is +X
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------------------------------------------------------------- plan (metres)
const RWY = { x0: 120, x1: 445, z: -155, w: 26 };
const TWY = { z: -122, x0: 150, x1: 440, w: 12 };
const APRON = [175, -108, 470, -27];
const LANE = -100;                     // apron taxilane
const CONN = { rwyW: 158, rwyE: 432, apW: 185, apE: 370 };
const TERMINAL = { x: 235, z: -14 };
const STANDS = [
  { id: "S1", kind: "dc8", x: 215, z: -63 },
  { id: "S2", kind: "dc8", x: 255, z: -63 },
  { id: "B1", kind: "pc24", x: 287, z: -55 },
  { id: "B2", kind: "rafale", x: 309, z: -55 },
];
const HANGARS = [355, 400, 445];
const HANGAR_Z = -10;
const PADS = [{ x: 138, z: -45 }, { x: 138, z: -85 }, { x: 165, z: -65 }];
const TYPES = {
  // nose: metres ahead of the centre; vr: lift-off speed (low enough to be well above the trees west of the runway); push: pushback length; look: wheelbase; tug: needs a stand tug
  dc8: { name: "DC-8", nose: 17.05, vr: 29, accTO: 2.9, climb: 0.26, vapp: 33, glide: 0.165, push: 30, look: 13.6, tug: true },
  pc24: { name: "PC-24 private jet", nose: 8.4, vr: 27, accTO: 3.0, climb: 0.3, vapp: 28, glide: 0.165, push: 18, look: 6.2 },
  rafale: { name: "Rafale fighter", nose: 7.9, vr: 38, accTO: 6.5, climb: 0.55, vapp: 36, glide: 0.165, push: 18, look: 4.8 },
};

// ---------------------------------------------------------------- routes: polylines with rounded corners
class Route {
  constructor(pts, { r = 10, closed = false, alat = 1.25, dec = 1.0 } = {}) {
    const P = pts.map(([x, z]) => new THREE.Vector2(x, z));
    const N = P.length, raw = [], rad = [];
    const at = (i) => P[(i + N) % N];
    const push = (v, R) => { raw.push(v); rad.push(R); };
    if (!closed) push(P[0].clone(), Infinity);
    for (let i = closed ? 0 : 1; i < (closed ? N : N - 1); i++) {
      const a = at(i - 1), b = at(i), c = at(i + 1);
      const d1 = b.clone().sub(a), d2 = c.clone().sub(b);
      const l1 = d1.length(), l2 = d2.length();
      d1.normalize(); d2.normalize();
      const turn = Math.acos(clamp(d1.dot(d2), -1, 1));
      if (turn < 1e-3) { push(b.clone(), Infinity); continue; }
      const rr = Math.min(r, l1 * 0.5, l2 * 0.5);
      const p0 = b.clone().addScaledVector(d1, -rr), p2 = b.clone().addScaledVector(d2, rr);
      const R = rr / Math.tan(turn / 2);
      const m = Math.max(6, Math.ceil(turn * 28));
      for (let k = 0; k <= m; k++) {
        const t = k / m, u = 1 - t;
        push(new THREE.Vector2(u * u * p0.x + 2 * u * t * b.x + t * t * p2.x, u * u * p0.y + 2 * u * t * b.y + t * t * p2.y), R);
      }
    }
    if (closed) push(raw[0].clone(), rad[0]); else push(P[N - 1].clone(), Infinity);
    // densify straights (2 m) so the speed limit ahead of a corner is sampled finely
    const xs = [], zs = [], lim = [];
    for (let i = 0; i < raw.length; i++) {
      if (i > 0) {
        const a = raw[i - 1], b = raw[i], d = a.distanceTo(b), n = Math.floor(d / 2);
        for (let k = 1; k < n; k++) { xs.push(a.x + (b.x - a.x) * k / n); zs.push(a.y + (b.y - a.y) * k / n); lim.push(Infinity); }
      }
      xs.push(raw[i].x); zs.push(raw[i].y); lim.push(Number.isFinite(rad[i]) ? Math.sqrt(alat * rad[i]) : Infinity);
    }
    const S = [0];
    for (let i = 1; i < xs.length; i++) S.push(S[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
    for (let i = xs.length - 2; i >= 0; i--) lim[i] = Math.min(lim[i], Math.sqrt(lim[i + 1] ** 2 + 2 * dec * (S[i + 1] - S[i])));
    Object.assign(this, { xs, zs, S, lim, closed, length: S[S.length - 1] });
  }
  _i(s) {
    const S = this.S;
    let lo = 0, hi = S.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    return lo;
  }
  /** Point at arc length s; open routes continue straight past either end (for look-ahead). */
  at(s, o) {
    const sc = this.closed ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length);
    const i = Math.min(this._i(sc), this.S.length - 2), j = i + 1;
    const seg = Math.max(1e-6, this.S[j] - this.S[i]), t = (sc - this.S[i]) / seg;
    const dx = (this.xs[j] - this.xs[i]) / seg, dz = (this.zs[j] - this.zs[i]) / seg, over = s - sc;
    o.x = this.xs[i] + (this.xs[j] - this.xs[i]) * t + (this.closed ? 0 : dx * over);
    o.z = this.zs[i] + (this.zs[j] - this.zs[i]) * t + (this.closed ? 0 : dz * over);
    o.yaw = yawOf(dx, dz);
    return o;
  }
  limAt(s) {
    if (this.closed) return Infinity;
    const i = Math.min(this._i(clamp(s, 0, this.length)), this.S.length - 2);
    return Math.min(this.lim[i], this.lim[i + 1]);
  }
}

/** Follows a queue of legs: drive a route (speed-limited by corners, braking to the end speed) or wait. */
class Mover {
  /** look: wheelbase (m). The point that far ahead on the route steers (nose wheel on the line, the body
   *  swinging round behind it); 0 = heading straight from the route. yawRate eases what is left of a turn. */
  constructor({ look = 0, yawRate = 0 } = {}) { this.legs = []; this.leg = null; this.s = 0; this.v = 0; this.t = 0; this.x = 0; this.z = 0; this.yaw = 0; this.alt = 0; this.pitch = 0; this.accel = 0; this.look = look; this.yawRate = yawRate; this._o = {}; }
  go(leg) { this.legs.push(leg); return this; }
  get busy() { return !!this.leg || this.legs.length > 0; }
  update(dt, blocked = false) {
    if (!this.leg) { if (!this.legs.length) return; this._start(this.legs.shift()); }
    const L = this.leg;
    if (L.wait !== undefined) {
      this.t += dt;
      const k = Math.min(1, this.t / L.wait);
      if (L.yawTo !== undefined) this.yaw = L.yaw0 + angDiff(L.yaw0, L.yawTo) * smooth(0, 1, k);
      L.tick?.(k, this);
      if (this.t >= L.wait) this._end();
      return;
    }
    const len = L.route.length;
    let tgt = Math.min(L.vmax, Math.sqrt(L.vend * L.vend + 2 * L.dec * Math.max(0, len - this.s)), L.route.limAt(this.s));
    if (blocked) tgt = 0;
    else if (len - this.s > 0.05) tgt = Math.max(tgt, 0.3);
    const v0 = this.v;
    if (this.v < tgt) this.v = Math.min(tgt, this.v + L.acc * dt);
    else this.v = Math.max(tgt, this.v - (L.brake ?? L.dec * 1.6) * dt);
    if (dt > 0) this.accel += ((this.v - v0) / dt - this.accel) * Math.min(1, dt * 3);
    this.s = Math.min(len, this.s + this.v * dt);
    const yaw0 = this.yaw;
    this._pose();
    if (this.yawRate > 0) this.yaw = yaw0 + angDiff(yaw0, this.yaw) * Math.min(1, dt * this.yawRate);
    if (this.s >= len - 1e-3) this._end();
  }
  _pose() {
    const L = this.leg;
    L.route.at(this.s, this);
    if (this.look > 0) {
      // nose wheel on the line: forward it leads, in a pushback it trails (the route is driven tail first)
      const o = L.route.at(this.s + (L.reverse ? -this.look : this.look), this._o);
      this.yaw = yawOf(o.x - this.x, o.z - this.z);
    } else if (L.reverse) this.yaw += Math.PI;
    this.alt = L.alt ? L.alt(this.s, this) : 0;
    this.pitch = L.pitch ? L.pitch(this.s, this) : 0;
    L.tick?.(this.s / L.route.length, this);
  }
  _start(L) {
    this.leg = L; this.s = 0; this.t = 0;
    L.acc ??= 1; L.dec ??= 1; L.vend ??= 0; L.vmax ??= 8;
    if (L.wait !== undefined) L.yaw0 = this.yaw;
    if (L.v0 !== undefined) this.v = L.v0;
    L.onStart?.(this);
    if (L.route) this._pose();
  }
  _end() { const L = this.leg; this.leg = null; L.onEnd?.(this); }
}

// ---------------------------------------------------------------- instancing helpers
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YZX"), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function compose(m, x, y, z, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(roll, yaw, pitch, "YZX");
  return m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz));
}
/** Pool of moving copies of one model (one InstancedMesh per sub-mesh). */
class Pool {
  constructor(root, count, parent, { tint } = {}) {
    this.a = new InstancedAsset(root, count);
    parent.add(this.a.group);
    for (const im of this.a.meshes) im.userData.moving = true;
    this.tint = tint ? this.a.meshes.filter((im) => im.material.name === tint) : [];
    for (const im of this.tint) { for (let i = 0; i < count; i++) im.setColorAt(i, new THREE.Color(1, 1, 1)); im.instanceColor.needsUpdate = true; }
  }
  alloc(color) {
    const i = this.a.alloc();
    if (i !== undefined && color) for (const im of this.tint) { im.setColorAt(i, color); im.instanceColor.needsUpdate = true; }
    return i;
  }
  release(i) { this.a.release(i); }
  set(i, x, y, z, yaw, pitch, roll) { if (i !== undefined) this.a.set(i, compose(_m, x, y, z, yaw, pitch, roll)); }
  setM(i, m) { if (i !== undefined) this.a.set(i, m); }
  hide(i) { if (i !== undefined) this.a.set(i, HIDDEN); }
  commit() { this.a.commit(); }
}
/** Static instances of a model from [{x, y, z, r, sx?, sy?, sz?}], optional material swaps by name. */
function staticModel(root, list, parent, { swap = {}, shadows = true } = {}) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const mat = swap[o.material.name] || o.material;
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((it, i) => im.setMatrixAt(i, compose(_m, it.x, it.y ?? Y, it.z, it.r || 0, 0, 0, it.sx ?? 1, it.sy ?? 1, it.sz ?? 1)));
    im.castShadow = shadows && !mat.transparent;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
  });
}

// ---------------------------------------------------------------- canvas textures
function canvasTex(w, h, draw, { repeat = false } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const numberTex = (text) => canvasTex(256, 384, (g, w, h) => {
  g.fillStyle = "#f2f3f4";
  g.font = "bold 300px Arial, Helvetica, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.save(); g.translate(w / 2, h / 2); g.scale(0.62, 1.15); g.fillText(text, 0, 10); g.restore();
});
const helipadTex = () => canvasTex(512, 512, (g, w) => {
  g.strokeStyle = "#f4c21a"; g.lineWidth = 22;
  g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 30, 0, TAU); g.stroke();
  g.strokeStyle = "#f2f3f4"; g.lineWidth = 8;
  g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 6, 0, TAU); g.stroke();
  g.fillStyle = "#f2f3f4";
  const s = w / 512;
  g.fillRect(170 * s, 130 * s, 48 * s, 252 * s); g.fillRect(294 * s, 130 * s, 48 * s, 252 * s); g.fillRect(170 * s, 232 * s, 172 * s, 48 * s);
});
const fenceTex = () => canvasTex(64, 64, (g, w) => {
  g.strokeStyle = "rgba(190,196,200,1)"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, w); g.moveTo(w, 0); g.lineTo(0, w);
  g.moveTo(-w / 2, w / 2); g.lineTo(w / 2, -w / 2); g.moveTo(w / 2, w * 1.5); g.lineTo(w * 1.5, w / 2);
  g.moveTo(w / 2, -w / 2); g.lineTo(w * 1.5, w / 2); g.moveTo(-w / 2, w / 2); g.lineTo(w / 2, w * 1.5);
  g.stroke();
}, { repeat: true });

// ---------------------------------------------------------------- build
export function createAirport({ assets, mats, tex, outside, height, sim, sun, scene, camera, controls, snow }) {
  const root = new THREE.Group();
  root.name = "airport";
  const r = rng(909);
  const M = assets.models;

  // ======== ground: runway, taxiways, apron, forecourt, roads, helipads
  const asphalt = mats.asphalt;
  const runwayMat = asphalt.clone();
  runwayMat.color = asphalt.color.clone().multiplyScalar(0.78);
  const concrete = new THREE.MeshStandardMaterial({ color: 0x4c4e51, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  applySurface(concrete, "paving", mats.detailTex);
  const worn = concrete.onBeforeCompile;
  concrete.onBeforeCompile = (sh) => {               // cast in bays of six metres: sealed joints, and no two bays quite the same grey
    worn(sh);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vBay;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBay = position.xz / 6.0;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vBay;").replace("#include <color_fragment>", `#include <color_fragment>
  { vec2 b = floor(vBay), f = abs(fract(vBay) - 0.5), w = fwidth(vBay); float tone = fract(sin(dot(b, vec2(12.99, 78.23))) * 43758.5);
    vec2 j = smoothstep(vec2(0.5 - 0.004) - w, vec2(0.5), f) * min(vec2(1.0), 0.008 / w);
    diffuseColor.rgb *= (0.94 + 0.10 * tone) * (1.0 - 0.55 * max(j.x, j.y)); }`);
  };
  concrete.customProgramCacheKey = () => "apron";
  wetGround(runwayMat); wetGround(concrete);
  const paved = [];
  const slab = (x0, z0, x1, z1, mat, y = Y, tile = 7) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    root.add(m);
    paved.push([x0, z0, x1, z1]);
    return m;
  };
  slab(RWY.x0, RWY.z - RWY.w / 2, RWY.x1, RWY.z + RWY.w / 2, runwayMat);
  slab(TWY.x0, TWY.z - TWY.w / 2, TWY.x1, TWY.z + TWY.w / 2, asphalt);
  for (const x of [CONN.rwyW, CONN.rwyE]) slab(x - 8, RWY.z + RWY.w / 2 - 0.5, x + 8, TWY.z - TWY.w / 2 + 0.5, asphalt);
  for (const x of [CONN.apW, CONN.apE]) slab(x - 8, TWY.z + TWY.w / 2 - 0.5, x + 8, APRON[1] + 0.5, asphalt);
  slab(...APRON, concrete, Y + 0.004);
  slab(195, -3, 275, 23, asphalt);                                // landside forecourt
  slab(219, 22.5, 231, 38, asphalt);                              // access road to the main road
  for (const p of PADS) slab(p.x - 10, p.z - 10, p.x + 10, p.z + 10, concrete, Y + 0.004);
  slab(150, -58, 175, -52, concrete, Y + 0.004);                  // helipad link to the apron
  const open = paved.length;
  for (const x of HANGARS) paved.push([x - 21, HANGAR_Z - 18, x + 21, HANGAR_Z + 18]);   // building footprints: no grass inside
  paved.push([200, -27, 270, -1], [316, -14, 328, -2], [282, -8, 290, 0]);
  const roofs = paved.slice(open);
  const isPavedA = (x, z) => paved.some(([x0, z0, x1, z1]) => x >= x0 - 1 && x <= x1 + 1 && z >= z0 - 1 && z <= z1 + 1);

  // ======== paint
  const white = [], yellow = [];
  const W = (x0, z0, x1, z1) => white.push([x0, z0, x1, z1]);
  const Yl = (x0, z0, x1, z1) => yellow.push([x0, z0, x1, z1]);
  const zc = RWY.z, hw = RWY.w / 2;
  W(RWY.x0 + 1, zc - hw + 0.6, RWY.x1 - 1, zc - hw + 1.1); W(RWY.x0 + 1, zc + hw - 1.1, RWY.x1 - 1, zc + hw - 0.6);   // edge lines
  for (let x = 152; x < 414; x += 14) W(x, zc - 0.25, x + 8, zc + 0.25);                                            // centreline
  for (const [xa, xb] of [[RWY.x1 - 13, RWY.x1 - 3], [RWY.x0 + 3, RWY.x0 + 13]])                                    // threshold piano keys
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const z = zc + s * (2.4 + i * 2.6); W(xa, z - 0.6, xb, z + 0.6); }
  for (const x of [404, 158]) for (const s of [1, -1]) W(x - 8, zc + s * 5 - 1.2, x + 8, zc + s * 5 + 1.2);          // aiming points
  for (const x of [382, 362, 180]) for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const z = zc + s * (3.4 + i * 1.5); W(x - 3, z - 0.45, x + 3, z + 0.45); }
  Yl(TWY.x0, TWY.z - 0.15, TWY.x1 - 8, TWY.z + 0.15);                                                                 // taxiway centreline
  for (const x of [CONN.rwyW, CONN.rwyE]) {
    Yl(x - 0.15, zc + 2, x + 0.15, TWY.z);
    for (const [z, solid] of [[-136.5, 1], [-136, 1], [-135.2, 0], [-134.7, 0]])                                     // hold-short bars
      if (solid) Yl(x - 7, z - 0.12, x + 7, z + 0.12); else for (let k = -7; k < 7; k += 1.6) Yl(x + k, z - 0.12, x + k + 0.9, z + 0.12);
  }
  for (const x of [CONN.apW, CONN.apE]) Yl(x - 0.15, TWY.z, x + 0.15, LANE);
  Yl(CONN.apW, LANE - 0.15, CONN.apE, LANE + 0.15);                                                                    // apron taxilane
  for (const st of STANDS) {
    const nose = st.z + TYPES[st.kind].nose;
    Yl(st.x - 0.15, LANE, st.x + 0.15, nose - 1.5);                                                                    // lead-in line
    Yl(st.x - 2.5, nose - 0.2, st.x + 2.5, nose + 0.2);                                                                // stop bar
  }
  W(192, -30.4, 328, -30.2); W(192, -40.4, 328, -40.2);                                                                // apron service road
  for (let x = 194; x < 326; x += 6) W(x, -35.45, x + 3, -35.3);
  for (const x of HANGARS) Yl(x - 0.15, -64, x + 0.15, -27);                                                          // hangar lead-in
  W(222.5, 23, 222.7, 37); W(227.3, 23, 227.5, 37); for (let z = 24; z < 36; z += 4) W(224.9, z, 225.1, z + 2);     // access road
  for (let i = 0; i <= 9; i++) W(238 + i * 2.6 - 0.06, 14, 238 + i * 2.6 + 0.06, 21);                                // car park bays
  const strips = (list, mat, y) => {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach(([x0, z0, x1, z1], i) => im.setMatrixAt(i, _m.compose(_p.set((x0 + x1) / 2, y, (z0 + z1) / 2), _q.identity(), _s.set(Math.abs(x1 - x0), 1, Math.abs(z1 - z0)))));
    im.receiveShadow = true;
    root.add(im);
  };
  strips(white, mats.markWhite, Y + 0.012);
  strips(yellow, mats.markYellow, Y + 0.012);
  const decal = (map, x, z, sx, sz, rot) => {
    const g = new THREE.PlaneGeometry(sx, sz); g.rotateX(-Math.PI / 2); g.rotateY(rot); g.translate(x, Y + 0.014, z);
    const m = new THREE.Mesh(g, wetGround(new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })));
    m.receiveShadow = true;
    m.renderOrder = 1;
    root.add(m);
  };
  decal(numberTex("27"), RWY.x1 - 24, zc, 7, 10.5, Math.PI / 2);
  decal(numberTex("09"), RWY.x0 + 24, zc, 7, 10.5, -Math.PI / 2);
  const hTex = helipadTex();
  for (const p of PADS) decal(hTex, p.x, p.z, 17, 17, Math.PI / 2);

  // ======== buildings
  const place = (name, x, z, yaw = 0, y = Y) => assets.place(name, root, x, y, z, yaw);
  place("terminal", TERMINAL.x, TERMINAL.z);
  place("control_tower", 322, -8);
  place("radar_mast", 286, -4);
  const radar = place("radar_antenna", 286, -4, 0, Y + 15.3);
  for (const x of HANGARS) place("hangar", x, HANGAR_Z);
  place("guard_cabin", 240, 29);
  place("guard_cabin", 211, 18, Math.PI);
  const sock = place("windsock", 130, -112);
  for (const name of ["terminal", "control_tower", "hangar", "jet_bridge", "bridge_link", "guard_cabin"]) snowOn(assets.models[name], snow);
  // jet bridges: swing onto the front door of a parked DC-8, park clear of the stand otherwise
  const bridges = STANDS.filter((s) => TYPES[s.kind].tug).map((st) => {
    const g = new THREE.Group();
    const rx = st.x + 8.5, rz = -27.5, door = [st.x + 2.6, st.z + 13];
    const dx = door[0] - rx, dz = door[1] - rz, len = Math.hypot(dx, dz);
    g.position.set(rx, Y, rz);
    const b = assets.get("jet_bridge");
    b.scale.set(len / 20.1, 1, 1);
    g.add(b);
    root.add(g);
    place("bridge_link", rx, -25.9, 0, Y + 4.15);
    const docked = yawOf(dx, dz);
    g.rotation.y = docked - 0.42;
    return { st, g, docked, k: 0 };
  });
  // people on the kerb of the terminal, and ground crew on the apron side
  const K = Y + 0.13, people = createPeople([
    { path: [[208, -1.6], [221, -1.2], [233, -1.5]], y: K, coat: 0x3f5a78, bag: true }, { path: [[262, -0.8], [250, -1.2], [239, -0.9]], y: K, coat: 0x8a4a3c, bag: true, long: true },
    { path: [[214, -0.7], [230, -0.6], [247, -0.7]], y: K, coat: 0x6c7a64 }, { path: [[258, -1.8], [244, -1.7], [226, -1.8]], y: K, coat: 0xb9a78a, long: true },
    { at: [228.6, -1.35], yaw: 1.2, y: K, coat: 0x2f3a46 }, { at: [229.5, -1.0], yaw: -1.9, y: K, coat: 0xc7b7a0, long: true, bag: true }, { at: [246.2, -1.5], yaw: 0.2, y: K, coat: 0x4f7f86, bag: true },
    { at: [252.4, -0.9], yaw: 2.4, y: K, coat: 0x5d5148 }, { at: [253.1, -1.6], yaw: -0.6, y: K, coat: 0xa5563f, long: true }, { at: [217.0, -1.5], yaw: 0.1, y: K, coat: 0x7d8790 },
    { at: [217.5, -25.5], yaw: 2.7, y: K, coat: 0xc8b13c }, { at: [218.5, -25.7], yaw: -2.2, y: K, coat: 0xc8b13c }, { path: [[244, -25.6], [256, -25.5]], y: K, coat: 0xc8b13c },
  ]);
  root.add(people.root);
  const hall = createHall({ assets, ...TERMINAL, walkers: [people] });      // behind the terminal's doors
  root.add(hall.root);
  for (const o of assets.models.terminal.children) if (/^(cab_glass|lamp_lobby)$/.test(o.material.name)) o.material.side = THREE.FrontSide;      // clear from inside
  // boom gates at the entrance (in = east lane heading into the airport, out = west lane)
  const booms = [[231.6, 25.6, Math.PI], [218.4, 22.4, 0]].map(([x, z, yaw]) => {
    place("boom_base", x, z, yaw);
    const g = new THREE.Group();
    g.position.set(x, Y + 0.9, z);
    g.rotation.y = yaw;
    const arm = assets.get("boom_arm");
    g.add(arm);
    root.add(g);
    return { g, arm, lift: 0 };
  });

  // ======== runway, taxiway and approach lights
  const lensBase = [];
  const lensMat = (hex) => {
    const m = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.6, roughness: 0.3 });
    lensBase.push([m, 0.6]);
    return m;
  };
  const lens = { white: lensMat(0xfff4dc), green: lensMat(0x3dff7a), red: lensMat(0xff3b2e), blue: lensMat(0x3d74ff), amber: lensMat(0xffb43a) };
  const lights = { white: [], green: [], red: [], blue: [], amber: [] };
  const nearConn = (x) => [CONN.rwyW, CONN.rwyE].some((c) => Math.abs(x - c) < 9);
  for (let x = RWY.x0 + 3; x <= RWY.x1 - 3; x += 15) if (!nearConn(x)) for (const s of [-1, 1]) lights[x > RWY.x1 - 60 ? "white" : x < RWY.x0 + 60 ? "amber" : "white"].push({ x, z: zc + s * (hw + 0.8) });
  for (let z = zc - hw + 1; z <= zc + hw - 1; z += 2.4) { lights.green.push({ x: RWY.x1 + 1, z }); lights.red.push({ x: RWY.x0 - 1, z }); }
  for (let x = 455; x <= 650; x += 22) for (let k = -2; k <= 2; k++) lights.white.push({ x, z: zc + k * 1.6, y: Y + Math.max(0, (x - 474) * 0.012) });
  const inConn = (x, z) => [CONN.rwyW, CONN.rwyE, CONN.apW, CONN.apE].some((c) => Math.abs(x - c) < 9) || (z > -112 && x > 175);
  for (let x = TWY.x0 + 4; x < TWY.x1; x += 15) for (const s of [-1, 1]) if (!inConn(x, TWY.z + s * 7)) lights.blue.push({ x, z: TWY.z + s * 6.8 });
  for (const c of [CONN.rwyW, CONN.rwyE]) for (let z = -138; z > -142; z -= 4) for (const s of [-1, 1]) lights.blue.push({ x: c + s * 8.6, z: -134 });
  for (const [k, list] of Object.entries(lights)) if (list.length) staticModel(M.runway_light, list.map((l) => ({ ...l, sx: 1.6, sy: 1.6, sz: 1.6 })), root, { swap: { runway_lens: lens[k] }, shadows: false });
  staticModel(M.taxi_sign, [
    { x: CONN.rwyW + 10, z: -133, r: 0 }, { x: CONN.rwyE - 10, z: -133, r: Math.PI }, { x: CONN.apW + 10, z: -112, r: 0 },
    { x: CONN.apE - 10, z: -112, r: Math.PI }, { x: 300, z: -129.5, r: 0 },
  ], root, { shadows: false });
  staticModel(M.flood_mast, [
    { x: 180, z: -60, r: 0 }, { x: 340, z: -62, r: Math.PI }, { x: 468, z: -40, r: Math.PI }, { x: 200, z: -112, r: Math.PI / 2 }, { x: 340, z: -112, r: Math.PI / 2 },
  ], root);

  // ======== perimeter security fence (posts, chain-link mesh, barbed wire); open at the entrance gate
  const [fx0, fz0, fx1, fz1] = AIRPORT.fence, [g0, g1] = AIRPORT.gate;
  const runs = [[fx0, fz1, g0, fz1], [g1, fz1, fx1, fz1], [fx1, fz1, fx1, fz0], [fx1, fz0, fx0, fz0], [fx0, fz0, fx0, fz1]];
  const posts = [], fenceMesh = new THREE.MeshStandardMaterial({ map: fenceTex(), color: 0xc8ced2, metalness: 0.3, roughness: 0.6, alphaTest: 0.35, side: THREE.DoubleSide, transparent: false });
  fenceMesh.map.colorSpace = THREE.NoColorSpace;
  const wires = [];
  for (const [ax, az, bx, bz] of runs) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3));
    const yaw = yawOf(bx - ax, bz - az);
    for (let i = 0; i <= n; i++) posts.push({ x: ax + (bx - ax) * i / n, z: az + (bz - az) * i / n, r: yaw + Math.PI / 2 });
    const g = new THREE.PlaneGeometry(len, 2.35);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 0.9, uv.getY(i) * 2.35 / 0.9);
    const m = new THREE.Mesh(g, fenceMesh);
    m.position.set((ax + bx) / 2, Y + 1.2, (az + bz) / 2);
    m.rotation.y = yaw;
    m.receiveShadow = true;
    root.add(m);
    for (const [h, o] of [[2.55, 0.12], [2.66, 0.2], [2.77, 0.28]]) {
      const nx = Math.sin(yaw), nz = Math.cos(yaw);        // outward-ish offset for the cranked arms
      wires.push([(ax + bx) / 2 + nx * o, Y + h, (az + bz) / 2 + nz * o, len, 0.025, 0.025, yaw]);
    }
  }
  staticModel(M.fence_post, posts, root, { shadows: false });
  {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8b9196, metalness: 0.4, roughness: 0.6 }), wires.length);
    wires.forEach(([x, y, z, sx, sy, sz, yaw], i) => im.setMatrixAt(i, compose(_m, x, y, z, yaw, 0, 0, sx, sy, sz)));
    root.add(im);
  }

  // ======== street lamps along the access road, forecourt and the road past the airport
  const lampList = [];
  for (const z of [30, 6]) lampList.push({ x: 216.8, z, r: 0 }, { x: 233.2, z, r: Math.PI });
  for (const x of [200, 236, 272]) lampList.push({ x, z: 22.4, r: Math.PI / 2 });
  for (let x = 256; x <= SEASIDE.x - 14; x += 34) lampList.push({ x, z: 50.2, r: Math.PI / 2 });
  staticModel(M.street_lamp, lampList, root);

  // ======== parked aircraft, vehicles and props
  const pools = {}, wheels = {};
  const tyreSmoke = createTyreSmoke({ root, scene, y: Y });
  // the DC-8, the private jet and the fighter (its model comes without wheels: give it some)
  const fighterGear = () => {
    const g = new THREE.Group(), leg = new THREE.MeshStandardMaterial({ color: 0xb9bdc0, roughness: 0.45, metalness: 0.5 }), tyre = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 });
    const strut = (x, z, h, w) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w * 0.8, h, 10), leg); m.position.set(x, 0.3 + h / 2, z); g.add(m); };
    const wheel = (x, z, rad, w) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, w, 20).rotateX(Math.PI / 2), tyre), hub = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.5, rad * 0.5, w * 1.08, 14).rotateX(Math.PI / 2), leg); for (const o of [m, hub]) { o.position.set(x, rad, z); g.add(o); } };
    strut(3.4, 0, 1.6, 0.07); wheel(3.4, -0.17, 0.28, 0.16); wheel(3.4, 0.17, 0.28, 0.16);
    for (const s of [-1, 1]) { strut(-1.4, s * 1.2, 1.4, 0.1); wheel(-1.4, s * 1.42, 0.4, 0.26); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  };
  for (const [kind, model, n] of [["dc8", "jet_dc8", 6], ["pc24", "jet_pc24", 5], ["rafale", "jet_rafale", 2]]) {
    const P = assets.parts(model), gear = P.gear ?? fighterGear();
    wheels[kind] = wheelSpots(gear);
    pools[kind] = [new Pool(P.body, n, root), new Pool(gear, n, root)];
  }
  // helicopters: MD 500 and the blue and white civilian one, each as body + main rotor + tail rotor
  const heliKinds = Object.fromEntries([["md500", "heli_md500", 2], ["civil", "heli_civil", 2]].map(([k, model, n]) => {
    const P = assets.parts(model);
    return [k, { axes: P.axes, body: new Pool(P.body, n, root), rotor: new Pool(P.rotor, n, root), tail: new Pool(P.tail, n, root) }];
  }));
  const tugPool = new Pool(M.tug, 7, root);
  const cartPool = new Pool(M.baggage_cart, 8, root);
  const carModels = ["car_sedan", "car_hatch", "car_suv", "car_pickup"];
  const carPools = Object.fromEntries(carModels.map((n) => [n, new Pool(M[n], 12, root, { tint: "car_paint" })]));
  const allPools = [...Object.values(pools).flat(), ...Object.values(heliKinds).flatMap((k) => [k.body, k.rotor, k.tail]), tugPool, cartPool, ...Object.values(carPools)];

  const setStatic = (pool, x, z, yaw, y = Y) => { const i = pool.alloc(); pool.set(i, x, y, z, yaw, 0, 0); return i; };
  const parkPlane = (kind, x, z, yaw, y = Y) => { const [b, g] = pools[kind]; setStatic(b, x, z, yaw, y); setStatic(g, x, z, yaw, y); };
  parkPlane("dc8", 400, HANGAR_Z, Math.PI / 2, Y + 0.05);                  // in maintenance, hangar 2
  parkPlane("dc8", 430, -80, Math.PI);                                     // remote stand
  parkPlane("pc24", 452, -9, Math.PI / 2, Y + 0.05);                           // hangar 3
  {                                                                              // an MD 500 in hangar 3
    const K = heliKinds.md500, m = compose(new THREE.Matrix4(), 434, Y + 0.05, -13, Math.PI / 2 + 0.3), at = (v, yaw = 0) => m.clone().multiply(compose(_m, ...v, yaw));
    K.body.setM(K.body.alloc(), m); K.rotor.setM(K.rotor.alloc(), at(K.axes.mast, 0.4)); K.tail.setM(K.tail.alloc(), at(K.axes.tail));
  }
  setStatic(tugPool, 405, -30, 0.2);
  setStatic(cartPool, 428, -32, 0);
  setStatic(cartPool, 431.4, -32, 0);
  place("fuel_truck", 462, -48, Math.PI / 2 + 0.25);
  place("fuel_truck", 186, -46, -Math.PI / 2);
  place("apron_bus", 452, -62, Math.PI / 2);
  // landside car park
  const pal = [0xf2f2f0, 0xb9bcc0, 0x6d7177, 0x18191b, 0x1d2e52, 0x7a1616, 0x31435a, 0x8a8f96, 0xb7a88a];
  const pickColor = () => new THREE.Color(pal[(r() * pal.length) | 0]);
  for (let i = 0; i < 9; i++) if (r() < 0.75) { const p = carPools[carModels[(r() * 4) | 0]]; const k = p.alloc(pickColor()); p.set(k, 239.3 + i * 2.6, Y, 17.6, (r() < 0.8 ? -Math.PI / 2 : Math.PI / 2) + (r() - 0.5) * 0.05, 0, 0); }

  // ======== trees and landscaping (a second forest stand around the airport; the plant's stand is left as it is)
  const ornamental = [];
  for (let x = 110; x <= 470; x += 11) if (x < g0 - 8 || x > g1 + 8) ornamental.push({ x: x + r() * 3, z: 30.5 + r(), kind: r() < 0.7 ? "broadleaf" : "spruce", h: 6 + r() * 3 });
  for (let x = 112; x <= 466; x += 6) if ((x < g0 - 6 || x > g1 + 6) && r() < 0.7) ornamental.push({ x, z: 27, kind: "bush", h: 0.9 + r() * 0.5 });
  for (const [x, z] of [[188, -4], [188, 8], [188, 20], [282, 2], [282, 14], [296, 16], [310, 16], [326, 14]]) ornamental.push({ x, z, kind: "broadleaf", h: 6.5 + r() * 2 });
  for (const [x, z] of [[116, -20], [118, -105], [160, -18], [470, -150], [470, -120], [110, -150]]) ornamental.push({ x, z, kind: "spruce", h: 9 + r() * 4 });
  const [ax0, az0, ax1, az1] = AIRPORT.bounds;
  const inAirport = (x, z) => x > ax0 + 2 && x < ax1 - 2 && z > az0 + 2 && z < az1 - 2;
  const veg = createVegetation({
    tex: tex.surf, y0: Y, height, ornamental, center: [290, -80], radius: 250,
    outside: (x, z) => (Math.hypot(x, z - 10) < 216 ? -50 : outside(x, z)),     // the plant's forest already covers this disc
    isGrass: (x, z) => inAirport(x, z) && !isPavedA(x, z) && Math.abs(z - RWY.z) > 16,
  });
  root.add(veg.group);

  // ======== emissive materials that brighten at night
  const glow = [...lensBase];
  const seen = new Set();
  for (const name of ["terminal", "control_tower", "hangar", "flood_mast", "guard_cabin", "taxi_sign", "tug", "radar_mast"]) {
    M[name].traverse((o) => {
      const m = o.material;
      if (!o.isMesh || seen.has(m) || !m.emissive || m.emissive.getHex() === 0) return;
      seen.add(m);
      glow.push([m, m.emissiveIntensity, m.name]);
    });
  }
  let streetLed = null;
  M.street_lamp.traverse((o) => { if (o.isMesh && o.material.name === "lamp_led") streetLed = o.material; });

  // ==================================================================== traffic
  const stands = STANDS.map((s) => ({ ...s, plane: null, since: 0 }));
  const planes = [];
  const makePlane = (kind) => {
    const [b, g] = pools[kind];
    const p = { kind, T: TYPES[kind], body: b.alloc(), gear: g.alloc(), m: new Mover({ look: TYPES[kind].look, yawRate: 3 }), gearDown: true, stand: null, alive: true };
    planes.push(p);
    return p;
  };
  const freePlane = (p) => {
    const [b, g] = pools[p.kind];
    b.release(p.body); g.release(p.gear);
    p.alive = false;
    planes.splice(planes.indexOf(p), 1);
  };
  const parkAt = (p, st) => {
    st.plane = p; st.since = 0; p.stand = st;
    Object.assign(p.m, { x: st.x, z: st.z, yaw: -Math.PI / 2, alt: 0, pitch: 0, v: 0 });
  };
  // stand tugs (DC-8 stands): wait in front of the stand, push the aircraft back, drive home
  const tugs = stands.filter((s) => TYPES[s.kind].tug).map((st) => {
    const t = { st, idx: tugPool.alloc(), m: new Mover({ look: 1.4, yawRate: 5 }), attached: null };
    Object.assign(t.m, { x: st.x, z: st.z + TYPES.dc8.nose + 2.0, yaw: Math.PI / 2 });
    return t;
  });
  const tugOf = (st) => tugs.find((t) => t.st === st);

  // ---- the movement script for each operation
  let op = null, opGap = 4, opCount = 0, lander = null;        // lander: the fighter of the opening, until it is on its stand
  // the round: each aircraft leaves, flies, lands and parks on its own stand again, one movement at a time
  const ROUND = ["-S2", "-B1", "+S2", "-B2", "+B1", "-S1", "+B2", "+S1"];      // - departs, + comes back
  const say = (s) => { status.text = s; };
  const status = { text: "Airport open" };

  /** rolling: it has been pushed back already and is on its way. */
  function depart(st, { rolling = false } = {}) {
    const p = st.plane, T = p.T, sx = st.x, push = T.push;
    op = { kind: "departure", plane: p };
    st.plane = null; p.stand = null;
    const tug = tugOf(st);
    const m = p.m;
    const name = T.name;
    if (!rolling) {
    say(`${name} pushing back from stand ${st.id}`);
    m.go({ wait: 3.5, onStart: () => { if (tug) tug.attached = p; } });
    m.go({ route: new Route([[sx, st.z], [sx, LANE], [sx - push, LANE]], { r: 14, dec: 0.4 }), reverse: true, vmax: 1.7, acc: 0.3, dec: 0.4 });
    m.go({ wait: tug ? 7 : 2, onStart: () => {
      if (!tug) return;
      tug.attached = null;
      const tx = tug.m.x, tz = tug.m.z;
      tug.m.go({ route: new Route([[tx, tz], [tx + 6, tz]]), reverse: true, vmax: 1.5, acc: 0.8, dec: 0.8 })
        .go({ wait: 1.5, yawTo: yawOf(0.2, 1) })
        .go({ route: new Route([[tx + 6, tz], [sx + 6, -72], [sx, -52], [sx, st.z + T.nose + 2.0]], { r: 6 }), vmax: 4, acc: 1, dec: 1 })
        .go({ wait: 2.5, yawTo: Math.PI / 2 });
    } });
    }
    m.go({ route: new Route([[sx - push, LANE], [CONN.apE, LANE], [CONN.apE, TWY.z], [CONN.rwyE, TWY.z], [CONN.rwyE, RWY.z], [408, RWY.z]], { r: 18, alat: 1.1 }),
      vmax: 8.5, acc: 0.6, dec: 0.7, onStart: () => say(`${name} taxiing to runway 27`) });
    m.go({ wait: 4, onStart: () => say(`${name} lined up on runway 27, cleared for take-off`) });
    const sL = (T.vr * T.vr) / (2 * T.accTO);
    m.go({
      route: new Route([[408, RWY.z], [-470, RWY.z]]), vmax: 80, acc: T.accTO, dec: 1, vend: 80,
      onStart: () => say(`${name} taking off`),
      alt: (s) => { const d = s - sL; return d <= 0 ? 0 : d < 40 ? (T.climb * d * d) / 80 : T.climb * (d - 20); },
      pitch: (s) => smooth(sL - 40, sL, s) * 0.16 - smooth(sL + 250, sL + 450, s) * 0.04,
      tick: (k, mm) => {
        if (mm.alt > 9) p.gearDown = false;
        if (op?.plane === p && mm.alt > 40) { op = null; opGap = 6 + r() * 6; say(`${name} climbing out to the west`); }
      },
      onEnd: () => { if (op?.plane === p) op = null; freePlane(p); },
    });
  }

  function arrive(st, kind, { beside = false } = {}) {
    const p = makePlane(kind), T = p.T, m = p.m;
    if (beside) lander = p; else op = { kind: "arrival", plane: p };
    st.plane = p; p.stand = st; st.since = -999;
    const name = T.name;
    const xTD = 374, x0 = 880;                       // steep enough to stay clear of the trees by the coast
    say(`${name} on final approach, runway 27`);
    m.go({
      route: new Route([[x0, RWY.z], [xTD, RWY.z]]), v0: T.vapp, vmax: T.vapp, vend: T.vapp, acc: 1, dec: 1,
      alt: (s) => { const rem = x0 - xTD - s; return rem > 40 ? T.glide * rem : T.glide * 40 * (rem / 40) ** 1.6; },
      pitch: (s) => { const rem = x0 - xTD - s; return 0.035 + 0.06 * (1 - smooth(0, 40, rem)); },
    });
    m.go({
      route: new Route([[xTD, RWY.z], [CONN.rwyW, RWY.z], [CONN.rwyW, TWY.z], [CONN.apW, TWY.z], [CONN.apW, LANE], [st.x, LANE], [st.x, st.z]], { r: 18, alat: 1.1, dec: 0.8 }),
      vmax: 8.5, acc: 0.6, dec: 0.6, brake: 2.6, onStart: () => say(`${name} landed, vacating the runway`),
      pitch: (s) => 0.095 * (1 - smooth(0, 45, s)),
      tick: (k, mm) => { if (mm.v < 9 && status.text.includes("vacating") && k > 0.5) say(`${name} taxiing to stand ${st.id}`); },
      onEnd: () => { parkAt(p, st); if (lander === p) lander = null; else op = null; opGap = 6 + r() * 6; say(`${name} on stand ${st.id}`); },
    });
  }

  /** The scene is set anew: the fighter on final approach, a DC-8 rolling to the runway, the others on their stands. */
  function opening() {
    for (const p of [...planes]) if (p !== hangarJet) freePlane(p);
    op = lander = null; opGap = 4;
    for (const st of stands) { st.plane = null; st.since = 10; parkAt(makePlane(st.kind), st); }
    for (const t of tugs) { t.attached = null; t.m.legs.length = 0; t.m.leg = null; Object.assign(t.m, { x: t.st.x, z: t.st.z + TYPES.dc8.nose + 2.0, yaw: Math.PI / 2, v: 0 }); }
    const from = stands.find((s) => s.id === "S2"), to = stands.find((s) => s.id === "B2"), big = from.plane;
    const join = (m, s, v) => { m.update(0); m.s = s; m.v = v; m._pose(); };            // under way already
    depart(from, { rolling: true });
    join(big.m, 22, 5);
    freePlane(to.plane);
    arrive(to, "rafale", { beside: true });
    const jet = lander;
    join(jet.m, 120, jet.T.vapp);
    // the DC-8 stops short of the runway until the fighter has left it
    big.hold = () => lander === jet && jet.m.z < TWY.z - 12 && big.m.x > 415 && big.m.z < TWY.z + 2;
    for (const b of bridges) b.k = b.st.plane ? 1 : 0;
    opCount = 1;                                                                          // the round goes on after "-S2"
    say("Rafale fighter landing, DC-8 taxiing to runway 27");
  }

  // ---- hangar tow: a business jet is towed out of hangar 1 and back in
  const hangarJet = makePlane("pc24");
  const hTug = { idx: tugPool.alloc(), m: new Mover() };
  const HX = HANGARS[0], HIN = HANGAR_Z - 4, HOUT = -50;
  Object.assign(hangarJet.m, { x: HX, z: HIN, yaw: Math.PI / 2 });
  let hangarT = 14 + r() * 10, hangarOut = false;
  const hangarCycle = () => {
    const route = hangarOut ? new Route([[HX, HOUT], [HX, HIN]]) : new Route([[HX, HIN], [HX, HOUT]]);
    hangarJet.m.go({ route, reverse: hangarOut, vmax: 1.6, acc: 0.3, dec: 0.35, onEnd: () => { hangarOut = !hangarOut; hangarT = 35 + r() * 30; } });
  };

  // ---- helicopters: two working pads, one parked machine
  const helis = [];
  const makeHeli = (kind) => ({ K: heliKinds[kind], body: heliKinds[kind].body.alloc(), rotor: heliKinds[kind].rotor.alloc(), tail: heliKinds[kind].tail.alloc(), x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, spin: 0, ang: r() * TAU, legs: [], t: 0, pad: null });
  const parked = makeHeli("civil");
  Object.assign(parked, { x: PADS[2].x, z: PADS[2].z, yaw: 0.6 });
  helis.push(parked);
  const padHeli = [makeHeli("md500"), makeHeli("civil")];
  padHeli.forEach((h, i) => { Object.assign(h, { x: PADS[i].x, z: PADS[i].z, yaw: Math.PI * 0.75, pad: i }); helis.push(h); });
  padHeli[1].spin = 0.35;                                       // ground idle
  const padBusy = [true, true];
  let heliOp = null, heliGap = 10 + r() * 8;
  const curve = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, Y + y, z)), false, "centripetal");
  function heliDepart(h) {
    const pad = PADS[h.pad];
    padBusy[h.pad] = false;
    heliOp = h;
    say("Helicopter starting up");
    const c = curve([[pad.x, 5, pad.z], [pad.x - 28, 18, pad.z + 26], [60, 55, 40], [-160, 85, 150], [-430, 110, 280]]);
    const L = c.getLength(), hd = (() => { const t = c.getTangentAt(0); return yawOf(t.x, t.z); })();
    h.legs = [
      { T: 7, f: (k) => { h.spin = Math.max(h.spin, k); } },
      { T: 5, f: (k) => { h.y = 5 * smooth(0, 1, k); h.pitch = 0.03 * Math.sin(k * Math.PI); if (k > 0.1) say("Helicopter lifting off"); } },
      { T: 4, f: (k, h0) => { h.yaw = h0.yaw + angDiff(h0.yaw, hd) * smooth(0, 1, k); h.y = 5 + Math.sin(k * 6) * 0.15; } },
      { T: 0, fly: { c, L, vmax: 26, acc: 2.2, dir: 1 }, done: () => { h.hidden = true; heliOp = null; heliGap = 12 + r() * 10; say("Helicopter departed to the south-west"); } },
    ];
  }
  function heliArrive(h, padI) {
    const pad = PADS[padI];
    padBusy[padI] = true;
    h.pad = padI; h.hidden = false; h.spin = 1;
    heliOp = h;
    say("Helicopter inbound from the south-east");
    const c = curve([[760, 120, 320], [480, 80, 130], [270, 40, 10], [pad.x + 40, 14, pad.z + 18], [pad.x, 6, pad.z]]);
    h.legs = [
      { T: 0, fly: { c, L: c.getLength(), vmax: 26, acc: 1.6, dir: -1 } },
      { T: 4, f: (k) => { h.pitch *= 0.9; h.roll *= 0.9; h.y = 6 + Math.sin(k * 5) * 0.2 * (1 - k); say("Helicopter hovering over the pad"); } },
      { T: 6, f: (k) => { h.y = 6 * (1 - smooth(0, 1, k)); } },
      { T: 10, f: (k) => { h.spin = 1 - 0.65 * k; if (k > 0.2) say("Helicopter landed, rotors winding down"); }, done: () => { heliOp = null; heliGap = 14 + r() * 10; } },
    ];
  }
  const heliStep = (h, dt) => {
    const L = h.legs[0];
    if (!L) return;
    if (L.fly) {
      const F = L.fly;
      F.s ??= 0; F.v ??= F.dir > 0 ? 0 : F.vmax;
      const rem = F.L - F.s;
      const tgt = F.dir > 0 ? F.vmax : Math.max(1.2, Math.min(F.vmax, Math.sqrt(2 * F.acc * rem)));
      const v0 = F.v;
      F.v = F.v < tgt ? Math.min(tgt, F.v + F.acc * dt) : Math.max(tgt, F.v - F.acc * dt);
      F.s = Math.min(F.L, F.s + F.v * dt);
      const u = F.s / F.L, pt = F.c.getPointAt(u), tg = F.c.getTangentAt(u);
      const yaw = yawOf(tg.x, tg.z), dyaw = dt > 0 ? angDiff(h.yaw, yaw) / dt : 0;
      h.x = pt.x; h.y = pt.y - Y; h.z = pt.z;
      h.yaw += angDiff(h.yaw, yaw) * Math.min(1, dt * 3);
      const accel = dt > 0 ? (F.v - v0) / dt : 0;
      h.pitch += (clamp(-0.004 * F.v - accel * 0.05, -0.2, 0.15) - h.pitch) * Math.min(1, dt * 2);
      h.roll += (clamp(-dyaw * F.v * 0.02, -0.35, 0.35) - h.roll) * Math.min(1, dt * 2);
      if (F.s >= F.L - 1e-3) { h.legs.shift(); L.done?.(); }
      return;
    }
    h.t += dt;
    L.h0 ??= { yaw: h.yaw };
    L.f?.(Math.min(1, h.t / L.T), L.h0);
    if (h.t >= L.T) { h.t = 0; h.legs.shift(); L.done?.(); }
  };

  // ---- apron service road: baggage trains circle between the terminal and the stands
  const loop = new Route([[192, -31], [328, -31], [328, -39.5], [192, -39.5]], { r: 4, closed: true });
  const trains = [{ s: 0, carts: 3 }, { s: loop.length * 0.5, carts: 2 }].map((t) => ({ ...t, tug: tugPool.alloc(), cartIdx: Array.from({ length: t.carts }, () => cartPool.alloc()) }));

  // ---- landside cars: from the landing by the sea along the road, through the gate, drop-off at the terminal, back out and round the landing
  const LX = SEASIDE.x, carRoute = new Route([[LX - 9, 40], [228, 40], [228, 10], [268, 10], [268, 0.5], [200, 0.5], [200, 18], [222, 18], [222, 46], [LX - 9, 46], [LX - 3, 50], [LX + 5, 49], [LX + 7.5, 43], [LX + 5, 37], [LX - 3, 36.5], [LX - 9, 40]], { r: 6, alat: 2.2, dec: 2 });
  const dropS = (() => { let best = 0, bd = 1e9; const o = {}; for (let s = 0; s < carRoute.length; s += 0.5) { carRoute.at(s, o); const d = Math.hypot(o.x - 236, o.z - 0.5); if (d < bd) { bd = d; best = s; } } return best; })();
  const cars = [];
  let carT = 2;
  const spawnCar = () => {
    const kind = carModels[(r() * 4) | 0], pool = carPools[kind], idx = pool.alloc(pickColor());
    if (idx === undefined) return;
    const m = new Mover({ look: 2.7, yawRate: 6 });
    m.go({ route: carRoute, vmax: 13, acc: 2, dec: 2, vend: 7 });
    cars.push({ pool, idx, m, stopped: 0, dropped: false });
  };

  // ==================================================================== per-frame
  const tmp = {};
  const tick = (dt) => {
    // ---- fixed-wing scheduler
    for (const st of stands) st.since += dt;
    if (!op && !lander && (opGap -= dt) <= 0) {
      const next = ROUND[opCount % ROUND.length], st = stands.find((s) => s.id === next.slice(1));
      if (next[0] === "-") depart(st); else arrive(st, st.kind);
      opCount++;
    }
    for (const p of [...planes]) p.m.update(dt, p.hold?.() ?? false);
    for (const p of planes) tyreSmoke.watch(p, wheels[p.kind], dt);
    tyreSmoke.step(dt);
    people.update(dt, camera);
    // ---- jet bridges swing to the door of a parked DC-8
    for (const b of bridges) {
      const want = b.st.plane && !b.st.plane.m.busy ? 1 : 0;
      b.k += clamp(want - b.k, -dt * 0.32, dt * 0.12);
      b.g.rotation.y = b.docked - 0.42 * (1 - smooth(0, 1, b.k));
    }
    // ---- stand tugs
    for (const t of tugs) {
      if (t.attached) {
        const p = t.attached.m, n = t.attached.T.nose + 1.9;
        const fx = Math.cos(p.yaw), fz = -Math.sin(p.yaw);
        const gx = p.x + fx * n, gz = p.z + fz * n, gy = p.yaw + Math.PI;
        const k = Math.min(1, dt * 2.5);
        t.m.x += (gx - t.m.x) * k; t.m.z += (gz - t.m.z) * k; t.m.yaw += angDiff(t.m.yaw, gy) * k;
      } else t.m.update(dt);
    }
    // ---- hangar tow
    if (!hangarJet.m.busy && (hangarT -= dt) <= 0) hangarCycle();
    hangarJet.m.update(dt);
    // ---- helicopters
    if (!heliOp && (heliGap -= dt) <= 0) {
      const onPad = padHeli.filter((h) => !h.hidden && padBusy[h.pad]);
      const freePad = padBusy.findIndex((b) => !b);
      if (freePad >= 0 && (onPad.length < 2 && r() < 0.6 || !onPad.length)) heliArrive(padHeli.find((h) => h.hidden), freePad);
      else if (onPad.length) heliDepart(onPad[(r() * onPad.length) | 0]);
      else heliGap = 5;
    }
    for (const h of helis) { heliStep(h, dt); h.ang += dt * 42 * h.spin; }
    // ---- baggage trains
    for (const t of trains) t.s += dt * 4.2;
    // ---- cars
    if ((carT -= dt) <= 0) { carT = 9 + r() * 12; if (cars.length < 6) spawnCar(); }
    for (const c of cars) {
      const m = c.m;
      if (!c.dropped && m.s > dropS - 0.2) { c.dropped = true; c.stopped = 4; }
      let blocked = false;
      if (c.stopped > 0) { c.stopped -= dt; blocked = true; }
      else for (const o of cars) {
        if (o === c) continue;
        const dx = o.m.x - m.x, dz = o.m.z - m.z, fx = Math.cos(m.yaw), fz = -Math.sin(m.yaw);
        const ahead = dx * fx + dz * fz, side = Math.abs(-dx * fz + dz * fx);
        if (ahead > 0 && ahead < 5 + m.v * 1.1 && side < 2.2) { blocked = true; break; }
      }
      const slow = (m.x < 240 && m.x > 190 && m.z < 39) ? 6.5 : 13;
      if (m.leg) m.leg.vmax = slow;
      m.update(dt, blocked);
    }
    for (const c of cars) if (!c.m.busy) { c.dropped = false; c.m.go({ route: carRoute, vmax: 13, acc: 2, dec: 2, vend: 7, v0: 7 }); }      // round again
    // ---- gate barriers lift for cars
    for (const [bi, b] of booms.entries()) {
      const gx = bi === 0 ? 228 : 222, gz = 24;
      const near = cars.some((c) => Math.abs(c.m.x - gx) < 3 && Math.abs(c.m.z - gz) < 22);
      b.lift = clamp(b.lift + (near ? 1 : -0.7) * dt * 1.4, 0, 1);
      b.arm.rotation.z = b.lift * 1.45;
    }
  };

  const draw = (time, night) => {
    for (const p of planes) {
      const m = p.m, [b, g] = pools[p.kind];
      const inHangar = m.z > -27.5 && m.x > 330;
      const y = Y + m.alt + (inHangar ? 0.05 : 0);
      const pitch = m.pitch + (m.alt < 0.3 ? clamp(m.accel * 0.006, -0.016, 0.008) : 0);   // nose dips under braking
      b.set(p.body, m.x, y, m.z, m.yaw, pitch, 0);
      if (p.gearDown) g.set(p.gear, m.x, y, m.z, m.yaw, pitch, 0); else g.hide(p.gear);
    }
    for (const t of tugs) tugPool.set(t.idx, t.m.x, Y, t.m.z, t.m.yaw, 0, 0);
    { // hangar tug leads the business jet by the nose
      const p = hangarJet.m, n = hangarJet.T.nose + 2.1, fx = Math.cos(p.yaw), fz = -Math.sin(p.yaw);
      tugPool.set(hTug.idx, p.x + fx * n, Y + (p.z > -27.5 ? 0.05 : 0), p.z + fz * n, p.yaw, 0, 0);
    }
    for (const h of helis) {
      const { K } = h;
      if (h.hidden) { K.body.hide(h.body); K.rotor.hide(h.rotor); K.tail.hide(h.tail); continue; }
      const y = Y + h.y;
      const hm = compose(new THREE.Matrix4(), h.x, y, h.z, h.yaw, h.pitch, h.roll);
      K.body.setM(h.body, hm);
      K.rotor.setM(h.rotor, hm.clone().multiply(compose(_m, ...K.axes.mast, h.ang)));
      K.tail.setM(h.tail, hm.clone().multiply(new THREE.Matrix4().compose(_p.set(...K.axes.tail), _q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), h.ang * 2.3), _s.set(1, 1, 1))));
    }
    for (const t of trains) {
      loop.at(t.s, tmp); tugPool.set(t.tug, tmp.x, Y, tmp.z, tmp.yaw, 0, 0);
      t.cartIdx.forEach((ci, k) => { loop.at(t.s - 3.6 - k * 3.4, tmp); cartPool.set(ci, tmp.x, Y, tmp.z, tmp.yaw, 0, 0); });
    }
    for (const c of cars) c.pool.set(c.idx, c.m.x, Y, c.m.z, c.m.yaw, 0, 0);
    for (const p of allPools) p.commit();
    tyreSmoke.draw(night);
    radar.rotation.y = time * 1.3;
    sock.rotation.y = 0.35 + Math.sin(time * 0.4) * 0.12;
    // anti-collision beacons flash (double flash every 1.3 s); everything else glows brighter at night
    const ph = (time % 1.3) / 1.3, flash = ph < 0.06 || (ph > 0.14 && ph < 0.2) ? 4 : 0.15;
    for (const [m, base, name] of glow) m.emissiveIntensity = base * (name === "beacon_red" ? flash * (1 + night * 2) : 1 + night * 5);
  };

  // ==================================================================== sun shadow + haze follow the view
  const shadowBase = { left: -66, right: 60, top: 40, bottom: -42, near: 5, far: 200 };
  const sunRel = new THREE.Vector3();
  let lastTarget = sun.target.position.clone(), lastK = 1;
  const fogBase = { near: scene.fog.near, far: scene.fog.far }, fogSet = { near: scene.fog.near, far: scene.fog.far };
  const follow = () => {
    const tg = controls.target;
    const dist = camera.position.distanceTo(tg);
    const w = smooth(55, 110, Math.hypot(tg.x, tg.z));
    const kz = 1 + w * (clamp(dist / 95, 1, 3) - 1);
    const k = Math.round(kz * 8) / 8;
    const ox = Math.round(tg.x * w), oz = Math.round(tg.z * w);
    // shadow frustum: centred on what you look at once you leave the plant, wider when zoomed out
    sunRel.copy(sun.position).sub(lastTarget);
    const len = sunRel.length() || 90;
    sun.target.position.set(ox, 0, -1 + oz);
    sun.position.copy(sun.target.position).addScaledVector(sunRel.divideScalar(len), 90 * k);
    lastTarget.copy(sun.target.position);
    if (k !== lastK) {
      const c = sun.shadow.camera;
      c.left = shadowBase.left * k; c.right = shadowBase.right * k; c.top = shadowBase.top * k; c.bottom = shadowBase.bottom * k;
      c.far = shadowBase.far * k + 40 * (k - 1);
      c.updateProjectionMatrix();
      lastK = k;
    }
    // haze: seasons.js sets the fog for a view of the plant; push it back when the camera pulls far out
    const f = scene.fog;
    if (f.near !== fogSet.near || f.far !== fogSet.far) { fogBase.near = f.near; fogBase.far = f.far; }
    // clear air: each season keeps its own haze (winter and rain closer in) but you see far across the land
    const fk = CLEAR_AIR * clamp(dist / 110, 1, 8);
    f.near = fogSet.near = fogBase.near * fk;
    f.far = fogSet.far = Math.min(fogBase.far * fk, 3300);
  };

  // start: every aircraft on its stand; the DC-8 leaves first
  for (const id of ["S1", "S2", "B1", "B2"]) { const st = stands.find((s) => s.id === id); parkAt(makePlane(st.kind), st); st.since = 10 + r() * 15; }
  let clock = 0;
  return {
    paving: paved.slice(0, open), roofs,
    root,
    status,
    opening,
    hall,
    /** dt: real seconds. The airport runs on the plant's playback speed and pauses with it. */
    update(dt) {
      let left = sim.paused ? 0 : Math.min(dt * sim.speed, 0.5);
      while (left > 1e-6) { const h = Math.min(left, 0.05); tick(h); clock += h; left -= h; }
      const night = streetLed ? clamp((streetLed.emissiveIntensity - 0.6) / 5, 0, 1) : 0;
      draw(clock, night);
      hall.update(dt, camera);
      follow();
    },
    tyreSmoke, wheels,
    get planes() { return planes; },
    get helis() { return helis; },
    get cars() { return cars; },
  };
}
