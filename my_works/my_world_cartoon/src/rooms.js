// Where the camera and the drone may go in: the terminal hall, the office lobby and the opened office floor, the three hangars and
// the glass factory. They come in through doors and open sides only; walls, glass and columns stop them (they slide along), low
// things such as desks and seats lift them over, and at a door they duck under its head.
//  - A room is a set of zones (rectangles with a roof or open sky). It can only be entered through its `gate` zones: the space in
//    front of a door or an open side.
//  - Solid boxes are the walls; everything else in the room is read from a height map drawn just under the door heads
//    (camera-guard.js), where whatever is cut through counts as solid.
import { BUILDING as B, DOCK, OFFICE, YARD_Y as Y } from "./layout.js";

const OVER = 0.45, AIR = 0.3, SUB = 0.12;                     // air kept under and over the camera; length of one step (m)
const TERMINAL = { x: 235, z: -14 }, HANGARS = [355, 400, 445], HANGAR_Z = -10;
const box = (x0, x1, z0, z1, y0 = -50, y1 = 100) => ({ x0, x1, z0, z1, y0, y1 });

export function defineRooms({ factory, office }) {
  const rooms = [];
  {                                                             // ---- terminal: blender/airport.py and interiors.py
    const { x, z } = TERMINAL, at = (x0, x1, z0, z1, y0 = 0, y1 = 20) => box(x + x0, x + x1, z + z0, z + z1, Y + y0, Y + y1), arc = (wz) => Y + 11.35 + 3.15 * (1 - ((wz - z) / 14.4) ** 2);
    const walls = [at(-32.6, -31.9, -10.6, 10.6), at(22.0, 33, -10.6, 10.6), at(-32.6, 33, -10.7, -9.95)], P = [-18.67, 0, 18.67];
    let from = -32.6;
    for (const p of P) { walls.push(at(from, p - 2.62, 10.2, 10.45)); from = p + 2.62; }
    walls.push(at(from, 33, 10.2, 10.45));
    for (const p of P) walls.push(at(p - 2.75, p + 2.75, 10.0, 11.95, 3.17, 20), at(p - 2.75, p - 2.6, 10.3, 11.9), at(p + 2.6, p + 2.75, 10.3, 11.9), at(p - 2.7, p - 1.32, 11.65, 11.9), at(p + 1.32, p + 2.7, 11.65, 11.9));
    for (const cx of [-24, -13.33, -4.67, 4.67, 13.33]) for (const cz of [-5.3, 5.6]) walls.push(at(cx - 0.2, cx + 0.2, cz - 0.2, cz + 0.2));
    walls.push(at(-3.2, 3.2, 1.45, 1.75, 4.15, 6.55), at(-20.8, -16.5, 3.9, 4.1, 4.2, 4.9), at(16.5, 20.8, 3.9, 4.1, 4.2, 4.9));
    rooms.push({
      name: "hall", R: at(-38, 38, -11, 23), cap: Y + 2.95, tall: Y + 4.0, cells: 7, solids: walls,
      zones: [{ ...at(-32, 22.1, -10.1, 10.4), roof: (_, wz) => arc(wz) - 0.75 }, { ...at(-28.3, 28.3, 10.4, 18.3), roof: () => Y + 5.0, gate: true }, { ...at(-38, 38, 18.3, 23), top: Y + 8.0, gate: true }, { ...at(-38, 38, 10.4, 18.3), top: Y + 5.0, gate: true }],
      door: P.map((p) => [[x + p, Y + 2.5, z + 8.2], [x + p, Y + 2.3, z + 13.2], [x + p, Y + 3.2, z + 22.4]]),
    });
  }
  {                                                             // ---- office lobby: blender/buildings.py (office_door) and interiors.py
    const cx = OFFICE.origin[0] + 960 * OFFICE.scale, z0 = OFFICE.origin[1] + 15 * OFFICE.scale, at = (x0, x1, d0, d1, y0 = 0, y1 = 40) => box(cx + x0, cx + x1, z0 - d1, z0 - d0, Y + y0, Y + y1);      // d: out of the building
    const solids = [at(-9.2, -8.95, -10.2, 0.1), at(8.95, 9.2, -10.2, 0.1), at(-9.2, 9.2, -10.3, -9.92), at(-30, -4.95, -0.1, 0.12), at(4.95, 30, -0.1, 0.12), at(-30, 30, -0.1, 0.4, 3.3), at(-5.1, 5.1, 2.1, 2.35, 2.6, 4.4), at(-1.5, 1.5, 0.72, 3.68, 0, 3.4)];
    for (const s of [-1, 1]) for (const [a, b] of [[1.5, 2.1], [3.9, 5.05]]) solids.push(at(Math.min(s * a, s * b), Math.max(s * a, s * b), 2.1, 2.35));
    for (const s of [-1, 1]) solids.push(at(s * 5 - 0.06, s * 5 + 0.06, 0, 2.3));
    rooms.push({
      name: "lobby", R: at(-12, 12, -10.5, 10.5), cap: Y + 2.3, tall: Y + 3.6, cells: 10, solids,
      zones: [{ ...at(-9, 9, -10, 0), roof: () => Y + 3.2 }, { ...at(-6.4, 6.4, 0, 5.2), roof: () => Y + 3.5, gate: true }, { ...at(-12, 12, 5.2, 10.5), top: Y + 6.0, gate: true }, { ...at(-12, 12, 0, 5.2), top: Y + 3.5, gate: true }],
      door: [-3, 3].map((x) => [[cx + x, Y + 1.9, z0 + 1.6], [cx + x, Y + 1.8, z0 - 3.6], [cx + x, Y + 2.1, z0 - 9.9]]),
    });
  }
  HANGARS.forEach((x, i) => {                                   // ---- hangars: blender/buildings.py, open towards the runway
    const z = HANGAR_Z, at = (x0, x1, z0, z1, y0 = 0, y1 = 20) => box(x + x0, x + x1, z + z0, z + z1, Y + y0, Y + y1);
    rooms.push({
      name: `hangar${i + 1}`, R: at(-23, 23, -25, 18), cap: Y + 7.0, tall: Y + 13, cells: 5, parked: i > 0,
      solids: [at(-20.5, -19.3, -17.6, 17.4), at(19.3, 20.5, -17.6, 17.4), at(-20.5, 20.5, 16.5, 17.4), at(-20.5, -12.4, -17.6, -16.4), at(12.4, 20.5, -17.6, -16.4), at(-20.5, 20.5, -17.6, -16.4, 8.4)],
      zones: [{ ...at(-20, 20, -17, 17), roof: (wx) => Y + 7 + 8 * Math.sqrt(Math.max(0, 1 - ((wx - x) / 20) ** 2)) - 0.8 }, { ...at(-23, 23, -25, -17), top: Y + 10.5, gate: true }],
      door: [-10.8, 10.8].map((d) => [[x + d, Y + 6.2, z - 14], [x + d, Y + 6.2, z - 18.5], [x + d, Y + 6.2, z - 24]]),
    });
  });
  {                                                             // ---- the factory: open front, and the dock door in its right wall
    const dz0 = DOCK.z - DOCK.doorW / 2, dz1 = DOCK.z + DOCK.doorW / 2, roofed = () => factory.roof.visible;
    const walls = [box(B.x0 - 0.2, B.x1 + 0.2, B.z0 - 0.2, B.z0 + 0.1, -5, B.wallH + 0.4), box(B.x0 - 0.2, B.x0 + 0.1, B.z0, B.z1, -5, B.wallH + 0.4), box(B.x1 - 0.1, B.x1 + 0.2, B.z0, dz0, -5, B.wallH + 0.4), box(B.x1 - 0.1, B.x1 + 0.2, dz1, B.z1, -5, B.wallH + 0.4), box(B.x1 - 0.1, B.x1 + 0.2, dz0, dz1, DOCK.doorH, B.wallH + 0.4)];
    rooms.push({
      name: "factory", R: box(B.x0 - 2, B.x1 + 10, B.z0 - 1, B.z1 + 10), cap: 5.2, over: 17.6, tall: 0, cells: 8, get solids() { return factory.walls.visible ? walls : []; },
      zones: [{ ...box(B.x0, B.x1, B.z0, B.z1), roof: () => (roofed() ? 17.6 : 1e4), get gate() { return !roofed(); }, get top() { return B.wallH + 2; } }, { ...box(B.x0 - 1, B.x1 + 1, B.z1, B.z1 + 9), top: 17, gate: true }, { ...box(B.x1, B.x1 + 1.9, dz0 - 0.4, dz1 + 0.4), roof: () => 4.4, gate: true }, { ...box(B.x1 + 1.9, B.x1 + 9, dz0 - 2, dz1 + 2), top: 4.4, gate: true }],
    });
  }
  {                                                             // ---- the opened office floor: down between its walls, then through its doorways
    const { x0, x1, z0, z1, y } = office.plan;
    rooms.push({
      name: "floor", R: box(x0 - 1, x1 + 1, z0 - 1, z1 + 1), cap: y + 2.0, tall: y + 2.9, cells: 8, solids: office.plan.walls, active: () => office.isOpen && office.lift > 0.99,
      zones: [{ ...box(x0, x1, z0, z1), top: y + 3.1, floor: y - 0.5, gate: true }],
    });
  }
  return rooms;
}

