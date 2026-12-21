/* Elemental Water: a real damped wave simulation as a background.
 *
 * Plain JS + raw WebGL2, no libraries.
 *   - simulation: two half-float render targets ping-pong. Each step
 *       next = (left + right + up + down) * 0.5 - previous, then damped,
 *     so rings spread, bounce off the edges (clamped neighbours) and interfere.
 *   - pointer: each move strikes a capsule-shaped dimple from the last position to
 *     this one; the faster the move, the bigger and harder the drop.
 *   - seeded random drops land at random intervals so the water never settles.
 *   - shading: the height gradient becomes a normal. It bends the lookup into a
 *     five-octave fbm haze (refraction), picks up a soft studio reflection on the
 *     slopes and a pow-150 specular glint. Vignette and a 1/128 dither finish it.
 *   - the square simulation is cover-mapped into the frame, so rings stay round.
 *
 *   const w = ElementalWater.mount(element, { background: "#02080E" });
 *   w.drop(0.5, 0.5);  w.set({ speed: 80 });  w.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "Elemental Water".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#02080E",   // deep water, the darkest tone in the frame
    baseColor: "#FFFFFF",    // tints crests, reflections and the drifting haze
    hover: 100,              // how hard the pointer strikes the surface (%)
    zoom: 106,               // scale of the refracted haze underneath (%)
    speed: 50,               // how fast simulated time runs
    rain: 50,                // how often random drops land; 0 = only the pointer
    seed: 7,
    resolution: 512,         // simulation grid (square)
    paused: false,
    water: {
      ripple: 100,           // strength of the slope shading
      refraction: 100,       // how far the haze is bent
      glint: 100,            // specular glint strength
      haze: 100,             // drifting fbm haze under the surface
      damping: 984,          // per-step damping x 1000
    },
  };

  const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  const SIM = `#version 300 es
precision highp float;
uniform sampler2D uS;
uniform float uDamp;
uniform int uN;
uniform vec4 uDrops[8];      // x, y, radius, strength (uv of the square grid)
uniform vec4 uSeg;           // pointer stroke a -> b
uniform vec2 uSegRS;         // stroke radius, strength
out vec4 o;
float bump(float d) { return d < 1. ? .5 + .5 * cos(3.14159265 * d) : 0.; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(uS, 0) - 1;
  vec2 c = texelFetch(uS, p, 0).rg;
  float l = texelFetch(uS, clamp(p - ivec2(1, 0), ivec2(0), m), 0).r;
  float r = texelFetch(uS, clamp(p + ivec2(1, 0), ivec2(0), m), 0).r;
  float d = texelFetch(uS, clamp(p - ivec2(0, 1), ivec2(0), m), 0).r;
  float u = texelFetch(uS, clamp(p + ivec2(0, 1), ivec2(0), m), 0).r;
  float n = ((l + r + u + d) * .5 - c.g) * uDamp;
  vec2 uv = (vec2(p) + .5) / vec2(m + 1);
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    vec4 dr = uDrops[i];
    n -= dr.w * bump(length(uv - dr.xy) / dr.z);
  }
  if (uSegRS.y != 0.) {
    vec2 pa = uv - uSeg.xy, ba = uSeg.zw - uSeg.xy;
    float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-9), 0., 1.);
    n -= uSegRS.y * bump(length(pa - ba * t) / uSegRS.x);
  }
  o = vec4(clamp(n, -8., 8.), c.r, 0., 1.);
}`;

  const DRAW = `#version 300 es
precision highp float;
uniform sampler2D uS;
uniform vec2 uRes;
uniform float uTime, uZoom, uRipple, uRefr, uGlint, uHaze, uNs;
uniform vec3 uBg, uBase;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= .5; }
  return s;
}
void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 suv = (fc - uRes * .5) / max(uRes.x, uRes.y) + .5;          // cover-map the square grid
  float e = 1. / float(textureSize(uS, 0).x);
  float h = texture(uS, suv).r;
  float hx = texture(uS, suv + vec2(e, 0.)).r - texture(uS, suv - vec2(e, 0.)).r;
  float hy = texture(uS, suv + vec2(0., e)).r - texture(uS, suv - vec2(0., e)).r;
  vec3 n = normalize(vec3(-hx * uNs, -hy * uNs, 1.));

  // haze underneath, bent by the surface
  vec2 q = (fc - uRes * .5) / min(uRes.x, uRes.y) / uZoom + n.xy * uRefr * .35;
  float t = uTime * .035;
  float f = fbm(q * 1.7 + vec2(t, -.7 * t));
  float g = fbm(q * 2.6 + f * 1.8 - vec2(.4 * t, t));
  float haze = smoothstep(.3, .95, g) * uHaze;
  vec3 col = mix(uBg, uBg + uBase * .26, haze);
  col += uBase * smoothstep(.45, 1., f) * .1 * uHaze;
  col += uBase * .07 * uHaze * smoothstep(1.4, 0., length((fc / uRes - vec2(.2, .85)) * vec2(uRes.x / uRes.y, 1.)));   // ambient wash from the top left

  // slopes catch a soft studio reflection: liquid-metal crescents on every ring
  vec3 r = reflect(vec3(0., 0., -1.), n);
  float sl = length(r.xy);
  vec2 L2 = normalize(vec2(-.45, .9));
  float side = sl > 1e-4 ? dot(r.xy / sl, L2) : 0.;
  float env = smoothstep(.03, .6, sl) * (.3 + .7 * smoothstep(-.6, 1., side));
  col += uBase * env * .95 * uRipple;
  col -= uBg * smoothstep(.0, .5, sl) * (1. - smoothstep(-.5, .6, side)) * .5 * uRipple;  // shadow side of a ring
  col += uBase * clamp(h * .04, -.04, .12) * uRipple;                                       // crest tint

  // pow-150 glint
  vec3 L = normalize(vec3(-.35, .55, .76));
  float sp = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 150.);
  col += uBase * sp * 1.4 * uGlint;

  vec2 v = fc / uRes - .5;
  col *= mix(1., .45, smoothstep(.25, .95, length(v * vec2(uRes.x / uRes.y, 1.) * 1.25)));
  col += (hash(fc + fract(uTime) * 61.) - .5) / 128.;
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
  function rng(seed) {   // mulberry32
    let a = seed >>> 0;
    return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function program(gl, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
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

  /* ---------- mount ---------- */
  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const fail = (msg) => {
      host.insertAdjacentHTML("beforeend", `<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#888;font:13px system-ui">${msg}</p>`);
      return { set() {}, drop() {}, destroy() { canvas.remove(); }, get props() { return P; } };
    };
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) return fail("WebGL2 is not available");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return fail("Float render targets are not available");
    gl.getExtension("OES_texture_float_linear");
    gl.bindVertexArray(gl.createVertexArray());
    const sim = program(gl, SIM), draw = program(gl, DRAW);

    /* ping-pong targets */
    let N = 0, tex = [], fbo = [], cur = 0;
    function makeTargets() {
      tex.forEach((t) => gl.deleteTexture(t)); fbo.forEach((f) => gl.deleteFramebuffer(f));
      N = Math.max(64, Math.min(1024, P.resolution | 0));
      tex = []; fbo = [];
      for (let i = 0; i < 2; i++) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, N, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
        tex.push(t); fbo.push(f);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    makeTargets();

    /* drops: queued in grid uv, applied on the next step */
    const queue = [];
    let stroke = null;   // [ax, ay, bx, by, radius, strength]
    const rand = rng(P.seed);
    let nextRain = 0.3;
    function drop(x, y, radius, strength) { if (queue.length < 8) queue.push([x, y, radius || 0.035, strength == null ? 1.6 : strength]); kick(); }

    /* pointer -> grid uv (same cover map as the shader) */
    let W = 1, H = 1, last = null;
    function toGrid(e) {
      const r = canvas.getBoundingClientRect(), M = Math.max(r.width, r.height);
      return [(e.clientX - r.left - r.width / 2) / M + 0.5, (r.height / 2 - (e.clientY - r.top)) / M + 0.5, performance.now()];
    }
    function onMove(e) {
      const p = toGrid(e);
      if (last && P.hover > 0) {
        const dist = Math.hypot(p[0] - last[0], p[1] - last[1]);
        const v = dist / Math.max(8, p[2] - last[2]) * 1000;           // grid widths per second
        const k = P.hover / 100, s = Math.min(1, v / 1.5);
        if (dist > 0.0005) stroke = [last[0], last[1], p[0], p[1], (0.03 + 0.05 * s) * Math.sqrt(k), (0.3 + 1.2 * s) * k];
      }
      last = p; kick();
    }
    const onLeave = () => { last = null; };
    const onDown = (e) => { const p = toGrid(e); if (P.hover > 0) drop(p[0], p[1], 0.05 * Math.sqrt(P.hover / 100), 2.5 * P.hover / 100); };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);

    const ro = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(host.clientWidth * dpr)); H = Math.max(1, Math.round(host.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
      render(time);
    });
    ro.observe(host);

    function step() {
      gl.useProgram(sim.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1 - cur]);
      gl.viewport(0, 0, N, N);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
      gl.uniform1i(sim.U.uS, 0);
      gl.uniform1f(sim.U.uDamp, Math.pow(Math.min(999, P.water.damping) / 1000, 512 / N));
      const n = queue.length;
      gl.uniform1i(sim.U.uN, n);
      if (n) gl.uniform4fv(sim.U.uDrops, new Float32Array(queue.flat().concat(new Array((8 - n) * 4).fill(0))));
      queue.length = 0;
      if (stroke) { gl.uniform4f(sim.U.uSeg, stroke[0], stroke[1], stroke[2], stroke[3]); gl.uniform2f(sim.U.uSegRS, stroke[4], stroke[5] * 0.5); stroke = null; }
      else gl.uniform2f(sim.U.uSegRS, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cur = 1 - cur;
    }

    function render(t) {
      if (dead) return;
      gl.useProgram(draw.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
      const U = draw.U, w = P.water;
      gl.uniform1i(U.uS, 0);
      gl.uniform2f(U.uRes, W, H);
      gl.uniform1f(U.uTime, t);
      gl.uniform1f(U.uZoom, Math.max(0.1, P.zoom / 100));
      gl.uniform1f(U.uRipple, w.ripple / 100);
      gl.uniform1f(U.uRefr, w.refraction / 100);
      gl.uniform1f(U.uGlint, w.glint / 100);
      gl.uniform1f(U.uHaze, w.haze / 100);
      gl.uniform1f(U.uNs, 2.4 * N / 512);
      gl.uniform3fv(U.uBg, rgb(P.background));
      gl.uniform3fv(U.uBase, rgb(P.baseColor));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /* loop: simulated time runs at `speed`; steps scale with the grid so ripples cross the frame at the same pace */
    let raf = 0, prev = 0, acc = 0, time = 0, dead = false;
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now;
      const rate = P.speed / 50;
      time += dt * rate;
      if (P.rain > 0) {
        nextRain -= dt * rate;
        if (nextRain <= 0) {
          drop(0.12 + rand() * 0.76, 0.12 + rand() * 0.76, 0.03 + rand() * 0.05, 1 + rand() * 1.8);
          nextRain = (0.4 + rand() * 1.8) * 50 / P.rain;
        }
      }
      acc += dt * rate * 130 * (N / 512);
      let steps = Math.min(8, Math.floor(acc));
      acc -= steps;
      if (acc > 4) acc = 0;
      if (!steps && (queue.length || stroke)) steps = 1;
      while (steps--) step();
      render(time);
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    // a first splash so the frame is never flat on load
    drop(0.5, 0.5, 0.06, 3);
    for (let i = 0; i < 3; i++) drop(0.2 + rand() * 0.6, 0.2 + rand() * 0.6, 0.03 + rand() * 0.03, 1.8);
    for (let i = 0; i < 90; i++) step();
    render(0);
    kick();

    return {
      get props() { return P; },
      drop,
      set(patch) {
        const oldRes = P.resolution;
        P = merge(P, patch || {});
        if ((P.resolution | 0) !== (oldRes | 0)) makeTargets();
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; render(time); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        host.removeEventListener("pointerdown", onDown);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.ElementalWater = { mount, DEFAULTS };
})(window);
