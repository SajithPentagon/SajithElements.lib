// Section E: wrap-around labeller. Label progress and bottle spin are driven by conveyor position
// (animations.js); this station spins the label roll and web while labels are being applied.
import * as THREE from "three";
import { LABELLER } from "../layout.js";

export function createLabeller(ctx) {
  const { assets, mats, sim, paths } = ctx;
  const S = paths.S;
  const group = new THREE.Group();
  group.name = "labeller";
  assets.place("labeller", group, LABELLER.x, 0, LABELLER.z);
  const roll = assets.place("label_roll", group, LABELLER.x + 0.05, 1.45, LABELLER.z + 1.17);
  // backing-paper rewind spool
  const rewind = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 28), new THREE.MeshStandardMaterial({ color: 0xc9b98f, roughness: 0.6 }));
  rewind.rotation.x = Math.PI / 2;
  rewind.position.set(LABELLER.x + 0.42, 1.12, LABELLER.z + 1.17);
  group.add(rewind);
  // label web from roll to the guide roller on the head plate
  const web = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.36, 0.1), new THREE.MeshStandardMaterial({ color: 0xf1ead8, roughness: 0.6 }));
  web.position.set(LABELLER.x - 0.11, 1.28, LABELLER.z + 1.17);
  web.rotation.z = 0.08;
  group.add(web);
  const guide = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.12, 14), mats.stainless);
  guide.rotation.x = Math.PI / 2;
  guide.position.set(LABELLER.x - 0.12, 1.12, LABELLER.z + 1.11);
  group.add(guide);
  let active = 0;
  return {
    key: "labeller",
    group,
    step(dt) {
      let any = false;
      for (const b of sim.mainLine.items) if (b.s > S.lab0 && b.s < S.lab1) { any = true; break; }
      active += ((any ? 1 : 0) - active) * Math.min(1, dt * 6);
    },
    render(t, dt) {
      roll.rotation.z -= dt * 2.2 * active;
      rewind.rotation.y += dt * 3.5 * active;
      guide.rotation.y += dt * 12 * active;
    },
  };
}
