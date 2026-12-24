// Procedural, seamlessly tiling PBR texture generators (no three.js dependency, so this module also
// runs inside the texture Web Worker): polished concrete floor with saw-cut joints, cracks, oil stains
// and tyre marks; trapezoidal steel cladding with rain streaks; precast concrete; asphalt; galvanised
// grating; tabletop chain belt; roller-shutter slats; and a packed "surface detail" texture used by
// the triplanar machine shader.

// ---------------------------------------------------------------- noise
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic value noise: tiles exactly when the frequency is an integer. */
class Noise {
  constructor(seed) {
    const r = rng(seed);
    this.p = new Float32Array(256 * 256);
    for (let i = 0; i < this.p.length; i++) this.p[i] = r();
  }
  v(x, y, px, py) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py;
    const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const p = this.p;
    const a = p[y0 * 256 + x0], b = p[y0 * 256 + x1], c = p[y1 * 256 + x0], d = p[y1 * 256 + x1];
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  /** Fractal noise at (u, v) in [0,1); fx/fy are the base frequencies (integers), result ~[0,1]. */
  fbm(u, v, fx, fy = fx, oct = 4, gain = 0.5) {
    let s = 0, amp = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      s += amp * this.v(u * fx, v * fy, fx, fy);
      norm += amp;
      amp *= gain;
      fx = Math.min(256, fx * 2);
      fy = Math.min(256, fy * 2);
    }
    return s / norm;
  }
}

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const contrast = (x, k) => clamp01((x - 0.5) * k + 0.5);

function canvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
/** Run fn(u, v, x, y) -> writes into out arrays; returns { color, rough, bump } canvases. */
function paint(w, h, fn) {
  const cc = canvas(w, h), rc = canvas(w, h), bc = canvas(w, h);
  const ci = cc.getContext("2d").createImageData(w, h);
  const ri = rc.getContext("2d").createImageData(w, h);
  const bi = bc.getContext("2d").createImageData(w, h);
  const o = { r: 0, g: 0, b: 0, rough: 0.5, bump: 0.5 };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    fn(x / w, y / h, o, x, y);
    const i = (y * w + x) * 4;
    ci.data[i] = clamp01(o.r) * 255; ci.data[i + 1] = clamp01(o.g) * 255; ci.data[i + 2] = clamp01(o.b) * 255; ci.data[i + 3] = 255;
    const r = clamp01(o.rough) * 255, b = clamp01(o.bump) * 255;
    ri.data[i] = ri.data[i + 1] = ri.data[i + 2] = r; ri.data[i + 3] = 255;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = b; bi.data[i + 3] = 255;
  }
  cc.getContext("2d").putImageData(ci, 0, 0);
  rc.getContext("2d").putImageData(ri, 0, 0);
  bc.getContext("2d").putImageData(bi, 0, 0);
  return { color: cc, rough: rc, bump: bc };
}
/** Draw the same vector strokes on all three canvases with per-channel styles. */
function strokes(c, draw) {
  draw(c.color.getContext("2d"), "color");
  draw(c.rough.getContext("2d"), "rough");
  draw(c.bump.getContext("2d"), "bump");
}
function walk(r, x, y, n, step, turn, bounds) {
  const pts = [[x, y]];
  let a = r() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    a += (r() - 0.5) * turn;
    x = Math.min(bounds[1], Math.max(bounds[0], x + Math.cos(a) * step * (0.5 + r())));
    y = Math.min(bounds[1], Math.max(bounds[0], y + Math.sin(a) * step * (0.5 + r())));
    pts.push([x, y]);
  }
  return pts;
}
function poly(g, pts) {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.stroke();
}

// ---------------------------------------------------------------- sets
/** Polished industrial concrete; one tile = one 6 x 6 m slab bay with saw-cut joints on its edges. */
/** Precompute low-frequency fields on a coarse periodic grid; sample them bilinearly (much faster). */
function lowres(L, k, fn) {
  const d = new Float32Array(L * L * k), tmp = new Array(k);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    fn(x / L, y / L, tmp);
    for (let c = 0; c < k; c++) d[(y * L + x) * k + c] = tmp[c];
  }
  return (u, v, c) => {
    const fx = u * L, fy = v * L, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const xa = x0 % L, ya = y0 % L, xb = (xa + 1) % L, yb = (ya + 1) % L;
    const a = d[(ya * L + xa) * k + c], b = d[(ya * L + xb) * k + c], e = d[(yb * L + xa) * k + c], f = d[(yb * L + xb) * k + c];
    return a + (b - a) * tx + (e - a) * ty + (a - b - e + f) * tx * ty;
  };
}

