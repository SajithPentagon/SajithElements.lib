// A camera drone.
//  - On load it flies in over the area and settles at the top right of the screen, where it hovers and rides along
//    with the view. Clicking it hands you its camera.
//  - When the view draws far back it flies off to the side; it comes back once the view has arrived at a place.
//  - Drone camera: fly with the arrow keys (or W A S D) the way the camera looks (look up and go forward to climb),
//    turn and tilt it by moving the mouse (the pointer is captured while flying; touch screens drag), rise and sink straight up/down with Space / E and C / Q,
//    Shift to go faster, Esc (or the Exit button) to hand back. On touch screens a pad and up/down buttons appear.
//  - It flies into buildings through their doors and open sides (rooms.js), slower under a roof.
//  - Anywhere else it never passes through or under anything: it climbs over what is ahead (camera-guard.js), and every move is
//    swept against the scene's solid meshes too, going up whatever it still meets.
import * as THREE from "three";
import { YARD_Y } from "./layout.js";
import { SEA_Y } from "./coast.js";

const DOCK = { gap: 18, half: [0.57, 0.28], dist: 17 };   // where it waits: pixels from the top right corner, its half size (m) and distance from the camera
const FAR = 300, NEAR = 260;                   // metres from the view's centre: farther back it flies off, nearer (and arrived) it returns; the places are all nearer
const R = 0.9;                                 // collision radius (m)
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();

function buildModel() {
  const g = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xf4f6f7, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3b4650, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1f2a33, roughness: 0.12 });
  const prop = new THREE.MeshStandardMaterial({ color: 0xe3e8eb, roughness: 0.4 });
  const blur = new THREE.MeshBasicMaterial({ color: 0x9aa4ad, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  const add = (geo, mat, x, y, z, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  // body: a rounded shell over a dark chassis, the front (-z) carries the camera
  const body = add(new THREE.CapsuleGeometry(0.11, 0.2, 6, 12), shell, 0, 0, 0); body.rotation.x = Math.PI / 2; body.scale.set(1.35, 1, 0.75);
  add(new THREE.BoxGeometry(0.2, 0.05, 0.34), dark, 0, -0.07, 0);
  add(new THREE.BoxGeometry(0.12, 0.02, 0.06), dark, 0, 0.085, 0.08);                     // battery latch
  // gimbal camera under the nose
  const gim = add(new THREE.SphereGeometry(0.055, 16, 12), dark, 0, -0.12, -0.16);
  add(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 16), glass, 0, 0, -0.05, gim).rotation.x = Math.PI / 2;
  // arms, motors and propellers
  const rotors = [];
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const ax = sx * 0.3, az = sz * 0.26;
    const arm = add(new THREE.BoxGeometry(0.035, 0.03, Math.hypot(ax, az)), dark, ax / 2, -0.02, az / 2);
    arm.rotation.y = Math.atan2(ax, az);
    add(new THREE.CylinderGeometry(0.035, 0.04, 0.06, 14), dark, ax, 0.0, az);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), dark, ax, -0.1, az);            // landing leg
    const hub = new THREE.Group(); hub.position.set(ax, 0.04, az); g.add(hub);
    for (let b = 0; b < 2; b++) { const bl = add(new THREE.BoxGeometry(0.34, 0.006, 0.035), prop, 0, 0, 0, hub); bl.rotation.y = b * Math.PI; bl.rotation.x = 0.12 * (b ? -1 : 1); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.18, 24), blur); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.002; hub.add(disc);
    rotors.push({ hub, dir: sx * sz });
  }
  // navigation lights: green at the front, red at the back
  const ledF = new THREE.MeshBasicMaterial({ color: 0x45ff8a }), ledB = new THREE.MeshBasicMaterial({ color: 0xff4040 });
  for (const sx of [-1, 1]) { add(new THREE.SphereGeometry(0.014, 8, 6), ledF, sx * 0.3, -0.04, -0.26); add(new THREE.SphereGeometry(0.014, 8, 6), ledB, sx * 0.3, -0.04, 0.26); }
  // a generous invisible target, so it is easy to click
  const hit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.userData.noCollide = true; g.add(hit);
  g.scale.setScalar(1.7 * 2 / 3);
  return { group: g, rotors, hit, ledF, ledB };
}

