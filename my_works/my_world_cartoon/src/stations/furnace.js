// Section A: batch silos, inclined batch conveyor, regenerative furnace with molten-glass glow,
// forehearth and heat haze.
import * as THREE from "three";
import { rounded } from "../studio.js";
import { FURNACE, SILOS, BUILDING } from "../layout.js";

export function createFurnace(ctx) {
  const { assets, mats } = ctx;
  const group = new THREE.Group();
  group.name = "furnace";
  const furnace = assets.place("furnace", group, FURNACE.x, 0, FURNACE.z);
  // the chimney model is 12.5 m: extend it in brick so it still rises through the (taller) roof
  furnace.updateMatrixWorld(true);
  let chim = null;
  furnace.traverse((o) => { if (o.isMesh && o.material.name === "chimney_brick") chim = o; });
  if (chim) {
    const bb = new THREE.Box3().setFromObject(chim), c = bb.getCenter(new THREE.Vector3());
    const top = BUILDING.wallH + 4.5, h = top - bb.max.y + 0.05;
    if (h > 0.1) {
      const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, h, 32), chim.material);
      ext.position.set(c.x, bb.max.y - 0.05 + h / 2, c.z);
      ext.castShadow = ext.receiveShadow = true;
      group.add(ext);
    }
  }
  for (const s of SILOS) assets.place("silo", group, s.x, 0, s.z);

  // Inclined batch belt: silo outlets -> charger hopper above the doghouse (west end of the melter).
  const start = new THREE.Vector3(-24.0, 1.0, -5.2);
  const end = new THREE.Vector3(-24.05, 3.3, -9.6);
  const dir = end.clone().sub(start);
  const len = dir.length();
  const beltGroup = new THREE.Group();
  beltGroup.position.copy(start).add(end).multiplyScalar(0.5);
  beltGroup.lookAt(end);
  const beltTex = ctx.tex.belt.clone();
  beltTex.needsUpdate = true;
  beltTex.repeat.set(1, len / 0.5);
  const beltMat = new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.75 });
  const belt = new THREE.Mesh(rounded(0.5, 0.04, len), beltMat);
  belt.receiveShadow = true;
  beltGroup.add(belt);
  for (const k of [-1, 1]) {
    const side = new THREE.Mesh(rounded(0.05, 0.16, len), mats.machineBlue);
    side.position.x = k * 0.28;
    side.position.y = 0.04;
    side.castShadow = true;
    beltGroup.add(side);
  }
  group.add(beltGroup);
  // supports
  for (const u of [0.15, 0.55, 0.9]) {
    const p = start.clone().lerp(end, u);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, p.y - 0.05, 14), mats.paintBlue);
    post.position.set(p.x, (p.y - 0.05) / 2, p.z);
    post.castShadow = true;
    group.add(post);
  }
  // screw feeder from the second silo
  const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 16), mats.stainless);
  screw.rotation.z = Math.PI / 2;
  screw.position.set(-22.7, 0.95, -4.4);
  screw.castShadow = true;
  group.add(screw);

  // Raw batch granules riding up the belt (instanced), falling into the hopper.
  const N = 70;
  const grains = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.05, 0), new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.95 }), N);
  grains.castShadow = true;
  group.add(grains);
  const grainOff = Array.from({ length: N }, (_, i) => ({ u: i / N, x: (Math.sin(i * 12.9) * 0.5) * 0.32, s: 0.6 + ((i * 7) % 5) * 0.12 }));

  // Heat haze over the forehearth and in front of the furnace ports.
  const hazes = [];
  const addHaze = (x, y, z, w, h, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mats.haze);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.renderOrder = 5;
    group.add(m);
    hazes.push(m);
  };
  addHaze(FURNACE.x + 4.95, 4.4, FURNACE.z, 3.0, 1.6, 0);
  addHaze(FURNACE.x, 2.2, FURNACE.z + 2.75, 6.0, 1.8, 0);

  // Furnace glow lights (flickering).
  const glow = new THREE.PointLight(0xff7a2a, 18, 12, 2);
  glow.position.set(FURNACE.x, 1.8, FURNACE.z + 3.4);
  group.add(glow);
  const glow2 = new THREE.PointLight(0xff8a3a, 8, 7, 2);
  glow2.position.set(FURNACE.x + 5.6, 4.0, FURNACE.z);
  group.add(glow2);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const beltSpeed = 0.35;

  return {
    key: "furnace",
    group,
    step() {},
    render(t) {
      mats.molten.emissiveMap.offset.x = -t * 0.05;
      mats.molten.emissiveMap.offset.y = Math.sin(t * 0.3) * 0.05;
      mats.molten.emissiveIntensity = 2.3 + Math.sin(t * 7.1) * 0.1 + Math.sin(t * 2.3) * 0.12;
      glow.intensity = 6 + Math.sin(t * 9.3) * 0.7 + Math.sin(t * 3.1) * 0.9;
      glow2.intensity = 3 + Math.sin(t * 6.7) * 0.5;
      mats.haze.uniforms.uTime.value = t;
      beltTex.offset.y = -(t * beltSpeed) / 0.5;
      for (let i = 0; i < N; i++) {
        const g = grainOff[i];
        let u = (g.u + (t * beltSpeed) / len) % 1;
        if (u < 0.97) {
          p.copy(start).lerp(end, u / 0.97);
          p.y += 0.06;
          p.x += g.x;
        } else {
          const f = (u - 0.97) / 0.03; // drop into the hopper
          p.copy(end);
          p.x += g.x * (1 - f);
          p.z -= 0.25 * f;
          p.y += 0.06 - f * 0.9;
        }
        q.setFromEuler(new THREE.Euler(i, i * 2, 0));
        grains.setMatrixAt(i, m4.compose(p, q, one.setScalar(g.s)));
      }
      grains.instanceMatrix.needsUpdate = true;
    },
  };
}
