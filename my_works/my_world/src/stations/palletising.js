// Section G: pallet dispenser -> robotic palletising (12 cartons, 3 x 2 x 2 layers) ->
// rotary stretch wrapper -> accumulating pallet conveyor toward the loading bay.
import * as THREE from "three";
import { PAL_ROBOT, DISPENSER, WRAPPER, PALLET, CARTON, PRODUCTION, PALLET_Y, CARTON_Y } from "../layout.js";
import { AccumLine, buildRollerConveyor } from "../conveyor.js";
import { Robot } from "../robot.js";
import { smooth, clamp, ease } from "../util.js";

const WRAP_TIME = 12;

export function createPalletising(ctx) {
  const { assets, mats, sim, paths, packing } = ctx;
  const S = paths.S;
  const group = new THREE.Group();
  group.name = "palletising";
  assets.place("dispenser", group, DISPENSER.x, 0, DISPENSER.z);
  assets.place("wrapper_base", group, WRAPPER.x, 0, WRAPPER.z);
  const turntable = assets.place("wrapper_turntable", group, WRAPPER.x, 0, WRAPPER.z);
  const carriage = assets.place("wrapper_carriage", group, WRAPPER.x, 0.66, WRAPPER.z - 1.1);
  const wrapGap = [S.wrap - 0.85, S.wrap + 0.85];
  group.add(buildRollerConveyor(paths.pallet, mats, { width: 1.0, rollerR: 0.04, pitch: 0.16, skip: [wrapGap], legSkip: [wrapGap], rollerMat: mats.rollerPallet }));
  const robot = new Robot(assets, group, { x: PAL_ROBOT.x, z: PAL_ROBOT.z, tool: "gripper_carton", toolLen: 0.16 });
  const home = new THREE.Vector3(-12.2, 1.5, 5.9);
  robot.tcp.copy(home);
  robot.toolYaw = -Math.PI / 2;

  const palletLine = new AccumLine(paths.pallet, { speed: PRODUCTION.palletSpeed, pitch: PRODUCTION.palletPitch });
  palletLine.addStop(S.palletize, (p) => p.count < PALLET.cartons);
  palletLine.addStop(S.wrap, (p) => !p.wrapped);

  // static stack of empty pallets in the dispenser magazine
  for (let i = 1; i <= 5; i++) {
    const idx = sim.pallets.alloc();
    sim.setPallet(idx, new THREE.Vector3(DISPENSER.x, 0.62 + i * PALLET.h, DISPENSER.z), 0);
  }
  // the bottom pallet of the magazine, held on the dispenser forks until it is lowered
  const staged = sim.pallets.alloc();
  const stagedPos = new THREE.Vector3(DISPENSER.x, 0.62, DISPENSER.z);

  // stretch film sleeves (pooled)
  const filmPool = [];
  const filmGeo = new THREE.BoxGeometry(PALLET.x * 0.97 + 0.03, 1, CARTON.z * 2 + 0.04);
  filmGeo.translate(0, 0.5, 0);
  const getFilm = () => { const f = filmPool.pop() || new THREE.Mesh(filmGeo, mats.film); f.visible = true; f.renderOrder = 4; group.add(f); return f; };
  sim.freeFilm = (f) => { f.visible = false; group.remove(f); filmPool.push(f); };

  let palletId = 1;
  let dropping = null;
  let wrapping = null;
  let tableAngle = 0;

  function slotLocal(k) {
    const layer = Math.floor(k / 6), i = k % 6;
    const row = i < 3 ? 1 : 0, col = i % 3;
    return new THREE.Vector3((col - 1) * 0.39, PALLET.h + layer * CARTON.h, row ? 0.135 : -0.135);
  }
  const placeCarton = (c, x, y, z, yaw) => { c.pos.set(x, y, z); c.yaw = yaw; sim.setCarton(c.inst, c.pos, yaw); };

  function palletReady() {
    return palletLine.items.find((p) => Math.abs(p.s - S.palletize) < 0.003 && !p.moving && p.count + p.reserved < PALLET.cartons);
  }

  function startCycle(carton, pallet) {
    const k = pallet.count + pallet.reserved;
    pallet.reserved++;
    const yawPick = carton.yaw;
    const pick = new THREE.Vector3(carton.pos.x, CARTON_Y + CARTON.h + 0.002, carton.pos.z);
    const loc = slotLocal(k);
    const place = new THREE.Vector3(pallet.pos.x + loc.x, PALLET_Y + loc.y + CARTON.h + 0.002, pallet.pos.z + loc.z);
    const HH = 1.78;
    robot
      .moveTo(pick.clone().setY(1.35), yawPick, 0.55)
      .moveTo(pick, yawPick, 0.38, () => {
        packing.cartonLine.remove(carton);
        carton.stage = "robot";
        robot.held.push({ obj: carton, offset: new THREE.Vector3(0, -CARTON.h - 0.002, 0), place: placeCarton });
      })
      .wait(0.15)
      .moveTo(pick.clone().setY(HH), yawPick, 0.5)
      .moveTo(place.clone().setY(HH), 0, 1.0)
      .moveTo(place, 0, 0.6, () => {
        robot.held.length = 0;
        pallet.cartons.push({ c: carton, local: loc });
        carton.stage = "pallet";
        carton.pallet = pallet;
        pallet.count++;
        pallet.reserved--;
      })
      .wait(0.1)
      .moveTo(place.clone().setY(HH), 0, 0.45);
  }

  return {
    key: "palletising",
    group,
    robot,
    palletLine,
    step(dt) {
      // dispenser: lower one pallet onto the conveyor when there is room and none is waiting
      const waiting = palletLine.items.filter((p) => p.s <= S.palletize + 0.01).length;
      if (!dropping && waiting < 2 && palletLine.canPlace(0)) {
        dropping = { id: palletId++, t: 0, s: 0, count: 0, reserved: 0, cartons: [], wrapped: false, inst: sim.pallets.alloc(), pos: new THREE.Vector3(DISPENSER.x, 0.62, DISPENSER.z), yaw: 0, film: null, filmH: 0, stage: "dispenser" };
      }
      if (dropping) {
        dropping.t += dt;
        if (dropping.t >= 1.2 && palletLine.canPlace(0)) {
          dropping.stage = "line";
          palletLine.insert(dropping, 0);
          dropping = null;
        }
      }
      palletLine.step(dt);

      // palletising robot
      if (!robot.busy) {
        const carton = packing.cartonLine.frontAtEnd();
        const pallet = palletReady();
        if (carton && carton.sealed && pallet) startCycle(carton, pallet);
        else if (robot.tcp.distanceTo(home) > 0.01) robot.moveTo(home, -Math.PI / 2, 0.7);
      }
      robot.step(dt);

      // stretch wrapper
      if (!wrapping) {
        const p = palletLine.items.find((q) => Math.abs(q.s - S.wrap) < 0.003 && !q.moving && !q.wrapped && q.count >= PALLET.cartons);
        if (p) { wrapping = p; p.wrapT = 0; p.film = getFilm(); }
      }
      if (wrapping) {
        const p = wrapping;
        p.wrapT += dt;
        const u = clamp(p.wrapT / WRAP_TIME, 0, 1);
        tableAngle = ease(u) * Math.PI * 2 * 3;
        p.yaw = tableAngle;
        p.carH = u < 0.55 ? smooth(0.05, 0.55, u) : 1 - smooth(0.6, 0.98, u);
        p.filmH = Math.max(p.filmH, smooth(0.04, 0.55, u));
        if (u >= 1) {
          p.wrapped = true;
          p.yaw = 0;
          tableAngle = 0;
          wrapping = null;
          sim.stats.pallets++;
        }
      }
    },
    render() {
      if (dropping) {
        dropping.pos.set(DISPENSER.x, 0.62 - (0.62 - PALLET_Y) * smooth(0.2, 1.1, dropping.t), DISPENSER.z);
        sim.setPallet(dropping.inst, dropping.pos, 0);
        sim.hidePallet(staged);
      } else sim.setPallet(staged, stagedPos, 0);
      for (const p of palletLine.items) {
        paths.pallet.pointAt(p.s, p.pos);
        sim.renderPallet(p);
      }
      turntable.rotation.y = tableAngle;
      const ch = wrapping ? wrapping.carH : 0;
      carriage.position.y = 0.66 + ch * 0.42;
      robot.render();
    },
  };
}
