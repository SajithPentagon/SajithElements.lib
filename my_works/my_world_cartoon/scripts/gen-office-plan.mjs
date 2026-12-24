// Builds src/office-plan.js from the office seating plan (the HTML seat map and its SVG background).
//  node scripts/gen-office-plan.mjs <plan-dom.json> <plan-svg.json>
// plan-dom.json: every table group and seat as laid out by the seat-map page (positions in plan px, 1920 wide)
// plan-svg.json: the SVG background's shapes (bounds in SVG units) from SVGLoader
// Output coordinates are plan px (x right, y down), 1920 × 1439.5 for the whole floor.
import fs from "fs";

const [domPath, svgPath] = process.argv.slice(2);
const dom = JSON.parse(fs.readFileSync(domPath, "utf8"));
const svg = JSON.parse(fs.readFileSync(svgPath, "utf8"));
const K = 1920 / 1796.5;                         // SVG units → plan px
const PX = 1 / 0.022;                            // metres → plan px (the 3D model uses 0.022 m per px)
const r1 = (v) => Math.round(v * 10) / 10;
const box = (o) => o.b.map((v) => v * K);
const centre = ([x0, y0, x1, y1]) => [(x0 + x1) / 2, (y0 + y1) / 2];

// how each desk group's seats face their desks
const DIR = {
  single_table_top: "v", four_table_top1: "v", two_single_top1: "v", single_single_top: "v",
  single_table_side: "h", four_double_top: "h", hr_table_small: "h",
  three_table_top: "n", eight_bottom_row: "n", middle_row_two_right: "n",
  right_row_six_left: "w", middle_row_three_right: "w", middle_row_three_right1: "w", right_row_six_right: "e",
};
// first pinwheel screen colour per cluster group (they alternate blue / green, as on the plan)
const PIN_FIRST = { table6: "blue", table7: "blue", table8: "blue", table21: "green", table22: "green", table19: "blue" };
const ROW_SCREEN = { two_single_top1: "green", single_single_top: "green", four_double_top: "green", single_table_side: "blue", single_table_top: "blue", four_table_top1: "blue", hr_table_small: "green" };

const seats = [], desks = [], screens = [], dividers = [];
for (const t of dom.tables) {
  const id = t.cls.trim().split(/\s+/)[0];
  const type = (t.bgimg.match(/tables\/([^.]+)\.svg/) || [])[1];
  const [rx, ry, rw, rh] = t.r, cx = rx + rw / 2, cy = ry + rh / 2;
  const list = t.seats.map((s) => ({
    x: r1(s.r[0] + s.r[2] / 2), y: r1(s.r[1] + s.r[3] / 2),
    desk: /^Desk No/.test(s.label || "") ? s.label.replace(/Desk No\s*:\s*/, "") : null,
    role: /^Desk No/.test(s.label || "") ? null : s.label || null,
    booked: !!s.booked, initials: s.num || null, name: s.name || null,
    title: s.pos && !/Lorem|^TMNF$|^HR Desk$/.test(s.pos) ? s.pos : null,
  }));
  if (/^shape_/.test(type)) {
    // pinwheel clusters of three (as on the plan): three desk bars radiate from the centre; each bar's back
    // edge is a screen on a line through the centre (together a Y), and each seat sits beside its bar
    let colour = PIN_FIRST[id] || "blue";
    for (let i = 0; i < list.length; i += 3) {
      const g = list.slice(i, i + 3);
      const gx = g.reduce((a, s) => a + s.x, 0) / g.length, gy = g.reduce((a, s) => a + s.y, 0) / g.length;
      for (const s of g) {
        const a = Math.atan2(s.y - gy, s.x - gx), rho = Math.hypot(s.x - gx, s.y - gy) / PX;
        const u = a + Math.asin(Math.min(0.98, 0.9 / rho));    // screen line, 0.9 m beside the seat
        const face = u + Math.PI / 2;                           // the seat faces its desk and screen square on
        const nx = Math.cos(face), ny = Math.sin(face);
        seats.push({ ...s, face: r1(face * 1000) / 1000, kind: "desk" });
        desks.push({ x: r1(gx + (Math.cos(u) * 0.7 - nx * 0.32) * PX), y: r1(gy + (Math.sin(u) * 0.7 - ny * 0.32) * PX), w: r1(1.36 * PX), d: r1(0.62 * PX), rot: r1(face * 1000) / 1000, kind: "work" });
        screens.push({ x: r1(gx), y: r1(gy), ang: r1(u * 1000) / 1000, len: r1(1.46 * PX), colour, from: 0 });
      }
      colour = colour === "blue" ? "green" : "blue";
    }
    continue;
  }
  if (!type) continue;   // executive / reception desks come from the SVG below
  const mode = DIR[type];
  for (const s of list) {
    let dx = 0, dy = 0;
    if (mode === "v") dy = Math.sign(cy - s.y) || 1;
    else if (mode === "h") dx = Math.sign(cx - s.x) || 1;
    else if (mode === "n") dy = -1;
    else if (mode === "w") dx = -1;
    else if (mode === "e") dx = 1;
    const reach = mode === "v" ? Math.abs(cy - s.y) : mode === "h" ? Math.abs(cx - s.x) : 0.95 * PX;   // seat centre → desk back
    const depth = Math.max(0.5 * PX, Math.min(0.72 * PX, reach - 0.3 * PX));
    const off = 0.3 * PX + depth / 2;
    const rot = Math.atan2(dy, dx);
    seats.push({ ...s, face: r1(rot * 1000) / 1000, kind: "desk" });
    desks.push({ x: r1(s.x + dx * off), y: r1(s.y + dy * off), w: r1(1.3 * PX), d: r1(depth), rot: r1(rot * 1000) / 1000, kind: "work" });
    const bx = s.x + dx * (0.3 * PX + depth), by = s.y + dy * (0.3 * PX + depth);
    if (mode === "v" || mode === "h") screens.push({ x: r1(bx), y: r1(by), ang: r1((rot + Math.PI / 2) * 1000) / 1000, len: r1(1.3 * PX), colour: ROW_SCREEN[type] || "blue", from: -0.5 });
    else {   // desks along a wall: low white dividers between neighbours
      for (const side of [-1, 1]) dividers.push({ x: r1(s.x + dx * off - dy * side * 0.65 * PX), y: r1(s.y + dy * off + dx * side * 0.65 * PX), ang: r1(rot * 1000) / 1000, len: r1(depth) });
    }
  }
}
// merge duplicate dividers between neighbours
const uniq = [];
for (const d of dividers) if (!uniq.some((u) => Math.hypot(u.x - d.x, u.y - d.y) < 8)) uniq.push(d);

