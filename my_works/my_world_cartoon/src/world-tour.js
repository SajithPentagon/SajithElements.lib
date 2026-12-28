// Virtual Tour: one unbroken flight over the whole island, section after section.
//  - CHAPTERS holds the shots: where the camera is, what it looks at, and the seconds it takes from the shot before. Few seconds
//    over a long way is a dash to the next section, many over a short one is a slow look round.
//  - bake() draws one smooth path through them, lifts it over whatever is in its way, and rounds off every change of speed. The
//    camera then only plays that path back, so it moves the same at any frame rate.
//  - Dragging or scrolling the view hands it back to the user, right where the tour is.
import * as THREE from "three";
import { SECTIONS, BUILDING as B, ISLAND } from "./layout.js";
import { EDGE } from "./coast.js";

const sec = (key) => SECTIONS.find((s) => s.key === key);
/** A shot of a machine of the line; the first of each carries its name. */
const line = (p, t, key) => ({ p, t, s: 2, free: true, ...(key ? { text: sec(key).name, mark: key } : {}) });
/** A shot beside the coast: near the edge point closest to (x, z), `out` metres from it on the sea side, looking along the shore. */
const shore = (x, z, out, y, ahead, ty, more) => {
  const n = EDGE.length, i = EDGE.reduce((b, e, k) => (Math.hypot(e.x - x, e.z - z) < Math.hypot(EDGE[b].x - x, EDGE[b].z - z) ? k : b), 0), e = EDGE[i];
  const way = Math.sign(Math.hypot(EDGE[(i + 9) % n].x - WEST[0], EDGE[(i + 9) % n].z - WEST[1]) - Math.hypot(EDGE[(i - 9 + n) % n].x - WEST[0], EDGE[(i - 9 + n) % n].z - WEST[1])) || 1;
  const a = EDGE[(((i - way * Math.round(ahead / 3)) % n) + n) % n];                // towards the river mouth
  return { p: [e.x + e.nx * out, y, e.z + e.nz * out], t: [a.x + a.nx * 2, ty, a.z + a.nz * 2], close: true, ...more };
};
const WEST = [-204, 10];
const END = ISLAND.places.island;

/** p: camera, t: what it looks at, s: seconds from the shot before (before PACE), text: caption from here on, free: it flies in among things on purpose,
 *  close: it may pass close over things, now: the caption comes at once, min: never quicker than this (s), on(tour): done on the way there. pace: how fast
 *  that chapter goes, instead of PACE; turn: degrees a second it may turn at. */
