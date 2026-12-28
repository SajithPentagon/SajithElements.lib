// Camera director: isometric overview, GSAP fly-to section focus with floor highlight, a looping
// cinematic tour, a follow camera that rides one bottle -> its carton -> its pallet -> its truck,
// and a scroll-driven journey through the plant. Orbit / zoom / pan stay available in free modes.
import * as THREE from "three";
import gsap from "gsap";
import { OVERVIEW, SECTIONS, BUILDING } from "./layout.js";

const v3 = (a) => new THREE.Vector3(...a);

export class CameraDirector {
  constructor({ camera, controls, sim, shipping, highlight, guard, onSection, onFollow }) {
    this.guard = guard;
    this.camera = camera;
    this.controls = controls;
    this.sim = sim;
    this.shipping = shipping;
    this.highlight = highlight;
    this.onSection = onSection || (() => {});
    this.onFollow = onFollow || (() => {});
    this.mode = "overview";
    this.tween = null;
    this.tour = null;
    this.follow = { obj: null, kind: null, last: new THREE.Vector3(), has: false, t: 0, sph: null, drag: false, hold: 0 };
    // grabbing the view in follow mode pauses the cinematic moves; they resume 3 s after letting go
    controls.addEventListener("start", () => { this.follow.drag = true; });
    controls.addEventListener("end", () => { this.follow.drag = false; this.follow.hold = 3; });
    this.journey = { u: 0, goal: 0 };
    const pts = [OVERVIEW, ...SECTIONS, OVERVIEW];
    this.jPos = new THREE.CatmullRomCurve3(pts.map((p) => v3(p.pos)), false, "centripetal");
    this.jTgt = new THREE.CatmullRomCurve3(pts.map((p) => v3(p.target)), false, "centripetal");
    this._tmp = new THREE.Vector3();
  }

  /** Overview camera along the OVERVIEW viewing direction, pulled in until the building just fills the
   *  viewport at the current aspect ratio (small margin), so the plant reads full screen on any window. */
  overview() {
    const B = BUILDING, t = new THREE.Vector3((B.x0 + B.x1) / 2 + 1.5, 9, (B.z0 + B.z1) / 2);
    const dir = v3(OVERVIEW.pos).sub(v3(OVERVIEW.target)).normalize();
    const cam = this.camera.clone(), corners = [];
    for (const x of [B.x0 - 1, B.x1 + 4]) for (const y of [0, B.wallH]) for (const z of [B.z0 - 1, B.z1 + 1]) corners.push(new THREE.Vector3(x, y, z));
    for (const x of [-9.5, 5.8]) corners.push(new THREE.Vector3(x, B.wallH + 20, -9.5));      // the chimneys
    const fits = (d) => {
      cam.position.copy(t).addScaledVector(dir, d);
      cam.lookAt(t);
      cam.updateMatrixWorld();
      return corners.every((c) => { const p = c.clone().project(cam); return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.93; });
    };
    let lo = 10, hi = 400;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    const pos = t.clone().addScaledVector(dir, hi);
    return { pos: pos.toArray(), target: t.toArray() };
  }

  kill() {
    this.world?.stop();                       // the Virtual Tour (world-tour.js)
    (this.lehrStation || this.sim.stations.find((st) => st.key === "lehr"))?.setXray(false);
    this.tween?.kill();
    this.tween = null;
    this.tour?.kill();
    this.tour = null;
    this.controls.enabled = true;
    this.controls.enableZoom = true;
  }

  /** What moves the camera right now, for the guard that keeps it out of things (see camera-guard.js). */
  get motion() {
    if (this.world) return this.world.held ? "free" : "flight";
    if (this.tour || (this.tween && this.tween.totalProgress() < 1)) return "flight";
    if (this.mode === "scroll") return "path";
    // following a product: through the annealing tunnel it looks in at the windows from right beside it
    if (this.mode === "follow" && this.follow.sph) return this.enclosed ? "off" : "path";
    return "free";
  }