/** Industrial porcelain floor tiles: 60 cm tiles, 10 x 10 per 6 m texture, grout, bevels, per-tile shade, wear. */
function concreteFloor() {
  const n1 = new Noise(11), n2 = new Noise(12), n3 = new Noise(13);
  const S = 1024, N = 10;
  const hash = (x, y, k) => { const h = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
  const low = lowres(256, 4, (u, v, o) => {
    o[0] = n1.fbm(u, v, 2, 2, 4);            // broad tonal drift
    o[1] = n2.fbm(u, v, 5, 5, 4);            // grime / wear
    o[2] = n1.fbm(u + 0.21, v, 3, 3, 4);     // polished traffic lanes
    o[3] = n2.fbm(u + 0.37, v, 4, 4, 5);     // stains
  });
  const G = 0.016, BEV = 0.05;               // grout half-width and bevel width (fraction of a tile)
  const c = paint(S, S, (u, v, o) => {
    const tu = u * N, tv = v * N, ix = Math.floor(tu), iy = Math.floor(tv);
    const fx = tu - ix, fy = tv - iy;
    const d = Math.min(fx, 1 - fx, fy, 1 - fy);
    const big = low(u, v, 0), grime = low(u, v, 1), lane = sstep(0.55, 0.8, low(u, v, 2)), stain = sstep(0.68, 0.84, low(u, v, 3));
    const fine = n3.fbm(u, v, 128, 128, 2);
    if (d < G) {                              // grout
      const l = 0.42 + (fine - 0.5) * 0.06 - grime * 0.06;
      o.r = l; o.g = l * 0.99; o.b = l * 0.97;
      o.rough = 0.95; o.bump = 0.18 + (fine - 0.5) * 0.1;
      return;
    }
    const h = hash(ix % N, iy % N, 1), h2 = hash(ix % N, iy % N, 2);
    const tone = (h - 0.5) * 0.07 + (h2 > 0.93 ? -0.05 : 0);         // per-tile batch shade, a few odd tiles
    const speck = n3.v(u * 384, v * 384, 384, 384);
    const sp = speck > 0.9 ? -0.045 : speck < 0.08 ? 0.03 : 0;          // porcelain fleck
    const edge = sstep(G, G + BEV, d);                                 // 0 at the bevel, 1 on the face
    let l = 0.7 * (1 + tone + (big - 0.5) * 0.08 + (fine - 0.5) * 0.04 + sp);
    l *= 1 - 0.12 * stain - 0.08 * sstep(0.55, 0.9, grime) - 0.05 * (1 - edge);
    o.r = l * 1.0; o.g = l * 0.985; o.b = l * 0.96;
    o.rough = 0.42 + (grime - 0.5) * 0.2 - lane * 0.14 + (1 - edge) * 0.25 + (h - 0.5) * 0.06 - stain * 0.15;
    o.bump = 0.35 + 0.45 * edge + (fine - 0.5) * 0.06 + sp * 0.6;
  });
  const r = rng(77);
  strokes(c, (g, ch) => {
    // faint forklift tyre marks
    if (ch !== "bump") {
      g.lineCap = "round";
      for (let i = 0; i < 2; i++) {
        const y0 = 160 + r() * 700, bend = (r() - 0.5) * 260;
        g.strokeStyle = ch === "color" ? `rgba(30,30,32,${0.02 + r() * 0.02})` : "rgba(90,90,90,0.08)";
        g.lineWidth = 14 + r() * 8;
        for (const off of [0, 70]) {
          g.beginPath();
          g.moveTo(60, y0 + off);
          g.bezierCurveTo(350, y0 + off + bend, 650, y0 + off - bend, 964, y0 + off + bend * 0.3);
          g.stroke();
        }
      }
    }
    // a few cracked tiles (crack confined to one tile)
    const T = S / N;
    for (let i = 0; i < 3; i++) {
      const tx = Math.floor(r() * N) * T, ty = Math.floor(r() * N) * T;
      const pts = walk(r, tx + T * (0.2 + r() * 0.6), ty + T * 0.1, 10, 9, 1.0, [0, S]).map(([x, y]) => [Math.min(tx + T - 4, Math.max(tx + 4, x)), Math.min(ty + T - 4, Math.max(ty + 4, y))]);
      g.strokeStyle = ch === "color" ? "rgba(60,60,62,0.6)" : ch === "rough" ? "rgba(235,235,235,0.8)" : "rgba(40,40,40,0.9)";
      g.lineWidth = 1.1;
      poly(g, pts);
    }
    // chipped corners
    for (let i = 0; i < 6; i++) {
      const cx = Math.round(r() * N) * T, cy = Math.round(r() * N) * T;
      g.fillStyle = ch === "color" ? "rgba(70,70,72,0.7)" : ch === "rough" ? "#ececec" : "#2a2a2a";
      g.beginPath(); g.arc(cx, cy, 3 + r() * 4, 0, Math.PI * 2); g.fill();
    }
  });
  return c;
}

// ---------------------------------------------------------------- landscape + vegetation
/**
 * Split an RGBA canvas into an opaque colour canvas whose transparent texels are filled with the
 * surrounding colour (so mipmaps never darken at the edges) and a separate greyscale alpha canvas.
 */
function cutout(src) {
  const W = src.width, H = src.height, d = src.getContext("2d").getImageData(0, 0, W, H).data;
  const n = W * H, pr = new Float32Array(n), pg = new Float32Array(n), pb = new Float32Array(n), pa = new Float32Array(n);
  let mr = 0, mg = 0, mb = 0, ma = 0;
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3] / 255;
    pr[i] = d[i * 4] * a; pg[i] = d[i * 4 + 1] * a; pb[i] = d[i * 4 + 2] * a; pa[i] = a;
    mr += pr[i]; mg += pg[i]; mb += pb[i]; ma += a;
  }
  const blur = (arr, R) => {   // separable box blur, two passes
    const t = new Float32Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -R; x <= R; x++) s += arr[y * W + Math.min(W - 1, Math.max(0, x))];
        for (let x = 0; x < W; x++) { t[y * W + x] = s / (2 * R + 1); s += arr[y * W + Math.min(W - 1, x + R + 1)] - arr[y * W + Math.max(0, x - R)]; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -R; y <= R; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x];
        for (let y = 0; y < H; y++) { arr[y * W + x] = s / (2 * R + 1); s += t[Math.min(H - 1, y + R + 1) * W + x] - t[Math.max(0, y - R) * W + x]; } }
    }
  };
  const br = pr.slice(), bg = pg.slice(), bb = pb.slice(), ba = pa.slice();
  for (const arr of [br, bg, bb, ba]) blur(arr, 10);
  const color = canvas(W, H), alpha = canvas(W, H);
  const ci = color.getContext("2d").createImageData(W, H), ai = alpha.getContext("2d").createImageData(W, H);
  const gr = mr / ma, gg = mg / ma, gb = mb / ma;
  for (let i = 0; i < n; i++) {
    let r, g, b;
    if (pa[i] > 0.02) { r = pr[i] / pa[i]; g = pg[i] / pa[i]; b = pb[i] / pa[i]; }
    else if (ba[i] > 1e-4) { r = br[i] / ba[i]; g = bg[i] / ba[i]; b = bb[i] / ba[i]; }
    else { r = gr; g = gg; b = gb; }
    ci.data[i * 4] = r; ci.data[i * 4 + 1] = g; ci.data[i * 4 + 2] = b; ci.data[i * 4 + 3] = 255;
    ai.data[i * 4] = ai.data[i * 4 + 1] = ai.data[i * 4 + 2] = pa[i] * 255; ai.data[i * 4 + 3] = 255;
  }
  color.getContext("2d").putImageData(ci, 0, 0);
  alpha.getContext("2d").putImageData(ai, 0, 0);
  return { color, alpha };
}