export function createDrone({ scene, camera, controls, director, canvas, height, guard }) {
  const { group, rotors, hit, ledF, ledB } = buildModel();
  const root = new THREE.Group();
  root.add(group);
  group.traverse((o) => { o.userData.noCollide = true; });

  // ---- DOM: the "fly me" tip under the docked drone, and the drone-camera HUD
  const tip = document.createElement("button");
  tip.className = "drone-tip glass";
  tip.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="5" r="2.6"/><circle cx="19" cy="5" r="2.6"/><circle cx="5" cy="19" r="2.6"/><circle cx="19" cy="19" r="2.6"/><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2"/></svg><span>Fly the drone</span>`;
  tip.hidden = true;
  document.body.appendChild(tip);
  const hud = document.createElement("div");
  hud.className = "drone-hud";
  hud.hidden = true;
  hud.innerHTML = `
    <i class="dh-c tl"></i><i class="dh-c tr"></i><i class="dh-c bl"></i><i class="dh-c br"></i><i class="dh-cross"></i>
    <div class="dh-top"><span class="dh-rec"><b></b>DRONE CAM</span><span class="dh-read"><span>ALT <b id="dh-alt">0</b> m</span><span>SPD <b id="dh-spd">0</b> km/h</span><span>HDG <b id="dh-hdg">0</b>°</span></span>
      <button class="dh-snd glass" id="dh-snd" title="Sound on / off (M)" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path class="on" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg></button>
      <button class="dh-exit glass" id="dh-exit">Exit drone <kbd>Esc</kbd></button></div>
    <div class="dh-hint glass"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> fly where you look · <span class="dh-turn">move the mouse to turn</span> · <kbd>Space</kbd>/<kbd>C</kbd> up / down · hold the mouse or <kbd>Shift</kbd> to go fast · <kbd>M</kbd> sound · <kbd>Esc</kbd> exit</div>
    <div class="dh-pad"><button data-k="f">▲</button><button data-k="l">◀</button><button data-k="b">▼</button><button data-k="r">▶</button></div>
    <div class="dh-lift"><button data-k="u">⤒</button><button data-k="d">⤓</button></div>
    <div class="dh-bump" id="dh-bump"></div>`;
  document.body.appendChild(hud);
  const $h = (id) => hud.querySelector(id);

  // ---- sound: four slightly detuned rotor buzzes, a low body hum and rushing air, all made here (no files);
  // pitch and air rise with speed. Only while flying the drone's camera.
  let audio = null, muted = localStorage.getItem("cartoon-drone-muted") === "1";
  const sndBtn = $h("#dh-snd");
  const syncSnd = () => { sndBtn.setAttribute("aria-pressed", String(!muted)); sndBtn.classList.toggle("muted", muted); };
  syncSnd();
  function soundOn() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) {
      const ctx = new AC(), master = ctx.createGain(), lp = ctx.createBiquadFilter();
      master.gain.value = 0; master.connect(ctx.destination);
      lp.type = "lowpass"; lp.frequency.value = 1500; lp.Q.value = 0.8; lp.connect(master);
      const rotors = [0, 1, 2, 3].map((i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sawtooth"; o.frequency.value = 168 + i * 6.5; g.gain.value = 0.07;
        o.connect(g).connect(lp); o.start();
        return o;
      });
      // blade-pass flutter on the buzz
      const lfo = ctx.createOscillator(), lfoG = ctx.createGain(), am = ctx.createGain();
      lfo.frequency.value = 31; lfoG.gain.value = 0.25; am.gain.value = 0.8;
      lp.disconnect(); lp.connect(am).connect(master); lfo.connect(lfoG).connect(am.gain); lfo.start();
      const hum = ctx.createOscillator(), humG = ctx.createGain();
      hum.type = "sine"; hum.frequency.value = 84; humG.gain.value = 0.12; hum.connect(humG).connect(master); hum.start();
      // air: looped noise through a band-pass
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), airG = ctx.createGain();
      noise.buffer = buf; noise.loop = true; bp.type = "bandpass"; bp.frequency.value = 900; bp.Q.value = 0.6; airG.gain.value = 0.06;
      noise.connect(bp).connect(airG).connect(master); noise.start();
      audio = { ctx, master, lp, rotors, hum, lfo, bp, airG };
    }
    audio.ctx.resume?.();
    audio.master.gain.setTargetAtTime(muted ? 0 : 0.2, audio.ctx.currentTime, 0.25);
  }
  function soundOff() {
    if (!audio) return;
    audio.master.gain.setTargetAtTime(0, audio.ctx.currentTime, 0.2);
    const ctx = audio.ctx;
    setTimeout(() => { if (phase !== "flying") ctx.suspend?.(); }, 1200);
  }
  function soundUpdate(speed, climb, boost) {
    if (!audio || muted) return;
    const now = audio.ctx.currentTime, k = Math.min(1, speed / 40);
    const f = 168 * (1 + k * 0.5 + Math.max(-0.12, Math.min(0.2, climb * 0.012)) + (boost ? 0.06 : 0));
    audio.rotors.forEach((o, i) => o.frequency.setTargetAtTime(f + i * 6.5, now, 0.15));
    audio.hum.frequency.setTargetAtTime(f / 2, now, 0.15);
    audio.lfo.frequency.setTargetAtTime(28 + k * 22, now, 0.2);
    audio.lp.frequency.setTargetAtTime(1300 + k * 2200, now, 0.2);
    audio.bp.frequency.setTargetAtTime(700 + k * 1600, now, 0.2);
    audio.airG.gain.setTargetAtTime(0.05 + k * 0.22, now, 0.2);
  }
  const toggleMute = () => {
    muted = !muted;
    try { localStorage.setItem("cartoon-drone-muted", muted ? "1" : "0"); } catch {}
    syncSnd();
    if (audio && phase === "flying") audio.master.gain.setTargetAtTime(muted ? 0 : 0.2, audio.ctx.currentTime, 0.1);
  };
  sndBtn.addEventListener("click", toggleMute);

  // ---- state
  let phase = "idle";          // idle → intro (flying in) → docked ⇄ flying (drone camera), with a return to the dock
  let gone = 0, leaving = false;                     // gone: 0 in its corner … 1 out of sight
  let introT = 0, introStart = 0, t = 0, returnT = 0, enterT = 0;
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), lastPos = new THREE.Vector3();
  let yaw = 0, pitch = 0, roll = 0;
  const saved = { pos: new THREE.Vector3(), target: new THREE.Vector3(), mode: null };
  const camFrom = new THREE.Vector3(), qFrom = new THREE.Quaternion();
  const keys = new Set(), pad = new Set(), at = { room: null };      // at: the building it is in

  /** World point at screen position (nx, ny) (NDC), d metres from the camera. */
  const screenPoint = (nx, ny, d, out) => {
    out.set(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
    return out.multiplyScalar(d).add(camera.position);
  };
  /** Docked pose: hovering level (parallel to the ground) at the top right, turned three-quarter on to the view. */
  const dockPose = (outPos, outQ) => {
    const px = innerHeight / (2 * DOCK.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));      // pixels per metre out there
    const right = DOCK.gap + Math.max(DOCK.half[0] * px, tip.offsetWidth / 2), top = DOCK.gap + DOCK.half[1] * px;
    const e = gone * gone * (3 - 2 * gone);                                     // on its way out (or in): past the right edge, a little higher and farther off
    screenPoint(1 - (2 * (right - e * (right + 160))) / innerWidth, 1 - (2 * (top - e * top * 0.6)) / innerHeight, DOCK.dist * (1 + e * 0.6), outPos);
    V2.set(0, 1, 0).applyQuaternion(camera.quaternion);
    outPos.addScaledVector(V2, Math.sin(t * 1.7) * 0.12);
    V2.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const camYaw = Math.atan2(-V2.x, -V2.z);
    outQ.setFromEuler(E.set(Math.sin(t * 1.3) * 0.015, camYaw + Math.PI - 0.75 + Math.sin(t * 0.7) * 0.05 + Math.min(1, gone * 2.5) * (leaving ? 2.3 : -0.8), Math.sin(t * 1.1) * 0.02, "YXZ"));
    return outPos;
  };

  // ---- collision: swept rays against the solid meshes near the drone
  let colliders = [], collT = 0;
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const buildColliders = () => {
    colliders = [];
    scene.traverse((o) => {
      if (!(o.isMesh) || o.userData.noCollide || !o.geometry) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false || m.isShaderMaterial || m.isRawShaderMaterial || m.isPointsMaterial || m.isSpriteMaterial) return;
      if (m.transparent && m.opacity < 0.05) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.isInstancedMesh && !o.boundingSphere) o.computeBoundingSphere();
      colliders.push(o);
    });
  };
  const ray = new THREE.Raycaster();
  const sph = new THREE.Sphere();
  const near = (p, reach) => colliders.filter((o) => {
    if (!shown(o)) return false;
    sph.copy(o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    return sph.distanceToPoint(p) < reach;
  });
  /** Distance to the first solid thing from p along unit dir (within far), or Infinity. */
  const cast = (list, p, dir, far) => {
    ray.set(p, dir); ray.far = far;
    const h = ray.intersectObjects(list, false)[0];
    return h ? { d: h.distance, n: h.face ? V2.copy(h.face.normal).transformDirection(h.object.matrixWorld).clone() : dir.clone().negate() } : null;
  };
  const groundY = (x, z) => Math.max(YARD_Y + height(x, z), SEA_Y + 0.8);
  const offs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const side = new THREE.Vector3(), upv = new THREE.Vector3();
  let bumped = 0;
  /** Move p by d without entering anything: stop short of a surface and go up it (or, coming down on it, slide along). */
  const sweep = (p, d) => {
    for (let pass = 0; pass < 3; pass++) {
      const len = d.length();
      if (len < 1e-5) return;
      const dir = V.copy(d).divideScalar(len).clone();
      const list = near(p, len + R + 1);
      side.set(-dir.z, 0, dir.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
      upv.crossVectors(side, dir).normalize();
      let best = null;
      if (list.length) for (const [a, b] of offs) {
        const o = p.clone().addScaledVector(side, a * R * 0.6).addScaledVector(upv, b * R * 0.6);
        const h = cast(list, o, dir, len + R);
        if (h && (!best || h.d < best.d)) best = h;
      }
      if (!best) { p.add(d); return; }
      const go = Math.max(0, best.d - R);
      p.addScaledVector(dir, go);
      if (Math.hypot(dir.x, dir.z) > 0.35 && pass < 2) { d.set(0, len - go, 0); continue; }
      bumped = 0.35;
      // what is left of the move, minus the part pushing into the surface
      d.addScaledVector(dir, -go);
      const into = d.dot(best.n);
      if (into < 0) d.addScaledVector(best.n, -into);
      vel.addScaledVector(best.n, -Math.min(0, vel.dot(best.n)));
    }
  };

  // ---- input
  const FLY_KEYS = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", Space: "u", KeyE: "u", KeyC: "d", KeyQ: "d" };
  addEventListener("keydown", (e) => {
    if (phase !== "flying") return;
    if (e.code === "Escape") { exit(); e.stopImmediatePropagation(); return; }
    if (e.key === "Shift") keys.add("fast");
    if (e.code === "KeyM") { toggleMute(); e.stopImmediatePropagation(); return; }
    const k = FLY_KEYS[e.code];
    if (k) { keys.add(k); e.preventDefault(); e.stopImmediatePropagation(); }
    else if (/^Key|^Digit/.test(e.code)) e.stopImmediatePropagation();   // no place / mode shortcuts while flying
  }, true);
  addEventListener("keyup", (e) => { if (e.key === "Shift") keys.delete("fast"); const k = FLY_KEYS[e.code]; if (k) keys.delete(k); }, true);
  addEventListener("blur", () => keys.clear());
  for (const b of hud.querySelectorAll("[data-k]")) {
    const k = b.dataset.k;
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.add(k); b.setPointerCapture?.(e.pointerId); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => pad.delete(k));
  }
  $h("#dh-exit").addEventListener("click", () => exit());
  tip.addEventListener("click", () => enter());

  // with a mouse the pointer is captured while flying, so just moving the mouse turns the drone;
  // Esc lets it go and hands the view back. Touch screens drag to look instead.
  let locked = false;
  const fineMouse = matchMedia("(pointer: fine)").matches;
  const lock = () => { if (!fineMouse || !canvas.requestPointerLock) return; try { const r = canvas.requestPointerLock(); r?.catch?.(() => {}); } catch {} };
  document.addEventListener("pointerlockchange", () => {
    const now = document.pointerLockElement === canvas;
    if (locked && !now && phase === "flying") exit();
    locked = now;
    hud.classList.toggle("locked", now);
  });
  // holding a mouse button down while flying is the boost
  let held = false;
  document.addEventListener("mousedown", () => { if (phase === "flying") held = true; });
  document.addEventListener("mouseup", () => { held = false; });
  document.addEventListener("mousemove", (e) => {
    if (phase !== "flying" || !locked) return;
    yaw -= e.movementX * 0.0024;
    pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0024, -1.45, 1.2);
  });

  // drag to look while flying (touch, or no pointer lock); a click on the docked drone takes its camera
  let down = null, look = null;
  const ndc = new THREE.Vector2(), pick = new THREE.Raycaster();
  const onDrone = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pick.setFromCamera(ndc, camera);
    return group.visible && pick.intersectObject(group, true).length > 0;
  };
  canvas.addEventListener("pointerdown", (e) => {
    down = [e.clientX, e.clientY];
    if (phase === "flying") { if (!locked) lock(); look = [e.clientX, e.clientY]; e.stopImmediatePropagation(); }
  }, true);
  canvas.addEventListener("pointermove", (e) => {
    if (phase === "flying") {
      e.stopImmediatePropagation();
      if (look && e.buttons && !locked) {
        yaw -= (e.clientX - look[0]) * 0.0038;
        pitch = THREE.MathUtils.clamp(pitch - (e.clientY - look[1]) * 0.0038, -1.45, 1.2);
        look = [e.clientX, e.clientY];
      }
      return;
    }
    if (phase === "docked" && !gone && !e.buttons) canvas.classList.toggle("drone-hover", onDrone(e));
  }, true);
  canvas.addEventListener("pointerup", (e) => {
    look = null;
    if (phase === "flying") { e.stopImmediatePropagation(); return; }
    if (phase === "docked" && !gone && down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && onDrone(e)) { e.stopImmediatePropagation(); enter(); }
  }, true);

  // ---- modes
  function enter() {
    if (phase === "flying") return;
    saved.pos.copy(camera.position); saved.target.copy(controls.target); saved.mode = director.mode;
    director.kill();
    director.mode = "drone";
    controls.enabled = false;
    buildColliders();
    // start where the drone hovers, looking the way the view looks; never inside anything
    const want = dockPose(V.clone(), Q.clone());
    const dir = want.clone().sub(camera.position), len = dir.length(); dir.normalize();
    const h = cast(near(camera.position, len + 2), camera.position, dir, len);
    pos.copy(h ? camera.position.clone().addScaledVector(dir, Math.max(0, h.d - R * 1.5)) : want);
    at.room = guard.rooms.locate(camera.position);
    if (at.room) pos.copy(camera.position); else pos.y = Math.max(pos.y, groundY(pos.x, pos.z) + 2);
    E.setFromQuaternion(camera.quaternion, "YXZ");
    yaw = E.y; pitch = THREE.MathUtils.clamp(E.x, -1.2, 0.6); roll = 0;
    vel.set(0, 0, 0);
    camFrom.copy(camera.position); qFrom.copy(camera.quaternion);
    enterT = 0;
    phase = "flying";
    group.visible = false;
    tip.hidden = true;
    hud.hidden = false;
    document.body.classList.add("drone-mode");
    lock();
    soundOn();
    canvas.classList.remove("drone-hover");
  }
  function exit() {
    if (phase !== "flying") return;
    phase = "docked";
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    returnT = 1.6;
    keys.clear(); pad.clear(); held = false;
    soundOff();
    hud.hidden = true;
    document.body.classList.remove("drone-mode");
    group.visible = true;
    group.position.copy(camera.position);   // the drone leaves from where its camera was
    // hand the view back smoothly: aim the orbit target ahead, then fly back to where the view was
    V.set(0, 0, -1).applyQuaternion(camera.quaternion);
    controls.target.copy(camera.position).addScaledVector(V, 25);
    director.mode = saved.mode === "drone" ? "airport" : saved.mode;
    controls.enabled = true;
    director.flyTo(saved.pos, saved.target, 1.6);
  }

  // ---- per frame
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), want = new THREE.Vector3(), dockP = new THREE.Vector3(), dockQ = new THREE.Quaternion();
  const ptA = new THREE.Vector3(), ptB = new THREE.Vector3(), ptC = new THREE.Vector3();
  const back = () => camera.position.distanceTo(controls.target);
  function update(dt) {
    t += dt;
    if (phase === "docked") {
      if (back() > FAR) leaving = true;
      else if (leaving && back() < NEAR && director.motion !== "flight") leaving = false;
      gone = Math.min(1, Math.max(0, gone + (leaving ? dt : -dt) / 1.5));
      group.visible = gone < 1;
    }
    for (const r of rotors) r.hub.rotation.y += r.dir * dt * (phase === "idle" ? 0 : 55);
    const blink = (t % 1.2) < 0.12;
    ledF.color.setHex(blink ? 0xb8ffd0 : 0x2fd06a); ledB.color.setHex((t + 0.6) % 1.2 < 0.12 ? 0xffc0c0 : 0xd02a2a);

    if (phase === "intro") {
      // a pass across the area, out of the distance and up to the corner of the view (in screen space, so it reads
      // the same whatever the camera is doing)
      introT = (performance.now() - introStart) / 1000;   // wall clock, so slow frames do not stretch it
      const u = Math.min(1, introT / 7), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      screenPoint(-1.35, 0.05, 70, ptA); screenPoint(-0.1, 0.45, 34, ptB); dockPose(ptC, dockQ);
      lastPos.copy(group.position);
      group.position.set(0, 0, 0).addScaledVector(ptA, (1 - e) * (1 - e)).addScaledVector(ptB, 2 * e * (1 - e)).addScaledVector(ptC, e * e);
      // face where it is going, nose down a little; turn to its waiting pose at the end
      const v = V.copy(group.position).sub(lastPos);
      if (v.lengthSq() > 1e-6) {
        const q = Q.setFromEuler(E.set(-0.05, Math.atan2(-v.x, -v.z), 0, "YXZ"));   // level, just a hint of nose-down
        group.quaternion.slerp(q, Math.min(1, dt * 4));
      }
      if (u > 0.8) group.quaternion.slerp(dockQ, (u - 0.8) / 0.2);
      if (u >= 1) phase = "docked";
    } else if (phase === "docked") {
      dockPose(dockP, dockQ);
      if (returnT > 0) {
        returnT -= dt;
        const k = 1 - Math.exp(-dt * 3.5);
        group.position.lerp(dockP, returnT > 0 ? k : 1);
        group.quaternion.slerp(dockQ, returnT > 0 ? k : 1);
      } else { group.position.copy(dockP); group.quaternion.copy(dockQ); }
      // the tip sits under it
      V.copy(group.position).project(camera);
      tip.hidden = returnT > 0 || gone > 0 || V.z > 1;
      tip.style.left = `${((V.x + 1) / 2) * innerWidth}px`;
      tip.style.top = `${((1 - V.y) / 2) * innerHeight + 34}px`;
    } else if (phase === "flying") {
      // input → wanted velocity (level forward / right, plus up)
      const has = (k) => keys.has(k) || pad.has(k);
      const near = at.room ? (guard.rooms.roofed(at.room, pos) ? 0.4 : 0.7) : 1;
      const sp = (keys.has("fast") || held ? 40 : 14) * near;   // Shift or a held mouse button: fast
      // forward is where the camera looks: looking up and going forward climbs, looking down dives (back: the opposite)
      fwd.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      want.set(0, 0, 0)
        .addScaledVector(fwd, (has("f") ? 1 : 0) - (has("b") ? 1 : 0))
        .addScaledVector(right, (has("r") ? 1 : 0) - (has("l") ? 1 : 0));
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(sp);
      want.y += ((has("u") ? 1 : 0) - (has("d") ? 1 : 0)) * sp * 0.6;
      vel.lerp(want, 1 - Math.exp(-dt * 3.2));
      // move without passing through anything; keep above the ground and inside the world
      if ((collT -= dt) <= 0) { collT = 1.5; buildColliders(); }
      if (!guard.fly(at, pos, vel, dt)) {
        const step = V.copy(vel).multiplyScalar(dt).clone();
        sweep(pos, step);
        const up = guard.rise(pos, vel, dt);
        if (up > 0) { pos.y += up; if (vel.y < 0) vel.y = 0; }
        const gy = groundY(pos.x, pos.z) + R + 0.4;
        if (pos.y < gy) { pos.y = gy; if (vel.y < 0) vel.y = 0; }
      }
      pos.y = Math.min(pos.y, 320);
      const rr = Math.hypot(pos.x - 150, pos.z + 60);
      if (rr > 760) { pos.x = 150 + (pos.x - 150) * 760 / rr; pos.z = -60 + (pos.z + 60) * 760 / rr; }
      // camera: the drone's own, banking a touch into turns and strafes
      roll += (-vel.dot(right) * 0.012 - roll) * Math.min(1, dt * 4);
      E.set(pitch, yaw, roll, "YXZ");
      enterT = Math.min(1, enterT + dt / 1.1);
      const k = enterT < 1 ? 1 - Math.pow(1 - enterT, 3) : 1;
      camera.position.lerpVectors(camFrom, pos, k);
      camera.quaternion.slerpQuaternions(qFrom, Q.setFromEuler(E), k);
      group.position.copy(pos);
      // HUD read-outs
      $h("#dh-alt").textContent = Math.max(0, Math.round(pos.y - groundY(pos.x, pos.z)));
      $h("#dh-spd").textContent = Math.round(vel.length() * 3.6);
      soundUpdate(vel.length(), vel.y, sp > 20 * near);
      $h("#dh-hdg").textContent = Math.round(((-yaw * 180) / Math.PI % 360 + 360) % 360);
      bumped = Math.max(0, bumped - dt);
      $h("#dh-bump").style.opacity = String(bumped * 2);
    }
  }

  return {
    root,
    get active() { return phase === "flying"; },
    get phase() { return phase; },
    /** Fly in over the area, then wait at the top right. */
    intro() { if (back() > FAR) { phase = "docked"; gone = 1; leaving = true; return; } phase = "intro"; introT = 0; introStart = performance.now(); group.visible = true; },
    /** Straight to the corner (no fly-in). */
    dock() { phase = "docked"; group.visible = true; },
    enter, exit, update,
  };
}