  /** Smooth flight of camera position + orbit target, up and over whatever stands in between. */
  flyTo(pos, target, dur = 2.2, onComplete) {
    // out of a building and into one through its door
    const here = this.camera.position, there = v3(pos), out = this.guard?.way(here, there) ?? [], back = this.guard?.way(there, here) ?? [];
    if (out.length) return this.follow3([here.clone(), ...out.map(v3)], this.controls.target.clone(), null, () => this.flyTo(pos, target, dur, onComplete));
    if (back.length) return this.flyTo(back[2], back[0], dur, () => this.follow3([v3(back[2]), v3(back[1]), v3(back[0]), there], v3(back[0]), v3(target), onComplete));
    this.tween?.kill();
    const s = { k: 0 };
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone();
    const p1 = v3(pos), t1 = v3(target);
    const lift = Math.min(8, p0.distanceTo(p1) * 0.18), hop = (k) => Math.sin(k * Math.PI) * lift;
    const over = this.guard?.arc(p0, p1, hop);
    this.tween = gsap.to(s, {
      k: 1, duration: dur, ease: "power2.inOut",
      onUpdate: () => {
        this.camera.position.lerpVectors(p0, p1, s.k);
        this.camera.position.y += hop(s.k) + (over ? over(s.k) : 0);
        this.controls.target.lerpVectors(t0, t1, s.k);
      },
      onComplete,
    });
    return this.tween;
  }

  /** Through a door: along the points, looking from `look` over the way ahead to `end` (or on ahead, if there is none). */
  follow3(pts, look, end, onComplete) {
    this.tween?.kill();
    const way = new THREE.CatmullRomCurve3(pts, false, "centripetal"), s = { k: 0 }, ahead = new THREE.Vector3(), dir = new THREE.Vector3(), p = new THREE.Vector3();
    const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    this.tween = gsap.to(s, {
      k: 1, duration: Math.min(4.5, Math.max(1.4, way.getLength() / 6)), ease: "sine.inOut",
      onUpdate: () => {
        way.getPointAt(s.k, p); way.getTangentAt(s.k, dir); dir.y *= 0.3;
        ahead.copy(p).addScaledVector(dir.normalize(), 9); ahead.y -= 0.9;
        this.camera.position.copy(p);
        this.controls.target.copy(look).lerp(ahead, smooth(0, 0.35, s.k));
        if (end) this.controls.target.lerp(end, smooth(0.45, 1, s.k));
      },
      onComplete,
    });
    return this.tween;
  }

  setMode(mode, opts = {}) {
    this.kill();
    this.mode = mode;
    if (mode !== "follow") this.follow.obj = null;
    if (mode === "overview") {
      this.highlight.hide();
      this.onSection(null);
      const ov = this.overview();
      this.flyTo(ov.pos, ov.target, 2.2);
    } else if (mode === "tour") this.startTour(opts);
    else if (mode === "follow") this.startFollow();
    else if (mode === "scroll") {
      this.controls.enableZoom = false;
      this.journey.goal = this.journey.u = 0;
      const ov = this.overview();
      this.flyTo(ov.pos, ov.target, 1.4);
      this.onSection(null);
    }
  }

  focus(key) {
    const sec = SECTIONS.find((s) => s.key === key);
    if (!sec) return;
    this.kill();
    this.mode = "focus";
    this.highlight.show(key);
    this.onSection(sec);
    this.flyTo(sec.pos, sec.target, 2.0);
  }

  /** Closer to a spot that was double-clicked (see zoom.js); from there the view is the user's own. */
  zoomTo(pos, target, dur) {
    this.kill();
    if (this.mode !== "airport") this.mode = "free";
    this.follow.obj = null;
    this.highlight.hide();
    this.flyTo(pos, target, dur);
  }

