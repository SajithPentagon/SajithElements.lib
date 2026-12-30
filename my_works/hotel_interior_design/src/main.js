import * as THREE from "three"; import { createStage } from "./stage.js"; import { PLACES } from "./places.js"; import { CHAPTERS } from "./tour.js"; import { createFloors } from "./floors.js";
const $ = (id) => document.getElementById(id), canvas = $("view"), names = Object.keys(PLACES), wait = (ms) => new Promise((r) => setTimeout(r, ms)), query = new URLSearchParams(location.search), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k), V3 = THREE.Vector3;
const stage = await createStage(canvas, (k) => { $("bar").style.transform = `scaleX(${k})`; }).catch((e) => { $("load-text").textContent = "The hotel could not be loaded. Please reload the page."; throw e; });
const { camera } = stage;

// ---------------------------------------------------------------- the eye: where it stands and where it looks; both glide after their goals
const eye = { p: new V3(), t: new V3(), P: new V3(), T: new V3() }, keys = new Set(); let place = null, view = null, moving = false;
const put = (p, t) => { eye.P.set(...p); eye.T.set(...t); eye.p.copy(eye.P); eye.t.copy(eye.T); home.copy(eye.P); };
// from afar you go round the hotel; close by you look about from where you stand and may take a few steps
const home = new V3(), round = (P) => P.orbit && eye.P.distanceTo(eye.T) > 45;
const turn = new THREE.Spherical(), d = new V3();
function look(dx, dy) {
  const P = PLACES[place];
  if (round(P)) { d.copy(eye.P).sub(eye.T); turn.setFromVector3(d); turn.theta -= dx * 0.0042; turn.phi = clamp(turn.phi - dy * 0.003, 0.75, 1.66); eye.P.setFromSpherical(turn).add(eye.T); eye.P.y = Math.max(1.6, eye.P.y); }
  else { d.copy(eye.T).sub(eye.P); turn.setFromVector3(d); turn.theta += dx * 0.0036; turn.phi = clamp(turn.phi - dy * 0.003, 0.55, 2.3); eye.T.setFromSpherical(turn).add(eye.P); }
}
function step(f, s) {      // metres ahead and to the right
  const P = PLACES[place];
  if (round(P)) { d.copy(eye.P).sub(eye.T); d.setLength(clamp(d.length() - f * 6, P.orbit.min, P.orbit.max)); eye.P.copy(eye.T).add(d); eye.P.y = Math.max(1.6, eye.P.y); if (s) look(-s * 60, 0); return; }
  d.copy(eye.T).sub(eye.P); d.y = 0; d.normalize(); const x = d.x * f - d.z * s, z = d.z * f + d.x * s, [x0, x1, z0, z1] = P.walk ?? [home.x - 5, home.x + 5, home.z - 5, home.z + 5], nx = clamp(eye.P.x + x, x0, x1) - eye.P.x, nz = clamp(eye.P.z + z, z0, z1) - eye.P.z; eye.P.x += nx; eye.P.z += nz; eye.T.x += nx; eye.T.z += nz;
}
const fingers = new Map(); let pinch = 0;
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.classList.add("held"); touched(); });
canvas.addEventListener("pointermove", (e) => {
  const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; f[0] = e.clientX; f[1] = e.clientY; touched();
  if (fingers.size === 1) look(dx, dy); else { const [a, b] = [...fingers.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) step((l - pinch) * 0.012, 0); pinch = l; }
});
for (const n of ["pointerup", "pointercancel"]) canvas.addEventListener(n, (e) => { fingers.delete(e.pointerId); pinch = 0; if (!fingers.size) canvas.classList.remove("held"); });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); touched(); step(-Math.sign(e.deltaY) * 0.45, 0); }, { passive: false });
const MOVES = { KeyW: [1, 0], ArrowUp: [1, 0], KeyS: [-1, 0], ArrowDown: [-1, 0], KeyA: [0, -1], ArrowLeft: [0, -1], KeyD: [0, 1], ArrowRight: [0, 1] };
addEventListener("keydown", (e) => { if (e.ctrlKey || e.metaKey) return; if (MOVES[e.code]) { keys.add(e.code); touched(); if (e.code.startsWith("Arrow")) e.preventDefault(); } else if (e.code === "Escape" && tour.on) stopTour(); else if (e.code === "Space" && tour.on && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); pauseTour(); } });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());

