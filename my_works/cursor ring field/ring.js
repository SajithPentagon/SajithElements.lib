/* Cursor Ring Field: a field of capsules lit and shoved by a soft ring that trails the pointer.
 *
 * Plain JS + raw WebGL2, no libraries.
 *   - every capsule has a fixed home on a jittered grid (an RG32F texture).
 *   - per-point state lives in a float texture that ping-pongs each frame: the push away
 *     from the ring and the brightness. Each frame keeps 80% of the last one (at 60 fps), so
 *     capsules are shoved outward as the ring passes and drift back instead of snapping.
 *   - the ring is not geometry: it is smoothsteps of each point's home distance to the ring
 *     centre (inner fade, band, outer falloff), so it stays circular however fast it moves.
 *     A slow noise wobbles its edge.
 *   - capsules are instanced quads that rotate to face the ring centre, with noise on the
 *     angle so the alignment never bands into spokes.
 *   - the pointer moves the ring; with no pointer it wanders on two slow value-noise walks.
 *   - colour: value noise per point, drifting with time, mapped through up to five evenly
 *     spaced stops.
 *   - without float render targets it falls back to the same maths with no memory.
 *
 *   const f = CursorRingField.mount(element, { density: 300 });
 *   f.set({ colors: ["#ff0080", "#ffd000"] });  f.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "Cursor Ring Field".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#04050A",
    density: 300,            // how many capsules fill the frame
    dotSize: 120,            // capsule size (%)
    cameraDistance: 160,     // pull back to shrink the field into frame
    ring: {
      radius: 78,            // % of the frame's half-diagonal
      softness: 35,          // % edge softness
      push: 40,              // how hard it shoves points outward
      ripple: 30,            // how much the edge wobbles and the field shimmers
    },
    speed: 6,
    colors: ["#1fd1ff", "#1fe3b0", "#79e36a", "#e8f53f"],   // up to five stops
    paused: false,
  };

  const QUAD = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  // shared field maths: ring band, outward direction, wobble
  const FIELD = `
uniform vec2 uRing;          // ring centre (field units)
uniform float uR, uW, uPush, uRipple, uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// x: band (0..1, the lit ring)   y: visibility (dim inside, lit band, mid outside)   zw: outward dir
vec4 ringAt(vec2 home) {
  vec2 v = home - uRing;
  float d = length(v);
  float a = atan(v.y, v.x);
  float R = uR * (1. + uRipple * .07 * (vnoise(vec2(a * 1.6 + uTime * .35, uTime * .2)) - .5) * 2.);
  float band = smoothstep(R - uW, R, d) * (1. - smoothstep(R, R + uW * 1.6, d));
  float outside = smoothstep(R, R + uW * 2.5, d);
  float inner = smoothstep(R * .15, R - uW, d);
  float vis = .08 + .22 * inner + .7 * max(band, outside * .62);
  vis *= 1. + uRipple * .25 * (vnoise(home * 9. + uTime * .6) - .5);           // ambient shimmer
  return vec4(band, vis, d > 1e-4 ? v / d : vec2(0.));
}`;

  const STATE = `#version 300 es
precision highp float;
uniform sampler2D uHome, uState;
uniform float uKeep;
out vec4 o;
${FIELD}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 home = texelFetch(uHome, p, 0).rg;
  vec4 s = texelFetch(uState, p, 0);
  vec4 f = ringAt(home);
  vec2 push = f.zw * f.x * uPush;
  o = vec4(s.xy * uKeep + push * (1. - uKeep), s.z * uKeep + f.y * (1. - uKeep), 1.);
}`;

  const VS = `#version 300 es
precision highp float;
uniform sampler2D uHome, uState;
uniform int uCols, uMem;
uniform vec2 uView;           // field half-extent visible (x, y)
uniform float uSize;          // capsule length in clip units at full brightness
uniform vec2 uAspect;
out vec2 vQ;
out float vVis, vLen;
out vec2 vHome;
${FIELD}
void main() {
  int id = gl_InstanceID;
  ivec2 t = ivec2(id % uCols, id / uCols);
  vec2 home = texelFetch(uHome, t, 0).rg;
  vec4 f = ringAt(home);
  vec2 disp; float vis;
  if (uMem == 1) { vec4 s = texelFetch(uState, t, 0); disp = s.xy; vis = s.z; }
  else { disp = f.zw * f.x * uPush; vis = f.y; }
  vec2 pos = home + disp;
  // capsule faces the ring centre, with noise on the angle
  vec2 v = home - uRing;
  float ang = atan(v.y, v.x) + (hash(home * 31.7) - .5) * .7;
  vec2 ax = vec2(cos(ang), sin(ang)), ay = vec2(-ax.y, ax.x);
  float len = uSize * (.2 + .9 * vis), wid = len * .52;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;   // triangle strip
  vec2 off = ax * corner.x * len * .5 + ay * corner.y * wid * .5;
  gl_Position = vec4(pos / uView + off * uAspect, 0., 1.);
  vQ = corner * vec2(len, wid) * .5;
  vLen = len; vVis = vis; vHome = home;
}`;

  const FS = `#version 300 es
precision highp float;
in vec2 vQ; in float vVis, vLen; in vec2 vHome;
uniform vec3 uStops[5];
uniform int uNStops;
uniform float uTime, uPx;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
vec3 ramp(float x) {
  if (uNStops <= 1) return uStops[0];
  float s = clamp(x, 0., 1.) * float(uNStops - 1);
  int i = int(min(floor(s), float(uNStops - 2)));
  return mix(uStops[i], uStops[i + 1], s - float(i));
}
void main() {
  float r = vLen * .26;
  vec2 q = vQ; q.x = abs(q.x) - (vLen * .5 - r); q.x = max(q.x, 0.);
  float d = length(q) - r;
  float a = smoothstep(uPx, -uPx, d);
  if (a <= 0.) discard;
  float n = vnoise(vHome * 1.3 + vec2(uTime * .05, -uTime * .03)) * .75 + vnoise(vHome * 3.1 - uTime * .04) * .25;
  vec3 c = ramp(smoothstep(.15, .85, n)) * (.35 + .9 * vVis);
  a *= clamp(.25 + vVis * 1.1, 0., 1.);
  o = vec4(c * a, a);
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
  function program(gl, vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
      U[name] = gl.getUniformLocation(p, name);
    }
    return { p, U };
  }
  // smooth 1D value noise for the wandering ring
  function walk(seed) {
    const h = (i) => { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
    return (t) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; };
  }

  /* ---------- mount ---------- */
  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    if (props && Array.isArray(props.colors)) P.colors = props.colors.slice();
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) {
      host.insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#888;font:13px system-ui">WebGL2 is not available</p>');
      return { set() {}, destroy() { canvas.remove(); }, get props() { return P; } };
    }
    const canFloat = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
    const stateP = canFloat ? program(gl, QUAD, STATE) : null;
    const drawP = program(gl, VS, FS);
    gl.bindVertexArray(gl.createVertexArray());

    let cols = 1, rows = 1, homeTex = null, stTex = [], stFbo = [], cur = 0;
    let W = 1, H = 1, view = [1, 1];

    /* field: a jittered grid covering the visible area plus a margin */
    function buildField() {
      const zoom = P.cameraDistance / 160;
      const aspect = W / H;
      view = [aspect * zoom, zoom];                        // visible half-extent in field units
      const spacing = 2 / Math.max(4, P.density / 12);     // field units between points (at zoom 1)
      const ex = view[0] * 1.12, ey = view[1] * 1.12;
      cols = Math.min(400, Math.ceil(2 * ex / spacing));
      rows = Math.min(400, Math.ceil(2 * ey / spacing));
      const home = new Float32Array(cols * rows * 2);
      let s = 7;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 2;
        home[k] = -ex + (i + 0.5 + (rnd() - 0.5) * 0.85) * (2 * ex / cols);
        home[k + 1] = -ey + (j + 0.5 + (rnd() - 0.5) * 0.85) * (2 * ey / rows);
      }
      if (homeTex) gl.deleteTexture(homeTex);
      homeTex = tex(gl.RG32F, gl.RG, gl.FLOAT, home);
      stTex.forEach((t) => gl.deleteTexture(t)); stFbo.forEach((f) => gl.deleteFramebuffer(f));
      stTex = []; stFbo = [];
      if (canFloat) for (let i = 0; i < 2; i++) {
        const t = tex(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        stTex.push(t); stFbo.push(f);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    function tex(ifmt, fmt, type, data) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, cols, rows, 0, fmt, type, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    }

    /* ring centre: pointer, or two slow noise walks */
    let pointer = null, lastMove = -99;
    const ring = [0, 0];
    const wx = walk(1.3), wy = walk(7.9);
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer = [((e.clientX - r.left) / r.width * 2 - 1) * view[0], (1 - (e.clientY - r.top) / r.height * 2) * view[1]];
      lastMove = time; kick();
    };
    const onLeave = () => { pointer = null; };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);

    const ro = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(host.clientWidth * dpr)); H = Math.max(1, Math.round(host.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
      buildField();
      draw(0);
    });
    ro.observe(host);

    function uniforms(U, t) {
      const R = P.ring, hd = Math.hypot(view[0], view[1]);
      gl.uniform2f(U.uRing, ring[0], ring[1]);
      gl.uniform1f(U.uR, R.radius / 100 * hd);
      gl.uniform1f(U.uW, Math.max(0.02, R.softness / 100 * R.radius / 100 * hd * 0.55));
      gl.uniform1f(U.uPush, R.push / 100 * 0.3 * (P.cameraDistance / 160));
      gl.uniform1f(U.uRipple, R.ripple / 30);
      gl.uniform1f(U.uTime, t);
    }

    let raf = 0, prev = 0, time = 0, ftime = 0, dead = false;
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now; time += dt; ftime += dt * P.speed / 6;
      // ring follows the pointer, or wanders
      let tx, ty;
      if (pointer && time - lastMove < 4) { tx = pointer[0]; ty = pointer[1]; }
      else { tx = (wx(ftime * 0.12) - 0.5) * view[0] * 0.9; ty = (wy(ftime * 0.1) - 0.5) * view[1] * 0.9; }
      const k = 1 - Math.exp(-7 * dt);
      ring[0] += (tx - ring[0]) * k; ring[1] += (ty - ring[1]) * k;

      if (canFloat) {
        const S = stateP;
        gl.useProgram(S.p);
        gl.bindFramebuffer(gl.FRAMEBUFFER, stFbo[1 - cur]);
        gl.viewport(0, 0, cols, rows);
        gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, homeTex);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, stTex[cur]);
        gl.uniform1i(S.U.uHome, 0); gl.uniform1i(S.U.uState, 1);
        gl.uniform1f(S.U.uKeep, Math.pow(0.8, dt * 60));
        uniforms(S.U, ftime);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        cur = 1 - cur;
      }
      draw(ftime);
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function draw(t) {
      if (dead) return;
      const D = drawP, U = D.U;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      const bg = rgb(P.background);
      gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(D.p);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, homeTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, canFloat ? stTex[cur] : homeTex);
      gl.uniform1i(U.uHome, 0); gl.uniform1i(U.uState, 1);
      gl.uniform1i(U.uCols, cols);
      gl.uniform1i(U.uMem, canFloat ? 1 : 0);
      gl.uniform2f(U.uView, view[0], view[1]);
      const lenPx = 10 * P.dotSize / 120 * Math.min(devicePixelRatio || 1, 2) * (160 / P.cameraDistance);
      gl.uniform1f(U.uSize, lenPx);
      gl.uniform2f(U.uAspect, 2 / W, 2 / H);            // pixels -> clip
      gl.uniform1f(U.uPx, 0.75);
      uniforms(U, t);
      const stops = (P.colors && P.colors.length ? P.colors : DEFAULTS.colors).slice(0, 5);
      const flat = new Float32Array(15);
      stops.forEach((c, i) => flat.set(rgb(c), i * 3));
      gl.uniform3fv(U.uStops, flat);
      gl.uniform1i(U.uNStops, stops.length);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cols * rows);
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        const old = [P.density, P.cameraDistance];
        P = merge(P, patch || {});
        if (patch && Array.isArray(patch.colors)) P.colors = patch.colors.slice();
        if (P.density !== old[0] || P.cameraDistance !== old[1]) buildField();
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(ftime); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.CursorRingField = { mount, DEFAULTS };
})(window);