  // ---------------------------------------------------------------- cinematic tour
  /** Looping cinematic tour. With intro, it starts from a high establishing shot, zooms straight into
   *  section A, and the overview shot comes after H instead of first. */
  startTour({ intro = false } = {}) {
    if (intro) {
      // establishing shot: further out and higher than the overview, slightly rotated
      // start on the overview framed so the plant fills the screen
      const ov = this.overview();
      this.camera.position.set(...ov.pos);
      this.controls.target.set(...ov.target);
      this.camera.lookAt(this.controls.target);
    }
    const st = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, a: 0, k: 0 };
    let over = null;
    const cp = this.camera.position, ct = this.controls.target;
    Object.assign(st, { px: cp.x, py: cp.y, pz: cp.z, tx: ct.x, ty: ct.y, tz: ct.z });
    this.controls.enabled = false;
    const tl = gsap.timeline({ repeat: -1, onUpdate: () => {
      const t = this._tmp.set(st.tx, st.ty, st.tz);
      const off = new THREE.Vector3(st.px - st.tx, st.py - st.ty, st.pz - st.tz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, st.a);
      this.camera.position.copy(t).add(off);
      if (over && st.k < 1) this.camera.position.y += over(st.k);
      this.controls.target.copy(t);
    } });
    const shot = (p, t, key, fly, dwell, swing) => {
      tl.to(st, { px: p[0], py: p[1], pz: p[2], tx: t[0], ty: t[1], tz: t[2], a: 0, duration: fly, ease: "power2.inOut",
        onStart: () => {
          over = this.guard?.arc(this.camera.position.clone(), v3(p));   // climb over what is between this shot and the last
          const sec = SECTIONS.find((s) => s.key === key);
          if (sec) this.highlight.show(key); else this.highlight.hide();
          this.onSection(sec || null);
        } });
      tl.fromTo(st, { k: 0 }, { k: 1, duration: fly, ease: "power2.inOut", immediateRender: false }, "<");
      tl.to(st, { a: swing, duration: dwell, ease: "sine.inOut" });
    };
    const ov = this.overview();
    if (!intro) shot(ov.pos, ov.target, null, 2.5, 3.5, 0.25);
    SECTIONS.forEach((s, i) => shot(s.pos, s.target, s.key, intro && i === 0 ? 4.6 : 3.4, 5.0, s.key === "shipping" ? -0.35 : 0.3));
    if (intro) shot(ov.pos, ov.target, null, 3.0, 3.5, 0.25);
    if (intro) tl.delay(1.4); // let the loader fade and hold the full-plant view a moment
    this.tour = tl;
  }

  // ---------------------------------------------------------------- follow one product through the plant
  startFollow() {
    const line = this.sim.mainLine.items;
    // the newest good bottle that has just left the IS machine
    let pick = null;
    for (const b of line) if (!b.defective && b.s < 7) pick = b;
    pick = pick || line.find((b) => !b.defective) || null;
    this.follow.obj = pick;
    this.follow.kind = "bottle";
    this.follow.has = false;
    this.follow.sph = null;
    this.follow.t = Math.random() * 40;   // a different camera rhythm each time
    this.highlight.hide();
    this.onSection(null);
    if (!pick) return;
    const p = pick.pos;
    this.flyTo([p.x + 2.2, p.y + 1.6, p.z + 3.0], [p.x, p.y + 0.15, p.z], 1.8, () => { this.follow.has = false; });
  }
  /** Resolve the followed product to a world point, walking bottle -> carton -> pallet -> truck. */
  followPoint(out) {
    const f = this.follow;
    let o = f.obj;
    if (!o) return null;
    if (f.kind === "bottle" && o.dead) {
      if (o.carton) { f.obj = o = o.carton; f.kind = "carton"; } else return null;
    }
    if (f.kind === "carton" && o.pallet && o.stage === "pallet") { f.obj = o = o.pallet; f.kind = "pallet"; }
    if (f.kind === "pallet" && o.truck && o.stage === "truck") { f.obj = o = o.truck; f.kind = "truck"; }
    if ((f.kind === "carton" || f.kind === "pallet") && o.stage === "shipped") return null;
    if (f.kind === "truck") {
      if (o.state === "away") return null;
      return out.copy(o.g.position).add(this._tmp.set(2.6, 2.2, 0));
    }
    out.copy(o.pos);
    out.y += f.kind === "bottle" ? 0.15 : f.kind === "carton" ? 0.2 : 0.5;
    return out;
  }
  describeFollow() {
    const f = this.follow, o = f.obj;
    if (!o) return "";
    if (f.kind === "bottle") {
      const S = this.sim.paths.S;
      let st = "Hot bottle in the mould";
      if (o.stage === "line") {
        const s = o.s;
        st = s < S.lehr0 ? "Red-hot bottle leaving the IS machine" : s < S.lehr1 ? "Annealing in the lehr" : s < S.insp1 + 0.3 ? "Vision inspection" : s < S.lab0 ? "Heading to the labeller" : s < S.lab1 + 0.2 ? "Label wrapping" : "Queuing for the packing robot";
      } else if (o.stage === "robot") st = "Picked by the packing robot";
      else if (o.stage === "carton") st = "Packed in a carton";
      else if (o.stage === "push" || o.stage === "reject" || o.stage === "fall" || o.stage === "bin") st = "Rejected → cullet";
      return `Bottle #${o.id} · ${st}`;
    }
    if (f.kind === "carton") return `Carton #${o.id} · ${o.sealed ? (o.stage === "robot" ? "Palletising robot" : o.stage === "pallet" ? "On the pallet" : "Sealed, to palletising") : "Sealing"}`;
    if (f.kind === "pallet") return `Pallet #${o.id} · ${o.stage === "forklift" ? "Forklift to the dock" : o.wrapped ? "Wrapped, awaiting pickup" : o.wrapT ? "Stretch wrapping" : "Palletising"}`;
    return `Truck · ${o.state === "docked" ? "Loading" : "Departing to the customer"}`;
  }

  /** Cinematic follow: slowly breathing zoom, a camera that rises and dips, and an orbit that wanders
   *  around the product and now and then reverses, so every part of its journey is seen from many sides. */
  cinematicFollow(dt) {
    const f = this.follow, cam = this.camera, tgt = this.controls.target;
    const off = this._off || (this._off = new THREE.Vector3());
    off.copy(cam.position).sub(tgt);
    if (!f.sph) f.sph = new THREE.Spherical().setFromVector3(off);   // pick up from wherever the camera is
    const t = (f.t += dt), sph = f.sph, ease = Math.min(1, dt * 0.9);
    // zoom range per product: close-up to wide
    // inside the annealing lehr (cooling tunnel) the bottle is only visible through the row of windows on
    // the front (+Z) side: drop low on that side and look in through the glass, drifting left and right
    const S = this.sim.paths.S, o = f.obj;
    const enclosed = f.kind === "bottle" && o.stage === "line" && o.s > S.lehr0 + 0.2 && o.s < S.lehr1 - 0.2;
    this.lehrStation = this.lehrStation || this.sim.stations.find((st) => st.key === "lehr");
    this.lehrStation?.setXray(enclosed);
    this.enclosed = enclosed;
    let thErr = 0;
    if (enclosed) {
      const want = 0.45 * Math.sin(t * 0.23);
      thErr = Math.atan2(Math.sin(want - sph.theta), Math.cos(want - sph.theta));
    }
    const [rMin, rMax] = enclosed ? [1.6, 3.0] : { bottle: [1.3, 4.6], carton: [2.0, 5.5], pallet: [3.8, 9], truck: [10, 22] }[f.kind];
    // while swinging round to the window side, stay high so the camera passes over the tunnel, not through it
    const lift = enclosed ? Math.min(1, Math.abs(thErr) / 0.6) : 0;
    const [eMin, eMax] = enclosed ? [4 + 56 * lift, 14 + 56 * lift] : [8, 55];
    const z = THREE.MathUtils.clamp(0.5 + 0.32 * Math.sin(t * 0.21 + 1.3) + 0.18 * Math.sin(t * 0.53 + 2.1), 0, 1);
    sph.radius += (rMin + (rMax - rMin) * z - sph.radius) * ease;
    // height: from near floor level (8 deg) up to a high look-down (55 deg)
    const e = THREE.MathUtils.clamp(0.5 + 0.35 * Math.sin(t * 0.17 + 0.4) + 0.15 * Math.sin(t * 0.41), 0, 1);
    const phiWant = Math.PI / 2 - THREE.MathUtils.degToRad(eMin + (eMax - eMin) * e);
    sph.phi += (phiWant - sph.phi) * ease;
    // direction: orbit speed drifts between turning one way and the other
    if (enclosed) {
      // only swing round once the camera has climbed high enough to clear the tunnel roof
      const elev = 90 - THREE.MathUtils.radToDeg(sph.phi);
      if (lift < 0.3 || elev > eMin - 12) sph.theta += thErr * Math.min(1, dt * 1.2);
    }
    else sph.theta += (0.34 * Math.sin(t * 0.12 + 0.6) + 0.1 * Math.sin(t * 0.37)) * dt;
    off.setFromSpherical(sph);
    const p = this._tmp.copy(tgt).add(off);
    // stay above the floor and, until the truck leaves, inside the building
    let clamped = false;
    const minY = Math.max(0.35, tgt.y + 0.15);
    if (p.y < minY) { p.y = minY; clamped = true; }
    if (f.kind !== "truck") {
      const B = BUILDING, m = 0.6;
      const x = THREE.MathUtils.clamp(p.x, B.x0 + m, B.x1 - m), zz = THREE.MathUtils.clamp(p.z, B.z0 + m, B.z1 - m);
      if (x !== p.x || zz !== p.z) { p.x = x; p.z = zz; clamped = true; }
    }
    if (clamped) { const th = sph.theta; sph.setFromVector3(off.copy(p).sub(tgt)); sph.theta = th + Math.atan2(Math.sin(sph.theta - th), Math.cos(sph.theta - th)); }
    cam.position.copy(p);
  }

  // ---------------------------------------------------------------- per frame
  wheel(dy) {
    if (this.mode !== "scroll") return false;
    this.journey.goal = THREE.MathUtils.clamp(this.journey.goal + dy * 0.00032, 0, 1);
    return true;
  }
  update(dt) {
    if (this.world) return this.world.update(dt);
    if (this.mode === "follow" && this.follow.obj) {
      const p = this.followPoint(this._p || (this._p = new THREE.Vector3()));
      if (!p) { this.startFollow(); return; }
      if (!this.tween?.isActive()) {
        // move camera + orbit target together so the target closes in on the product (no lasting lag),
        // and the user can still orbit around it
        const d = this._tmp.copy(p).sub(this.controls.target).multiplyScalar(Math.min(1, dt * 6));
        const lim = this.follow.kind === "truck" ? 4 : 1.5;
        if (d.length() > lim) d.setLength(lim);
        this.camera.position.add(d);
        this.controls.target.add(d);
        const f = this.follow;
        if (f.drag || f.hold > 0) {
          // the user is looking around: just ride along, keeping a sensible distance
          f.hold -= dt;
          f.sph = null;
          const want = { bottle: 3.6, carton: 4.2, pallet: 6.5, truck: 16 }[f.kind];
          const off = this.camera.position.clone().sub(this.controls.target);
          const len = off.length();
          off.setLength(len + (want - len) * Math.min(1, dt * 1.2));
          this.camera.position.copy(this.controls.target).add(off);
        } else this.cinematicFollow(dt);
      }
      this.onFollow(this.describeFollow());
    }
    if (this.mode === "scroll") {
      const j = this.journey;
      j.u += (j.goal - j.u) * Math.min(1, dt * 3);
      if (!this.tween?.isActive()) {
        this.jPos.getPoint(j.u, this.camera.position);
        this.jTgt.getPoint(j.u, this.controls.target);
      }
      const n = SECTIONS.length + 1;
      const idx = Math.round(j.u * n) - 1;
      const sec = SECTIONS[idx] || null;
      if (sec !== this._jsec) {
        this._jsec = sec;
        this.onSection(sec);
        if (sec) this.highlight.show(sec.key); else this.highlight.hide();
      }
    }
  }
}