/** Draw with wrap-around copies so vector strokes tile seamlessly. */
function wrapDraw(g, S, fn) {
  for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.save(); g.translate(ox, oy); fn(g); g.restore(); }
}
/** Meadow grass seen from above, 4 m tile: multi-green speckle, dry strands, clover, soil peeking through. */
function grass() {
  const n1 = new Noise(81), n2 = new Noise(82), n3 = new Noise(83);
  const S = 512;
  const low = lowres(128, 3, (u, v, o) => { o[0] = n1.fbm(u, v, 3, 3, 4); o[1] = n2.fbm(u, v, 6, 6, 4); o[2] = n1.fbm(u + 0.3, v, 10, 10, 3); });
  const c = paint(S, S, (u, v, o) => {
    const big = low(u, v, 0), dry = 0.35 * sstep(0.6, 0.85, low(u, v, 1)), soil = 0.6 * sstep(0.76, 0.86, low(u, v, 2));
    const g1 = n3.v(u * 256, v * 256, 256, 256), g2 = n3.v(u * 128 + 7, v * 128, 128, 128);
    const blade = Math.pow(g1, 2.2);
    let r = 0.21 + blade * 0.13, g = 0.31 + blade * 0.18, b = 0.12 + blade * 0.05;
    r += (big - 0.5) * 0.08; g += (big - 0.5) * 0.1;
    r = r * (1 - dry) + (0.52 + blade * 0.2) * dry; g = g * (1 - dry) + (0.47 + blade * 0.18) * dry; b = b * (1 - dry) + (0.24 + blade * 0.08) * dry;
    const s2 = soil * (g2 > 0.55 ? 1 : 0.3);
    r = r * (1 - s2) + 0.28 * s2; g = g * (1 - s2) + 0.22 * s2; b = b * (1 - s2) + 0.15 * s2;
    o.r = r * 0.95; o.g = g * 0.95; o.b = b * 0.95;
    o.rough = 0.85 + (g1 - 0.5) * 0.1;
    o.bump = 0.35 + blade * 0.55 - s2 * 0.2;
  });
  const r = rng(91);
  strokes(c, (g, ch) => {
    if (ch !== "color") return;
    wrapDraw(g, S, (g) => {
      g.lineCap = "round";
      for (let i = 0; i < 2600; i++) {   // individual blades
        const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 3 + r() * 9;
        const k = r();
        g.strokeStyle = k < 0.12 ? `rgba(196,182,110,${0.35 + r() * 0.3})` : `rgba(${60 + r() * 50 | 0},${110 + r() * 70 | 0},${30 + r() * 30 | 0},${0.35 + r() * 0.35})`;
        g.lineWidth = 0.8 + r() * 0.8;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      for (let i = 0; i < 60; i++) {     // clover / weed leaves
        const x = r() * S, y = r() * S;
        g.fillStyle = `rgba(${50 + r() * 30 | 0},${105 + r() * 40 | 0},${35 + r() * 20 | 0},0.8)`;
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); g.beginPath(); g.ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 3, 2.2, a, 0, Math.PI * 2); g.fill(); }
      }
    });
  });
  return c;
}
/** Forest floor, 4 m tile: needle and leaf litter, moss patches, twigs. */
function litter() {
  const n1 = new Noise(85), n2 = new Noise(86), n3 = new Noise(87);
  const S = 512;
  const c = paint(S, S, (u, v, o) => {
    const big = n1.fbm(u, v, 3, 3, 4), moss = sstep(0.58, 0.72, n2.fbm(u, v, 5, 5, 4));
    const f = n3.v(u * 256, v * 256, 256, 256);
    let r = 0.27 + (big - 0.5) * 0.1 + (f - 0.5) * 0.08, g = 0.2 + (big - 0.5) * 0.07 + (f - 0.5) * 0.06, b = 0.12 + (f - 0.5) * 0.04;
    r = r * (1 - moss) + (0.2 + f * 0.08) * moss; g = g * (1 - moss) + (0.28 + f * 0.1) * moss; b = b * (1 - moss) + (0.1 + f * 0.03) * moss;
    o.r = r; o.g = g; o.b = b;
    o.rough = 0.92; o.bump = 0.4 + f * 0.4 + moss * 0.1;
  });
  const r = rng(92);
  strokes(c, (g, ch) => {
    if (ch === "rough") return;
    wrapDraw(g, S, (g) => {
      g.lineCap = "round";
      for (let i = 0; i < 2200; i++) {   // fallen needles
        const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 5 + r() * 7;
        g.strokeStyle = ch === "color" ? `rgba(${120 + r() * 60 | 0},${75 + r() * 40 | 0},${35 + r() * 20 | 0},${0.5 + r() * 0.4})` : "rgba(230,230,230,0.5)";
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
      for (let i = 0; i < 140; i++) {    // leaves
        const x = r() * S, y = r() * S, a = r() * Math.PI;
        g.fillStyle = ch === "color" ? `rgba(${110 + r() * 70 | 0},${60 + r() * 40 | 0},${25 + r() * 20 | 0},0.85)` : "rgba(200,200,200,0.6)";
        g.beginPath(); g.ellipse(x, y, 5 + r() * 4, 2.5 + r() * 2, a, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 18; i++) {     // twigs
        g.strokeStyle = ch === "color" ? "rgba(70,50,35,0.9)" : "rgba(255,255,255,0.9)";
        g.lineWidth = 1.5 + r() * 1.5;
        poly(g, walk(r, r() * S, r() * S, 5, 9, 0.6, [-S, 2 * S]));
      }
    });
  });
  return c;
}
/** Spruce branch spray on a transparent card: twig along +x (u = 0 at the trunk), needles all round. */
function needles() {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext("2d"), r = rng(101);
  g.lineCap = "round";
  const needle = (x, y, a, l) => {
    g.strokeStyle = `rgb(${34 + r() * 26 | 0},${72 + r() * 36 | 0},${42 + r() * 20 | 0})`;
    g.lineWidth = 2.0 + r() * 1.0;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  };
  const twig = (x0, y0, a, len, depth) => {
    const n = Math.floor(len / 3);
    let x = x0, y = y0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      x += Math.cos(a) * 3; y += Math.sin(a) * 3;
      const l = (depth ? 10 : 13) * (1 - t * 0.45);
      needle(x, y, a - 0.9 - r() * 0.5, l); needle(x, y, a + 0.9 + r() * 0.5, l);
      if (r() < 0.35) needle(x, y, a + (r() - 0.5) * 0.6, l * 0.7);
      if (!depth && i > 4 && i % 7 === 0 && t < 0.85) {
        const side = i % 14 === 0 ? 1 : -1;
        twig(x, y, a + side * (0.55 + r() * 0.25), len * (0.42 - t * 0.25), 1);
      }
    }
    g.strokeStyle = "rgb(70,52,36)";
    g.lineWidth = depth ? 1.2 : 2.4;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
  };
  twig(4, H / 2, (r() - 0.5) * 0.06, W - 30, 0);
  // light tips (new growth)
  for (let i = 0; i < 120; i++) {
    const x = W * (0.55 + r() * 0.42), y = H / 2 + (r() - 0.5) * H * 0.55 * (1 - (x / W - 0.5));
    g.strokeStyle = `rgba(${70 + r() * 30 | 0},${110 + r() * 30 | 0},${50 + r() * 20 | 0},0.6)`;
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4 + r() * 4, y + (r() - 0.5) * 6); g.stroke();
  }
  return cutout(c);
}
/** Half outlines (x along the leaf 0..1, y half width) of the cut-out leaves: lobed oak, pointed maple, toothed birch. */
const LEAF_CUTS = [
  [[0.1, 0.03], [0.2, 0.17], [0.27, 0.19], [0.33, 0.08], [0.42, 0.27], [0.51, 0.29], [0.56, 0.11], [0.67, 0.27], [0.76, 0.25], [0.8, 0.1], [0.9, 0.13], [1, 0]],
  [[0.12, 0.02], [0.08, 0.3], [0.24, 0.22], [0.34, 0.5], [0.46, 0.36], [0.62, 0.44], [0.56, 0.17], [0.74, 0.21], [0.78, 0.1], [1, 0]],
  [[0.08, 0.05], [0.16, 0.22], [0.22, 0.2], [0.3, 0.31], [0.36, 0.26], [0.45, 0.31], [0.5, 0.24], [0.6, 0.26], [0.65, 0.18], [0.75, 0.18], [0.8, 0.1], [1, 0]],
];
/** Cluster of broad leaves on a transparent card: every leaf is cut to its own lobed / toothed outline. */
function leaves() {
  const S = 512, c = canvas(S, S), g = c.getContext("2d"), r = rng(111);
  const leaf = (x, y, a, l, cut, k, col) => {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(l, l * (0.8 + r() * 0.35));
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, 0);
    for (const [px, py] of cut) g.lineTo(px, py);
    for (let i = cut.length - 2; i >= 0; i--) g.lineTo(cut[i][0], -cut[i][1]);
    g.closePath(); g.fill();
    // one half catches the light, then the veins
    g.fillStyle = "rgba(255,255,190,0.09)";
    g.beginPath(); g.moveTo(0, 0); for (const [px, py] of cut) g.lineTo(px, py); g.closePath(); g.fill();
    g.strokeStyle = `rgba(225,235,170,${0.16 + k * 0.14})`; g.lineWidth = 0.035;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0.94, 0);
    for (const v of [0.24, 0.42, 0.6]) for (const s of [-1, 1]) { g.moveTo(v, 0); g.lineTo(v + 0.15, s * 0.17); }
    g.stroke();
    g.restore();
  };
  // twigs
  g.strokeStyle = "rgb(78,62,48)"; g.lineCap = "round";
  const tips = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + r() * 0.4;
    let x = S / 2, y = S / 2;
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += Math.cos(a + (r() - 0.5) * 0.5) * 32; y += Math.sin(a + (r() - 0.5) * 0.5) * 32; g.lineTo(x, y); tips.push([x, y, a]); }
    g.stroke();
  }
  // back layer (shadowed), then front layer (lit)
  for (const pass of [0, 1]) {
    for (let i = 0; i < 330; i++) {
      const [tx, ty, ta] = tips[(r() * tips.length) | 0];
      const x = tx + (r() - 0.5) * 44, y = ty + (r() - 0.5) * 44;
      if (Math.hypot(x - S / 2, y - S / 2) > S * 0.43) continue;
      const k = pass ? 0.8 + r() * 0.45 : 0.5 + r() * 0.25, olive = r();
      const col = `rgb(${(62 + olive * 34 + r() * 14) * k | 0},${(98 + r() * 34) * k | 0},${(40 + r() * 16) * k | 0})`;
      leaf(x, y, ta + (r() - 0.5) * 2.4, 27 + r() * 17, LEAF_CUTS[(r() * 3) | 0], k, col);
    }
  }
  return cutout(c);
}
/** Grass tuft card (blades from the bottom edge). */
function tuft() {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext("2d"), r = rng(121);
  g.lineCap = "round";
  for (let i = 0; i < 140; i++) {
    const x = W * (0.15 + r() * 0.7), h = H * (0.35 + r() * 0.6), bend = (r() - 0.5) * 70;
    const k = r();
    g.strokeStyle = k < 0.15 ? `rgb(${170 + r() * 30 | 0},${160 + r() * 30 | 0},${90 + r() * 20 | 0})` : `rgb(${50 + r() * 40 | 0},${100 + r() * 60 | 0},${30 + r() * 25 | 0})`;
    g.lineWidth = 2 + r() * 2.5;
    g.beginPath(); g.moveTo(x, H); g.quadraticCurveTo(x + bend * 0.3, H - h * 0.6, x + bend, H - h); g.stroke();
  }
  return cutout(c);
}
/** Weathered cliff stone, 4.8 m tile: colour, and a data map with the normal's slope (RG) and roughness (B). */
function rock() {
  const S = 512, n1 = new Noise(141), n2 = new Noise(142), n3 = new Noise(143), h = new Float32Array(S * S), tone = new Float32Array(S * S), r = rng(144);
  // broken faces: every cell of a jittered (tiling) grid is its own tilted plane, with a joint between neighbours
  const faces = (nx, ny) => {
    const c = Array.from({ length: nx * ny }, () => [r(), r(), r() - 0.5, r() - 0.5, r()]);
    return (u, v, out) => {
      const x = u * nx, y = v * ny, xi = Math.floor(x), yi = Math.floor(y);
      let f1 = 9, f2 = 9;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = c[((yi + j + ny) % ny) * nx + ((xi + i + nx) % nx)], dx = x - xi - i - q[0], dy = y - yi - j - q[1], d = Math.abs(dx) * 0.55 + Math.abs(dy) * 0.55 + Math.hypot(dx, dy) * 0.5;
        if (d < f1) { f2 = f1; f1 = d; out.h = q[4] * 0.6 + dx * q[2] + dy * q[3]; out.id = q[4]; } else if (d < f2) f2 = d;
      }
      out.e = f2 - f1;
    };
  };
  const big = faces(5, 9), small = faces(13, 21), A = {}, B = {};
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, w1 = n3.fbm(u, v, 6, 6, 4) - 0.5, w2 = n3.fbm(v, u, 6, 6, 4) - 0.5, wu = (u + w1 * 0.13 + 1) % 1, wv = (v + w2 * 0.09 + 1) % 1;
    big(wu, wv, A); small(wu, wv, B);
    const f = n1.fbm(u, v, 7, 9, 5, 0.55), grain = n2.fbm(u, v, 48, 48, 3), open = sstep(0.38, 0.62, n2.fbm(u, v, 5, 5, 3));
    const joint = 1 - (1 - sstep(0.0, 0.09, A.e)) * open, hair = 1 - (1 - sstep(0.0, 0.07, B.e)) * (1 - open) * 0.7;
    h[y * S + x] = A.h * 0.42 + B.h * 0.2 + f * 0.75 + joint * 0.2 + hair * 0.07 + grain * 0.12;
    tone[y * S + x] = (0.19 + f * 0.26 + A.id * 0.07 + B.id * 0.04) * (0.6 + 0.4 * joint) * (0.8 + 0.2 * hair) * (0.76 + grain * 0.48);
  }
  const at = (x, y) => h[((y + S) % S) * S + ((x + S) % S)];
  return paint3(S, (x, y, c, d) => {
    const t = tone[y * S + x], u = x / S, v = y / S, warm = n3.fbm(u, v, 6, 6, 3), lichen = sstep(0.6, 0.72, n3.fbm(v, u, 14, 14, 3));
    c[0] = t * (0.98 + warm * 0.08) + lichen * 0.06; c[1] = t * 0.985 + lichen * 0.07; c[2] = t * (1.02 - warm * 0.12) + lichen * 0.04;
    d[0] = 0.5 + (at(x + 1, y) - at(x - 1, y)) * 2.6; d[1] = 0.5 + (at(x, y + 1) - at(x, y - 1)) * 2.6; d[2] = 0.72 + 0.25 * (1 - t);
  });
}
/** Colour + data canvases from one function; bump repeats the data so the set has the usual three maps. */
function paint3(S, fn) {
  const cc = canvas(S, S), dc = canvas(S, S), gc = cc.getContext("2d"), gd = dc.getContext("2d"), ci = gc.createImageData(S, S), di = gd.createImageData(S, S), c = [0, 0, 0], d = [0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    fn(x, y, c, d);
    const i = (y * S + x) * 4;
    for (let k = 0; k < 3; k++) { ci.data[i + k] = Math.pow(clamp01(c[k]), 1 / 1.25) * 255; di.data[i + k] = clamp01(d[k]) * 255; }
    ci.data[i + 3] = di.data[i + 3] = 255;
  }
  gc.putImageData(ci, 0, 0); gd.putImageData(di, 0, 0);
  const b = canvas(4, 4); b.getContext("2d");
  return { color: cc, rough: dc, bump: b };
}
/** One fern frond along x: paired leaflets, longest a third of the way up, each toothed. */
function fern() {
  const W = 512, H = 256, c = canvas(W, H), g = c.getContext("2d"), r = rng(151);
  g.lineCap = "round";
  g.strokeStyle = "rgb(96,104,48)"; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W * 0.97, H / 2); g.stroke();
  for (let x = 40; x < W * 0.97; x += 13) {
    const t = x / W, len = H * 0.47 * Math.sin(Math.min(1, t * 1.9 + 0.15) * 1.57) * Math.pow(1 - t, 0.62) + 5;
    for (const s of [-1, 1]) {
      const k = 0.75 + r() * 0.4, a = 0.32 + r() * 0.1;
      g.strokeStyle = g.fillStyle = `rgb(${72 * k | 0},${124 * k | 0},${38 * k | 0})`;
      g.lineWidth = 2; g.beginPath(); g.moveTo(x, H / 2); g.lineTo(x + len * a, H / 2 + s * len); g.stroke();
      for (let q = 0.08; q < 1; q += 9 / (len + 9)) { const w = 7.5 * (1 - q * 0.75); g.beginPath(); g.ellipse(x + len * a * q, H / 2 + s * len * q, w, 3.1, s * 0.25, 0, 6.3); g.fill(); }
    }
  }
  return cutout(c);
}
/** Bark (opaque): vertical fissured plates, 1 m tall tile. */
function bark() {
  const n1 = new Noise(131), n2 = new Noise(132);
  const c = paint(128, 256, (u, v, o) => {
    const ridge = n1.fbm(u, v, 8, 2, 4);
    const fis = sstep(0.42, 0.5, ridge);
    const f = n2.fbm(u, v, 32, 16, 3);
    const l = (0.16 + 0.17 * fis) * (0.85 + f * 0.3);
    o.r = l * 1.05; o.g = l * 0.88; o.b = l * 0.72;
    o.rough = 0.95; o.bump = 0.2 + fis * 0.7 + (f - 0.5) * 0.2;
  });
  return c;
}