// ---------------------------------------------------------------- pointing at a storey: hover, or a tap on a touch screen
const floors = stage.places.hotel && createFloors(camera, stage.places.hotel.uniforms, $("floor")); let tap = null;
const still = (e) => tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 9;
canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") floors?.point(e.clientX, e.clientY); else if (tap && !still(e)) { tap = null; floors?.leave(); } });
canvas.addEventListener("pointerdown", (e) => { const f = place === "hotel" && !fade.classList.contains("on") ? floors?.current : null; tap = fingers.size > 1 ? null : [e.clientX, e.clientY, f]; });
canvas.addEventListener("pointerup", (e) => {      // a mouse goes in at once; a finger first shows the storey, then goes in
  if (!still(e)) { tap = null; return; } const f = tap[2]; tap = null; if (e.pointerType === "mouse") { if (f?.go) goInto(f); return; }
  floors?.point(e.clientX, e.clientY, true); if (f?.go && floors.at(place)?.key === f.key) goInto(f);
});
async function goInto(f) {      // fly up to the storey, then stand in the room behind that glass
  if (tour.on) stopTour(true); const me = ++going, from = eye.P.clone(), far = from.distanceTo(f.at); floors.leave(); eye.P.lerpVectors(from, f.at, Math.max(0, 1 - 11 / far)); eye.T.copy(f.at); moving = true; view = null;
  await wait(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 950); if (me === going) enter(f.go, null, false, f.go === "suite" ? f : null);
}
/** The suite can be on any storey: the city sinks or rises outside, and the storey is named at the top. */
const HOME = { title: "Floor 12", sub: "Balcony Tower", high: null };
function setFloor(f) { const p = stage.places.suite; if (p) p.city.position.y = p.P.high - (f?.high ?? p.P.high); $("where").textContent = `${(f ?? HOME).title}, ${(f ?? HOME).sub}`; }
canvas.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && floors?.leave());

// ---------------------------------------------------------------- going places
const fade = $("fade"); let going = 0;
async function enter(n, v, quick, floor) {
  const P = PLACES[n], key = v ?? Object.keys(P.views)[0], me = ++going, w = P.views[key]; if (tour.on) stopTour(true);
  if (n !== place || quick) { if (!quick) { fade.classList.add("on"); await wait(560); if (me !== going) return; } place = n; if (n === "suite") setFloor(floor); stage.show(n); put(w.p, w.t); fade.classList.remove("on"); }
  else { eye.P.set(...w.p); eye.T.set(...w.t); home.copy(eye.P); moving = true; }
  view = key; menu();
}
function menu() {
  $("where").classList.toggle("in", place === "suite");
  for (const b of $("places").children) b.setAttribute("aria-current", b.dataset.n === place);
  $("views").replaceChildren(...Object.keys(PLACES[place].views).map((k) => { const b = document.createElement("button"); b.textContent = k; b.setAttribute("aria-current", k === view); b.onclick = () => enter(place, k); return b; }));
}
for (const n of names) { const b = document.createElement("button"); b.textContent = PLACES[n].name; b.dataset.n = n; b.onclick = () => enter(n); $("places").append(b); }

