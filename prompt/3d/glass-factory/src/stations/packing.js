// Section F: carton erector -> robotic bottle packing (3 bottles per pick, 6 per carton) ->
// case sealer (flaps fold by conveyor position, tape runs on) -> sealed cartons to palletising.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PACK_ROBOT, ERECTOR, SEALER, CARTON, PRODUCTION, BELT_Y, CARTON_Y } from "../layout.js";
import { AccumLine, buildRollerConveyor } from "../conveyor.js";
import { Robot } from "../robot.js";
import { smooth, clamp } from "../util.js";

const W = CARTON.x, D = CARTON.z, H = CARTON.h, TK = 0.004;
const OPEN = -0.32, CLOSED = Math.PI / 2;

/** Procedural open carton with dividers and four animated flaps (used until it is sealed). */
class OpenCarton {
  constructor(mats) {
    const g = [];
    const add = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); g.push(b); };
    add(W, TK, D, 0, TK / 2, 0);
    add(W, H, TK, 0, H / 2, D / 2 - TK / 2);
    add(W, H, TK, 0, H / 2, -D / 2 + TK / 2);
    add(TK, H, D, W / 2 - TK / 2, H / 2, 0);
    add(TK, H, D, -W / 2 + TK / 2, H / 2, 0);
    add(W - 2 * TK, 0.28, 0.003, 0, 0.14 + TK, 0);
    add(0.003, 0.28, D - 2 * TK, CARTON.cell / 2, 0.14 + TK, 0);
    add(0.003, 0.28, D - 2 * TK, -CARTON.cell / 2, 0.14 + TK, 0);
    this.group = new THREE.Group();
    const body = new THREE.Mesh(mergeGeometries(g), mats.kraft);
    body.castShadow = body.receiveShadow = true;
    this.group.add(body);
    const minorGeo = new THREE.BoxGeometry(TK, 0.13, D - 0.012);
    minorGeo.translate(0, 0.065, 0);
    const majorGeo = new THREE.BoxGeometry(W - 0.006, 0.13, TK);
    majorGeo.translate(0, 0.065, 0);
    const pivot = (geo, x, y, z) => {
      const p = new THREE.Group();
      p.position.set(x, y, z);
      const m = new THREE.Mesh(geo, mats.kraft);
      m.castShadow = true;
      p.add(m);
      this.group.add(p);
      return p;
    };
    this.minorA = pivot(minorGeo, W / 2 - TK / 2, H, 0);
    this.minorB = pivot(minorGeo, -W / 2 + TK / 2, H, 0);
    this.majorA = pivot(majorGeo, 0, H + 0.004, D / 2 - TK / 2);
    this.majorB = pivot(majorGeo, 0, H + 0.004, -D / 2 + TK / 2);
    const tapeGeo = new THREE.BoxGeometry(1, 0.002, 0.05);
    tapeGeo.translate(-0.5, 0, 0);
    this.tape = new THREE.Mesh(tapeGeo, mats.tape);
    this.tape.position.set(W / 2 + 0.003, H + 0.0095, 0);
    this.group.add(this.tape);
    this.setFold(0, 0, 0);
  }
  setFold(minor, major, tape) {
    const a = OPEN + (CLOSED - OPEN) * minor, b = OPEN + (CLOSED - OPEN) * major;
    this.minorA.rotation.z = a;
    this.minorB.rotation.z = -a;
    this.majorA.rotation.x = -b;
    this.majorB.rotation.x = b;
    this.tape.visible = tape > 0.001;
    this.tape.scale.x = Math.max(0.001, tape * (W + 0.006));
  }
}