/** Trapezoidal steel cladding: 9 ribs per 3 m tile, vertical rain / dirt streaks. */
function cladding(seed = 21, tone = [0.84, 0.86, 0.88]) {
  const n1 = new Noise(seed), n2 = new Noise(seed + 1);
  const ribs = 9;
  return (paint(512, 512, (u, v, o) => {
    const x = (u * ribs) % 1;
    // profile: crown 0-0.22, web 0.22-0.32, pan 0.32-0.9 (with a small stiffener), web 0.9-1
    let h = x < 0.22 ? 1 : x < 0.32 ? 1 - (x - 0.22) / 0.1 : x < 0.9 ? 0.0 : (x - 0.9) / 0.1;
    if (x > 0.55 && x < 0.67) h += 0.12 * Math.sin(((x - 0.55) / 0.12) * Math.PI);
    const shade = x >= 0.22 && x < 0.32 ? 0.9 : x >= 0.9 ? 1.06 : 1;
    const streak = n1.fbm(u, v, 48, 2, 4);           // fine across, long down the sheet
    const blot = n2.fbm(u, v, 3, 3, 4);
    const dirt = sstep(0.45, 0.85, streak) * 0.12 + sstep(0.55, 0.9, blot) * 0.06;
    const k = shade * (1 - dirt) * (1 + (n2.fbm(u, v, 64, 64, 2) - 0.5) * 0.03);
    o.r = tone[0] * k; o.g = tone[1] * k; o.b = tone[2] * k;
    o.rough = 0.42 + dirt * 1.6 + (streak - 0.5) * 0.12;
    o.bump = h * 0.85 + 0.1;
  }));
}

