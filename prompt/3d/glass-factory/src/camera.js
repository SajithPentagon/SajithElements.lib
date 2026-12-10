// Camera director: isometric overview, GSAP fly-to section focus with floor highlight, a looping
// cinematic tour, a follow camera that rides one bottle -> its carton -> its pallet -> its truck,
// and a scroll-driven journey through the plant. Orbit / zoom / pan stay available in free modes.
import * as THREE from "three";
import gsap from "gsap";
import { OVERVIEW, SECTIONS, BUILDING } from "./layout.js";

const v3 = (a) => new THREE.Vector3(...a);

export class CameraDirector {
  constructor({ camera, controls, sim, shipping, highlight, onSection, onFollow }) {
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
    this.follow = { obj: null, kind: null, last: new THREE.Vector3(), has: false };
    this.journey = { u: 0, goal: 0 };
    const pts = [OVERVIEW, ...SECTIONS, OVERVIEW];
    this.jPos = new THREE.CatmullRomCurve3(pts.map((p) => v3(p.pos)), false, "centripetal");
    this.jTgt = new THREE.CatmullRomCurve3(pts.map((p) => v3(p.target)), false, "centripetal");
    this._tmp = new THREE.Vector3();
  }

  /** Overview camera along the OVERVIEW viewing direction, pulled in until the building just fills the
   *  viewport at the current aspect ratio (small margin), so the plant reads full screen on any window. */
  overview() {
    const B = BUILDING, t = new THREE.Vector3((B.x0 + B.x1) / 2 + 1.5, 2, (B.z0 + B.z1) / 2);
    const dir = v3(OVERVIEW.pos).sub(v3(OVERVIEW.target)).normalize();
    const cam = this.camera.clone(), corners = [];
    for (const x of [B.x0 - 1, B.x1 + 4]) for (const y of [0, B.wallH]) for (const z of [B.z0 - 1, B.z1 + 1]) corners.push(new THREE.Vector3(x, y, z));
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
    this.tween?.kill();
    this.tween = null;
    this.tour?.kill();
    this.tour = null;
    this.controls.enabled = true;
    this.controls.enableZoom = true;
  }

  /** Smooth flight of camera position + orbit target. */
  flyTo(pos, target, dur = 2.2, onComplete) {
    this.tween?.kill();
    const s = { k: 0 };
    const p0 = this.camera.position.clone(), t0 = this.controls.target.clone();
    const p1 = v3(pos), t1 = v3(target);
    // arc up a little over long flights so the camera never clips through machines
    const lift = Math.min(8, p0.distanceTo(p1) * 0.18);
    this.tween = gsap.to(s, {
      k: 1, duration: dur, ease: "power2.inOut",
      onUpdate: () => {
        this.camera.position.lerpVectors(p0, p1, s.k);
        this.camera.position.y += Math.sin(s.k * Math.PI) * lift;
        this.controls.target.lerpVectors(t0, t1, s.k);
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
    const st = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, a: 0 };
    const cp = this.camera.position, ct = this.controls.target;
    Object.assign(st, { px: cp.x, py: cp.y, pz: cp.z, tx: ct.x, ty: ct.y, tz: ct.z });
    this.controls.enabled = false;
    const tl = gsap.timeline({ repeat: -1, onUpdate: () => {
      const t = this._tmp.set(st.tx, st.ty, st.tz);
      const off = new THREE.Vector3(st.px - st.tx, st.py - st.ty, st.pz - st.tz).applyAxisAngle(THREE.Object3D.DEFAULT_UP, st.a);
      this.camera.position.copy(t).add(off);
      this.controls.target.copy(t);
    } });
    const shot = (p, t, key, fly, dwell, swing) => {
      tl.to(st, { px: p[0], py: p[1], pz: p[2], tx: t[0], ty: t[1], tz: t[2], a: 0, duration: fly, ease: "power2.inOut",
        onStart: () => {
          const sec = SECTIONS.find((s) => s.key === key);
          if (sec) this.highlight.show(key); else this.highlight.hide();
          this.onSection(sec || null);
        } });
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

  // ---------------------------------------------------------------- per frame
  wheel(dy) {
    if (this.mode !== "scroll") return false;
    this.journey.goal = THREE.MathUtils.clamp(this.journey.goal + dy * 0.00032, 0, 1);
    return true;
  }
  update(dt) {
    if (this.mode === "follow" && this.follow.obj) {
      const p = this.followPoint(this._p || (this._p = new THREE.Vector3()));
      if (!p) { this.startFollow(); return; }
      if (!this.tween?.isActive()) {
        if (!this.follow.has) { this.follow.last.copy(p); this.follow.has = true; }
        // translate camera + orbit target with the product, so the user can still orbit around it
        const d = this._tmp.copy(p).sub(this.follow.last);
        const lim = this.follow.kind === "truck" ? 4 : 1.5;
        if (d.length() > lim) {
          d.setLength(lim);
        }
        this.camera.position.add(d);
        this.controls.target.add(d);
        this.follow.last.add(d);
        // keep a sensible distance as the product changes from bottle to truck
        const want = { bottle: 3.6, carton: 4.2, pallet: 6.5, truck: 16 }[this.follow.kind];
        const off = this.camera.position.clone().sub(this.controls.target);
        const len = off.length();
        off.setLength(len + (want - len) * Math.min(1, dt * 1.2));
        this.camera.position.copy(this.controls.target).add(off);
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
