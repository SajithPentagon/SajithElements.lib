/* Swell Grid: a canvas grid of rounded cells lit by a swell seen in perspective.
 *
 * Plain JS + Canvas 2D, no libraries. Each row is a viewing elevation between 0.095 and
 * 0.52 rad, so its depth is 1/tan(angle) and the top rows read as far away. Four wave terms
 * are summed at each cell's ground point; their angular frequencies come from sqrt(g*k) snapped
 * to integer harmonics of 2*pi/24, so the motion loops seamlessly every 24 seconds (at speed 50).
 * A Gaussian pointer pulse feeds a per-cell trail buffer that decays exponentially.
 * Cells are batched into one Path2D per 8-bit alpha bucket: at most 256 fills a frame.
 *
 *   const g = SwellGrid.mount(element, { size: 12 });
 *   g.set({ wave: { direction: 120 } });
 *   g.destroy();
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#000000",
    baseColor: "rgba(230, 230, 230, 0.86)",
    size: 9,                 // cell width px
    aspect: 438,             // cell height as % of width
    gap: 3,                  // px
    rounded: 45,             // % corner rounding
    wave: { length: 100, direction: 68, contrast: 145, fog: 16 },
    cursor: { hover: 100, reach: 38, damping: 10 },
    speed: 50,
    paused: false,
  };

  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  function merge(a, b) { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(a[k]) ? merge(a[k], b[k]) : b[k]; return o; }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // any CSS colour -> [r, g, b, a]
  const probe = document.createElement("canvas").getContext("2d");
  function parse(c) {
    probe.fillStyle = "#000"; probe.fillStyle = String(c);
    const s = probe.fillStyle;
    if (s[0] === "#") { const n = parseInt(s.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255, 1]; }
    const m = s.match(/[\d.]+/g) || [0, 0, 0, 1];
    return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]];
  }

  const LOOP = 24, G = 9.81;
  const TERMS = [   // wavelength factor, heading offset (deg), amplitude, phase
    [1.0, 0, 1.0, 0.0],
    [0.62, 27, 0.55, 1.7],
    [0.41, -38, 0.38, 4.1],
    [1.55, 61, 0.5, 2.6],
  ];

  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const ctx = canvas.getContext("2d");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 1, H = 1, dpr = 1, layout = null, trail = null;
    const ro = new ResizeObserver(() => {     // box metrics only here, never per frame
      const r = host.getBoundingClientRect();
      dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      layout = null; kick();
    });
    ro.observe(host);

    function build() {
      const cw = clamp(P.size, 2, 60), ch = cw * clamp(P.aspect, 20, 1000) / 100, gap = clamp(P.gap, 0, 40);
      const cols = Math.max(1, Math.floor((W + gap) / (cw + gap))), rows = Math.max(1, Math.floor((H + gap) / (ch + gap)));
      const ox = (W - (cols * (cw + gap) - gap)) / 2, oy = (H - (rows * (ch + gap) - gap)) / 2;
      const cells = new Float32Array(cols * rows * 4);   // screen x, y, ground x, ground z
      for (let r = 0; r < rows; r++) {
        const el = 0.095 + (0.52 - 0.095) * (rows === 1 ? 0.5 : r / (rows - 1));
        const z = 1 / Math.tan(el);
        for (let c = 0; c < cols; c++) {
          const x = ox + c * (cw + gap), y = oy + r * (ch + gap);
          const lat = (x + cw / 2 - W / 2) / Math.max(H, 1) * 1.1 * z;
          cells.set([x, y, lat, z], (r * cols + c) * 4);
        }
      }
      trail = new Float32Array(cols * rows);
      layout = { cw, ch, gap, cols, rows, cells, key: [P.size, P.aspect, P.gap, W, H].join("|") };
    }

    // wave terms: k from the wavelength, omega snapped to whole harmonics of the loop
    function terms() {
      const L = clamp(P.wave.length, 10, 400) / 100 * 4.6;
      const base = 2 * Math.PI / LOOP;
      return TERMS.map(([lf, dd, a, ph]) => {
        const k0 = 2 * Math.PI / (L * lf);
        const w = Math.max(1, Math.round(Math.sqrt(G * k0) / base)) * base;
        const k = w * w / G;
        const d = (P.wave.direction + dd) * Math.PI / 180;
        return [k * Math.sin(d), -k * Math.cos(d), w, a, ph];
      });
    }

    let mouse = null;
    const onMove = (e) => { const r = canvas.getBoundingClientRect(); mouse = [e.clientX - r.left, e.clientY - r.top]; kick(); };
    const onLeave = () => { mouse = null; };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);

    let dead = false, raf = 0, prev = 0, t = 0, hidden = false, buckets = new Array(256);
    const onVis = () => { hidden = document.hidden; if (!hidden) kick(); };
    document.addEventListener("visibilitychange", onVis);

    function kick() { if (!raf && !dead && !hidden) raf = requestAnimationFrame(frame); }
    function frame(ts) {
      raf = 0;
      if (dead) return;
      const dt = prev ? Math.min(0.1, (ts - prev) / 1000) : 0.016;
      prev = ts;
      if (!P.paused && !reduce) t = (t + dt * clamp(P.speed, 0, 200) / 50) % LOOP;
      draw(dt);
      const trailing = trail && trail.some((v) => v > 0.002);
      if ((!P.paused && !reduce) || mouse || trailing) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function draw(dt) {
      if (dead || !W) return;
      if (!layout || layout.key !== [P.size, P.aspect, P.gap, W, H].join("|")) build();
      const { cw, ch, cols, rows, cells } = layout;
      const T = terms();
      const amp = T.reduce((s, x) => s + x[3], 0);
      const con = clamp(P.wave.contrast, 0, 400) / 100, fog = clamp(P.wave.fog, 0, 100) / 100;
      const base = parse(P.baseColor);
      const rad = clamp(P.rounded, 0, 100) / 100 * Math.min(cw, ch) / 2;
      const Cu = P.cursor, peak = clamp(Cu.hover, 0, 200) / 100, reach = Math.max(4, Cu.reach * 1.4);
      const decay = Math.exp(-(dt || 0) * clamp(Cu.damping, 0, 100) * 0.4);

      for (let i = 0; i < 256; i++) buckets[i] = null;
      for (let r = 0; r < rows; r++) {
        const near = rows === 1 ? 0 : r / (rows - 1);
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c, q = i * 4;
          const x = cells[q], y = cells[q + 1], gx = cells[q + 2], gz = cells[q + 3];
          let h = 0;
          for (let j = 0; j < 4; j++) { const w = T[j]; h += w[3] * Math.cos(w[0] * gx + w[1] * gz - w[2] * t + w[4]); }
          h /= amp;
          let b = clamp(0.4 + h * con * 0.3, 0, 1);
          b = b + (0.22 - b) * fog * near * near * 1.6;            // near rows sink into fog
          if (mouse && peak > 0) {
            const dx = x + cw / 2 - mouse[0], dy = (y + ch / 2 - mouse[1]) * 0.8;
            const p = peak * Math.exp(-(dx * dx + dy * dy) / (2 * reach * reach));
            trail[i] = Math.max(trail[i] * decay, p);
          } else trail[i] *= decay;
          b = clamp(b + trail[i], 0, 1);
          const a = Math.round(b * base[3] * 255);
          if (a < 2) continue;
          const path = buckets[a] || (buckets[a] = new Path2D());
          if (rad > 0.3 && path.roundRect) path.roundRect(x, y, cw, ch, rad); else path.rect(x, y, cw, ch);
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = P.background; ctx.fillRect(0, 0, W, H);
      const rgb = `${base[0]},${base[1]},${base[2]}`;
      for (let a = 1; a < 256; a++) {
        if (!buckets[a]) continue;
        ctx.fillStyle = `rgba(${rgb},${(a / 255).toFixed(3)})`;
        ctx.fill(buckets[a]);
      }
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        P = merge(P, patch || {});
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(0); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        document.removeEventListener("visibilitychange", onVis);
        canvas.remove();
      },
    };
  }

  root.SwellGrid = { mount, DEFAULTS };
})(window);