/** Precast concrete (plinth walls, slab edges): board seams, tie holes, pores, water stains. Tile 2.4 x 1.2 m. */
function precast() {
  const n1 = new Noise(31), n2 = new Noise(32), n3 = new Noise(33);
  const W = 512, H = 256;
  const c = paint(W, H, (u, v, o) => {
    const big = n1.fbm(u, v, 3, 2, 4), mid = n2.fbm(u, v, 12, 6, 3), fine = n3.fbm(u, v, 128, 64, 2);
    const rain = sstep(0.5, 0.85, n1.fbm(u, v, 40, 1, 3)) * sstep(0.1, 0.9, v);
    const pore = n3.v(u * 256, v * 128, 256, 128) > 0.95 ? 1 : 0;
    let l = 0.6 * (1 + (big - 0.5) * 0.25 + (mid - 0.5) * 0.12 + (fine - 0.5) * 0.1) * (1 - rain * 0.18) * (1 - pore * 0.25);
    o.r = l; o.g = l * 0.99; o.b = l * 0.97;
    o.rough = 0.85 + (mid - 0.5) * 0.1;
    o.bump = 0.6 + (fine - 0.5) * 0.4 - pore * 0.4;
  });
  strokes(c, (g, ch) => {
    g.fillStyle = ch === "color" ? "rgba(70,70,72,0.35)" : ch === "rough" ? "#ffffff" : "#2a2a2a";
    g.fillRect(0, 0, W, 1.5); g.fillRect(0, H - 1.5, W, 1.5);       // panel joint
    g.fillRect(0, H / 2 - 0.5, W, 1);                                // board seam
    for (const x of [64, 192, 320, 448]) for (const y of [64, 192]) { // formwork tie holes
      g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill();
    }
  });
  return c;
}