export const CHAPTERS = [
  { key: "forest", name: "Lake", shots: [
    { p: [116, 205, -120], t: [72, 4, -296], s: 4.2, text: "Down from the sky to the waterfall" },
    { p: [84, 58, -226], t: [70, 3, -300], s: 2.6 },
    { p: [68, 3.4, -278], t: [71, 6, -305], s: 2.8, text: "At the foot of the falls" },
    { p: [68, 2.2, -287], t: [71, 13, -305.4], s: 1.6 },                             // low over the pool, looking up
    { p: [73, 16, -287], t: [69, 16, -311], s: 1.7, text: "Up along the falls" },
    { p: [71, 29, -302], t: [65, 21, -330], s: 1.7 },
    { p: [74, 37, -334], t: [66, 25, -376], s: 2.2 },
    { p: [90, 38, -372], t: [66, 24.5, -391], s: 2.6, text: "The spring on the hilltop" },
  ] },
  { key: "fire", name: "Wildfire", short: "Fire", pace: { look: 1, travel: 1 }, turn: 56, shots: [
    { p: [96, 60, -374], t: [44, 40, -326], s: 1.6, text: "Smoke over the forest" },                                // round over the trees, not down into them
    { p: [108, 62, -352], t: [172, 40, -246], s: 2.2 },
    { p: [134, 50, -276], t: [192, 28, -249], s: 2.6, on: (o) => o.firecopter.attack(3.4) },
    { p: [180, 42, -194], t: [226, 29, -238], s: 2.6, text: "The fire helicopter fights the flames" },
    { p: [218, 40, -180], t: [256, 31, -229], s: 2.6, text: "Water on the fire" },
    { p: [254, 34, -178], t: [292, 26, -214], s: 2.2 },
  ] },
  { key: "airport", name: "Airport", shots: [
    { p: [282, 22, -172], t: [352, 3, -128], s: 3.4, text: "Runway 27", on: (o) => o.wildfire.force(false) },
    { p: [330, 15, -122], t: [398, 4, -52], s: 2.4 },
    { p: [392, 15, -76], t: [400, 3, -18], s: 3.0, text: "The hangars" },
    { p: [352, 17, -62], t: [318, 2, -40], s: 3.0 },
    { p: [262, 30, -72], t: [238, 3, -30], s: 3.2, text: "The terminal and its stands" },
    { p: [196, 32, -30], t: [148, 0, -66], s: 3.2, text: "The helipads" },
    { p: [178, 30, 4], t: [176, 2, -52], s: 2.4 },
    { p: [190, 21, 25], t: [228, 3, -4], s: 2.8, text: "The terminal" },
    { p: [240.5, 6, 20], t: [236, 2, -6], s: 2.6, text: "Into the terminal hall", free: true },
    { p: [238.7, 1.6, 3.6], t: [235, 1.6, -9], s: 1.8, free: true },
    { p: [235.2, 1.2, -2.2], t: [236, 1.6, -16], s: 1.5, free: true },
    { p: [235.4, 1.5, -7.5], t: [243, 1.7, -17], s: 1.9, free: true },
    { p: [244, 2.0, -13.5], t: [253, 1.6, -9], s: 2.4, free: true },
    { p: [252.8, 1.5, -7.5], t: [254, 1.6, 6], s: 2.2, free: true },
    { p: [253.7, 1.2, -1.6], t: [257, 2, 14], s: 1.5, free: true },
    { p: [256, 1.8, 4], t: [268, 4, 30], s: 1.6, free: true },
    { p: [260, 4, 13], t: [290, 8, 46], s: 1.8, free: true },
    { p: [274, 13, 36], t: [340, 14, 56], s: 2.2 },
  ] },
  { key: "office", name: "My office", short: "Office", pace: { look: 0.56, travel: 0.42 }, turn: 54, shots: [
    { p: [398, 24, 24], t: [471, 17, 78], s: 2.4, text: "Across to the office tower" },
    { p: [470, 27, 8], t: [471, 17, 78], s: 2.8 },
    { p: [536, 38, 44], t: [471, 18, 80], s: 3.0, text: "The storeys above lift away", now: true, on: (o) => o.office.open(true) },
    { p: [524, 50, 118], t: [471, 18, 80], s: 2.8 },
    { p: [508, 44, 116], t: [474, 18, 82], s: 2.4, text: "The open-plan office floor", free: true },
    { p: [482, 36, 108], t: [470, 18, 80], s: 2.6, free: true },
    { p: [455, 34, 102], t: [468, 18, 78], s: 2.8, free: true },
    { p: [440, 35, 82], t: [468, 18, 76], s: 2.8, free: true },
    { p: [434, 41, 62], t: [440, 14, 14], s: 2.8, free: true },
    { p: [418, 50, 50], t: [330, 22, 41], s: 2.6, free: true },
  ] },
  { key: "factory", name: "Glass factory", short: "Factory", pace: { look: 0.56, travel: 0.42 }, turn: 72, shots: [
    { p: [330, 50, 58], t: [170, 12, 34], s: 1.8, text: "Along the road to the glass factory", on: (o) => o.office.open(false) },
    { p: [130, 34, 58], t: [0, 8, 4], s: 2.2 },
    { p: [40, 20, 42], t: [2, 3, 0], s: 2.4 },
    { p: [12, 10, 17], t: [-12, 2, -5], s: 2.0, text: "The whole line", free: true },
    line([-8, 9, 6], [-21, 2.5, -7]),
    line([-13.5, 6, -1.5], [-20, 2.4, -10], "furnace"),                                // round each machine, from one side to the other
    line([-11.5, 4.6, -4.2], [-9.6, 1.6, -10], "forming"),
    line([-5, 4.4, -4], [-9.6, 1.5, -10]),
    line([0, 5.2, -3.6], [4.5, 1.2, -9], "lehr"),
    line([8.6, 5.4, -4.2], [3, 1.2, -9]),
    line([14.4, 3.6, -4.6], [12.4, 1.2, -9], "inspection"),
    line([19.8, 4.4, -7], [11, 1.1, -7]),
    line([15.6, 4, 0.8], [7.7, 1.2, -2.8], "labeller"),
    line([7.4, 3.4, 2.2], [6.8, 1.2, -3]),
    line([-0.6, 4.6, 3], [-6, 1, -1.6], "packing"),
    line([-7, 5.4, 4], [-6, 0.8, -2]),
    line([-10.5, 6.4, 0.6], [-1, 0.8, 4]),                                             // round over the line, not down at the floor
    line([-14.4, 6.2, 1.6], [-10.6, 0.8, 7.4], "palletising"),
    line([-15.5, 6.6, 12.6], [-9, 0.8, 7]),
    line([-3, 6.4, 14.8], [4, 0.8, 6]),
    line([12, 4.8, 15], [23, 1.2, 8.4], "shipping"),
    { p: [22, 6, 24], t: [28, 1.6, 9], s: 2.4, free: true },
    { p: [24, 12, 34], t: [47, 3, 22], s: 2.4 },
  ] },
  { key: "island", name: "Coast", pace: { look: 0.66, travel: 0.62 }, turn: 56, shots: [
    { p: [28, 23, 56], t: [52, 12, 92], s: 1.8, text: "Down the forest road to the sea" },
    { p: [2, 23, 108], t: [-8, 3, 180], s: 3.0 },
    { p: [16, 14, 238], t: [-8, -3, 204], s: 4.6, text: "The stone landing" },
    shore(-34, 214, 17, 0, 36, -3, { s: 3.4 }),
    shore(-62, 207, 9, -2.6, 24, -3.4, { s: 2.4, text: "Close by the rocks and the surf" }),
    shore(-100, 194, 9, -2.8, 24, -3.2, { s: 2.8 }),
    shore(-138, 166, 10, -2.2, 26, -2.6, { s: 3.0 }),
    shore(-180, 104, 18, 3, 50, -2, { s: 3.4, text: "Round the coast" }),
    shore(-204, 10, 30, 13, 80, 0, { s: 3.6 }),
    { p: [-206, 24, -140], t: [-104, 2, -246], s: 4.2 },
    { p: [-176, 32, -286], t: [-84, 0, -262], s: 3.8, text: "The river mouth" },
    { p: [-196, 130, -340], t: [10, 0, -250], s: 4.0, text: "The whole island" },
    { p: [-150, 420, 330], t: [150, 60, -160], s: 5.0 },
    { p: [180, 400, 800], t: [185, 152, -118], s: 5.0 },                               // the island below, the horizon and some sky above it
    { p: [180, 403, 803], t: [185, 155, -118], s: 5.4, min: 5.4, text: "Three fighter jets", now: true, on: (o) => o.jets.start() },
    { p: END.pos, t: END.target, s: 5.2 },
  ] },
];

