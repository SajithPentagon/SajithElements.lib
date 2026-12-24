// The two falls: curved sheets that follow the water's real trajectory over each lip, with splash droplets and mist
// where they land.
import * as THREE from "three";
import { FOREST, YARD_Y } from "./layout.js";
import { noise2, rng } from "./forest.js";
import { FALLS, LIP_ROCKS, lipLift } from "./terrain.js";
import { fallShader, mistShader, splashShader } from "./water-shaders.js";

export const V0 = 1.85;
const Y = YARD_Y, G = 9.8;       // speed over the lip, gravity
/** Sheet over a lip: before it the water slides on, after it falls freely. */
function sheet(f, layer) {
  const H = f.y0 - f.y1, tEnd = Math.sqrt((2 * (H + 0.35)) / G), rocks = LIP_ROCKS.filter((o) => o.f === f), nu = rocks.length ? 60 : 30, nv = 46, pos = [], fall = [], lip = [], idx = [];
  const hw = f.hw * [1, 0.95, 0.84][layer] + 0.3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, t = v < 0.12 ? -1.2 * (1 - v / 0.12) : tEnd * Math.sqrt((v - 0.12) / 0.88), ta = Math.max(0, t);
    let across = (u * 2 - 1) * hw * (1 + 0.05 * (ta / tEnd) - 0.04 * Math.exp(-ta * 6));
    // rocks on the edge: the water climbs over them, is thrown further out and parts to either side
    let part = 0;
    for (const o of rocks) { const d = (across - o.a) / o.s, k = Math.exp(-d * d * 1.1); part = Math.max(part, k * Math.min(1, 0.45 + o.s * 0.6)); across += d * k * o.s * 0.3 * Math.min(1, ta * 2.5); }
    const lift = rocks.length ? lipLift(f.x + f.dz * across + f.dx * Math.min(0, t) * V0, f.z - f.dx * across + f.dz * Math.min(0, t) * V0) : 0;
    // the rock behind is uneven: parts of the lip throw the water further out
    const throwOut = V0 * (0.75 + 0.75 * noise2(across * 0.42 + f.x + layer * 7, 3.3)) + layer * 0.3 + lift * 1.6;
    const fwd = t < 0 ? t * V0 : throwOut * t, y = f.y0 + (t < 0 ? 0.03 : 0.03 - 0.12 * Math.min(1, ta * 3)) - 0.5 * G * ta * ta + 0.02 * layer + lift;
    pos.push(f.x + f.dx * fwd + f.dz * across, Y + y, f.z + f.dz * fwd - f.dx * across);
    fall.push(across, t, u, Math.max(0, (v - 0.12) / 0.88)); lip.push(part);
    if (i && j) { const a = j * (nu + 1) + i; idx.push(a - nu - 2, a - 1, a, a - nu - 2, a, a - nu - 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aFall", new THREE.Float32BufferAttribute(fall, 4));
  g.setAttribute("aLip", new THREE.Float32BufferAttribute(lip, 1));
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
  const MAX = 3400, FAST = 1750, sp = { ...shared, uScale: { value: 500 } };
  const drops = Array.from({ length: MAX }, () => {
    const f = FALLS[r() < 0.24 ? 0 : 1], H = f.y0 - f.y1, k = Math.sqrt(H / 16), foot = V0 * Math.sqrt((2 * H) / G) + 0.2;
    const across = (r() * 2 - 1) * f.hw * 1.02, fwd = foot + (r() - 0.4) * 1.2, up = (2.5 + r() * r() * 7.6) * k;
    return { p: [f.x + f.dx * fwd + f.dz * across, Y + f.y1 + 0.05, f.z + f.dz * fwd - f.dx * across], v: [(r() - 0.5) * 4.4 * k + (across / f.hw) * 1.2, up, (r() * 4.6 - 0.6) * k, (2 * up) / G + 0.12], s: [r(), 0.034 + r() * r() * 0.1] };
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.p), 3));
  sg.setAttribute("aVel", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.v), 4));
  sg.setAttribute("aSeed", new THREE.Float32BufferAttribute(drops.flatMap((d) => d.s), 2));
  const splash = new THREE.Points(sg, new THREE.ShaderMaterial({ name: "Splash", uniforms: sp, ...splashShader, transparent: true, depthWrite: false }));
  splash.frustumCulled = false; splash.renderOrder = 6; splash.name = "splash";
  group.add(splash);

  // mist: tall puffs that rise in front of the falls, and between them (two of every three) low fog that rolls out over the water
  const PUFFS = 108, FEW = 66, puffs = [], seeds = [];
  for (let i = 0, k = 0; k < PUFFS; k++) {
    if (k % 3) {
      const f = FALLS[k % 7 === 1 ? 0 : 1], H = f.y0 - f.y1, across = (r() * 2 - 1) * f.hw * 1.1, foot = V0 * Math.sqrt((2 * H) / G) + 0.2 + r() * 1.2;
      puffs.push(f.x + f.dx * foot + f.dz * across, Y + f.y1 + 0.1, f.z + f.dz * foot - f.dx * across, (2.6 + r() * 2.9) * Math.sqrt(H / 16));
      seeds.push(r(), r(), across / f.hw || 0.01);
      continue;
    }
    const f = FALLS[i % 4 === 3 ? 0 : 1], H = f.y0 - f.y1;
    puffs.push(f.x + (r() * 2 - 1) * f.hw * 1.15, Y + f.y1 + 0.3 + r() * H * 0.12, f.z + 2 + r() * 3, H * (0.38 + r() * 0.34));
    seeds.push(r(), r(), 0);
    i++;
  }
  const mg = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  mg.setAttribute("aPuff", new THREE.InstancedBufferAttribute(new Float32Array(puffs), 4));
  mg.setAttribute("aSeed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 3));
  mg.instanceCount = PUFFS;
  const mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ name: "Mist", uniforms: { ...shared }, ...mistShader, transparent: true, depthWrite: false }));
  mist.frustumCulled = false; mist.renderOrder = 7; mist.name = "mist"; mist.userData.noAO = true;
  group.add(mist);

  return {
    group, particles: [splash, mist],
    /** Fewer droplets, puffs and sheets with distance and in Fast quality. */
    setDetail(dist, high) {
      const near = Math.max(0, 1 - Math.max(0, dist - 35) / 150);
      sg.setDrawRange(0, Math.round((high ? MAX : FAST) * near * Math.min(1.5, FOREST.foam)));
      splash.visible = near > 0.05;
      mg.instanceCount = Math.round((high ? PUFFS : FEW) * (dist < 260 ? 1 : 0));
      mist.visible = FOREST.mist > 0 && mg.instanceCount > 0;
      for (const m of layers) m.visible = high || dist < 90;
    },
    setScale(px) { sp.uScale.value = px; },
  };
}