function asphalt() {
  const n1 = new Noise(41), n2 = new Noise(42), n3 = new Noise(43);
  const c = paint(512, 512, (u, v, o) => {
    const big = n1.fbm(u, v, 3, 3, 4), fine = n3.fbm(u, v, 128, 128, 2);
    const stone = n2.v(u * 256, v * 256, 256, 256);
    const peb = stone > 0.9 ? 0.12 : stone < 0.06 ? -0.06 : 0;
    const patch = sstep(0.62, 0.7, n2.fbm(u, v, 2, 2, 3));
    let l = (0.25 + (big - 0.5) * 0.06 + (fine - 0.5) * 0.08 + peb) * (1 - patch * 0.25);
    o.r = l; o.g = l * 1.01; o.b = l * 1.04;
    o.rough = 0.9 - peb * 0.6;
    o.bump = 0.5 + (fine - 0.5) * 0.6 + peb * 2;
  });
  const r = rng(5);
  strokes(c, (g, ch) => {
    for (let i = 0; i < 3; i++) {
      g.strokeStyle = ch === "color" ? "rgba(20,20,22,0.6)" : ch === "rough" ? "#f0f0f0" : "#202020";
      g.lineWidth = 1.5;
      poly(g, walk(r, 60 + r() * 390, 60 + r() * 390, 30, 7, 1.3, [20, 492]));
    }
  });
  return c;
}

