// What grows round the hotel and the cars on its drive. Positions in metres, x to the east and z to the south.
import * as THREE from "three";
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
export function garden({ tree, shrub, reed }) {
  const r = seeded(19), trees = [], shrubs = [], reeds = [], flowers = [], row = (list, x0, z0, x1, z1, step, wob = 0.4, s0 = 0.8, s1 = 1.25) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i <= n; i++) list.push([x0 + ((x1 - x0) * i) / n + (r() - 0.5) * wob * 2, z0 + ((z1 - z0) * i) / n + (r() - 0.5) * wob * 2, s0 + r() * (s1 - s0)]); };
  // beds: low flowers in front, shrubs in the middle, grasses behind
  row(flowers, -13, 15.0, 19, 15.0, 1.1, 0.15, 0.55, 0.75); row(shrubs, -13, 15.7, 19, 15.7, 1.6, 0.2);
  for (const [x0, z0, x1, z1] of [[-19.2, -5, -14.8, 7], [-19.2, -23.5, -14.8, -9.5], [52.6, -29, 54.8, 13.5], [-61.5, -25, -59, 7.5]]) { row(shrubs, x0 + 0.8, z0, x0 + 0.8, z1, 1.4); row(reeds, (x0 + x1) / 2, z0, (x0 + x1) / 2, z1, 1.1); row(flowers, x1 - 0.5, z0, x1 - 0.5, z1, 0.95, 0.2, 0.55, 0.8); }
  row(shrubs, -57, -28.4, -21, -28.4, 1.5); row(reeds, -57, -27.4, -21, -27.4, 1.3); row(flowers, -57, -26.7, -21, -26.7, 1, 0.15, 0.55, 0.75); row(shrubs, 61, -6.4, 75, -6.4, 1.4); row(flowers, 61, -4.4, 75, -4.4, 1, 0.2, 0.55, 0.8); row(reeds, 61, -5.4, 75, -5.4, 1.2);
  row(reeds, -68, 30.6, 104, 30.6, 3.1, 0.5, 0.7, 1.1); row(flowers, -68, 28.2, 104, 28.2, 2.3, 0.4, 0.5, 0.8); row(reeds, -9, 62.2, 33, 62.2, 1.6, 0.4); row(reeds, 37, 52, 37, 61, 1.3);
  // trees: rows along the boundary and the streets, loose groups on the lawns
  row(trees, -72, -58, 108, -58, 9, 2, 0.9, 1.35); row(trees, -73, -50, -73, 14, 8, 1.5, 0.9, 1.3); row(trees, 107, -50, 107, 12, 8.5, 1.5, 0.9, 1.3); row(trees, -105, 62, -62, 62, 10, 2.5); row(trees, 58, 62, 145, 62, 10, 2.5); row(trees, -104, 31, -78, 31, 9, 1); row(trees, 114, 31, 146, 31, 9, 1);
  for (const [x, z] of [[-34, -36], [-52, -37], [-26, -46], [-60, -46], [-66, 0], [-66, 12], [-36, 14.5], [-54, 15], [82, -18], [90, -26], [80, -34], [96, -8], [66, -22], [72, -44], [88, 14], [56, -38], [58, -50]]) trees.push([x + r() * 3, z + r() * 3, 0.85 + r() * 0.5]);
  for (let i = 0; i < 90; i++) { const x = -70 + r() * 175, z = -54 + r() * 66; if ((x > -16 && x < 52 && z > -44) || (x > -64 && x < 58 && z > -30) || (x > 58 && x < 78 && z > -9 && z < 15)) continue; (i % 3 ? shrubs : reeds).push([x, z, 0.8 + r() * 0.8]); }
  return [[tree, trees, { leaf: 0x3f5529, mid: 4.6, size: 2.9, lamp: 0.55 }], [shrub, shrubs, { leaf: 0x3a522b, mid: 0.2, size: 0.8, lamp: 0.75, flower: 0xf4e9dc }], [shrub, flowers, { leaf: 0x48602f, mid: 0.2, size: 0.81, lamp: 1.0, flower: 0xe08a5a }], [reed, reeds, { leaf: 0x7c7a52, mid: 0.2, size: 1.2, lamp: 0.85, flower: 0xe8d3b2 }]];
}
/** What the lobby sees through its glass: a low bed close by, grasses behind it, trees against the city. */
export function lobbyGarden({ tree, shrub, reed }) {
  const r = seeded(7), near = [], tall = [], trees = []; for (let i = 0; i < 26; i++) { const k = i / 25, w = () => (r() - 0.5) * 0.8; near.push([15.6 + w(), -9 + 21 * k, 0.8 + r() * 0.5]); tall.push([17.2 + w(), -10 + 23 * k, 0.8 + r() * 0.5]); if (Math.abs(k - 0.5) > 0.16) { near.push([-15 + 30 * k, 12 + w(), 0.8 + r() * 0.5]); tall.push([-15 + 32 * k, 13.6 + w(), 0.8 + r() * 0.5]); } }
  for (let i = 0; i < 34; i++) { const a = -0.75 + (i / 33) * 3.0, d = 34 + r() * 24; trees.push([Math.cos(a) * d, Math.sin(a) * d, 0.8 + r() * 0.5]); }
  return [[tree, trees, { leaf: 0x3f5529, mid: 4.6, size: 2.9, lamp: 0.55 }], [shrub, near, { leaf: 0x3a522b, mid: 0.2, size: 0.8, lamp: 0.75, flower: 0xf4e9dc }], [reed, tall, { leaf: 0x7c7a52, mid: 0.2, size: 1.2, lamp: 0.85, flower: 0xe8d3b2 }]];
}
/** The trees below the windows of the suite and the restaurant. */
export function lawnTrees({ tree }) { const r = seeded(29), t = []; for (let i = 0; i < 64; i++) { const a = -0.5 + r() * 4.1, d = 19 + 24 * Math.sqrt(r()); t.push([Math.cos(a) * d, Math.sin(a) * d, 0.8 + r() * 0.6]); } return [[tree, t, { leaf: 0x3f5529, mid: 4.6, size: 2.9, lamp: 0.55 }]]; }
const PAINT = [0x15171b, 0xd9d6cf, 0x3b2a20, 0x5c6470, 0x0f1c2b, 0x8c8479];
export function cars(props, sky) {
  const g = new THREE.Group(), glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.62).multiplyScalar(3) }), tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.08, 0.04).multiplyScalar(2) });
  [["car_sedan", 30, 14.6, 0], ["car_suv", 37.5, 9.2, 0], ["car_sedan", 45, 14.4, Math.PI], ["car_suv", -2, 21.4, 0], ["car_sedan", 58, 20.6, Math.PI], ["car_sedan", -30, 36.4, 0], ["car_suv", 28, 36.6, 0], ["car_sedan", 4, 43, Math.PI], ["car_suv", 62, 42.8, Math.PI], ["car_sedan", 96, 36.5, 0]].forEach(([n, x, z, a], i) => {
    const c = props[n].clone(true); c.position.set(x, 0, z); c.rotation.y = a; const paint = new THREE.MeshStandardMaterial({ color: PAINT[i % PAINT.length], metalness: 0.35, roughness: 0.25, envMap: sky, envMapIntensity: 0.9 });
    c.traverse((o) => { if (!o.isMesh) return; const k = o.material.name; if (k === "car_paint") o.material = paint; else if (k === "lamp_head") o.material = glow; else if (k === "lamp_tail") o.material = tail; else { o.material = o.material.clone(); o.material.envMap = sky; if (k === "car_glass") { o.material.color.set(0x0a0d12); o.material.roughness = 0.05; o.material.metalness = 0.3; } } }); g.add(c);
  }); return g;
}
