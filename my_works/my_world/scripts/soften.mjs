// Rounds the edges of a Sculta source before it is built: every box gets a bevel in proportion to its thinnest side, every
// larger cylinder a soft rim. Boxes that are only used to cut are left alone, and so is anything thinner than 2.4 cm.
const AIRPORT = /^(hangar|terminal|jet_bridge|control_tower|radar_mast|radar_antenna|guard_cabin|boom_base|boom_arm|runway_light|taxi_sign|windsock|fence_post|flood_mast)$/;
export const softens = (name) => !AIRPORT.test(name) && !/^(bottle|fan_blades|label_roll|wheel|(car|truck)_.*|forklift.*)$/.test(name);

const close = (s, i) => { let d = 0; for (; i < s.length; i++) { if (s[i] === "(" || s[i] === "[") d++; else if (s[i] === ")" || s[i] === "]") { if (!--d) return i; } } return -1; };
const split = (s) => { const out = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { if ("([".includes(s[i])) d++; else if (")]".includes(s[i])) d--; else if (s[i] === "," && !d) { out.push(s.slice(a, i).trim()); a = i + 1; } } out.push(s.slice(a).trim()); return out; };

/** A chamfer whose own edges are taken off again: five facets from side to side. Small ones stay single; their shading rounds them. */
const round = (w) => `bevel(sharp, ${w.toFixed(4)})` + (w > 0.02 ? ` | bevel(sharp, ${(w * 0.36).toFixed(4)})` : "");

/** skip: indices of shapes to leave sharp (the builder finds them when a bevel does not come out watertight). */
export function soften(src, skip = new Set()) {
  const vars = {};
  const num = (e) => { try { return Function(...Object.keys(vars), `return (${e})`)(...Object.values(vars)); } catch { return NaN; } };
  for (const m of src.matchAll(/^([A-Za-z_]\w*)\s*=\s*([-\d.*/+ ()A-Za-z_]+?)\s*(?:#.*)?$/gm)) { const v = num(m[2]); if (Number.isFinite(v)) vars[m[1]] = v; }
  const cuts = [];
  for (const m of src.matchAll(/\bcut\(/g)) cuts.push([m.index, close(src, m.index + 3)]);
  let out = "", at = 0, n = 0;
  for (const m of src.matchAll(/\b(box|cyl)\(/g)) {
    const i = m.index, end = close(src, i + 3) + 1, line = src.lastIndexOf("\n", i) + 1;
    if (src.slice(line, i).includes("#") || cuts.some(([a, b]) => i > a && i < b)) continue;
    const args = split(src.slice(i + 4, end - 1)), pos = args.filter((a) => !/^\w+\s*=[^=]/.test(a)).map(num);
    let bevel = "";
    const next = src.slice(end).match(/^\s*(?:#.*\n\s*)?\|\s*(\w+)\(/)?.[1];
    if (m[1] === "box") {
      const s = Math.min(...pos.slice(0, 3)), big = [...pos].sort((a, b) => b - a)[1];
      if (!(s >= 0.024)) continue;
      const w = Math.min(s * 0.3, 0.012 + big * 0.055, 0.075);
      bevel = next === "shell" ? `bevel(vertical, ${w.toFixed(4)}, segs=3)` : round(w);
    } else {
      const s = Math.min(pos[0], pos[1]);
      if (!(pos[0] >= 0.06) || !(pos[1] >= 0.05) || next === "scale") continue;
      bevel = round(Math.min(s * 0.16, 0.035));
    }
    if (skip.has(n++)) continue;
    out += src.slice(at, i) + `(${src.slice(i, end)} | ${bevel})`;
    at = end;
    if (next === "bevel") {      // it had its own, partial one
      const b = src.indexOf("bevel(", end), e = close(src, b + 5) + 1;
      if (m[1] === "box" && /\|\s*$/.test(src.slice(end, b))) { const own = round(num(split(src.slice(b + 6, e - 1))[1])); out = out.slice(0, out.length - `(${src.slice(i, end)} | ${bevel})`.length) + `(${src.slice(i, end)} | ${own})`; at = e; }
    }
  }
  return { text: out + src.slice(at), count: n };
}
