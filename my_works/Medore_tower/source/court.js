// Forecourt: the low building beside the entrance, and cars that drive round the court, pull into a bay, wait and leave again.
import * as THREE from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import * as L from './layout.js'; import * as CAR from './cars.js';
const box = (x0, y0, z0, x1, y1, z1, c) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), k = new THREE.Color(c), a = new Float32Array(72); for (let i = 0; i < 72; i += 3) a.set([k.r, k.g, k.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
// one storey, green glass behind upright dark slats, under a thick white roof (reference: 2 Tower Entrance)
export function annex(glass, vc) { const [x0, x1, z0, z1, h] = L.ANNEX, s = [], add = (...a) => s.push(box(...a));
  for (let z = z0 + .1; z < z1; z += .42) add(x0 - .16, .1, z, x0 - .02, h, z + .13, '#11201c');
  for (let x = x0; x < x1 + .1; x += .42) add(x, .1, z0 - .2, x + .24, h, z0 - .02, '#0d1412');
  for (let z = z0 + .1; z < z1; z += .84) add(x1 + .02, .1, z, x1 + .16, h, z + .2, '#11201c');
  add(x0 - .1, 0, z0 - .1, x1 + .1, .16, z1, '#8d8a83'); add(x0 - .5, h, z0 - .5, x1 + .5, h + 1.15, z1, '#eceae5'); add(x0 + .1, h + 1.15, z0 + .1, x1 - .1, h + 1.2, z1, '#c9c6bf');
  const g = new THREE.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2), a = new THREE.Mesh(g, glass), b = new THREE.Mesh(mergeGeometries(s), vc); a.name = 'ENT_annex'; b.name = 'ENT_annexSlats'; for (const m of [a, b]) { m.castShadow = m.receiveShadow = true; m.layers.enable(2); } return [a, b]; }
// the court is one closed one-way lane, so nobody ever has to cross another car's way
const R = 5, V = 5.6;
export class Court { constructor(n) { const P = L.sample(L.LOOP, 1.4, true); this.P = P; const D = this.D = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; D.push(D[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.len = D[P.length];
    const at = x => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.abs(a[1] - L.AISLE) < .4 && a[0] >= x && b[0] < x) return D[i] + a[0] - x; } return 0; };
    this.cars = L.BAYS.slice(0, n).map(([x, z], i) => { const k = ['m3', 'x7', 'm4', 'r8', 'x7', 'm3'][i % 6], q = CAR.MODELS.includes(k) ? k : CAR.pickModel(i * 7 + 3), side = Math.sign(z - L.AISLE), arc = R * Math.PI / 2, c = { k: q, c: CAR.pickPaint(q, i * 5 + 2), y: .05, moving: true, s: 0, v: 0, bx: x, side, arc, all: arc + Math.abs(z - L.AISLE) - R, l0: at(x + R), l: 0, u: 0, t: 0, mode: 'go', want: false };
      if (i % 2) { c.mode = 'park'; c.u = c.all; c.t = 5 + i * 5; c.l = c.l0; } else c.l = this.len * (i / 2 + .15) / Math.ceil(n / 2) % this.len; return c; }); this.step(0); }
  point(l) { const { P, D, len } = this; l = (l % len + len) % len; let a = 0, b = P.length; while (b - a > 1) { const m = a + b >> 1; if (D[m] <= l) a = m; else b = m; } const p = P[a], q = P[(a + 1) % P.length], t = (l - D[a]) / (D[a + 1] - D[a]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; }
  step(dt, me) { const W = this.len, gap = (a, b) => ((b - a) % W + W) % W;
    for (const c of this.cars) { let want = 0;
      if (c.mode === 'go') { want = V; for (const o of this.cars) if (o !== c && (o.mode === 'go' || o.mode !== 'park' && o.u < o.all * .85)) want = Math.min(want, Math.max(0, (gap(c.l, o.l) - 8.5) * .7)); const d = gap(c.l, c.l0); if (c.want && d < 14) want = Math.min(want, 2 + d * .26); }
      else if (c.mode === 'in') want = Math.min(2.4, .25 + (c.all - c.u) * .9); else if (c.mode === 'out') want = Math.min(1.9, .25 + Math.min(c.u, c.all - c.u + .4) * .9);
      if (me) { const dx = me.x - c.x, dz = me.z - c.z, s = c.mode === 'out' ? -1 : 1, a = (dx * Math.cos(c.r) - dz * Math.sin(c.r)) * s, l = Math.abs(dx * Math.sin(c.r) + dz * Math.cos(c.r)); if (a > 0 && a < 14 && l < 2.6) want = Math.min(want, Math.max(0, (a - 6.2) * .7)); }
      c.v += THREE.MathUtils.clamp(want - c.v, (me ? -9 : -5) * dt, 1.9 * dt); const m = c.v * dt;
      if (c.mode === 'go') { const d = gap(c.l, c.l0); c.l = (c.l + m) % W; c.s += m; if (!c.want && d > W * .4 && d < W * .6) c.want = true; if (c.want && d <= m + 1e-6) { c.mode = 'in'; c.want = false; c.l = c.l0; c.u = 0; } }
      else if (c.mode === 'in') { c.u += m; c.s += m; if (c.u >= c.all - .02) { c.u = c.all; c.v = 0; c.mode = 'park'; c.t = 14 + 16 * Math.random(); } }
      else if (c.mode === 'park') { c.v = 0; c.t -= dt; if (c.t < 0 && this.cars.every(o => o === c || o.mode === 'park' || (o.mode === 'go' ? gap(o.l, c.l0) > 26 && gap(c.l0, o.l) > 10 : Math.min(gap(o.l0, c.l0), gap(c.l0, o.l0)) > 16))) c.mode = 'out'; }
      else { c.u -= m; c.s -= m; if (c.u <= 0) { c.u = 0; c.v = 0; c.mode = 'go'; c.l = c.l0; } }
      if (c.mode === 'go') { const p = this.point(c.l), a = this.point(c.l - 1.4), b = this.point(c.l + 1.4); c.x = p[0]; c.z = p[1]; c.r = -Math.atan2(b[1] - a[1], b[0] - a[0]); }
      else { const h = Math.min(1, c.u / c.arc) * Math.PI / 2; c.x = c.bx + R - R * Math.sin(h); c.z = L.AISLE + c.side * (R * (1 - Math.cos(h)) + Math.max(0, c.u - c.arc)); c.r = -Math.atan2(c.side * Math.sin(h), -Math.cos(h)); } } } }
// upper basin beside the doors: stone rim and water on top of the block (BASIN: x0, x1, z0, z1, top of the block)
export const BASIN = [-26.4, -24, -16.84, -12.7, .8];
export function basin(water, vc) { const [x0, x1, z0, z1, y] = BASIN, w = .13, h = y + .2, c = '#8a8986', a = new THREE.Mesh(mergeGeometries([box(x0, y - .05, z0, x0 + w, h, z1, c), box(x1 - w, y - .05, z0, x1, h, z1, c), box(x0 + w, y - .05, z0, x1 - w, h, z0 + w, c), box(x0 + w, y - .05, z1 - w, x1 - w, h, z1, c)]), vc), g = new THREE.PlaneGeometry(x1 - x0 - 2 * w, z1 - z0 - 2 * w).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y + .12, (z0 + z1) / 2), P = g.attributes.position; for (let i = 0; i < P.count; i++) g.attributes.uv.setXY(i, P.getX(i), P.getZ(i)); const b = new THREE.Mesh(g, water); a.name = 'ENT_basinRim'; b.name = 'ENT_basin water'; a.castShadow = a.receiveShadow = b.receiveShadow = true; return [a, b]; }