// How fast the whole tour goes: the seconds of every shot are multiplied by these. Smaller is faster.
const PACE = { look: 0.66, travel: 0.45 };        // looking round a section; a dash to the next one, or a long way within one
const DASH = 22, TURN = 46;                       // metres a second from which a shot is a dash; degrees a second it may turn at most, on average
const RATE = 30, ROUND = 0.34;                    // samples a second; how long a change of speed is spread over (s)
const v3 = (a) => new THREE.Vector3(...a);

/** Speed at every shot: that of the slower side weighs most, so a dash is over by the time the camera arrives and never overshoots. */
function speeds(P, T) {
  const n = P.length, M = P.map(() => new THREE.Vector3());
  for (let i = 1; i < n - 1; i++) {
    const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], a = P[i].clone().sub(P[i - 1]).divideScalar(h0), b = P[i + 1].clone().sub(P[i]).divideScalar(h1), la = a.length(), lb = b.length();
    if (la < 1e-4 || lb < 1e-4) continue;
    const m = a.multiplyScalar(h1).addScaledVector(b, h0).divideScalar(h0 + h1), l = m.length();
    if (l > 1e-4) M[i].copy(m).multiplyScalar(Math.min(1, (2 * la * lb) / (la + lb) / l));
  }
  return M;
}
function hermite(P, M, T, i, t, out) {
  const h = T[i + 1] - T[i], u = Math.min(1, Math.max(0, (t - T[i]) / h)), u2 = u * u, u3 = u2 * u;
  return out.set(0, 0, 0).addScaledVector(P[i], 2 * u3 - 3 * u2 + 1).addScaledVector(M[i], (u3 - 2 * u2 + u) * h).addScaledVector(P[i + 1], 3 * u2 - 2 * u3).addScaledVector(M[i + 1], (u3 - u2) * h);
}

