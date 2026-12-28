// Flat painted textures for the cartoon look: soft two-tone patches, wide rounded joints, no dirt and no grain.
// Runs in a worker; every texture tiles.
function canvas(w, h = w) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Tiling value noise. */
function noise(seed) {
  const r = rng(seed), L = Float32Array.from({ length: 4096 }, r), s = (t) => t * t * (3 - 2 * t);
  const v = (x, y, n) => {
    const i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), g = (p, q) => L[((((q % n) + n) % n) * 61 + (((p % n) + n) % n) * 7 + n * 13) % 4096];
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  return (u, w, n, oct = 2) => { let t = 0, k = 1, z = 0; for (let o = 0; o < oct; o++) { t += v(u * n, w * n, n) * k; z += k; k *= 0.5; n *= 2; } return t / z; };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function pixels(S, fn) {
  const c = canvas(S), g = c.getContext("2d"), img = g.createImageData(S, S), o = [0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { fn(x / S, y / S, o); const i = (y * S + x) * 4; img.data[i] = o[0] * 255; img.data[i + 1] = o[1] * 255; img.data[i + 2] = o[2] * 255; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  return c;
}
const flat = (v) => { const c = canvas(4), g = c.getContext("2d"); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, 0, 4, 4); return c; };
const set = (color) => ({ color, rough: flat(255), bump: flat(128) });
const draw = (S, fn) => { const c = canvas(S); fn(c.getContext("2d"), S); return set(c); };

/** Three greys for the shaders. R: big soft patches, G: smaller ones, B: tufts. */
function patches(seed) {
  const a = noise(seed), b = noise(seed + 1), c = noise(seed + 2);
  return pixels(256, (u, v, o) => { o[0] = smooth(0.25, 0.75, a(u, v, 3)); o[1] = smooth(0.25, 0.75, b(u, v, 8)); o[2] = smooth(0.2, 0.8, c(u, v, 40, 1)); });
}
/** Panels: a colour with wide soft joints. [w, h] in tiles across the texture. */
const panels = (base, joint, light, nx, ny, w = 0.018) => draw(512, (g, S) => {
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  const dx = S / nx, dy = S / ny, t = S * w;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    if ((i + j) % 2) { g.fillStyle = light; g.fillRect(i * dx, j * dy, dx, dy); }
  }
  g.strokeStyle = joint; g.lineWidth = t; g.lineJoin = "round";
  for (let i = 0; i <= nx; i++) { g.beginPath(); g.moveTo(i * dx, 0); g.lineTo(i * dx, S); g.stroke(); }
  for (let j = 0; j <= ny; j++) { g.beginPath(); g.moveTo(0, j * dy); g.lineTo(S, j * dy); g.stroke(); }
});
/** Broad ribs that run down the sheet, each rounded by light and shade. */
const ribs = (a, b, c, n) => draw(256, (g, S) => {
  const w = S / n;
  for (let i = 0; i < n; i++) { const f = g.createLinearGradient(i * w, 0, (i + 1) * w, 0); f.addColorStop(0, c); f.addColorStop(0.16, a); f.addColorStop(0.5, b); f.addColorStop(0.84, a); f.addColorStop(1, c); g.fillStyle = f; g.fillRect(i * w, 0, w + 1, S); }
});

export const SURFACES = {
  floor: () => panels("#666d73", "#575e64", "#697076", 6, 6, 0.006),
  cladding: () => ribs("#dfe3e5", "#e4e8e9", "#cfd5d8", 6),
  roof: () => ribs("#b7c2c8", "#c1cbd0", "#a4b0b7", 3),
  precast: () => panels("#cdd3d6", "#bcc4c8", "#d1d7da", 2, 2, 0.012),
  asphalt: () => { const n = noise(5); return set(pixels(256, (u, v, o) => { const k = smooth(0.35, 0.65, n(u, v, 4)) * 0.035; o[0] = 0.345 + k; o[1] = 0.36 + k; o[2] = 0.38 + k; })); },
  grating: () => draw(64, (g, S) => { g.fillStyle = "#aab6bd"; g.fillRect(0, 0, S, S); g.fillStyle = "#7b8991"; for (let y = 6; y < S; y += 16) g.fillRect(6, y, S - 12, 7); }),
  chain: () => draw(64, (g, S) => { g.fillStyle = "#3b464e"; g.fillRect(0, 0, S, S); g.fillStyle = "#465159"; g.fillRect(0, 0, S, 12); g.fillRect(0, 32, S, 12); }),
  slats: () => draw(64, (g, S) => { g.fillStyle = "#e3e7e9"; g.fillRect(0, 0, S, S); g.fillStyle = "#d3d9dc"; g.fillRect(0, 0, S, S / 2); }),
  detail: () => flat(128),
  grass: () => set(patches(31)),
  litter: () => set(patches(47)),
  rock: () => set(patches(63)),
  // smooth billows for the smoke and the mist, and blotches for rock and soil
  turbulence: () => { const a = noise(71), b = noise(72), c = noise(73); return pixels(256, (u, v, o) => { o[0] = smooth(0.2, 0.8, a(u, v, 5)); o[1] = smooth(0.2, 0.8, b(u, v, 9)); o[2] = smooth(0.2, 0.8, c(u, v, 3)); }); },
};
/** Surfaces as raw canvases: sets are { color, rough, bump }, detail and turbulence are single canvases. */
export function generateSurfaceCanvases(names = Object.keys(SURFACES)) {
  const out = {};
  for (const n of names) out[n] = SURFACES[n]();
  return out;
}
