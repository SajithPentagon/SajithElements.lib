/**
 * Liquid Gallery: pictures that pour into each other.
 *
 * It starts as a plain row of pictures you can swipe through, so it works before any script runs.
 * The script draws them on one WebGL surface and joins them with a ridge of liquid glass:
 *   - Drag, and a thick glass edge sweeps across. It bends both pictures as it passes, catches the
 *     light along its crest, and wobbles more the faster you move.
 *   - Let go, and the gallery carries on with the speed you gave it, then settles on a picture like a
 *     weight on a spring, with a small overshoot.
 *   - Fast movement splits the colours slightly at the edges, the way a real lens does.
 *   - A drop of glass follows the pointer and magnifies what is under it.
 * Arrow buttons, dots, the keyboard's arrow keys and swiping all work, and it loops.
 * People who ask for reduced motion get a simple cut between pictures.
 *
 * @param {HTMLElement} root  The <div class="ui-lg"> that holds <figure class="ui-lg__slide"> items.
 * @param {Partial<typeof GALLERY_DEFAULTS>} [options]
 * @returns {{ go: (index: number) => void, next: () => void, prev: () => void, set: (o: object) => void, stop: () => void }}
 */
export const GALLERY_DEFAULTS = {
  liquid: 1,        // how thick and lively the glass edge is, 0 to 2
  split: 1,         // how much fast movement splits the colours, 0 to 2
  bounce: 0.35,     // how much it overshoots when it settles, 0 (none) to 1
  lens: true,       // a drop of glass follows the pointer
  lensSize: 150,    // its size, px
  autoplay: 0,      // seconds between pictures; 0 for off
  onChange: null,   // called with the new index
};

