// Section H: autonomous forklift loads wrapped pallets through the roller-shutter dock door into
// a box truck. When the truck holds 4 pallets it pulls away, closes its doors and leaves; the next
// truck drives in, turns, opens its doors and reverses onto the dock leveller.
import * as THREE from "three";
import { rounded } from "../studio.js";
import { DOCK, YARD_Y, PRODUCTION, PALLET } from "../layout.js";
import { smooth, ease, clamp, lerpAngle } from "../util.js";
import { metricUV } from "../textures.js";

const V2 = THREE.Vector2;
const line = (x0, z0, x1, z1) => new THREE.LineCurve(new V2(x0, z0), new V2(x1, z1));
const bez = (a, b, c, d) => new THREE.CubicBezierCurve(new V2(...a), new V2(...b), new V2(...c), new V2(...d));
const chain = (...curves) => { const p = new THREE.CurvePath(); curves.forEach((c) => p.add(c)); return p; };
const yawOf = (t) => Math.atan2(-t.y, t.x); // 2D tangent (x, z) -> yaw with local +X along it

const SLOTS = [3.75, 2.85, 1.95, 1.05];  // pallet centres along the cargo floor, measured from the rear
const FORK_X = 0.72;                       // fork carriage on the mast (forklift local)
const LOAD_X = 1.3;                        // pallet centre ahead of the forklift centre
const PARK = new V2(19, 11.6);
const PICK = new V2(19, 9.7);
const DOOR_IN = new V2(24.2, DOCK.z);

/** Sequenced vehicle motion: path legs (forward or reversing), in-place turns, fork lifts. */
class Mover {
  constructor(x, z, yaw) {
    this.p = new V2(x, z);
    this.yaw = yaw;
    this.fork = 0.46;
    this.queue = [];
    this.leg = null;
    this.dist = 0; // odometer for wheel spin
  }
  path(curve, dur, { reverse = false, fork, onDone, profile = ease } = {}) { this.queue.push({ type: "path", curve, dur, reverse, fork, onDone, profile }); return this; }
  turn(yaw, dur, { fork, onDone } = {}) { this.queue.push({ type: "turn", yaw, dur, fork, onDone }); return this; }
  lift(h, dur, onDone, onStart) { this.queue.push({ type: "fork", dur, fork: h, onDone, onStart }); return this; }
  wait(dur, onDone) { this.queue.push({ type: "wait", dur, onDone }); return this; }
  get busy() { return !!this.leg || this.queue.length > 0; }
  step(dt) {
    let left = dt;
    const pt = new V2(), tg = new V2();
    while (left > 0) {
      if (!this.leg) {
        if (!this.queue.length) return;
        this.leg = this.queue.shift();
        this.leg.t = 0;
        this.leg.yaw0 = this.yaw;
        this.leg.fork0 = this.fork;
        this.leg.onStart?.();
      }
      const L = this.leg;
      const use = Math.min(left, L.dur - L.t);
      L.t += use;
      left -= use;
      const u = L.dur > 0 ? L.t / L.dur : 1;
      if (L.type === "path") {
        const k = clamp(L.profile(u), 0, 1);
        L.curve.getPointAt(k, pt);
        L.curve.getTangentAt(Math.min(k, 0.9999), tg);
        if (L.reverse) tg.negate();
        this.dist += pt.distanceTo(this.p) * (L.reverse ? -1 : 1);
        this.p.copy(pt);
        this.yaw = yawOf(tg);
      } else if (L.type === "turn") {
        this.yaw = lerpAngle(L.yaw0, L.yaw, ease(u));
      }
      if (L.fork !== undefined) this.fork = L.fork0 + (L.fork - L.fork0) * smooth(0, 1, u);
      if (L.t >= L.dur - 1e-9) {
        this.leg = null;
        L.onDone?.();
      }
      if (use === 0 && L.dur > 0) break;
    }
  }
}