// executive desks, reception counter, standing desk, meeting / pantry tables from the SVG
const tables = [];
for (const o of svg.out) {
  const b = box(o);
  const w = b[2] - b[0], h = b[3] - b[1];
  if (/224, 135, 39/.test(o.fill)) tables.push({ b: b.map(r1), kind: "exec" });
  else if (/229, 178, 110/.test(o.fill)) {
    const kind = w > 100 && h < 25 ? "standing" : h > 150 && w > 50 && w < 60 && b[0] > 1000 && b[0] < 1100 ? "reception" : w < 25 ? "bench" : b[1] > 1330 ? "exec" : "meeting";
    tables.push({ b: b.map(r1), kind });
  }
}
// seats belonging to the exec / reception desks
for (const t of dom.tables) {
  const type = (t.bgimg.match(/tables\/([^.]+)\.svg/) || [])[1];
  if (type) continue;
  for (const s of t.seats) {
    const x = s.r[0] + s.r[2] / 2, y = s.r[1] + s.r[3] / 2;
    const near = tables.filter((q) => q.kind === "exec" || q.kind === "reception").map((q) => ({ q, d: Math.hypot(centre(q.b)[0] - x, centre(q.b)[1] - y) })).sort((a, b) => a.d - b.d)[0];
    const [qx, qy] = centre(near.q.b);
    const face = near.q.kind === "reception" ? 0 : Math.atan2(qy - y, qx - x);
    seats.push({ x: r1(x), y: r1(y), desk: null, role: s.label || null, booked: !!s.booked, initials: s.num || null, name: s.name || null, title: null, face: r1(face * 1000) / 1000, kind: "desk" });
  }
}
// meeting chairs (navy), stools and waiting-area seats (grey): face the nearest table
const chairs = [];
const tableCentres = tables.filter((q) => q.kind !== "exec").map((q) => centre(q.b));
for (const o of svg.out) {
  const b = box(o), w = b[2] - b[0];
  const navy = /28, 92, 124/.test(o.fill) && w < 32, grey = o.tag === "circle" && /183, 183, 183/.test(o.fill);
  if (!navy && !grey) continue;
  const [x, y] = centre(b);
  const near = tableCentres.map(([qx, qy]) => ({ qx, qy, d: Math.hypot(qx - x, qy - y) })).sort((a, b) => a.d - b.d)[0];
  const face = near && near.d < 3 * PX ? Math.atan2(near.qy - y, near.qx - x) : Math.PI / 2;
  chairs.push({ x: r1(x), y: r1(y), face: r1(face * 1000) / 1000, kind: grey ? "stool" : "meeting" });
}
// pod sofas (teal)
const sofas = svg.out.filter((o) => /28, 128, 163/.test(o.fill)).map((o) => box(o).map(r1));
// doors (red markers): centre and whether the wall runs across x (horizontal) or y (vertical)
const doors = svg.out.filter((o) => /255, 0, 0/.test(o.fill) && o.layer === "g").map((o) => {
  const b = box(o);
  return { x: r1((b[0] + b[2]) / 2), y: r1((b[1] + b[3]) / 2), along: b[2] - b[0] > b[3] - b[1] ? "x" : "y" };
});
// appliances from the seat map
const appliances = dom.others.filter((o) => /appliances/.test(o.cls)).map((o) => ({
  kind: /printer/.test(o.cls) ? (/shredder/.test(o.cls) ? "shredder" : "printer") : /water/.test(o.cls) ? "water" : /fridge/.test(o.cls) ? "fridge" : /coffee/.test(o.cls) ? "coffee" : "oven",
  x: r1(o.r[0] + o.r[2] / 2), y: r1(o.r[1] + o.r[3] / 2),
}));

const out = `// Generated by scripts/gen-office-plan.mjs from the office seating plan. Do not edit by hand.
// Plan px: x right, y down; the floor is 1920 × 1439.5 px (0.022 m per px in 3D).
export const SEATS = ${JSON.stringify(seats)};
export const DESKS = ${JSON.stringify(desks)};
export const SCREENS = ${JSON.stringify(screens)};
export const DIVIDERS = ${JSON.stringify(uniq)};
export const TABLES = ${JSON.stringify(tables)};
export const CHAIRS = ${JSON.stringify(chairs)};
export const SOFAS = ${JSON.stringify(sofas)};
export const DOORS = ${JSON.stringify(doors)};
export const APPLIANCES = ${JSON.stringify(appliances)};
`;
fs.writeFileSync("src/office-plan.js", out);
console.log(`seats ${seats.length}, desks ${desks.length}, screens ${screens.length}, dividers ${uniq.length}, tables ${tables.length} (${tables.map((t) => t.kind).join(",")}), chairs ${chairs.length}, sofas ${sofas.length}, doors ${doors.length}, appliances ${appliances.length}`);