export function createPacking(ctx) {
  const { assets, mats, sim, paths } = ctx;
  const S = paths.S;
  const group = new THREE.Group();
  group.name = "packing";
  assets.place("erector", group, ERECTOR.x, 0, ERECTOR.z);
  assets.place("sealer", group, SEALER.x, 0, SEALER.z);
  group.add(buildRollerConveyor(paths.carton, mats, { width: 0.5, rollerR: 0.03, pitch: 0.1, rollerMat: mats.roller }));
  const robot = new Robot(assets, group, { x: PACK_ROBOT.x, z: PACK_ROBOT.z, yaw: Math.PI / 2, tool: "gripper_bottles", toolLen: 0.23 });

  const cartonLine = new AccumLine(paths.carton, { speed: PRODUCTION.cartonSpeed, pitch: PRODUCTION.cartonPitch });
  cartonLine.addStop(0, (c) => c.age < 1.1);
  cartonLine.addStop(S.cartonFill, (c) => c.filled < 6);

  const pool = [];
  const getOpen = () => {
    const oc = pool.pop() || new OpenCarton(mats);
    oc.group.visible = true;
    group.add(oc.group);
    return oc;
  };
  const freeOpen = (oc) => { oc.group.visible = false; group.remove(oc.group); pool.push(oc); };

  const home = new THREE.Vector3(-3.5, 1.55, -2.8);
  robot.tcp.copy(home);
  robot.toolYaw = 0;
  let cartonId = 1;
  const v = new THREE.Vector3();

  const placeBottle = (b, x, y, z) => { b.pos.set(x, y, z); };

  function pickReady() {
    const it = sim.mainLine.items;
    if (it.length < 3) return null;
    for (let k = 0; k < 3; k++) if (it[k].moving || it[k].s < S.end - k * PRODUCTION.queuePitch - 0.003) return null;
    return it.slice(0, 3);
  }
  function cartonAtFill() {
    return cartonLine.items.find((c) => Math.abs(c.s - S.cartonFill) < 0.003 && !c.moving && c.filled < 6 && !c.reserved);
  }

  function startCycle(bottles, carton) {
    carton.reserved = true;
    const c = bottles.reduce((a, b) => a.add(b.pos), new THREE.Vector3()).multiplyScalar(1 / 3);
    const pickTcp = new THREE.Vector3(c.x, BELT_Y + 0.305, c.z);
    const above = pickTcp.clone().setY(1.55);
    // place: row 0 then row 1 of the carton (local z -/+ cell/2), carton yaw from the path
    const row = carton.filled / 3;
    const lz = row === 0 ? -CARTON.cell / 2 : CARTON.cell / 2;
    const cy = carton.yaw;
    const rowCentre = new THREE.Vector3(carton.pos.x + lz * Math.sin(cy), CARTON_Y + TK + 0.305, carton.pos.z + lz * Math.cos(cy));
    const abovePlace = rowCentre.clone().setY(1.36);
    robot
      .moveTo(above, 0, 0.42)
      .moveTo(pickTcp, 0, 0.28, () => {
        for (const b of bottles) {
          sim.mainLine.remove(b);
          b.stage = "robot";
          robot.held.push({ obj: b, offset: new THREE.Vector3(b.pos.x - c.x, b.pos.y - pickTcp.y, b.pos.z - c.z), place: placeBottle });
        }
      })
      .wait(0.1)
      .moveTo(above, 0, 0.28)
      .moveTo(abovePlace, 0, 0.66)
      .moveTo(rowCentre, 0, 0.3, () => {
        for (const h of robot.held) {
          const b = h.obj;
          // convert to carton-local coordinates (carton yaw cy)
          const dx = b.pos.x - carton.pos.x, dz = b.pos.z - carton.pos.z;
          const lx = dx * Math.cos(cy) - dz * Math.sin(cy);
          const lzz = dx * Math.sin(cy) + dz * Math.cos(cy);
          carton.bottles.push({ b, lx, ly: TK, lz: lzz });
          b.stage = "carton";
          b.carton = carton;
        }
        robot.held.length = 0;
        carton.filled += 3;
        carton.reserved = false;
        sim.stats.packed += 3;
      })
      .wait(0.08)
      .moveTo(abovePlace, 0, 0.24);
  }

  return {
    key: "packing",
    group,
    robot,
    cartonLine,
    step(dt) {
      // erector: keep a buffer of cartons accumulated at the fill station (they queue at carton pitch)
      const waiting = cartonLine.items.filter((c) => c.s <= S.cartonFill + 0.01).length;
      if (waiting < 5 && cartonLine.canPlace(0)) {
        const c = { id: cartonId++, age: 0, filled: 0, bottles: [], open: getOpen(), inst: null, pos: new THREE.Vector3(), yaw: 0, fold: 0 };
        cartonLine.insert(c, 0);
        paths.carton.pointAt(0, c.pos);
        c.yaw = paths.carton.yawAt(0);
      }
      for (const c of cartonLine.items) c.age += dt;
      cartonLine.step(dt);

      // robot decision
      if (!robot.busy) {
        const bottles = pickReady();
        const carton = cartonAtFill();
        if (bottles && carton) startCycle(bottles, carton);
        else if (robot.tcp.distanceTo(home) > 0.01) robot.moveTo(home, 0, 0.6);
      }
      robot.step(dt);

      // seal: once the major flaps close, bottles are hidden inside; then swap to an instanced carton
      for (const c of cartonLine.items) {
        if (c.open && c.s > S.seal0 + 1.05 && c.bottles.length) {
          for (const e of c.bottles) sim.bottles.release(e.b);
          c.bottles.length = 0;
        }
        if (c.open && c.s >= S.seal1 + 0.1) {
          freeOpen(c.open);
          c.open = null;
          c.inst = sim.closedCartons.alloc();
          c.sealed = true;
          sim.stats.cartons++;
        }
      }
    },
    render() {
      for (const c of cartonLine.items) {
        paths.carton.pointAt(c.s, c.pos);
        c.yaw = paths.carton.yawAt(c.s);
        if (c.open) {
          const g = c.open.group;
          g.position.copy(c.pos);
          g.rotation.y = c.yaw;
          g.scale.y = clamp(c.age / 0.8, 0.04, 1);
          const minor = smooth(S.seal0 + 0.1, S.seal0 + 0.55, c.s);
          const major = smooth(S.seal0 + 0.55, S.seal0 + 1.1, c.s);
          const tape = clamp((c.s - (S.seal0 + 1.1)) / 0.7, 0, 1);
          c.open.setFold(minor, major, tape);
          const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
          for (const e of c.bottles) {
            e.b.pos.set(c.pos.x + e.lx * cs + e.lz * sn, c.pos.y + e.ly, c.pos.z - e.lx * sn + e.lz * cs);
            e.b.visible = true;
          }
        } else if (c.inst !== null) sim.setCarton(c.inst, c.pos, c.yaw);
      }
      robot.render();
      v.set(0, 0, 0);
    },
  };
}