export function createShipping(ctx) {
  const { assets, mats, sim, palletising } = ctx;
  const group = new THREE.Group();
  group.name = "shipping";

  // ---- dock: roller shutter + leveller
  const shutterGeo = new THREE.PlaneGeometry(DOCK.doorW, DOCK.doorH);
  shutterGeo.translate(0, -DOCK.doorH / 2, 0);
  const shutter = new THREE.Mesh(shutterGeo, mats.shutter);
  shutter.rotation.y = Math.PI / 2;
  shutter.position.set(DOCK.wallX - 0.12, DOCK.doorH, DOCK.z);
  shutter.castShadow = true;
  group.add(shutter);
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, DOCK.doorW + 0.3, 24), mats.paintGrey);
  coil.rotation.x = Math.PI / 2;
  coil.position.set(DOCK.wallX - 0.25, DOCK.doorH + 0.22, DOCK.z);
  group.add(coil);
  const lipPivot = new THREE.Group();
  lipPivot.position.set(DOCK.wallX + 0.02, -0.02, DOCK.z);
  const lip = new THREE.Mesh(metricUV(new THREE.BoxGeometry(0.62, 0.03, 2.2), 0.5), mats.grating);
  lip.geometry.translate(0.31, 0, 0);
  lip.receiveShadow = true;
  lipPivot.add(lip);
  group.add(lipPivot);
  const plate = new THREE.Mesh(rounded(1.8, 0.04, 2.2), mats.hazard);
  plate.position.set(DOCK.wallX - 0.9, 0.005, DOCK.z);
  plate.receiveShadow = true;
  group.add(plate);
  const bumpers = new THREE.Mesh(rounded(0.16, 0.3, 0.25), mats.rubber);
  for (const dz of [-1.35, 1.35]) { const b = bumpers.clone(); b.position.set(DOCK.wallX + 0.08, -0.25, DOCK.z + dz); group.add(b); }
  const dockLight = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), mats.beaconRed.clone());
  dockLight.position.set(DOCK.wallX - 0.1, DOCK.doorH + 0.55, DOCK.z + 2.1);
  group.add(dockLight);

  // ---- forklift
  const fl = new THREE.Group();
  fl.add(assets.get("forklift"));
  const forks = assets.get("forklift_forks");
  forks.position.x = FORK_X;
  fl.add(forks);
  group.add(fl);
  const agv = new Mover(PARK.x, PARK.y, Math.PI / 2);
  let carried = null;

  // ---- trucks
  function makeTruck(i) {
    const g = new THREE.Group();
    g.add(assets.get("truck_cab"), assets.get("truck_body"));
    const wheels = [];
    // front: single wheels; rear: dual wheels (outer + inner on each side)
    for (const [x, off] of [[1.0, 1.05], [1.0, 0.73], [6.6, 1.05]]) for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.5, side * off);
      const w = assets.get("wheel");
      if (side > 0) w.rotation.y = Math.PI;
      pivot.add(w);
      g.add(pivot);
      wheels.push(pivot);
    }
    const doors = [];
    for (const side of [-1, 1]) {
      const d = assets.get("truck_door");
      d.position.set(-0.03, 1.2, side * 1.27);
      d.userData.side = side;
      g.add(d);
      doors.push(d);
    }
    g.visible = false;
    group.add(g);
    return { i, g, wheels, doors, pallets: [], pos: new V2(), yaw: 0, door: 0, mover: new Mover(0, 0, 0), state: "away", dist: 0 };
  }
  const trucks = [makeTruck(0), makeTruck(1)];
  let docked = null;

  // trucks come in along the front road (westbound lane, z = 40), turn into the yard, swing round
  // and back onto the dock; they leave through the yard onto the eastbound lane (z = 46)
  const ARRIVE = chain(line(150, 40, 52, 40), bez([52, 40], [40, 40], [35, 31], [35, 20]), bez([35, 20], [35, 13], [37, 11.6], [41, 11.6]), bez([41, 11.6], [44, 11.6], [45, DOCK.z], [49, DOCK.z]));
  const BACK_IN = line(49, DOCK.z, DOCK.truckX, DOCK.z);
  const PULL_OUT = line(DOCK.truckX, DOCK.z, 31.5, DOCK.z);
  const LEAVE = chain(bez([31.5, DOCK.z], [50, DOCK.z], [56, 12], [56, 22]), line(56, 22, 56, 36), bez([56, 36], [56, 44], [60, 46], [68, 46]), line(68, 46, 175, 46));
  const accel = (u) => u * u;

  function arrive(tr, instant = false) {
    tr.state = "arriving";
    tr.g.visible = true;
    tr.pallets.length = 0;
    tr.door = 0;
    const m = tr.mover;
    m.queue.length = 0;
    m.leg = null;
    if (instant) {
      m.p.set(DOCK.truckX, DOCK.z);
      m.yaw = 0;
      tr.door = 1;
      tr.state = "docked";
      docked = tr;
      return;
    }
    m.p.set(150, 40);
    m.yaw = Math.PI;
    m.path(ARRIVE, 24, { profile: (u) => 1 - (1 - u) * (1 - u) })
      .wait(0.4, () => { tr.state = "doors"; })
      .wait(1.8, () => { tr.state = "reversing"; })
      .path(BACK_IN, 9, { reverse: true, onDone: () => { tr.state = "docked"; docked = tr; } });
  }
  function depart(tr) {
    tr.state = "pulling";
    docked = null;
    sim.stats.trucks++;
    const m = tr.mover;
    m.path(PULL_OUT, 4)
      .wait(0.2, () => { tr.state = "closing"; })
      .wait(1.8, () => { tr.state = "leaving"; })
      .path(LEAVE, 22, { profile: accel, onDone: () => {
        tr.state = "away";
        tr.g.visible = false;
        for (const p of tr.pallets) sim.disposePallet(p);
        tr.pallets.length = 0;
      } });
  }
  arrive(trucks[0], true);
  let nextTruck = 1;

  // ---- forklift cycle: pick at the end of the pallet line, drive through the dock door, set the pallet in the truck
  const toDoor = bez([PARK.x, PARK.y], [21.5, PARK.y], [22, DOCK.z], [DOOR_IN.x, DOOR_IN.y]);
  const fromDoor = bez([DOOR_IN.x, DOOR_IN.y], [22, DOCK.z], [21.5, PARK.y], [PARK.x, PARK.y]);
  function startDelivery(pallet, truck) {
    const slot = truck.pallets.length + (truck.reserved || 0);
    truck.reserved = (truck.reserved || 0) + 1;
    const xs = DOCK.truckX + SLOTS[slot] - LOAD_X;
    const inDur = 1.2 + (xs - DOOR_IN.x) / 1.1;
    agv
      .path(line(PARK.x, PARK.y, PICK.x, PICK.y), 2.6)
      .lift(0.58, 1.0, null, () => {
        palletising.palletLine.remove(pallet);
        pallet.stage = "forklift";
        carried = pallet;
      })
      .path(line(PICK.x, PICK.y, PARK.x, PARK.y), 2.6, { reverse: true })
      .turn(0, 2.0)
      .path(toDoor, 4.2)
      .path(line(DOOR_IN.x, DOOR_IN.y, xs, DOCK.z), inDur)
      .lift(0.1, 1.3, () => {
        carried.stage = "truck";
        carried.truck = truck;
        carried.slot = slot;
        truck.pallets.push(carried);
        truck.reserved--;
        carried = null;
      })
      .path(line(xs, DOCK.z, DOOR_IN.x, DOOR_IN.y), inDur, { reverse: true })
      .path(fromDoor, 4.2, { reverse: true, fork: 0.46 })
      .turn(Math.PI / 2, 2.0);
  }

  let shutterK = 1;
  function placeTruck(tr) {
    const m = tr.mover;
    tr.g.position.set(m.p.x, YARD_Y, m.p.y);
    tr.g.rotation.y = m.yaw;
    const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
    for (const p of tr.pallets) {
      const lx = SLOTS[p.slot];
      p.pos.set(m.p.x + lx * c, YARD_Y + 1.2, m.p.y - lx * s);
      p.yaw = m.yaw + Math.PI / 2;
      sim.renderPallet(p);
    }
  }

  return {
    key: "shipping",
    group,
    agv,
    trucks,
    get docked() { return docked; },
    get carried() { return carried; },
    step(dt) {
      // trucks
      for (const tr of trucks) {
        tr.mover.step(dt);
        const target = tr.state === "doors" || tr.state === "reversing" || tr.state === "docked" || tr.state === "pulling" ? 1 : 0;
        tr.door = clamp(tr.door + (target ? 1 : -1) * dt / 1.6, 0, 1);
      }
      if (docked && docked.pallets.length >= PRODUCTION.truckPallets && !docked.reserved && agv.p.x < 23.8) depart(docked);
      const leaving = trucks.find((t) => t.state === "leaving");
      const busyDock = trucks.some((t) => t.state !== "away" && t.state !== "leaving");
      if (!busyDock && (!leaving || leaving.mover.p.x > 60)) {
        const tr = trucks[nextTruck];
        if (tr.state === "away") { arrive(tr); nextTruck = (nextTruck + 1) % trucks.length; }
      }

      // forklift
      if (!agv.busy) {
        const p = palletising.palletLine.frontAtEnd();
        const free = docked ? PRODUCTION.truckPallets - docked.pallets.length - (docked.reserved || 0) : 0;
        if (p && p.wrapped && free > 0) startDelivery(p, docked);
      }
      agv.step(dt);
      shutterK = clamp(shutterK + (docked ? 1 : -1) * dt / 2.5, 0, 1);
    },
    render(t) {
      fl.position.set(agv.p.x, 0, agv.p.y);
      fl.rotation.y = agv.yaw;
      forks.position.y = agv.fork;
      if (carried) {
        const c = Math.cos(agv.yaw), s = Math.sin(agv.yaw);
        carried.pos.set(agv.p.x + LOAD_X * c, Math.max(0, agv.fork - 0.1), agv.p.y - LOAD_X * s);
        carried.yaw = agv.yaw + Math.PI / 2;
        sim.renderPallet(carried);
      }
      for (const tr of trucks) {
        if (!tr.g.visible) continue;
        placeTruck(tr);
        const spin = -tr.mover.dist / 0.5;
        for (const w of tr.wheels) w.rotation.z = spin;
        const a = ease(tr.door) * (Math.PI * 1.5 - 0.12);
        for (const d of tr.doors) d.rotation.y = d.userData.side < 0 ? -a : Math.PI + a;
      }
      const k = ease(shutterK);
      shutter.scale.y = Math.max(0.02, 1 - k);
      lipPivot.rotation.z = -1.35 * (1 - smooth(0.6, 1, shutterK));
      dockLight.material.emissive.setHex(docked ? 0x30ff70 : 0xff3030);
      dockLight.material.emissiveIntensity = 6;
    },
  };
}