/** Walking about in the rooms. `ground(x, z)`: height of the bare ground. Every walker keeps its room in `st.room`. */
export function createRooms({ rooms, ground }) {
  const live = (r) => r.map && (!r.active || r.active());
  const zoneAt = (r, x, y, z, mine) => {
    for (const q of r.zones) {
      if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1 || (!mine && !q.gate) || y < (q.floor ?? -1e9)) continue;
      if (y < (mine || q.top === undefined ? (q.roof?.(x, z) ?? q.top) : q.top) + (mine ? 0.35 : 0)) return q;
    }
    return null;
  };
  /** Coming in from the open a little above a roof's edge: the roof to duck under. */
  const eave = (r, x, y, z, from) => (from && !from.roof ? r.zones.find((q) => q.roof && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y < q.roof(x, z) + 3.2) : null);
  const hit = (r, x, y, z, rad) => {
    for (const s of r.solids) if (x > s.x0 - rad && x < s.x1 + rad && z > s.z0 - rad && z < s.z1 + rad && y > s.y0 - rad * 0.7 && y < s.y1 + rad) return s;
    return null;
  };
  const tall = (r, x, y, z) => y < r.tall && r.map(x, z) > r.cap - 0.08;                                    // reaches past the heads of the doors
  const low = (r, x, y, z) => {
    let m = r.map(x, z);
    if (r.over && (m > r.cap - 0.08 || y > r.cap - 0.15)) m = r.mapOver(x, z);                                // the factory: under the ducts, or over them
    return Math.max(m, ground(x, z), r.floorY ?? -1e9) + OVER;
  };
  const high = (r, q, x, y, z) => {
    const top = q.roof ? q.roof(x, z) - AIR : 1e4;
    return r.over && y <= r.cap - 0.15 && r.map(x, z) <= r.cap - 0.08 && r.mapOver(x, z) > r.cap ? Math.min(top, r.cap - 0.16) : top;
  };
  const clear = (r, x, y, z, rad) => !hit(r, x, y, z, rad) && !tall(r, x, y, z);

  /** Move p by d in the room st.room: along walls, over seats and desks, under door heads. Sets st.room to null when it has left. */
  const walk = (st, p, d, rad) => {
    const r = st.room, n = Math.max(1, Math.ceil(d.length() / SUB)), sx = d.x / n, sy = d.y / n, sz = d.z / n, len = Math.hypot(sx, sz), climb = len * 1.4 + 1e-4;
    const go = (dx, dz, free) => {
      const x = p.x + dx, z = p.z + dz, q = zoneAt(r, x, p.y, z, true) ?? eave(r, x, p.y, z, zoneAt(r, p.x, p.y, p.z, true));
      if (!free) { if (hit(r, x, p.y, z, 0.05)) return false; p.x = x; p.z = z; return true; }                    // it was put too close to something: let it get away
      if (!q) { if (hit(r, x, p.y, z, rad)) return false; p.x = x; p.z = z; st.room = null; return true; }
      if (tall(r, x, p.y, z)) return false;
      const lo = low(r, x, p.y, z), hi = high(r, q, x, p.y, z), was = p.y;
      const rise = (y) => { p.y = y; if (!clear(r, p.x, p.y, p.z, rad)) { p.y = was; return false; } return true; };
      if (lo > hi) return false;
      if (p.y < lo - 0.01) { if (!rise(Math.min(lo, p.y + climb))) return false; if (p.y < lo - 0.01) return true; }
      if (p.y > hi + 0.01) { if (!rise(Math.max(hi, p.y - climb))) return false; if (p.y > hi + 0.01) return true; }
      const s = hit(r, x, p.y, z, rad);
      if (s) {
        const head = s.y0 - rad * 0.7 - 0.01;
        if (head < lo || p.y - head > 2.6) { p.y = was; return false; }
        const y = Math.max(head, p.y - climb), other = p.y; p.y = y;
        if (!clear(r, p.x, p.y, p.z, rad)) { p.y = other; return false; }
        if (hit(r, x, p.y, z, rad)) return p.y < other - 1e-5;                                                     // still coming down in front of the door
      }
      p.x = x; p.z = z; return true;
    };
    for (let i = 0; i < n && st.room; i++) {
      const q = zoneAt(r, p.x, p.y, p.z, true);
      if (!q) { st.room = null; break; }
      const free = clear(r, p.x, p.y, p.z, rad), lo = low(r, p.x, p.y, p.z), hi = high(r, q, p.x, p.y, p.z);
      let y = p.y + sy;
      y = sy < 0 ? Math.max(y, Math.min(p.y, lo)) : Math.min(y, Math.max(p.y, hi));
      if (!free || clear(r, p.x, y, p.z, rad)) p.y = y;
      if (len > 1e-7 && !go(sx, sz, free)) { if (Math.abs(sx) > 1e-7) go(sx, 0, free); if (st.room && Math.abs(sz) > 1e-7) go(0, sz, free); }
    }
  };
  /** The first spot on the way a → b that lies in front of a door or an open side: { room, x, y, z, k }. */
  const entry = (a, b) => {
    let best = null;
    for (const r of rooms) {
      const R = r.R;
      if (!live(r) || Math.max(a.x, b.x) < R.x0 || Math.min(a.x, b.x) > R.x1 || Math.max(a.z, b.z) < R.z0 || Math.min(a.z, b.z) > R.z1) continue;
      const n = Math.min(400, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.4)) || 1;
      for (let i = 0; i <= n; i++) {
        const k = i / n, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k;
        if (best && k >= best.k) break;
        if (zoneAt(r, x, y, z, false) && clear(r, x, y, z, 0.3) && y > low(r, x, y, z) - 0.6) { best = { room: r, x, y, z, k }; break; }
      }
    }
    return best;
  };
  /** The room a point is in, wherever in it. */
  const locate = (p) => rooms.find((r) => live(r) && zoneAt(r, p.x, p.y, p.z, true)) ?? null;
  const roofed = (r, p) => (zoneAt(r, p.x, p.y, p.z, true)?.roof?.(p.x, p.z) ?? 1e4) < 1e3;
  const under = (p) => { const r = locate(p); return !!r && roofed(r, p); };
  /** The way out of the room p is in (from the inside), through the door nearest to p and q; [] if none is needed. */
  const way = (p, q) => {
    const r = locate(p);
    if (!r?.door || (q && locate(q) === r) || !zoneAt(r, p.x, p.y, p.z, true)?.roof || zoneAt(r, p.x, p.y, p.z, false)) return [];
    return r.door.reduce((a, d) => (Math.hypot(d[0][0] - p.x, d[0][2] - p.z) < Math.hypot(a[0][0] - p.x, a[0][2] - p.z) ? d : a));
  };
  return { rooms, walk, entry, locate, roofed, under, way };
}
