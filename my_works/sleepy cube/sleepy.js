/* Sleepy Cube: a dark glass mascot that wakes when the cursor paints a glyph trail.
 *
 * Plain JS + raw WebGL2, no libraries. One canvas, one fragment shader:
 *   - glyph grid: the cursor paints a hidden grid of cells. Each painted cell stores its
 *     birth time in a float texture; the shader draws it as x, then a square, then a
 *     down-triangle, then a circle as it ages, and it fades out at the end of the trail.
 *     Marks are anti-aliased outline SDFs, so they stay crisp at any size.
 *   - glass body: a rounded cube, a sphere or a rounded cylinder, raymarched with an
 *     anti-aliased silhouette. Light through it is refracted twice (in and out); at the exit
 *     red, green and blue leave at slightly different indices, and each lands back on the
 *     glyph grid behind it, so the marks seen through the glass split into colour fringes.
 *   - face: two rounded-square eyes and a small mouth on the front, with a bloom built from
 *     four Gaussian layers. Eyes open on movement, blink at random, and close to sleeping
 *     dashes once the trail has faded. The body turns to watch the cursor.
 *   - autoplay: a ghost cursor wanders and paints when nobody is interacting.
 *
 *   const s = SleepyCube.mount(element, { shape: "sphere" });
 *   s.set({ autoplay: true });  s.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "Sleepy Cube".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#000000",
    glyphColor: "#DCDCDC",
    faceColor: "#FFFFFF",
    shape: "cube",          // "cube" | "sphere" | "cylinder"
    cellSize: 32,           // grid spacing and mark size (css px)
    cubeSize: 100,          // % body size
    placement: { x: 0, y: 0, roll: 0, tilt: 0 },   // % of the stage from centre; degrees
    brushSize: 1.4,         // width of the painted band, in cells
    trailFade: 1.4,         // seconds a mark lingers
    look: 5,                // how far the body turns toward the cursor (0..10)
    follow: 5,              // how quickly the turn catches up (0..10)
    sleep: true,            // close the eyes once the trail has faded
    autoplay: false,        // ghost cursor paints when nobody is interacting
    paused: false,
    advanced: {
      refraction: 28,       // index of refraction: 1 + refraction / 50
      split: 50,            // colour split at the exit
      thickness: 100,       // % depth of the body
      rounding: 22,         // % edge rounding (cube and cylinder)
      lens: 30,             // perspective strength
      glyphStroke: 1.2,     // mark stroke width (css px)
      glow: 100,            // face bloom
      rim: 100,             // rim light on the edges
      transparency: 80,     // how much of the grid shows through the body
      blinkRate: 50,
    },
  };

  const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uCell, uStroke, uTime, uFade;
uniform sampler2D uCells;
uniform ivec2 uGrid;
uniform vec3 uBg, uGlyph, uFace;
uniform vec2 uCenter;
uniform float uS, uD, uZb;
uniform mat3 uRot;
uniform int uShape;
uniform float uRound, uDepth, uIor, uSplit, uGlow, uRim, uAlpha, uOpen;

float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float sdBox2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sdTri(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r; p.y = p.y + r / k;
  if (p.x + k * p.y > 0.) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.;
  p.x -= clamp(p.x, -2. * r, 0.);
  return -length(p) * sign(p.y);
}

// the glyph grid at a device-pixel position (gl_FragCoord convention)
float glyphAt(vec2 px) {
  vec2 g = vec2(px.x, uRes.y - px.y) / uCell;
  ivec2 id = ivec2(floor(g));
  if (id.x < 0 || id.y < 0 || id.x >= uGrid.x || id.y >= uGrid.y) return 0.;
  float life = (uTime - texelFetch(uCells, id, 0).r) / uFade;
  if (life < 0. || life >= 1.) return 0.;
  vec2 q = fract(g) - .5;
  q.y = -q.y;
  float s = .24, d;
  int k = int(life * 4.);
  if (k == 0) d = min(sdSeg(q, vec2(-s), vec2(s)), sdSeg(q, vec2(-s, s), vec2(s, -s)));
  else if (k == 1) d = abs(sdBox2(q, vec2(s * .8)));
  else if (k == 2) d = abs(sdTri(vec2(q.x, -q.y + .04), s * 1.05));
  else d = abs(length(q) - s * .95);
  float w = uStroke * .5 / uCell, aa = .75 / uCell;
  return smoothstep(w + aa, w - aa, d) * (1. - smoothstep(.82, 1., life));
}

float sdBody(vec3 p) {
  if (uShape == 1) return length(p) - 1.;
  float r = uRound;
  if (uShape == 2) {
    vec2 d = vec2(length(p.xy) - (1. - r), abs(p.z) - (uDepth - r));
    return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - r;
  }
  vec3 q = abs(p) - vec3(1. - r, 1. - r, uDepth - r);
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r;
}
vec3 nrm(vec3 p) {
  const vec2 k = vec2(1., -1.) * .002;
  return normalize(k.xyy * sdBody(p + k.xyy) + k.yyx * sdBody(p + k.yyx) + k.yxy * sdBody(p + k.yxy) + k.xxx * sdBody(p + k.xxx));
}
// a world point back to the pixel it projects to (the glyph plane sits behind the body)
vec2 toPixel(vec3 X) { return uCenter + uS * X.xy * uD / (uD - X.z); }
float sampleThrough(vec3 Qw, vec3 dw) {
  if (dw.z > -1e-3) return 0.;
  float t = (-uZb - Qw.z) / dw.z;
  return glyphAt(toPixel(Qw + dw * t));
}

// face: distance to the eyes and mouth (front-face uv)
float faceDist(vec2 uv) {
  vec2 hb = vec2(.17, mix(.028, .17, uOpen));
  float d = sdBox2(vec2(abs(uv.x) - .33, uv.y - .12), hb - .045) - .045;
  d = min(d, sdBox2(uv - vec2(.04, -.34), vec2(.035)) - .02);
  return d;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec3 bg = uBg + uGlyph * glyphAt(fc);
  vec3 col = bg;

  vec2 xy = (fc - uCenter) / uS;
  vec3 row = vec3(0., 0., uD), rdw = normalize(vec3(xy, -uD));
  mat3 iR = transpose(uRot);
  vec3 ro = iR * row, rd = iR * rdw;
  float px = 1. / uS;
  float bR = uShape == 1 ? 1.02 : length(vec3(1., 1., uDepth)) + .02;
  float b = dot(ro, rd), h = b * b - dot(ro, ro) + bR * bR;
  if (h > 0.) {
    float t = max(-b - sqrt(h), 0.), tEnd = -b + sqrt(h), md = 1e9;
    bool hit = false;
    for (int i = 0; i < 72; i++) {
      float d = sdBody(ro + rd * t);
      md = min(md, d);
      if (d < .0005) { hit = true; break; }
      t += d;
      if (t > tEnd) break;
    }
    vec3 P = ro + rd * t;
    if (hit) {
      vec3 N = nrm(P);
      float ci = max(-dot(rd, N), 0.);
      // through the glass: one path in, three colours out
      vec3 d1 = refract(rd, N, 1. / uIor);
      vec3 q = P - N * .003;
      float s = 0.;
      for (int j = 0; j < 40; j++) { float d = -sdBody(q + d1 * s); if (d < .0005) break; s += max(d, .002); }
      q += d1 * s;
      vec3 M = nrm(q);
      vec3 Qw = uRot * q;
      vec3 trans;
      for (int c = 0; c < 3; c++) {
        float ior = uIor + float(c - 1) * uSplit;
        vec3 d2 = refract(d1, -M, ior);
        if (dot(d2, d2) < .5) d2 = reflect(d1, -M);
        trans[c] = uBg[c] + uGlyph[c] * sampleThrough(Qw, uRot * d2);
      }
      vec3 body = mix(uBg * .5 + vec3(.012), trans, uAlpha);

      // face on the front, glow inside the glass
      vec2 uv = P.xy;
      float front = uShape == 1 ? smoothstep(.35, .7, N.z) : smoothstep(.55, .9, N.z);
      float fd = faceDist(uv);
      float g = max(fd, 0.);
      float glow = .55 * exp(-g * g / .0012) + .3 * exp(-g * g / .008) + .16 * exp(-g * g / .04) + .08 * exp(-g * g / .16);
      body += uFace * glow * uGlow * (.35 + .65 * front);
      float aa = 1.2 * px / max(N.z, .3);
      body = mix(body, uFace, smoothstep(aa, -aa, fd) * front);
      body += vec3(.55) * pow(1. - ci, 4.) * .22 * uRim;           // rim light
      col = body;
    } else {
      col = mix(bg, vec3(.35) * uRim + bg, smoothstep(px * 1.2, 0., md) * .6);   // anti-aliased silhouette
    }
  }
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

  /* ---------- helpers ---------- */
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  function merge(a, b) { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(a[k]) ? merge(a[k], b[k]) : b[k]; return o; }
  function rgb(hex) {
    let h = String(hex || "#000").trim().replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  const RAD = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function mul(a, b) {
    const o = new Array(9);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    return o;
  }
  const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
  const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
  const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };

  /* ---------- mount ---------- */
  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) {
      host.insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#888;font:13px system-ui">WebGL2 is not available</p>');
      return { set() {}, destroy() { canvas.remove(); }, get props() { return P; } };
    }
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    const U = {};
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      U[name] = gl.getUniformLocation(prog, name);
    }

    /* glyph cells: birth time per cell, in a float texture */
    const cellTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, cellTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    let cols = 1, rows = 1, cells = new Float32Array(1).fill(-1e4), dirty = true, cellPx = P.cellSize;
    let cssW = 1, cssH = 1, W = 1, H = 1, dpr = 1;
    function makeGrid() {
      cellPx = Math.max(6, P.cellSize);
      cols = Math.max(1, Math.ceil(cssW / cellPx)); rows = Math.max(1, Math.ceil(cssH / cellPx));
      cells = new Float32Array(cols * rows).fill(-1e4);
      gl.bindTexture(gl.TEXTURE_2D, cellTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, cols, rows, 0, gl.RED, gl.FLOAT, cells);
      dirty = false;
    }
    function paintAt(x, y) {
      const r = P.brushSize * cellPx * 0.5;
      const c0 = Math.floor((x - r) / cellPx), c1 = Math.floor((x + r) / cellPx);
      const r0 = Math.floor((y - r) / cellPx), r1 = Math.floor((y + r) / cellPx);
      for (let j = Math.max(0, r0); j <= Math.min(rows - 1, r1); j++)
        for (let i = Math.max(0, c0); i <= Math.min(cols - 1, c1); i++) {
          const cx = (i + 0.5) * cellPx, cy = (j + 0.5) * cellPx;
          if ((cx - x) ** 2 + (cy - y) ** 2 <= r * r + cellPx * cellPx * 0.08) { cells[j * cols + i] = time; dirty = true; }
        }
    }
    function paintLine(a, b) {
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (cellPx * 0.4)));
      for (let k = 1; k <= n; k++) paintAt(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n);
      lastPaint = time;
    }

    /* pointer (css px within the host) */
    let pointer = null, lastUser = -99, lastPaint = -99, ghost = null;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    function onMove(e) {
      const p = local(e);
      if (pointer) paintLine(pointer, p); else paintAt(p[0], p[1]), lastPaint = time;
      pointer = p; lastUser = time; ghost = null; kick();
    }
    const onLeave = () => { pointer = null; };
    canvas.addEventListener("pointermove", onMove, { passive: true });
    canvas.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      cssW = Math.max(1, host.clientWidth); cssH = Math.max(1, host.clientHeight);
      W = Math.round(cssW * dpr); H = Math.round(cssH * dpr);
      canvas.width = W; canvas.height = H;
      makeGrid();
      draw();
    });
    ro.observe(host);

    /* face and body state */
    const S = { yaw: 0, pitch: 0, open: 0, blinkAt: -9, nextBlink: 2, look: null };
    let raf = 0, prev = 0, time = 0, dead = false;
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now; time += dt;

      // ghost cursor
      if (P.autoplay && time - lastUser > 2) {
        const t = time * 0.55;
        const g = [cssW * (0.5 + 0.38 * Math.sin(t * 1.0) * Math.cos(t * 0.37)), cssH * (0.5 + 0.34 * Math.sin(t * 1.63 + 1.1))];
        if (ghost) paintLine(ghost, g);
        ghost = g;
      } else if (!P.autoplay) ghost = null;
      const target = pointer && time - lastUser < 2 ? pointer : ghost;

      // awake while the trail lives (or always, with sleep off)
      const awake = !P.sleep || time - lastPaint < P.trailFade + 0.15;
      let open = awake ? 1 : 0;
      if (awake && P.advanced.blinkRate > 0) {
        if (time > S.nextBlink) { S.blinkAt = time; S.nextBlink = time + (1.6 + Math.random() * 3.5) * 50 / P.advanced.blinkRate; }
        const ph = (time - S.blinkAt) / 0.16;
        if (ph > 0 && ph < 1) open = 1 - Math.sin(Math.PI * ph);
      }
      S.open += (open - S.open) * (1 - Math.exp(-(open < S.open ? 22 : 9) * dt));

      // turn to watch the target; drift back to rest while asleep
      const c = center();
      let ty = 0, tp = 0;
      if (target && (awake || !P.sleep)) {
        const M = Math.min(cssW, cssH) * 0.5, max = P.look / 10 * 55 * RAD;
        ty = max * Math.tanh((target[0] - c[0]) / M * 1.2);
        tp = max * Math.tanh((target[1] - c[1]) / M * 1.2);
      }
      const k = 1 - Math.exp(-(0.6 + P.follow * 1.3) * (awake ? 1 : 0.7) * dt);
      S.yaw += (ty - S.yaw) * k; S.pitch += (tp - S.pitch) * k;

      draw();
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }
    function center() {
      const pl = P.placement || {};
      return [cssW / 2 + (pl.x || 0) / 100 * cssW / 2, cssH / 2 - (pl.y || 0) / 100 * cssH / 2];
    }

    function draw() {
      if (dead) return;
      const A = P.advanced, pl = P.placement || {};
      if (dirty) {
        gl.bindTexture(gl.TEXTURE_2D, cellTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, cells);
        dirty = false;
      }
      gl.viewport(0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cellTex);
      gl.uniform1i(U.uCells, 0);
      gl.uniform2i(U.uGrid, cols, rows);
      gl.uniform2f(U.uRes, W, H);
      gl.uniform1f(U.uCell, cellPx * dpr);
      gl.uniform1f(U.uStroke, A.glyphStroke * dpr);
      gl.uniform1f(U.uTime, time);
      gl.uniform1f(U.uFade, Math.max(0.1, P.trailFade));
      gl.uniform3fv(U.uBg, rgb(P.background));
      gl.uniform3fv(U.uGlyph, rgb(P.glyphColor));
      gl.uniform3fv(U.uFace, rgb(P.faceColor));
      const c = center();
      gl.uniform2f(U.uCenter, c[0] * dpr, H - c[1] * dpr);
      gl.uniform1f(U.uS, 0.17 * P.cubeSize / 100 * Math.min(W, H));
      gl.uniform1f(U.uD, 3 + (1 - clamp(A.lens, 0, 100) / 100) * 22);
      gl.uniform1f(U.uZb, 1.6);
      // world = look (yaw, pitch) * resting roll and tilt
      gl.uniformMatrix3fv(U.uRot, false, mul(mul(ry(S.yaw), rx(S.pitch)), mul(rz((pl.roll || 0) * RAD), rx(-(pl.tilt || 0) * RAD))));
      gl.uniform1i(U.uShape, { sphere: 1, cylinder: 2 }[P.shape] || 0);
      gl.uniform1f(U.uRound, clamp(A.rounding, 1, 100) / 100);
      gl.uniform1f(U.uDepth, clamp(A.thickness, 20, 200) / 100);
      gl.uniform1f(U.uIor, 1 + A.refraction / 50);
      gl.uniform1f(U.uSplit, A.split / 50 * 0.045);
      gl.uniform1f(U.uGlow, A.glow / 100);
      gl.uniform1f(U.uRim, A.rim / 100);
      gl.uniform1f(U.uAlpha, clamp(A.transparency, 0, 100) / 100);
      gl.uniform1f(U.uOpen, S.open);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        const oldCell = P.cellSize;
        P = merge(P, patch || {});
        if (P.cellSize !== oldCell) makeGrid();
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerleave", onLeave);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.SleepyCube = { mount, DEFAULTS };
})(window);
