// Conveyor system: planar paths (lines + arcs), an accumulating-line simulation that keeps items
// from ever overlapping, and builders for belt and roller conveyors that follow a path exactly.
import * as THREE from "three";
import { clamp } from "./util.js";

const _t = new THREE.Vector3();

/** A planar path at constant height made of straight lines and circular arcs. */
export class Path {
  constructor(y = 0) {
    this.y = y;
    this.segs = [];
    this.length = 0;
  }
  line(x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    this.segs.push({ type: "line", x0, z0, x1, z1, len, s0: this.length });
    this.length += len;
    return this;
  }
  /** Arc around (cx, cz), angle a measured as (cos a, sin a) in XZ, from a0 to a1. */
  arc(cx, cz, r, a0, a1) {
    const len = Math.abs(a1 - a0) * r;
    this.segs.push({ type: "arc", cx, cz, r, a0, a1, len, s0: this.length });
    this.length += len;
    return this;
  }
  seg(s) {
    for (const g of this.segs) if (s <= g.s0 + g.len) return g;
    return this.segs[this.segs.length - 1];
  }
  pointAt(s, out = new THREE.Vector3()) {
    s = clamp(s, 0, this.length);
    const g = this.seg(s);
    const u = g.len > 0 ? (s - g.s0) / g.len : 0;
    if (g.type === "line") return out.set(g.x0 + (g.x1 - g.x0) * u, this.y, g.z0 + (g.z1 - g.z0) * u);
    const a = g.a0 + (g.a1 - g.a0) * u;
    return out.set(g.cx + g.r * Math.cos(a), this.y, g.cz + g.r * Math.sin(a));
  }
  tangentAt(s, out = new THREE.Vector3()) {
    s = clamp(s, 0, this.length);
    const g = this.seg(s);
    if (g.type === "line") return out.set(g.x1 - g.x0, 0, g.z1 - g.z0).normalize();
    const u = (s - g.s0) / g.len;
    const a = g.a0 + (g.a1 - g.a0) * u;
    const k = Math.sign(g.a1 - g.a0);
    return out.set(-Math.sin(a) * k, 0, Math.cos(a) * k);
  }
  /** Yaw (rotation.y) that points local +X along the direction of travel. */
  yawAt(s) {
    this.tangentAt(s, _t);
    return Math.atan2(-_t.z, _t.x);
  }
  /** Left-hand normal in XZ. */
  normalAt(s, out = new THREE.Vector3()) {
    this.tangentAt(s, out);
    return out.set(out.z, 0, -out.x);
  }
  samples(step = 0.15) {
    const out = [];
    const n = Math.max(2, Math.ceil(this.length / step));
    for (let i = 0; i <= n; i++) out.push((this.length * i) / n);
    return out;
  }
}

/** A THREE.Curve that follows a Path between s0 and s1 with a lateral offset (for guide rails). */
export class PathCurve extends THREE.Curve {
  constructor(path, s0, s1, offset, y) {
    super();
    Object.assign(this, { path, s0, s1, offset, yy: y });
  }
  getPoint(u, out = new THREE.Vector3()) {
    const s = this.s0 + (this.s1 - this.s0) * u;
    const p = this.path.pointAt(s, out);
    const n = this.path.normalAt(s, _t);
    return p.set(p.x + n.x * this.offset, this.yy, p.z + n.z * this.offset);
  }
}

/**
 * Accumulating conveyor: items move at `speed` but stop behind the item ahead (min `pitch` apart),
 * at the end of the line, and at stops that hold them. Items can never overlap or skip.
 * items[] is kept sorted front (largest s) first.
 */
