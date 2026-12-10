// Section C: annealing lehr. Bottle cooling itself is driven by conveyor position (see animations.js);
// this station animates the fans, heater glow and the warm light inside the hot zone.
import * as THREE from "three";
import { LEHR } from "../layout.js";

export function createLehr(ctx) {
  const { assets } = ctx;
  const group = new THREE.Group();
  group.name = "lehr";
  const lehr = assets.place("lehr", group, LEHR.x, 0, LEHR.z);
  const heaters = [], shell = [];
  lehr.traverse((o) => {
    if (o.isMesh && o.material.name === "glow_heater") {
      o.material = o.material.clone();
      heaters.push(o.material);
    }
    // the insulated tunnel panels: faded to see-through when the camera follows a bottle inside
    if (o.isMesh && o.material.name === "lehr_panel") {
      o.material = o.material.clone();
      shell.push(o.material);
    }
  });
  let xray = 0, xrayGoal = 0;
  const fans = [];
  for (let i = 0; i < 5; i++) fans.push(assets.place("fan_blades", group, LEHR.x - 5 + i * 2.5, 2.16, LEHR.z));
  const warm = new THREE.PointLight(0xff6a20, 4, 5, 2);
  warm.position.set(LEHR.x - 5.5, 1.2, LEHR.z + 0.2);
  group.add(warm);
  return {
    key: "lehr",
    group,
    step() {},
    /** See-through tunnel walls on / off (eased). */
    setXray(on) { xrayGoal = on ? 1 : 0; },
    render(t, dt) {
      if (xray !== xrayGoal) {
        xray += (xrayGoal - xray) * Math.min(1, dt * 3);
        if (Math.abs(xrayGoal - xray) < 0.005) xray = xrayGoal;
        for (const m of shell) {
          const see = xray > 0.001;
          if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
          m.opacity = 1 - 0.78 * xray;
          m.depthWrite = !see;
        }
      }
      fans.forEach((f, i) => (f.rotation.y += dt * (9 + i)));
      for (const m of heaters) m.emissiveIntensity = 5.0 + Math.sin(t * 1.7) * 0.6;
      warm.intensity = 3.6 + Math.sin(t * 5.3) * 0.4;
    },
  };
}
