// Section B: 6-section IS machine. Per section, on a 7 s cycle:
// gob sheared -> slides down its chute -> mould closes -> blowhead blows -> mould opens ->
// takeout tongs lift the red-hot bottle and swing it onto the conveyor exactly when its slot passes.
import * as THREE from "three";
import { FORMING, PRODUCTION } from "../layout.js";
import { crossed, mod, smooth, ease, clamp, lerp } from "../util.js";

const C = PRODUCTION.cycle;
// Timeline, expressed as b = seconds until the bottle is set on the conveyor.
const T = { gob: 5.6, gobLand: 4.7, close0: 4.65, close1: 4.4, blowDn0: 4.3, blowDn1: 4.05, blowUp0: 2.75, blowUp1: 2.5,
  open0: 2.4, open1: 2.1, spawn: 2.45, lower0: 2.3, lower1: 2.05, grip: 1.95, lift1: 1.7, swing1: 0.45, set1: 0.1 };
const PIVOT_Y = 1.65, PIVOT_DZ = 0.55, R = 0.68;
const PHI0 = Math.acos(-0.55 / R), PHI1 = Math.acos(0.65 / R);
const ROD_UP = 0.3;

export function createForming(ctx) {
  const { assets, mats, sim } = ctx;
  const group = new THREE.Group();
  group.name = "forming";
  assets.place("forming_machine", group, FORMING.x, 0, FORMING.z);
  const D = PRODUCTION.sectionDelay;

  const blowGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.18, 20);
  blowGeo.translate(0, 0.09, 0);
  const rodGeo = new THREE.CylinderGeometry(0.013, 0.013, 1, 8);
  rodGeo.translate(0, -0.5, 0);
  const armGeo = new THREE.BoxGeometry(0.05, 0.06, R + 0.06);
  armGeo.translate(0, 0, R / 2);
  const crossGeo = new THREE.BoxGeometry(0.2, 0.05, 0.05);
  const tongGeo = new THREE.BoxGeometry(0.11, 0.05, 0.07);
  const fingerGeo = new THREE.BoxGeometry(0.014, 0.07, 0.04);
  const gobGeo = new THREE.CapsuleGeometry(0.032, 0.075, 4, 12);
  const toolMat = mats.stainless;

  const sections = [];
  for (let j = 0; j < FORMING.n; j++) {
    const mx = FORMING.x + FORMING.x0 + j * FORMING.pitch, mz = FORMING.z;
    const halfA = assets.get("mould_half");
    halfA.position.set(mx, FORMING.mouldY, mz);
    const halfB = assets.get("mould_half");
    halfB.position.set(mx, FORMING.mouldY, mz);
    halfB.rotation.y = Math.PI;
    const blow = new THREE.Mesh(blowGeo, toolMat);
    blow.position.set(mx, 1.98, mz);
    blow.castShadow = true;
    const pivot = new THREE.Group();
    pivot.position.set(mx + 0.2, PIVOT_Y, mz + PIVOT_DZ);
    const arm = new THREE.Mesh(armGeo, mats.paintGrey);
    arm.castShadow = true;
    pivot.add(arm);
    const cross = new THREE.Mesh(crossGeo, mats.paintGrey);
    const rod = new THREE.Mesh(rodGeo, toolMat);
    const tong = new THREE.Mesh(tongGeo, mats.paintBlue);
    const f1 = new THREE.Mesh(fingerGeo, toolMat), f2 = new THREE.Mesh(fingerGeo, toolMat);
    tong.add(f1, f2);
    f1.position.y = f2.position.y = -0.05;
    for (const o of [cross, rod, tong]) o.castShadow = true;
    const gob = new THREE.Mesh(gobGeo, mats.gob);
    gob.visible = false;
    group.add(halfA, halfB, blow, pivot, cross, rod, tong, gob);

    // gob route: feeder spout -> chute j (Forma points converted to Three.js) -> drop into mould
    const fp = (x, y, z) => new THREE.Vector3(FORMING.x + x, z + 0.055, FORMING.z - y);
    const X0 = FORMING.x0, FX = -3.15;
    const pts = [
      new THREE.Vector3(FORMING.x + FX, 2.78, FORMING.z),
      fp(FX, 0.07 * j - 0.17, 2.56),
      fp(FX + 0.35, 0.1 + 0.07 * j, 2.4),
      fp(X0 + j, 0.1 + 0.07 * j, 1.86),
      fp(X0 + j, 0.0, 1.66),
      new THREE.Vector3(mx, FORMING.mouldY + 0.07, mz),
    ];
    const route = new THREE.CurvePath();
    for (let i = 0; i < pts.length - 1; i++) route.add(new THREE.LineCurve3(pts[i], pts[i + 1]));

    sections.push({ j, mx, mz, halfA, halfB, blow, pivot, arm, cross, rod, tong, f1, f2, gob, route, phase: j * D, bottle: null, sOnLine: ctx.paths.S.deposit(j) });
  }

  const hotLight = new THREE.PointLight(0xff7a2a, 6, 6, 2);
  hotLight.position.set(FORMING.x, 1.8, FORMING.z + 0.9);
  group.add(hotLight);
  const head = new THREE.Vector3();

  function takeoutPose(b) {
    // returns { phi, rod, grip }
    const a = C - b;
    if (b <= T.open0 + 0.1 && b > T.lower1) return { phi: PHI0, rod: lerp(ROD_UP, 0.59, smooth(T.lower0, T.lower1, b)), grip: 0 };
    if (b <= T.lower1 && b > T.grip) return { phi: PHI0, rod: 0.59, grip: smooth(T.lower1, T.grip, b) };
    if (b <= T.grip && b > T.lift1) return { phi: PHI0, rod: lerp(0.59, ROD_UP, smooth(T.grip, T.lift1, b)), grip: 1 };
    if (b <= T.lift1 && b > T.swing1) return { phi: lerp(PHI0, PHI1, ease((T.lift1 - b) / (T.lift1 - T.swing1))), rod: ROD_UP, grip: 1 };
    if (b <= T.swing1) return { phi: PHI1, rod: lerp(ROD_UP, 0.64, smooth(T.swing1, T.set1, b)), grip: b > 0.02 ? 1 : 0 };
    if (a < 0.35) return { phi: PHI1, rod: lerp(0.64, ROD_UP, smooth(0, 0.35, a)), grip: 0 };
    if (a < 1.3) return { phi: lerp(PHI1, PHI0, ease((a - 0.35) / 0.95)), rod: ROD_UP, grip: 0 };
    return { phi: PHI0, rod: ROD_UP, grip: 0 };
  }

  return {
    key: "forming",
    group,
    step(dt, t0, t1) {
      for (const sec of sections) {
        if (crossed(t0, t1, C, sec.phase - T.spawn)) {
          const id = sim.bottles.nextId;
          sec.bottle = sim.bottles.spawn({ stage: "mould", heat: 1, visible: true, defective: id % 23 === 11 });
        }
        if (crossed(t0, t1, C, sec.phase) && sec.bottle) {
          const b = sec.bottle;
          sec.bottle = null;
          b.stage = "line";
          sim.mainLine.insert(b, sec.sOnLine);
          sim.stats.formed++;
          sim.stats.formedLog.push(t1);
        }
      }
    },
    render(t) {
      hotLight.intensity = 5 + Math.sin(t * 8.1) * 0.8;
      for (const sec of sections) {
        const b = mod(sec.phase - t, C) || C;
        // mould open amount
        let o = 1;
        if (b <= T.close0 && b > T.close1) o = (b - T.close1) / (T.close0 - T.close1);
        else if (b <= T.close1 && b > T.open0) o = 0;
        else if (b <= T.open0 && b > T.open1) o = (T.open0 - b) / (T.open0 - T.open1);
        o = ease(o);
        sec.halfA.position.x = sec.mx + o * 0.14;
        sec.halfB.position.x = sec.mx - o * 0.14;
        // blowhead
        const down = b > T.blowDn0 ? 0 : b > T.blowDn1 ? smooth(T.blowDn0, T.blowDn1, b) : b > T.blowUp0 ? 1 : b > T.blowUp1 ? 1 - smooth(T.blowUp0, T.blowUp1, b) : 0;
        sec.blow.position.y = lerp(1.98, 1.56, down);
        // takeout
        const pose = takeoutPose(b);
        sec.arm.rotation.x = -pose.phi;
        const ey = PIVOT_Y + R * Math.sin(pose.phi), ez = sec.mz + PIVOT_DZ + R * Math.cos(pose.phi);
        sec.cross.position.set(sec.mx + 0.1, ey, ez);
        sec.rod.position.set(sec.mx, ey, ez);
        sec.rod.scale.y = pose.rod;
        head.set(sec.mx, ey - pose.rod, ez);
        sec.tong.position.copy(head);
        const fo = lerp(0.075, 0.03, pose.grip);
        sec.f1.position.x = fo;
        sec.f2.position.x = -fo;
        // gob
        const gb = b;
        if (gb <= T.gob && gb > T.close1) {
          sec.gob.visible = true;
          const u = clamp((T.gob - gb) / (T.gob - T.gobLand), 0, 1);
          sec.route.getPointAt(Math.pow(u, 1.5), sec.gob.position);
        } else sec.gob.visible = false;
        // bottle in mould / in tongs
        const bt = sec.bottle;
        if (bt) {
          bt.heat = 1;
          bt.visible = true;
          if (b > T.grip) bt.pos.set(sec.mx, FORMING.mouldY, sec.mz);
          else bt.pos.set(head.x, head.y - 0.31, head.z);
        }
      }
    },
  };
}