export class AccumLine {
  constructor(path, { speed, pitch, endS }) {
    this.path = path;
    this.speed = speed;
    this.pitch = pitch;
    this.endS = endS ?? path.length;
    this.items = [];
    this.stops = [];
  }
  addStop(s, hold) {
    this.stops.push({ s, hold });
  }
  /** True if an item can be placed at s without violating the pitch. */
  canPlace(s, pitch = this.pitch) {
    for (const it of this.items) if (Math.abs(it.s - s) < pitch - 1e-6) return false;
    return true;
  }
  insert(item, s) {
    item.s = s;
    item.moving = true;
    this.items.push(item);
    this.items.sort((a, b) => b.s - a.s);
  }
  remove(item) {
    const i = this.items.indexOf(item);
    if (i >= 0) this.items.splice(i, 1);
  }
  step(dt) {
    let ahead = null;
    for (const it of this.items) {
      let lim = this.endS;
      if (ahead) lim = Math.min(lim, ahead.s - this.pitch);
      for (const st of this.stops) if (it.s <= st.s + 1e-6 && st.hold(it)) lim = Math.min(lim, st.s);
      const ns = Math.min(it.s + this.speed * dt, lim);
      it.moving = ns > it.s + 1e-6;
      if (ns > it.s) it.s = ns;
      ahead = it;
    }
  }
  /** Is the front item stopped at the end of the line? */
  frontAtEnd() {
    const f = this.items[0];
    return f && f.s >= this.endS - 1e-4 && !f.moving ? f : null;
  }
}

// ---------------------------------------------------------------- geometry builders

function ribbon(path, s0, s1, w0, w1, y0, y1, texLen, step = 0.12) {
  // Generic strip between lateral offsets w0..w1 at heights y0..y1 (flat or vertical).
  const n = Math.max(2, Math.ceil((s1 - s0) / step));
  const pos = [], uv = [], idx = [];
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    path.pointAt(s, p);
    path.normalAt(s, nn);
    pos.push(p.x + nn.x * w0, y0, p.z + nn.z * w0, p.x + nn.x * w1, y1, p.z + nn.z * w1);
    uv.push(0, s / texLen, 1, s / texLen);
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A rounded bar that follows the path: w0..w1 across, y0..y1 high. */
function bar(path, s0, s1, w0, w1, y0, y1, r, step = 0.14) {
  const [a, b] = w0 < w1 ? [w0, w1] : [w1, w0], ring = [], C = 3;
  for (const [cx, cy, t0] of [[b - r, y1 - r, 0], [a + r, y1 - r, 1], [a + r, y0 + r, 2], [b - r, y0 + r, 3]]) for (let i = 0; i <= C; i++) { const t = (t0 + i / C) * Math.PI / 2; ring.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); }
  const n = Math.max(2, Math.ceil((s1 - s0) / step)), k = ring.length, pos = [], nor = [], idx = [], p = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n; path.pointAt(s, p); path.normalAt(s, nn);
    for (const [w, y, nw, ny] of ring) { pos.push(p.x + nn.x * w, y, p.z + nn.z * w); nor.push(nn.x * nw, ny, nn.z * nw); }
    if (i < n) for (let j = 0; j < k; j++) { const q = i * k + j, u = i * k + ((j + 1) % k); idx.push(q, u, q + k, u, u + k, q + k); }
  }
  for (const e of [0, n]) for (let j = 1; j < k - 1; j++) idx.push(...(e ? [e * k, e * k + j, e * k + j + 1] : [0, j + 1, j]));
  // the sideways direction may point either way along the path: make sure the faces look outwards
  const A = new THREE.Vector3(...pos.slice(0, 3)), E1 = new THREE.Vector3(...pos.slice(3, 6)).sub(A), E2 = new THREE.Vector3(...pos.slice(k * 3, k * 3 + 3)).sub(A);
  if (E1.cross(E2).dot(new THREE.Vector3(...nor.slice(0, 3))) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}

function inRanges(s, ranges) {
  return ranges.some(([a, b]) => s >= a && s <= b);
}