/** Galvanised serrated bar grating: bearing bars + cross rods. */
function grating() {
  const n1 = new Noise(51);
  return (paint(256, 256, (u, v, o, x, y) => {
    const bx = x % 16, cy = y % 64;
    const bar = bx < 4, rod = cy < 5;
    const serr = bar && (y % 6) < 1 ? 0.85 : 1;
    const gal = 0.56 * (1 + (n1.fbm(u, v, 16, 16, 3) - 0.5) * 0.25);
    const open = !bar && !rod;
    const l = open ? 0.06 : gal * serr * (rod ? 0.92 : 1);
    o.r = l; o.g = l * 1.01; o.b = l * 1.04;
    o.rough = open ? 1 : 0.5 + (n1.fbm(u, v, 32, 32, 2) - 0.5) * 0.3;
    o.bump = open ? 0 : rod ? 0.8 : 1;
  }));
}

/** Tabletop chain (bottle conveyor): 13 acetal links per 0.5 m tile along the belt (v), 0.2 m across (u). */
function tabletopChain() {
  const n1 = new Noise(61);
  return (paint(128, 256, (u, v, o) => {
    const t = (v * 13) % 1;
    const gap = t > 0.93;
    const hinge = t > 0.8 && t <= 0.93 && Math.abs(u - 0.5) > 0.06;
    const wear = n1.fbm(u, v, 24, 1, 3);
    let l = gap ? 0.05 : (0.5 + (wear - 0.5) * 0.12) * (hinge ? 0.85 : 1);
    if (Math.abs(u - 0.5) < 0.004) l *= 0.6;
    o.r = l * 0.97; o.g = l; o.b = l * 1.03;
    o.rough = gap ? 1 : 0.32 + (wear - 0.5) * 0.25;
    o.bump = gap ? 0 : hinge ? 0.7 : 0.9;
  }));
}