/** The shots with the seconds they really take. */
function paced(from, shots) {
  let p = v3(from.pos), t = v3(from.target);
  return shots.map((s) => {
    const p1 = v3(s.p), t1 = v3(s.t), turn = THREE.MathUtils.radToDeg(t.clone().sub(p).angleTo(t1.clone().sub(p1))), dash = s.open || p.distanceTo(p1) / s.s > DASH, pace = s.pace ?? PACE;
    p = p1; t = t1;
    return { ...s, s: Math.max(s.s * (dash ? pace.travel : pace.look), turn / (s.rate ?? TURN), s.min ?? 0.8) };
  });
}

/** The whole flight from a pose on, as tables of camera and target, RATE a second. */
function bake(from, shots, guard) {
  const all = [{ p: from.pos, t: from.target, free: false }, ...shots], T = [0];
  for (let i = 1; i < all.length; i++) T.push(T[i - 1] + all[i].s);
  const P = all.map((s) => v3(s.p)), Q = all.map((s) => v3(s.t)), MP = speeds(P, T), MQ = speeds(Q, T);
  const dur = T.at(-1), n = Math.ceil(dur * RATE) + 1, raw = new Float32Array(n * 6), lift = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3();
  const wide = Math.round(1.2 * RATE), ease = (x) => x * x * (3 - 2 * x);
  for (let k = 0, i = 0; k < n; k++) {
    const t = Math.min(dur, k / RATE);
    while (i < all.length - 2 && t > T[i + 1]) i++;
    hermite(P, MP, T, i, t, a); hermite(Q, MQ, T, i, t, b);
    raw.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
    if (all[i + 1].free) continue;
    const inside = a.x > B.x0 && a.x < B.x1 && a.z > B.z0 && a.z < B.z1 && a.y < 19, lack = guard.need(a.x, a.z, inside, true) + (inside || all[i + 1].close ? 0.6 : 2.6) - a.y;
    if (lack > 0) for (let j = Math.max(0, k - wide); j <= Math.min(n - 1, k + wide); j++) lift[j] = Math.max(lift[j], lack * ease(1 - Math.abs(j - k) / (wide + 1)));
  }
  // round off: an average over a moment, weighted like a bell
  const r = Math.round(ROUND * RATE * 1.6), bell = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-0.5 * ((i - r) / (ROUND * RATE * 0.6)) ** 2)), sum = bell.reduce((x, y) => x + y, 0), out = new Float32Array(n * 6);
  for (let k = 0; k < n; k++) for (let i = -r; i <= r; i++) {
    const j = Math.min(n - 1, Math.max(0, k + i)), w = bell[i + r] / sum;
    for (let c = 0; c < 6; c++) out[k * 6 + c] += (raw[j * 6 + c] + (c === 1 ? lift[j] : 0)) * w;
  }
  return { T, dur, n, out, lift };
}