function legs(path, mats, { y, width, every = 1.6, skip = [], size = 0.045, color }) {
  const list = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let s = 0.3; s < path.length - 0.1; s += every) {
    if (inRanges(s, skip)) continue;
    path.pointAt(s, p);
    path.normalAt(s, n);
    for (const k of [-1, 1]) list.push([p.x + n.x * k * (width / 2 - 0.02), p.z + n.z * k * (width / 2 - 0.02), path.yawAt(s)]);
  }
  const h = y - 0.1;
  const R = size / 2, geo = new THREE.LatheGeometry([[0, 0], [R * 1.9, 0], [R * 1.9, 0.012], [R * 1.2, 0.03], [R, 0.05], [R, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
  const im = new THREE.InstancedMesh(geo, color || mats.stainless, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, z, yaw], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(1, 1, 1))));
  im.castShadow = true;
  im.receiveShadow = true;
  return im;
}

/**
 * Table-top belt conveyor for bottles: moving belt, stainless side frames, return belt,
 * guide rails (with gaps where machines handle the bottles) and legs.
 */
export function buildBeltConveyor(path, mats, { width = 0.2, railGaps = [], legSkip = [], rails = true, beltMat } = {}) {
  const group = new THREE.Group();
  const y = path.y;
  const belt = new THREE.Mesh(ribbon(path, 0, path.length, -width / 2, width / 2, y - 0.002, y - 0.002, 0.5), beltMat || mats.belt);
  belt.receiveShadow = true;
  group.add(belt);
  const ret = new THREE.Mesh(ribbon(path, 0, path.length, -width / 2, width / 2, y - 0.1, y - 0.1, 0.5), mats.rubber);
  group.add(ret);
  for (const k of [-1, 1]) {
    const off = k * (width / 2 + 0.012);
    const side = new THREE.Mesh(bar(path, 0, path.length, off - k * 0.008, off + k * 0.022, y - 0.13, y + 0.014, 0.011), mats.stainless);
    side.castShadow = true;
    side.receiveShadow = true;
    group.add(side);
  }
  if (rails) {
    // guide rails at bottle shoulder height, interrupted where machines handle the bottles
    const segs = [];
    let s0 = 0;
    const gaps = [...railGaps].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of gaps) {
      if (a > s0 + 0.2) segs.push([s0, a]);
      s0 = Math.max(s0, b);
    }
    if (path.length > s0 + 0.2) segs.push([s0, path.length]);
    for (const [a, b] of segs) {
      for (const k of [-1, 1]) {
        const curve = new PathCurve(path, a, b, k * 0.068, y + 0.16);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.ceil((b - a) * 3) + 2, 0.007, 6, false), mats.stainless);
        group.add(tube);
      }
    }
  }
  group.add(legs(path, mats, { y, width, skip: legSkip }));
  return group;
}

/**
 * Powered roller conveyor (cartons / pallets): channel frames, rollers (instanced) whose
 * rotation is driven by scrolling the roller texture, and legs.
 */
export function buildRollerConveyor(path, mats, { width = 0.5, rollerR = 0.03, pitch = 0.1, skip = [], legSkip = [], frameMat, rollerMat } = {}) {
  const group = new THREE.Group();
  const y = path.y;
  for (const k of [-1, 1]) {
    const off = k * (width / 2 + 0.03);
    const ch = new THREE.Mesh(bar(path, 0, path.length, off - k * 0.028, off + k * 0.012, y - 0.14, y + 0.026, 0.016), frameMat || mats.machineBlue);
    ch.castShadow = true;
    ch.receiveShadow = true;
    group.add(ch);
  }
  const list = [];
  for (let s = pitch / 2; s < path.length; s += pitch) if (!inRanges(s, skip)) list.push(s);
  const geo = new THREE.CylinderGeometry(rollerR, rollerR, width, 14, 1, false);
  const im = new THREE.InstancedMesh(geo, rollerMat || mats.roller, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  list.forEach((s, i) => {
    path.pointAt(s, p);
    p.y = y - rollerR;
    q.setFromAxisAngle(up, path.yawAt(s)).multiply(qx);
    im.setMatrixAt(i, m.compose(p, q, one));
  });
  im.receiveShadow = true;
  im.castShadow = true;
  group.add(im);
  group.add(legs(path, mats, { y, width: width + 0.06, skip: legSkip, every: 1.5, color: frameMat || mats.stainless }));
  return group;
}
