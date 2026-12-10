// Production simulation: deterministic fixed-substep clock, the main bottle conveyor, shared
// instance pools (bottles, sealed cartons, pallets) and the per-frame update of every station.
// The stations own their machines; the simulation owns time, the main line and the stats.
import * as THREE from "three";
import { AccumLine } from "./conveyor.js";
import { BottleSystem } from "./bottles.js";
import { InstancedAsset, HIDDEN } from "./assets.js";
import { PRODUCTION, PALLET, CARTON } from "./layout.js";
import { smooth, clamp } from "./util.js";

const MAX_STEP = 1 / 30;

export class Simulation {
  constructor({ assets, mats, paths }) {
    this.paths = paths;
    this.mats = mats;
    this.time = 0;
    this.speed = 1.5;
    this.paused = false;
    this.bottles = new BottleSystem(assets, mats, 480);
    this.mainLine = new AccumLine(paths.main, { speed: PRODUCTION.lineSpeed, pitch: PRODUCTION.queuePitch, endS: paths.S.end });
    this.closedCartons = new InstancedAsset(assets.models.carton_closed, 520);
    this.pallets = new InstancedAsset(assets.models.pallet, 56);
    this.stats = { formed: 0, formedLog: [], rejected: 0, packed: 0, cartons: 0, pallets: 0, trucks: 0 };
    this.stations = [];
    this.group = new THREE.Group();
    this.group.name = "products";
    this.group.add(this.bottles.group, this.closedCartons.group, this.pallets.group);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._one = new THREE.Vector3(1, 1, 1);
    this._up = new THREE.Vector3(0, 1, 0);
    this.freeFilm = () => {};
  }

  add(station) {
    this.stations.push(station);
    return station;
  }
  station(key) {
    return this.stations.find((s) => s.key === key);
  }

  // ---------------------------------------------------------------- instance helpers
  setCarton(i, pos, yaw) {
    if (i === null || i === undefined) return;
    this.closedCartons.set(i, this._m.compose(pos, this._q.setFromAxisAngle(this._up, yaw), this._one));
  }
  setPallet(i, pos, yaw) {
    if (i === null || i === undefined) return;
    this.pallets.set(i, this._m.compose(pos, this._q.setFromAxisAngle(this._up, yaw), this._one));
  }
  hidePallet(i) {
    this.pallets.set(i, HIDDEN);
  }
  /** A pallet with its carton load and stretch film, from p.pos / p.yaw. */
  renderPallet(p) {
    this.setPallet(p.inst, p.pos, p.yaw);
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw), v = this._v;
    for (const e of p.cartons) {
      const l = e.local;
      v.set(p.pos.x + l.x * c + l.z * s, p.pos.y + l.y, p.pos.z - l.x * s + l.z * c);
      e.c.pos.copy(v);
      e.c.yaw = p.yaw;
      this.setCarton(e.c.inst, v, p.yaw);
    }
    if (p.film) {
      p.film.visible = p.filmH > 0.001;
      p.film.position.set(p.pos.x, p.pos.y + PALLET.h - 0.01, p.pos.z);
      p.film.rotation.y = p.yaw;
      p.film.scale.y = Math.max(0.001, p.filmH * (2 * CARTON.h + 0.035));
    }
  }
  disposePallet(p) {
    for (const e of p.cartons) {
      this.closedCartons.release(e.c.inst);
      e.c.inst = null;
      e.c.stage = "shipped";
    }
    p.cartons.length = 0;
    this.pallets.release(p.inst);
    p.inst = null;
    p.stage = "shipped";
    if (p.film) this.freeFilm(p.film);
    p.film = null;
  }

  // ---------------------------------------------------------------- main line state
  /** Position, temperature, spin and label progress of every bottle on the main conveyor. */
  updateMainLine() {
    const S = this.paths.S, path = this.paths.main;
    for (const b of this.mainLine.items) {
      const s = b.s;
      path.pointAt(s, b.pos);
      b.heat = s < S.lehr0 ? 1 - 0.08 * smooth(0, S.lehr0, s) : 0.92 * (1 - smooth(S.lehr0 + 0.5, S.lehr1 - 1, s));
      const p = clamp((s - S.lab0) / (S.lab1 - S.lab0), 0, 1);
      b.yaw = Math.PI * 2 * smooth(S.insp0 + 0.2, S.insp1 - 0.2, s) + Math.PI * 2 * p;
      b.label = p;
      b.quat = null;
      b.visible = true;
    }
  }

  // ---------------------------------------------------------------- clock
  step(h) {
    const t0 = this.time, t1 = t0 + h;
    this.time = t1;
    for (const st of this.stations) st.step(h, t0, t1);
    this.mainLine.step(h);
    this.updateMainLine();
  }
  render(dt) {
    for (const st of this.stations) st.render(this.time, dt);
  }
  /** Advance by real seconds (scaled by speed); renders once at the end. */
  update(realDt) {
    if (this.paused) {
      this.render(0);
      this.commit();
      return;
    }
    const dt = Math.min(realDt, 0.1) * this.speed;
    const n = Math.max(1, Math.ceil(dt / MAX_STEP));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.step(h);
      // robots and conveyors read positions written by render (pick points, held parts)
      if (i < n - 1) this.render(h);
    }
    this.render(dt);
    this.commit();
  }
  /** Run the plant for `seconds` without drawing, so it opens in steady production. */
  prewarm(seconds, h = 1 / 20) {
    const n = Math.ceil(seconds / h);
    for (let i = 0; i < n; i++) {
      this.step(h);
      this.render(h);
    }
    this.commit();
  }
  commit() {
    this.bottles.sync();
    this.closedCartons.commit();
    this.pallets.commit();
  }

  /** Bottles per minute over the last 60 simulated seconds. */
  rate() {
    const log = this.stats.formedLog, t = this.time;
    while (log.length && log[0] < t - 60) log.shift();
    return Math.round((log.length * 60) / Math.min(60, Math.max(1, t)));
  }

  /** Overlap audit used by the automated tests: any two products closer than physically possible. */
  audit() {
    const issues = [];
    const items = this.mainLine.items;
    for (let i = 1; i < items.length; i++) if (items[i - 1].s - items[i].s < PRODUCTION.queuePitch - 1e-4) issues.push(`bottles ${items[i - 1].id}/${items[i].id} overlap`);
    const cl = this.station("packing")?.cartonLine.items || [];
    for (let i = 1; i < cl.length; i++) if (cl[i - 1].s - cl[i].s < PRODUCTION.cartonPitch - 1e-4) issues.push("cartons overlap");
    const pl = this.station("palletising")?.palletLine.items || [];
    for (let i = 1; i < pl.length; i++) if (pl[i - 1].s - pl[i].s < PRODUCTION.palletPitch - 1e-4) issues.push("pallets overlap");
    for (const b of this.bottles.active) if (b.visible && (b.pos.y < 0.2 || Number.isNaN(b.pos.x))) issues.push(`bottle ${b.id} below floor (${b.stage})`);
    return issues;
  }
}
