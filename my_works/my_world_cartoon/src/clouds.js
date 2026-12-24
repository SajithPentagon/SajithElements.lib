// Clouds of a few white balls each, hung round the horizon so that they never cover what there is to see. They bob and drift a little.
import * as THREE from "three";
import { ball, rng } from "./forest.js";
import { plastic } from "./toon.js";

export function createClouds({ scene, seasons }) {
  const root = new THREE.Group(), r = rng(3131), list = [], C = [160, -140];
  root.name = "clouds";
  root.userData.noCollide = true;
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * 6.283 + r() * 0.14, d = 470 + r() * 190, s = 17 + r() * 17, x = C[0] + Math.cos(a) * d * 1.12, z = C[1] + Math.sin(a) * d, y = 58 + r() * 115, yaw = r() * 6.28, p = r() * 6.28;
    // a big ball, a smaller one beside it, sometimes a third
    list.push({ x, y, z, s, p }, { x: x + Math.cos(yaw) * s * 1.05, y: y - s * 0.32, z: z + Math.sin(yaw) * s * 1.05, s: s * (0.5 + r() * 0.16), p });
    if (r() < 0.55) list.push({ x: x - Math.cos(yaw) * s * 1.0, y: y - s * 0.42, z: z - Math.sin(yaw) * s * 1.0, s: s * (0.38 + r() * 0.14), p });
  }
  const mat = plastic(0xffffff, 0.95, { fog: false, emissive: 0xbfe2f5, emissiveIntensity: 0.2 });
  const g = ball(0, 0, 0, 1, 0.94, 1, 6, r, 1, 0); g.deleteAttribute("color"); g.deleteAttribute("aRnd");
  const im = new THREE.InstancedMesh(g, mat, list.length), m = new THREE.Matrix4();
  im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(im);
  scene.add(root);
  let t = 0;
  const update = (dt) => {
    t += dt;
    list.forEach((c, i) => im.setMatrixAt(i, m.makeScale(c.s, c.s, c.s).setPosition(c.x + Math.sin(t * 0.03 + c.p) * 14, c.y + Math.sin(t * 0.35 + c.p) * 1.6, c.z)));
    im.instanceMatrix.needsUpdate = true;
    const { day } = seasons.light, dull = seasons.weather === "sunny" ? 1 : seasons.weather === "rain" ? 0.62 : 0.85;
    mat.color.setRGB(dull * 0.98, dull, dull * 1.02); mat.emissiveIntensity = 0.03 + 0.2 * day * dull;
  };
  update(0);
  return { root, update };
}
