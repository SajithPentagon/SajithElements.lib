// Section D: vision inspection (scanning light sweeps, stack light flashes green/red per bottle)
// and the reject system: pneumatic pusher -> side conveyor -> cullet bin.
import * as THREE from "three";
import { rounded } from "../studio.js";
import { INSPECT, REJECT, BELT_Y } from "../layout.js";
import { AccumLine, buildBeltConveyor } from "../conveyor.js";
import { smooth, clamp, lerp } from "../util.js";

export function createInspection(ctx) {
  const { assets, mats, sim, paths } = ctx;
  const S = paths.S;
  const group = new THREE.Group();
  group.name = "inspection";
  assets.place("inspection", group, INSPECT.x, 0, INSPECT.z);

  // scanning light: a vertical light curtain sweeping along X plus a horizontal laser line
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), mats.scan);
  curtain.rotation.y = Math.PI / 2;
  curtain.position.set(INSPECT.x, BELT_Y + 0.21, INSPECT.z);
  const laser = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.3), mats.scan);
  laser.rotation.x = -Math.PI / 2;
  laser.position.set(INSPECT.x, BELT_Y + 0.15, INSPECT.z);
  const scanBar = new THREE.Mesh(rounded(0.03, 0.46, 0.03), new THREE.MeshStandardMaterial({ color: 0x9fe0ff, emissive: 0x7fd4ff, emissiveIntensity: 2 }));
  scanBar.position.set(INSPECT.x, BELT_Y + 0.23, INSPECT.z - 0.36);
  group.add(curtain, laser, scanBar);

  // stack light (red / amber / green)
  const stack = new THREE.Group();
  stack.position.set(INSPECT.x + 0.85, 2.14, INSPECT.z - 0.3);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 8), mats.paintGrey);
  pole.position.y = 0.1;
  stack.add(pole);
  const seg = (mat, y) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), mat); m.position.y = y; stack.add(m); return m; };
  const green = mats.beaconGreen.clone(), red = mats.beaconRed.clone(), amber = mats.beaconAmber.clone();
  seg(green, 0.24); seg(amber, 0.33); seg(red, 0.42);
  group.add(stack);

  // reject pusher + side conveyor + cullet bin
  assets.place("pusher", group, REJECT.x, BELT_Y + 0.1, REJECT.z + 0.14);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), mats.stainless);
  rod.rotation.x = Math.PI / 2;
  const pad = new THREE.Mesh(rounded(0.14, 0.1, 0.024), mats.machineBlue);
  group.add(rod, pad);
  group.add(buildBeltConveyor(paths.reject, mats, { width: 0.2 }));
  assets.place("cullet_bin", group, REJECT.x, 0, REJECT.binZ);
  const rejectLine = new AccumLine(paths.reject, { speed: 0.45, pitch: 0.12 });

  let flashGood = 0, flashBad = 0, pushT = -1;
  const pushing = []; // bottles being pushed sideways
  const falling = []; // bottles dropping into the bin
  const resting = []; // bottles lying in the bin
  const tmp = new THREE.Vector3();

  return {
    key: "inspection",
    group,
    rejectLine,
    step(dt) {
      // per-bottle events on the main line
      for (const b of sim.mainLine.items) {
        if (!b.inspected && b.s >= S.inspMid) {
          b.inspected = true;
          if (b.defective) flashBad = 0.8; else flashGood = 0.5;
        }
      }
      for (let i = sim.mainLine.items.length - 1; i >= 0; i--) {
        const b = sim.mainLine.items[i];
        if (b.defective && !b.rejected && b.s >= S.reject) {
          b.rejected = true;
          sim.mainLine.remove(b);
          b.stage = "push";
          b.pushT = 0;
          pushing.push(b);
          pushT = 0;
          sim.stats.rejected++;
        }
      }
      for (let i = pushing.length - 1; i >= 0; i--) {
        const b = pushing[i];
        b.pushT += dt;
        if (b.pushT >= 0.3 && rejectLine.canPlace(0)) {
          pushing.splice(i, 1);
          b.stage = "reject";
          rejectLine.insert(b, 0);
        }
      }
      rejectLine.step(dt);
      const f = rejectLine.frontAtEnd();
      if (f) {
        rejectLine.remove(f);
        f.stage = "fall";
        f.fallT = 0;
        // lie on the cullet inside the bin (bottle axis roughly along +Z, fully within the walls)
        f.rest = new THREE.Vector3(REJECT.x - 0.25 + Math.random() * 0.5, 0.33, REJECT.binZ - 0.35 + Math.random() * 0.25);
        f.restYaw = (Math.random() - 0.5) * 0.8;
        falling.push(f);
      }
      for (let i = falling.length - 1; i >= 0; i--) {
        const b = falling[i];
        b.fallT += dt;
        if (b.fallT >= 0.55) {
          falling.splice(i, 1);
          b.stage = "bin";
          resting.push(b);
          if (resting.length > 7) sim.bottles.release(resting.shift());
        }
      }
      if (pushT >= 0) pushT += dt;
      if (pushT > 0.8) pushT = -1;
      flashGood = Math.max(0, flashGood - dt);
      flashBad = Math.max(0, flashBad - dt);
    },
    render(t) {
      curtain.position.x = INSPECT.x + Math.sin(t * 2.4) * 0.75;
      scanBar.position.x = curtain.position.x;
      laser.position.y = BELT_Y + 0.15 + Math.sin(t * 3.1) * 0.12;
      mats.scan.opacity = 0.35 + Math.sin(t * 20) * 0.05;
      green.emissiveIntensity = 0.6 + flashGood * 6;
      red.emissiveIntensity = 0.1 + flashBad * 8;
      amber.emissiveIntensity = 0.1;
      // pusher stroke
      const ext = pushT < 0 ? 0 : pushT < 0.25 ? smooth(0, 0.25, pushT) : 1 - smooth(0.3, 0.75, pushT);
      const padZ = lerp(REJECT.z + 0.11, REJECT.z - 0.2, ext);
      pad.position.set(REJECT.x, BELT_Y + 0.1, padZ);
      const rz0 = REJECT.z + 0.17;
      rod.position.set(REJECT.x, BELT_Y + 0.1, (padZ + rz0) / 2);
      rod.scale.y = Math.max(0.01, rz0 - padZ);
      for (const b of pushing) {
        const k = smooth(0, 0.3, b.pushT);
        b.pos.set(REJECT.x, BELT_Y, lerp(REJECT.z, REJECT.z - 0.25, k));
        b.visible = true;
      }
      for (const b of rejectLine.items) {
        paths.reject.pointAt(b.s, b.pos);
        b.visible = true;
      }
      for (const b of falling) {
        const k = clamp(b.fallT / 0.55, 0, 1);
        tmp.set(REJECT.x, BELT_Y, -11.3).lerp(b.rest, k);
        tmp.y = lerp(BELT_Y, b.rest.y, k * k) + Math.sin(k * Math.PI) * 0.12;
        b.pos.copy(tmp);
        b.quat = b.quat || new THREE.Quaternion();
        b.quat.setFromEuler(new THREE.Euler(k * Math.PI / 2, b.restYaw, 0, "YXZ"));
      }
      for (const b of resting) b.pos.copy(b.rest);
    },
  };
}