const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uA, uB;
uniform vec2 uFitA, uFitB;   // how each picture is cropped to cover the frame
uniform float uP;            // 0 = all the first picture, 1 = all the second
uniform float uVel;          // speed, pictures per second
uniform float uTime, uAspect, uLiquid, uSplit;
uniform vec4 uLens;          // x, y (0 to 1), strength, radius (in heights)
uniform float uPress;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 pic(sampler2D t, vec2 uv, vec2 fit, float ca){
  vec2 q = (uv - 0.5) * fit + 0.5; q.y = 1.0 - q.y;
  vec2 s = vec2(ca, 0.0);
  return vec3(texture(t, q - s).r, texture(t, q).g, texture(t, q + s).b);
}
void main(){
  vec2 uv = vUv;
  float speed = min(1.5, abs(uVel));
  // The drop of glass under the pointer: it magnifies, and its rim catches light.
  vec2 dl = (uv - uLens.xy) * vec2(uAspect, 1.0);
  float lr = length(dl), R = uLens.w * (1.0 + 0.25 * uPress);
  float k = clamp(1.0 - lr / R, 0.0, 1.0), dome = k * k * (3.0 - 2.0 * k);
  uv -= dl / vec2(uAspect, 1.0) * dome * (0.32 - 0.14 * uPress) * uLens.z;
  // The glass edge between the two pictures. It sits off screen at rest.
  float amp = sin(clamp(uP, 0.0, 1.0) * 3.14159);
  float sigma = 0.035 + 0.05 * uLiquid;
  float m = sigma * 3.2;
  float wob = ((noise(vec2(uv.y * 2.4, uTime * 0.5)) - 0.5) * (0.1 + 0.2 * speed) + sin(uv.y * 8.0 + uTime * 2.2) * 0.012 * speed) * uLiquid * amp;
  float front = 1.0 + m - uP * (1.0 + 2.0 * m) + wob;
  float d = uv.x - front;
  float ridge = exp(-d * d / (sigma * sigma)) * smoothstep(0.0, 0.08, amp);
  // Light bends towards the crest, so both pictures stretch as the edge passes over them.
  vec2 bend = vec2(-d * ridge * (0.9 + 0.5 * uLiquid), (noise(vec2(uv.y * 3.1 + 7.0, uTime * 0.4)) - 0.5) * ridge * 0.05 * uLiquid);
  float ca = (uVel * 0.006 + ridge * 0.008 * sign(d)) * uSplit + dome * 0.003 * uLens.z;
  // Each picture slides a little as it comes and goes, which gives the pair some depth.
  vec3 a = pic(uA, uv + bend + vec2(uP * 0.08, 0.0), uFitA, ca);
  vec3 b = pic(uB, uv + bend - vec2((1.0 - uP) * 0.08, 0.0), uFitB, ca);
  vec3 col = mix(a, b, smoothstep(-sigma * 0.3, sigma * 0.3, d));
  // The crest: a bright line on the side facing the light, a soft shade on the other.
  float hi = exp(-pow((d + sigma * 0.42) / (sigma * 0.3), 2.0));
  float lo = exp(-pow((d - sigma * 0.6) / (sigma * 0.45), 2.0));
  float live = smoothstep(0.0, 0.08, amp) * min(1.0, uLiquid * 2.0);
  col += hi * 0.2 * live; col *= 1.0 - lo * 0.16 * live;
  // The drop's rim and a small glint.
  float rim = smoothstep(R * 0.8, R * 0.97, lr) * smoothstep(R * 1.02, R * 0.97, lr);
  vec2 g = dl - vec2(-R * 0.38, R * 0.4);
  col += (rim * 0.12 + exp(-dot(g, g) / (R * R * 0.02)) * 0.16) * uLens.z;
  o = vec4(col, 1.0);
}`;

export function liquidGallery(root, options = {}) {
  const opt = { ...GALLERY_DEFAULTS, ...options };
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const track = root.querySelector(".ui-lg__track");
  const slides = [...root.querySelectorAll(".ui-lg__slide")];
  const n = slides.length;
  const uid = "ui-lg-" + Math.random().toString(36).slice(2, 7);
  const noop = { go() {}, next() {}, prev() {}, set() {}, stop() {} };
  if (!track || n < 2) return noop;

  const canvas = document.createElement("canvas");
  canvas.className = "ui-lg__canvas";
  canvas.setAttribute("aria-hidden", "true");
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return noop;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn("liquid gallery:", gl.getShaderInfoLog(s)); return noop; }
    gl.attachShader(prog, s);
  }
  gl.bindAttribLocation(prog, 0, "aPos"); gl.linkProgram(prog); gl.useProgram(prog);
  const U = Object.fromEntries(["uA", "uB", "uFitA", "uFitB", "uP", "uVel", "uTime", "uAspect", "uLiquid", "uSplit", "uLens", "uPress"].map((k) => [k, gl.getUniformLocation(prog, k)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // ---------- pictures ----------
  // Each picture is loaded again in a way the graphics chip is allowed to read. Pictures from another
  // website need that website's permission (CORS); without it the gallery stays a plain swipeable row.
  const pics = slides.map(() => ({ tex: null, ratio: 1 }));
  let ready = 0, live = false, alive = true;
  function upload(i, img) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    if (pics[i].tex) gl.deleteTexture(pics[i].tex);
    pics[i] = { tex, ratio: img.naturalWidth / img.naturalHeight };
  }
  function load(i) {
    let src = slides[i].querySelector("img")?.currentSrc || slides[i].querySelector("img")?.src;
    if (!src) return;
    // Local copy: from file:// a browser will not let WebGL read a picture file, so use the packed copy in local-files.js.
    if (location.protocol === "file:" && globalThis.LOCAL_FILES) src = globalThis.LOCAL_FILES[src.split("/").pop()] || src;
    const img = new Image();
    if (!/^(data|blob):/.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => { if (!alive) return; try { upload(i, img); } catch (e) { return; } if (++ready === n) start(); else if (live) run(); };
    img.src = src;
  }

  // ---------- controls, built once the pictures are in ----------
  const ui = document.createElement("div");
  ui.className = "ui-lg__ui";
  const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';
  ui.innerHTML = `<div class="ui-lg__cap" aria-live="polite"></div>` +
    `<button class="ui-lg__nav" data-dir="-1" type="button" aria-label="Previous picture" aria-controls="${uid}">${ARROW}</button>` +
    `<button class="ui-lg__nav" data-dir="1" type="button" aria-label="Next picture" aria-controls="${uid}">${ARROW}</button>` +
    `<div class="ui-lg__dots" role="group" aria-label="Choose a picture">${slides.map((_, i) => `<button type="button" data-i="${i}" aria-label="Picture ${i + 1} of ${n}"></button>`).join("")}</div>`;
  const cap = ui.querySelector(".ui-lg__cap"), dots = [...ui.querySelectorAll(".ui-lg__dots button")];

  // ---------- motion: a position in pictures, pulled to its target by a spring ----------
  let x = 0, v = 0, target = 0, frame = 0, last = 0, clock = 0, shown = -1, W = 0, H = 0, autoTimer = 0;
  const drag = { on: false, id: 0, sx: 0, sy: 0, x0: 0, lx: 0, lt: 0, v: 0, moved: false };
  const lens = { x: 0.5, y: 0.5, vx: 0, vy: 0, tx: 0.5, ty: 0.5, s: 0, on: false, press: 0 };
  const mod = (a) => ((a % n) + n) % n;
  function size() {
    const r = root.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  }
  function announce() {
    const i = mod(Math.round(target));
    if (i === shown) return;
    shown = i;
    const fc = slides[i].querySelector("figcaption");
    cap.innerHTML = fc ? fc.innerHTML : "";
    cap.removeAttribute("data-in"); void cap.offsetWidth; cap.setAttribute("data-in", "");
    dots.forEach((d, j) => d.setAttribute("aria-current", String(j === i)));
    slides.forEach((s, j) => s.toggleAttribute("data-active", j === i));
    opt.onChange?.(i);
  }
  const fit = (ratio, frameRatio) => [Math.min(1, frameRatio / ratio), Math.min(1, ratio / frameRatio)];
  function draw(now) {
    frame = 0;
    if (!alive || !live) return;
    const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; clock += dt;
    if (!drag.on) {
      if (calm.matches) { x = target; v = 0; }
      else {
        // In small slices, so it feels the same at 60 and 120 frames a second.
        const kS = 95, c = 2 * (1 - 0.42 * Math.min(1, Math.max(0, opt.bounce))) * Math.sqrt(kS);
        for (let m = Math.ceil(dt / 0.004), h = dt / m, i = 0; i < m; i++) { v += ((target - x) * kS - v * c) * h; x += v * h; }
        if (Math.abs(target - x) < 0.0004 && Math.abs(v) < 0.002) { x = target; v = 0; }
      }
    } else { v += (drag.v - v) * Math.min(1, dt * 18); drag.v *= Math.exp(-dt * 10); }
    // The drop follows the pointer on its own spring.
    for (let m = Math.ceil(dt / 0.004), h = dt / m, i = 0; i < m; i++) {
      lens.vx += ((lens.tx - lens.x) * 170 - lens.vx * 19) * h; lens.vy += ((lens.ty - lens.y) * 170 - lens.vy * 19) * h;
      lens.x += lens.vx * h; lens.y += lens.vy * h;
    }
    const wantLens = lens.on && opt.lens && !calm.matches ? 1 : 0;
    lens.s += (wantLens - lens.s) * (1 - Math.exp(-dt * 7));
    lens.press += ((drag.on ? 1 : 0) - lens.press) * (1 - Math.exp(-dt * 10));

    const base = Math.floor(x), p = x - base, A = pics[mod(base)], B = pics[mod(base + 1)], ratio = W / H;
    gl.viewport(0, 0, W, H);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex); gl.uniform1i(U.uA, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.tex); gl.uniform1i(U.uB, 1);
    gl.uniform2f(U.uFitA, ...fit(A.ratio, ratio)); gl.uniform2f(U.uFitB, ...fit(B.ratio, ratio));
    gl.uniform1f(U.uP, p); gl.uniform1f(U.uVel, v); gl.uniform1f(U.uTime, clock); gl.uniform1f(U.uAspect, ratio);
    gl.uniform1f(U.uLiquid, calm.matches ? 0 : Math.max(0, opt.liquid)); gl.uniform1f(U.uSplit, calm.matches ? 0 : Math.max(0, opt.split));
    gl.uniform4f(U.uLens, lens.x, 1 - lens.y, lens.s, Math.max(40, opt.lensSize) / 2 / (H / Math.min(2, devicePixelRatio || 1)));
    gl.uniform1f(U.uPress, lens.press);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const moving = drag.on || x !== target || Math.abs(v) > 0.002 || Math.abs(lens.s - wantLens) > 0.004 || lens.s > 0.004 && (Math.abs(lens.vx) + Math.abs(lens.vy) > 0.002 || Math.abs(lens.tx - lens.x) + Math.abs(lens.ty - lens.y) > 0.0005) || lens.press > 0.004;
    if (moving) frame = requestAnimationFrame(draw);
  }
  const run = () => { if (!frame && alive && live) { last = performance.now(); frame = requestAnimationFrame(draw); } };
  function go(i, dir) {
    // The shortest way round, unless a direction is given.
    const cur = Math.round(target);
    let delta = mod(i) - mod(cur);
    if (dir) { if (dir > 0 && delta <= 0) delta += n; if (dir < 0 && delta >= 0) delta -= n; }
    else if (Math.abs(delta) > n / 2) delta -= Math.sign(delta) * n;
    target = cur + delta; announce(); run(); auto();
  }
  const step = (d) => { target = Math.round(target) + d; announce(); run(); auto(); };
  function auto() {
    clearTimeout(autoTimer);
    if (opt.autoplay > 0 && !calm.matches) autoTimer = setTimeout(() => { if (!drag.on && !root.matches(":hover, :focus-within") && root.isConnected) step(1); else auto(); }, opt.autoplay * 1000);
  }

  // ---------- pointer and keys ----------
  const rel = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width]; };
  const onDown = (e) => {
    if (e.button !== 0 || e.target.closest("button, a")) return;
    const [px] = rel(e);
    Object.assign(drag, { on: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, lx: px, lt: e.timeStamp, v: 0, moved: false });
    target = x; v = 0;
    root.setAttribute("data-dragging", "");
    run();
  };
  const onMove = (e) => {
    const [px, py, w] = rel(e);
    if (e.pointerType !== "touch") { lens.tx = px; lens.ty = py; if (!lens.on) { lens.x = px; lens.y = py; lens.vx = lens.vy = 0; } lens.on = px >= 0 && px <= 1 && py >= 0 && py <= 1; }
    if (drag.on && e.pointerId === drag.id) {
      const dx = e.clientX - drag.sx;
      if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - drag.sy)) { drag.moved = true; try { root.setPointerCapture(e.pointerId); } catch (err) {} }
      if (drag.moved) {
        x = drag.x0 - dx / w;
        const d = Math.max(4, e.timeStamp - drag.lt) / 1000;
        drag.v += (-(px - drag.lx) / d - drag.v) * 0.5;
        drag.lx = px; drag.lt = e.timeStamp;
      }
    }
    run();
  };
  const onUp = (e) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false; root.removeAttribute("data-dragging");
    if (drag.moved) {
      // It carries on with the speed it was given, as far as that speed would take it, then settles.
      const carry = Math.max(-1, Math.min(1, drag.v * 0.2));
      v = Math.max(-6, Math.min(6, drag.v));
      target = Math.round(x + carry);
      announce(); auto();
    } else target = Math.round(x);
    run();
  };
  const onLeave = () => { lens.on = false; run(); };
  const onClick = (e) => {
    const nav = e.target.closest(".ui-lg__nav"), dot = e.target.closest(".ui-lg__dots button");
    if (nav) step(+nav.dataset.dir);
    else if (dot) go(+dot.dataset.i);
  };
  const onKey = (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
  };
  const ro = new ResizeObserver(() => { size(); run(); });
  const lost = (e) => { e.preventDefault(); stop(); };
  function start() {
    live = true;
    root.id = root.id || uid;
    root.setAttribute("data-live", "");
    root.setAttribute("role", "region");
    root.setAttribute("aria-roledescription", "carousel");
    if (!root.hasAttribute("aria-label")) root.setAttribute("aria-label", "Gallery");
    root.tabIndex = 0;
    root.append(canvas, ui);
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    root.addEventListener("pointerleave", onLeave);
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    canvas.addEventListener("webglcontextlost", lost);
    ro.observe(root);
    // Start on the picture the plain row was showing.
    x = target = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
    size(); announce(); run(); auto();
  }
  function stop() {
    if (!alive) return;
    alive = false; live = false; cancelAnimationFrame(frame); clearTimeout(autoTimer); ro.disconnect();
    root.removeEventListener("pointerdown", onDown); root.removeEventListener("pointermove", onMove);
    root.removeEventListener("pointerup", onUp); root.removeEventListener("pointercancel", onUp);
    root.removeEventListener("pointerleave", onLeave); root.removeEventListener("click", onClick); root.removeEventListener("keydown", onKey);
    canvas.remove(); ui.remove();
    ["data-live", "data-dragging", "aria-roledescription"].forEach((a) => root.removeAttribute(a));
    slides.forEach((s) => s.removeAttribute("data-active"));
    pics.forEach((p) => p.tex && gl.deleteTexture(p.tex));
  }
  slides.forEach((_, i) => load(i));

  return {
    go: (i) => live && go(i), next: () => live && step(1), prev: () => live && step(-1),
    set(next) { Object.assign(opt, next); auto(); run(); },
    // Reads a picture again after its src has changed.
    reload(i) { if (i == null) slides.forEach((_, j) => load(j)); else load(i); },
    // For demos: act as a pointer at a place in the frame (0 to 1), or null to leave.
    point(px, py) { if (px == null) lens.on = false; else { if (!lens.on) { lens.x = px; lens.y = py; } lens.tx = px; lens.ty = py; lens.on = true; } run(); },
    stop,
  };
}