const IDLE = 2;                                     // seconds the view is left alone before the tour goes on

export function createWorldTour({ camera, controls, director, guard, office, wildfire, firecopter, jets, canvas }) {
  const LEVEL = controls.maxPolarAngle, ORBIT = [controls.minDistance, controls.maxDistance];
  let path = null, shots = [], t = 0, at = -1, said = -1, chapter = -1, paused = false, settling = false, speed = 1, held = false, back = false, idle = 0;
  const env = { office, wildfire, firecopter, jets }, off = new THREE.Vector3(), fingers = new Set();                      // fingers: pressed on the view

  /** Off from wherever the camera is now, to a chapter and on through all that follow. */
  const start = (from = 0) => {
    director.kill();                                                            // also ends a tour that is under way
    director.mode = "world"; director.follow.obj = null;
    director.highlight.hide(); director.onSection(null);
    office.open(false);
    wildfire.force(from <= CHAPTERS.findIndex((c) => c.key === "fire"));          // it has caught by the time the camera is there
    shots = CHAPTERS.slice(from).flatMap((c, i) => c.shots.map((s, k) => ({ ...s, pace: c.pace, rate: c.turn, chapter: from + i, open: k === 0 })));
    // the way to the first shot takes as long as it is far
    const here = camera.position.clone();
    shots[0] = { ...shots[0], s: Math.min(6, Math.max(3.6, 2 + here.distanceTo(v3(shots[0].p)) / 140)) };
    const pose = { pos: here.toArray(), target: controls.target.toArray() };
    shots = paced(pose, shots);
    path = bake(pose, shots, guard);
    t = 0; at = said = -1; chapter = -1; paused = false; settling = false; speed = 1; held = back = false; fingers.clear();
    controls.enabled = false;
    controls.maxPolarAngle = Math.PI - 0.05;                                    // it also looks up
    controls.minDistance = 0.1; controls.maxDistance = 4000;
    director.world = tour;
    tour.ui.start(); tour.onStart();
  };
  /** Over: the view is the user's, from where it is. */
  const stop = (done = false) => {
    if (!path) return;
    if (back) director.tween?.kill();
    path = null; held = back = false;
    director.world = null;
    if (director.mode === "world") director.mode = "airport";
    director.highlight.hide();
    wildfire.force(false);
    // the point it turns around: ahead at a handy distance
    off.copy(controls.target).sub(camera.position);
    if (off.length() < 6) controls.target.copy(camera.position).addScaledVector(off.normalize(), 6);
    controls.enabled = true;
    [controls.minDistance, controls.maxDistance] = ORBIT;
    settling = true;
    guard.jump();
    tour.ui.stop(done); tour.onStop(done);
  };

  /** The view is touched: the tour waits where it is and the camera is the user's. */
  const hold = () => {
    if (!path) return;
    idle = 0;
    if (back) { director.tween?.kill(); back = false; }
    else if (held) return;
    controls.enabled = true;
    guard.jump();
    if (!held) { held = true; tour.ui.held(true); }
  };
  /** Left alone for a while: back to where the tour was left, and on. */
  const goBack = () => {
    const p = [0, 0, 0], q = [0, 0, 0];
    pose(p, q);
    const go = () => { held = back = false; speed = 0; guard.jump(); tour.ui.held(false); }, away = camera.position.distanceTo(v3(p));
    controls.enabled = false;
    if (away < 0.05 && controls.target.distanceTo(v3(q)) < 0.05) return go();
    back = true;
    director.flyTo(p, q, Math.min(3.2, 1.2 + away / 80), go);
  };
  /** Camera and target of this moment of the flight. */
  const pose = (p, q) => {
    const f = t * RATE, k = Math.min(path.n - 2, Math.floor(f)), w = Math.min(1, f - k), o = path.out, i = k * 6;
    for (let c = 0; c < 3; c++) { p[c] = o[i + c] + (o[i + 6 + c] - o[i + c]) * w; q[c] = o[i + 3 + c] + (o[i + 9 + c] - o[i + 3 + c]) * w; }
  };
  const P = [0, 0, 0], Q = [0, 0, 0];

  const update = (dt) => {
    if (!path) return;
    if (held) {
      if (!back && !paused && !fingers.size && (idle += dt) > IDLE) goBack();
      return;
    }
    speed += ((paused ? 0 : 1) - speed) * (1 - Math.exp(-dt * 5));              // it rolls to a halt and off again
    t = Math.min(path.dur, t + dt * speed);
    while (at < shots.length - 1 && t >= path.T[at + 1] - (at + 1 ? 0.3 : 0)) {
      const s = shots[++at];                                                    // on the way to this shot now
      if (s.chapter !== chapter) tour.ui.chapter(chapter = s.chapter);
      s.on?.(env);
    }
    while (said < at && (shots[said + 1].open || t >= path.T[said + 1] + shots[said + 1].s * (shots[said + 1].now ? 0 : 0.45))) {      // its caption, once it is coming into view
      const s = shots[++said];
      if (s.text) tour.ui.text(s.text);
      if (s.mark) director.highlight.show(s.mark); else director.highlight.hide();
    }
    pose(P, Q);
    camera.position.set(...P);
    controls.target.set(...Q);
    const i0 = shots.findIndex((s) => s.chapter === chapter), i1 = shots.findLastIndex((s) => s.chapter === chapter) + 1;
    tour.ui.progress(chapter, Math.min(1, Math.max(0, (t - path.T[i0]) / (path.T[i1] - path.T[i0]))));
    if (t >= path.dur) stop(true);
  };
  /** After it was left looking up: the usual limit comes back gently, not at once. */
  const settle = (dt) => {
    if (!settling) return;
    const now = controls.getPolarAngle();
    controls.maxPolarAngle = now <= LEVEL + 0.002 ? LEVEL : Math.max(LEVEL, now - Math.max(0.002, (now - LEVEL) * (1 - Math.exp(-dt * 5))));
    if (controls.maxPolarAngle === LEVEL) settling = false;
  };

  // the view is touched: ahead of the orbit controls, so that the same drag already turns it
  canvas.addEventListener("pointerdown", (e) => { if (path) { fingers.add(e.pointerId); hold(); } }, true);
  const lift = (e) => { if (fingers.delete(e.pointerId)) idle = 0; };
  addEventListener("pointerup", lift, true);
  addEventListener("pointercancel", lift, true);
  addEventListener("blur", () => { fingers.clear(); idle = 0; });
  canvas.addEventListener("wheel", hold, { passive: true, capture: true });

  const tour = {
    start, stop, update, settle, CHAPTERS,
    ui: null, onStart() {}, onStop() {},                                       // ui: filled in by ui.js
    get active() { return !!path; },
    get paused() { return paused; },
    /** The user moves the camera; the tour waits. */
    get held() { return held && !back; },
    pause(on = !paused) { paused = on; if (!on) idle = IDLE; return paused; },
    /** For tests: the flight as it was worked out, and a jump to a moment of it. */
    get path() { return path; }, get time() { return t; }, seek(s) { t = s; }, get shots() { return shots; },
  };
  return tour;
}
