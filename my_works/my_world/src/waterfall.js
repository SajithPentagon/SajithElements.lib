// The two falls: curved sheets that follow the water's real trajectory over each lip, with splash droplets and mist
// where they land.
import * as THREE from "three";
import { FOREST, YARD_Y } from "./layout.js";
import { noise2, rng } from "./forest.js";
import { FALLS } from "./terrain.js";
import { fallShader, mistShader, splashShader } from "./water-shaders.js";

const Y = YARD_Y, V0 = 1.45, G = 9.8;       // speed over the lip, gravity
/** Sheet over a lip: before it the water slides on, after it falls freely. */
function sheet(f, layer) {
  const H = f.y0 - f.y1, tEnd = Math.sqrt((2 * (H + 0.35)) / G), nu = 30, nv = 46, pos = [], fall = [], idx = [];
  const hw = f.hw * [1, 0.94, 0.8][layer] + 0.25;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, t = v < 0.12 ? -1.2 * (1 - v / 0.12) : tEnd * Math.sqrt((v - 0.12) / 0.88), ta = Math.max(0, t);
    const across = (u * 2 - 1) * hw * (1 + 0.05 * (ta / tEnd) - 0.04 * Math.exp(-ta * 6));
    // the rock behind is uneven: parts of the lip throw the water further out
    const throwOut = V0 * (0.75 + 0.75 * noise2(across * 0.42 + f.x + layer * 7, 3.3)) + layer * 0.22;
    const fwd = t < 0 ? t * V0 : throwOut * t, y = f.y0 + (t < 0 ? 0.03 : 0.03 - 0.12 * Math.min(1, ta * 3)) - 0.5 * G * ta * ta + 0.02 * layer;
    pos.push(f.x + f.dx * fwd + f.dz * across, Y + y, f.z + f.dz * fwd - f.dx * across);
    fall.push(across, t, u, Math.max(0, (v - 0.12) / 0.88));
    if (i && j) { const a = j * (nu + 1) + i; idx.push(a - nu - 2, a - 1, a, a - nu - 2, a, a - nu - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aFall", new THREE.Float32BufferAttribute(fall, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createWaterfalls({ shared }) {
  const group = new THREE.Group(), r = rng(808), layers = [];
  group.name = "waterfalls";
  for (const f of FALLS) for (let layer = 0; layer < 3; layer++) {
    const m = new THREE.Mesh(sheet(f, layer), new THREE.ShaderMaterial({
      name: "FallWater", uniforms: { ...shared, uLayer: { value: layer }, uHalf: { value: f.hw } }, ...fallShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.renderOrder = 2 + layer;
    m.name = `fall-${layer}`;
    group.add(m);
    if (layer === 2) layers.push(m);
  }

  // droplets: thrown up along the foot of each fall, more of them at the big one; shuffled so any part looks whole
  const MAX = 1500, sp = { ...shared, uScale: { value: 500 } };
  const drops = Array.from({ length: MAX }, () => {
    const f = FALLS[r() < 0.24 ? 0 : 1], H = f.y0 - f.y1, k = Math.sqrt(H / 16), foot = V0 * Math.sqrt((2 * H) / G) + 0.2;
    const across = (r() * 2 - 1) * f.hw * 1.02, fwd = foot + (r() - 0.4) * 1.2, up = (2.2 + r() * r() * 6) * k;
    return { p: [f.x + f.dx * fwd + f.dz * across, Y + f.y1 + 0.05, f.z + f.dz * fwd - f.dx * across], v: [(r() - 0.5) * 3.4 * k + (across / f.hw) * 1.2, up, (r() * 3.6 - 0.5) * k, (2 * up) / G + 0.12], s: [r(), 0.028 + r() * r() * 0.075] };
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.p), 3));
  sg.setAttribute("aVel", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.v), 4));
  sg.setAttribute("aSeed", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.s), 2));
  const splash = new THREE.Points(sg, new THREE.ShaderMaterial({ name: "Splash", uniforms: sp, ...splashShader, transparent: true, depthWrite: false }));
  splash.frustumCulled = false; splash.renderOrder = 6; splash.name = "splash";
  group.add(splash);

  // mist
  const PUFFS = 30, puffs = [], seeds = [];
  for (let i = 0; i < PUFFS; i++) {
    const f = FALLS[i % 4 === 3 ? 0 : 1], H = f.y0 - f.y1;
    puffs.push(f.x + (r() * 2 - 1) * f.hw * 1.15, Y + f.y1 + 0.3 + r() * H * 0.12, f.z + 2 + r() * 3, H * (0.38 + r() * 0.34));
    seeds.push(r(), r());
  }
  const mg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  mg.setAttribute("aPuff", new THREE.InstancedBufferAttribute(new Float32Array(puffs), 4));
  mg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 2));
  mg.instanceCount = PUFFS;
  const mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ name: "Mist", uniforms: { ...shared }, ...mistShader, transparent: true, depthWrite: false }));
  mist.frustumCulled = false; mist.renderOrder = 7; mist.name = "mist"; mist.userData.noAO = true;
  group.add(mist);

  return {
    group, particles: [splash, mist],
    /** Fewer droplets, puffs and sheets with distance and in Fast quality. */
    setDetail(dist, high) {
      const near = Math.max(0, 1 - Math.max(0, dist - 35) / 150);
      sg.setDrawRange(0, Math.round((high ? MAX : 620) * near * Math.min(1.5, FOREST.foam)));
      splash.visible = near > 0.05;
      mg.instanceCount = Math.round((high ? PUFFS : 14) * (dist < 260 ? 1 : 0));
      mist.visible = FOREST.mist > 0 && mg.instanceCount > 0;
      for (const m of layers) m.visible = high || dist < 90;
    },
    setScale(px) { sp.uScale.value = px; },
  };
}