// ---------------------------------------------------------------- the tour
const tour = { on: false, held: 0, paused: false, c: 0, s: 0, k: 0, busy: false }, PLAY = '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z"/></svg>', curves = new Map();
const curve = (pts) => { if (!curves.has(pts)) curves.set(pts, new THREE.CatmullRomCurve3(pts.map((p) => new V3(...p)), false, "centripetal")); return curves.get(pts); };
for (const [i, c] of CHAPTERS.entries()) { const b = document.createElement("button"); b.append(c.name, Object.assign(document.createElement("i"), { innerHTML: "<b></b>" })); b.onclick = () => cut(i, 0); $("steps").append(b); }
async function cut(c, s) {      // through a short dark moment to the next shot
  const me = ++going; tour.busy = true; fade.classList.add("on"); await wait(560); if (me !== going || !tour.on) return; const ch = CHAPTERS[c], other = c !== tour.c || !s; tour.c = c; tour.s = s; tour.k = 0; tour.held = 0; if (place !== ch.place) { place = ch.place; view = null; if (place === "suite") setFloor(); stage.show(place); }
  const sh = ch.shots[s]; put(sh.p[0], sh.t[0]); fade.classList.remove("on"); tour.busy = false;
  if (other) { $("caption").classList.remove("in"); $("cap-name").textContent = ch.name; $("cap-text").textContent = ch.text; [...$("steps").children].forEach((b, i) => b.classList.toggle("on", i === c)); setTimeout(() => tour.on && $("caption").classList.add("in"), 350); }
}
function startTour(c = 0) { tour.on = true; tour.paused = false; tour.c = -1; document.body.classList.add("touring"); $("tourbar").hidden = false; $("pause").innerHTML = PAUSE; cut(c, 0); }
function stopTour(silent) { tour.on = false; tour.busy = false; document.body.classList.remove("touring"); $("caption").classList.remove("in"); $("tourbar").hidden = true; if (silent) return; going++; fade.classList.remove("on"); view = null; menu(); }
function pauseTour() { tour.paused = !tour.paused; $("pause").innerHTML = tour.paused ? PLAY : PAUSE; $("pause").setAttribute("aria-label", tour.paused ? "Go on with the tour" : "Pause the tour"); }
$("tour").onclick = () => startTour(); $("stop").onclick = () => stopTour(); $("pause").onclick = pauseTour;
function touched() { moving = false; if (tour.on) tour.held = 2.5; else if (view) { view = null; for (const b of $("views").children) b.setAttribute("aria-current", "false"); } }
$("full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

// ---------------------------------------------------------------- every frame
let last = performance.now(), slow = 0, frames = 0; const goalP = new V3(), goalT = new V3();
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000, dt = Math.min(0.1, real); last = now;
  let f = 0, s = 0; for (const k of keys) if (MOVES[k]) { f += MOVES[k][0]; s += MOVES[k][1]; } if (f || s) { step(f * dt * 1.9, s * dt * 1.9); if (tour.on) tour.held = 2.5; }
  if (tour.on && !tour.busy) {
    const ch = CHAPTERS[tour.c], sh = ch.shots[tour.s]; if (tour.held > 0 && !fingers.size) tour.held -= dt;
    if (tour.held <= 0 && !tour.paused) {
      tour.k = Math.min(1, tour.k + dt / sh.s); const e = tour.k * 0.6 + ease(tour.k) * 0.4; eye.P.copy(curve(sh.p).getPoint(e, goalP)); eye.T.copy(curve(sh.t).getPoint(e, goalT));
      if (tour.k >= 1) { if (tour.s + 1 < ch.shots.length) cut(tour.c, tour.s + 1); else if (tour.c + 1 < CHAPTERS.length) cut(tour.c + 1, 0); else enter("hotel"); }
    }
    if (tour.on) { const all = ch.shots.reduce((a, x) => a + x.s, 0), was = ch.shots.slice(0, tour.s).reduce((a, x) => a + x.s, 0) + tour.k * sh.s; [...$("steps").children].forEach((b, i) => { b.lastChild.firstChild.style.transform = `scaleX(${i < tour.c ? 1 : i > tour.c ? 0 : was / all})`; }); }
  }
  const g = 1 - Math.exp(-dt * (moving ? 2.4 : 9)); eye.p.lerp(eye.P, g); eye.t.lerp(eye.T, g); camera.position.copy(eye.p); camera.lookAt(eye.t); floors?.update(dt, place === "hotel" && !canvas.classList.contains("held") && !fade.classList.contains("on")); canvas.classList.toggle("link", !!floors?.current?.go); stage.render(now);
  // a slow computer gets a coarser picture rather than a jerky one
  if (!document.hidden && !query.has("still") && real < 0.5) { slow += real; if (++frames === 50) { const ms = (slow / 50) * 1000; if (ms > 30 && stage.ratio > 0.8) stage.setRatio(Math.max(0.8, stage.ratio * 0.82)); else if (ms > 30) stage.mirrorOn = ms < 55; slow = frames = 0; } }
}
const first = names.includes(query.get("place")) ? query.get("place") : "hotel"; await enter(first, null, true); $("loader").classList.add("gone"); requestAnimationFrame(frame);
window.__hotel = { stage, eye, put, enter, tour, startTour, stopTour, PLACES, CHAPTERS, THREE, floors, get place() { return place; }, ready: true };
