// Virtual Tour: one unbroken flight over the whole island, section after section.
//  - CHAPTERS holds the shots: where the camera is, what it looks at, and the seconds it takes from the shot before. Few seconds
//    over a long way is a dash to the next section, many over a short one is a slow look round.
//  - bake() draws one smooth path through them, lifts it over whatever is in its way, and rounds off every change of speed. The
//    camera then only plays that path back, so it moves the same at any frame rate.
//  - Dragging or scrolling the view hands it back to the user, right where the tour is.
import * as THREE from "three";
import { SECTIONS, BUILDING as B, ISLAND } from "./layout.js";

const sec = (key) => SECTIONS.find((s) => s.key === key);
const machine = (key, secs, more = {}) => ({ p: sec(key).pos, t: sec(key).target, s: secs, text: sec(key).name, mark: key, free: true, ...more });
const END = ISLAND.places.island;

/** p: camera, t: what it looks at, s: seconds from the shot before, text: caption from here on, free: it flies in among things on purpose, now: the caption comes at once, min: never quicker than this (s), on(tour): done on the way there. */
export const CHAPTERS = [
  { key: "forest", name: "Lake", shots: [
    { p: [116, 205, -120], t: [72, 4, -296], s: 4.2, text: "Down from the sky to the waterfall" },
    { p: [84, 58, -226], t: [70, 3, -300], s: 2.6 },
    { p: [68, 3.2, -279], t: [71, 6, -305], s: 2.8, text: "At the foot of the falls" },
    { p: [66.5, 1.5, -288], t: [71, 13.5, -305.4], s: 2.8 },                         // low over the pool, looking up
    { p: [72, 4, -289.5], t: [70.5, 16, -306], s: 2.6 },
    { p: [74, 17, -289], t: [68.5, 15.5, -312], s: 3.0, text: "Up along the main fall" },
    { p: [70, 27, -301], t: [64, 21.5, -327], s: 2.6, text: "The upper fall" },
    { p: [74, 36, -334], t: [66, 25, -376], s: 2.8 },
    { p: [90, 38, -372], t: [66, 24.5, -391], s: 3.0, text: "The spring on the hilltop" },
    { p: [106, 52, -398], t: [82, 25, -366], s: 3.0 },
  ] },
  { key: "airport", name: "Airport", shots: [
    { p: [128, 68, -360], t: [168, 18, -270], s: 2.8, text: "Over the forest to the airport" },
    { p: [186, 28, -205], t: [300, 1, -150], s: 2.4, text: "Runway 27" },
    { p: [290, 15, -126], t: [392, 4, -66], s: 3.6 },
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
  { key: "office", name: "My office", short: "Office", shots: [
    { p: [398, 24, 24], t: [471, 17, 78], s: 2.4, text: "Across to the office tower" },
    { p: [470, 27, 8], t: [471, 17, 78], s: 2.8 },
    { p: [536, 38, 44], t: [471, 18, 80], s: 3.0, text: "The storeys above lift away", now: true, on: (o) => o.office.open(true) },
    { p: [524, 50, 118], t: [471, 18, 80], s: 2.8 },
    { p: [503, 33, 110], t: [476, 18, 84], s: 2.4, text: "The open-plan office floor", free: true },
    { p: [484, 25, 99], t: [468, 18, 84], s: 2.6, free: true },
    { p: [465, 23.6, 97], t: [458, 18, 82], s: 2.8, free: true },
    { p: [449, 25, 88], t: [460, 18, 72], s: 2.8, free: true },
    { p: [438, 37, 68], t: [428, 10, 4], s: 2.8, free: true },
    { p: [418, 50, 50], t: [330, 22, 41], s: 2.6, free: true },
  ] },
  { key: "factory", name: "Glass factory", short: "Factory", shots: [
    { p: [330, 50, 58], t: [170, 12, 34], s: 1.8, text: "Along the road to the glass factory", on: (o) => o.office.open(false) },
    { p: [130, 34, 58], t: [0, 8, 4], s: 2.2 },
    { p: [44, 24, 48], t: [2, 3, 0], s: 2.4 },
    { p: [8, 9, 21], t: [-13, 3, -8], s: 2.4, free: true },
    machine("furnace", 2.4), machine("forming", 3.6), machine("lehr", 3.6), machine("inspection", 3.4), machine("labeller", 3.4), machine("packing", 3.4), machine("palletising", 3.4),
    machine("shipping", 3.8),
    { p: [23, 9, 32], t: [46, 3, 20], s: 2.6 },
  ] },
  { key: "island", name: "Coast", shots: [
    { p: [28, 23, 56], t: [52, 12, 92], s: 2.4, text: "Down the forest road to the sea" },
    { p: [2, 23, 108], t: [-8, 3, 180], s: 2.8 },
    { p: [16, 17, 240], t: [-8, -3, 204], s: 4, min: 3.8, text: "The stone landing" },
    { p: [-34, 9, 266], t: [-84, 0, 216], s: 3.4 },
    { p: [-232, 14, 120], t: [-226, 4, 0], s: 3.0, text: "Round the coast" },
    { p: [-222, 18, -130], t: [-120, 2, -240], s: 2.6 },
    { p: [-172, 24, -300], t: [-84, 0, -262], s: 2.8, text: "The river mouth" },
    { p: [-190, 120, -350], t: [20, 0, -250], s: 2.8, text: "The whole island" },
    { p: END.pos, t: END.target, s: 6.5 },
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
    const p1 = v3(s.p), t1 = v3(s.t), turn = THREE.MathUtils.radToDeg(t.clone().sub(p).angleTo(t1.clone().sub(p1))), dash = s.open || p.distanceTo(p1) / s.s > DASH;
    p = p1; t = t1;
    return { ...s, s: Math.max(s.s * (dash ? PACE.travel : PACE.look), turn / TURN, s.min ?? 0.8) };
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
    const inside = a.x > B.x0 && a.x < B.x1 && a.z > B.z0 && a.z < B.z1 && a.y < 19, lack = guard.need(a.x, a.z, inside, true) + (inside ? 0.6 : 2.6) - a.y;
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

export function createWorldTour({ camera, controls, director, guard, office, canvas }) {
  const LEVEL = controls.maxPolarAngle, ORBIT = [controls.minDistance, controls.maxDistance];
  let path = null, shots = [], first = 0, t = 0, at = -1, said = -1, chapter = -1, paused = false, settling = false, speed = 1;
  const env = { office }, off = new THREE.Vector3();

  /** Off from wherever the camera is now, to a chapter and on through all that follow. */
  const start = (from = 0) => {
    director.kill();                                                            // also ends a tour that is under way
    director.mode = "world"; director.follow.obj = null;
    director.highlight.hide(); director.onSection(null);
    office.open(false);
    first = from;
    shots = CHAPTERS.slice(from).flatMap((c, i) => c.shots.map((s, k) => ({ ...s, chapter: from + i, open: k === 0 })));
    // the way to the first shot takes as long as it is far
    const here = camera.position.clone();
    shots[0] = { ...shots[0], s: Math.min(6, Math.max(3.6, 2 + here.distanceTo(v3(shots[0].p)) / 140)) };
    const pose = { pos: here.toArray(), target: controls.target.toArray() };
    shots = paced(pose, shots);
    path = bake(pose, shots, guard);
    t = 0; at = said = -1; chapter = -1; paused = false; settling = false; speed = 1;
    controls.enabled = false;
    controls.maxPolarAngle = Math.PI - 0.05;                                    // it also looks up
    controls.minDistance = 0.1; controls.maxDistance = 4000;
    director.world = tour;
    tour.ui.start(); tour.onStart();
  };
  /** Over: the view is the user's, from where it is. */
  const stop = (done = false) => {
    if (!path) return;
    path = null;
    director.world = null;
    if (director.mode === "world") director.mode = "airport";
    director.highlight.hide();
    // the point it turns around: ahead at a handy distance
    off.copy(controls.target).sub(camera.position);
    if (off.length() < 6) controls.target.copy(camera.position).addScaledVector(off.normalize(), 6);
    controls.enabled = true;
    [controls.minDistance, controls.maxDistance] = ORBIT;
    settling = true;
    guard.jump();
    tour.ui.stop(done); tour.onStop(done);
  };

  const update = (dt) => {
    if (!path) return;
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
    const f = t * RATE, k = Math.min(path.n - 2, Math.floor(f)), w = Math.min(1, f - k), o = path.out, i = k * 6, mix = (c) => o[i + c] + (o[i + 6 + c] - o[i + c]) * w;
    camera.position.set(mix(0), mix(1), mix(2));
    controls.target.set(mix(3), mix(4), mix(5));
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

  // the view is grabbed: a real drag, not a tap
  let down = null;
  canvas.addEventListener("pointerdown", (e) => { down = path ? [e.clientX, e.clientY] : null; });
  addEventListener("pointermove", (e) => { if (down && path && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 10) { down = null; stop(); } });
  addEventListener("pointerup", () => { down = null; });
  addEventListener("pointercancel", () => { down = null; });
  canvas.addEventListener("wheel", () => { if (path) stop(); }, { passive: true });

  const tour = {
    start, stop, update, settle, CHAPTERS,
    ui: null, onStart() {}, onStop() {},                                       // ui: filled in by ui.js
    get active() { return !!path; },
    get paused() { return paused; },
    pause(on = !paused) { paused = on; return paused; },
    /** For tests: the flight as it was worked out, and a jump to a moment of it. */
    get path() { return path; }, get time() { return t; }, seek(s) { t = s; }, get shots() { return shots; },
  };
  return tour;
}