/** Roller-shutter curtain slats. */
function slats() {
  const n1 = new Noise(71);
  return (paint(64, 256, (u, v, o) => {
    const t = (v * 16) % 1;
    const h = Math.sin(t * Math.PI);
    const l = (0.72 + h * 0.1) * (1 + (n1.fbm(u, v, 4, 16, 3) - 0.5) * 0.1) * (t < 0.06 ? 0.55 : 1);
    o.r = l; o.g = l * 1.01; o.b = l * 1.03;
    o.rough = 0.45;
    o.bump = h * 0.8 + 0.1;
  }));
}

/**
 * Packed detail texture for the triplanar machine shader (linear data):
 *   R fine grain / orange peel,  G large blotches (grime),  B anisotropic streaks (brushing, wood grain).
 */
function detail() {
  const n1 = new Noise(81), n2 = new Noise(82), n3 = new Noise(83);
  const S = 512;
  const c = canvas(S, S);
  const g = c.getContext("2d");
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4;
    img.data[i] = contrast(n1.fbm(u, v, 16, 16, 5, 0.55), 1.6) * 255;
    img.data[i + 1] = contrast(n2.fbm(u, v, 4, 4, 5), 1.8) * 255;
    img.data[i + 2] = contrast(n3.fbm(u, v, 2, 96, 4, 0.6), 2.2) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** Turbulence (Perlin): octaves of folded noise |2n - 1| added up. R: turbulence, creased like smoke and broken stone;
 *  G: its ridges, a net of thin veins; B: marble, a sine bent by the turbulence; A unused. Tiles. */
function turbulence() {
  const S = 512, n1 = new Noise(171), n2 = new Noise(172), n3 = new Noise(173), c = canvas(S, S), g = c.getContext("2d"), img = g.createImageData(S, S);
  const turb = (n, u, v, f, oct) => { let s = 0, a = 1, t = 0; for (let o = 0; o < oct; o++) { s += a * Math.abs(2 * n.v(u * f, v * f, f, f) - 1); t += a; a *= 0.5; f *= 2; } return s / t; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4, t = turb(n1, u, v, 5, 6), wu = (u + t * 0.09) % 1, wv = (v + (1 - t) * 0.09) % 1;
    img.data[i] = clamp01(t * 1.55) * 255;
    img.data[i + 1] = Math.pow(1 - Math.min(1, Math.abs(2 * n2.fbm(wu, wv, 6, 6, 3) - 1) * 2.6), 5) * 255;
    img.data[i + 2] = (0.5 + 0.5 * Math.sin((u * 3 + v * 2 + turb(n3, u, v, 4, 5) * 1.7) * Math.PI * 2)) * 255;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export const SURFACES = {
  floor: concreteFloor,
  cladding: () => cladding(21, [0.84, 0.86, 0.88]),
  roof: () => cladding(25, [0.66, 0.68, 0.7]),
  precast,
  asphalt,
  grating,
  chain: tabletopChain,
  slats,
  detail,
  grass,
  litter,
  needles,
  leaves,
  tuft,
  bark,
  rock,
  fern,
  turbulence,
};
/** Surfaces as raw canvases: sets are { color, rough, bump }, detail is a single canvas. */
export function generateSurfaceCanvases(names = Object.keys(SURFACES)) {
  const out = {};
  for (const n of names) out[n] = SURFACES[n]();
  return out;
}
