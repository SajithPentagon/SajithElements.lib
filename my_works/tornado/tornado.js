/* Tornado: an hourglass funnel of twisted light strands, drifting dots and racing comets.
 *
 * Plain JS + raw WebGL2, no libraries.
 *   - strands: each strand is a line strip whose shape is computed in the vertex shader. The
 *     radius follows a monotone cubic (Fritsch-Carlson) profile through bottom, waist and top,
 *     so strands pinch at the waist without bulging or crossing. Each winds `twist` times
 *     around the axis from bottom to top, and the whole funnel spins.
 *   - dots: thousands of points flowing along the funnel surface plus a loose cloud around it,
 *     with flicker and a soft glow.
 *   - comets race along strands with fading tails. Now and then one strikes a dot: the dot
 *     flashes, the comet surges, and a spring-damped ripple pushes and enlarges nearby dots
 *     while a shockwave ring bends the strands.
 *   - repel: the cursor pushes strands, dots and comets away by a fixed pixel distance,
 *     applied after projection so it is the same at any depth.
 *   - strands, dots and comets fade in one after another over the first five seconds.
 *   - respects prefers-reduced-motion; pixel ratio capped at 1.5.
 *
 *   const t = Tornado.mount(element, { twist: 2 });
 *   t.set({ direction: "up" });  t.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "Tornado 2".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#000000",
    topRadius: 900,          // how wide the funnel opens at the top
    waistRadius: 0,          // the pinch: 0 is a sharp point
    waistPosition: 50,       // % height of the pinch
    bottomRadius: 1600,      // how wide the strands spread at the base
    twist: 1,                // turns per strand from bottom to top
    zoom: 21,                // higher pushes the camera in
    speed: 10,               // 0 stops everything
    direction: "down",       // "down" | "up": spin, and which way comets run
    lines: { count: 240, color: "#ffffff", glow: 10 },
    dots: true,
    dotsSetting: { count: 8000, size: 20, color: "#ffffff", glow: 10, flicker: 10 },
    comets: true,
    cometsSetting: { count: 10, length: 6, color: "#F9731A" },
    repel: true,
    repelSetting: { radius: 60, strength: 10 },
    paused: false,
  };

  const SEG = 260;           // vertices per strand
  const TAIL = 28;           // vertices per comet tail
  const RIPPLES = 8;

  // shared: funnel shape, camera, cursor repel, shockwaves
  const COMMON = `#version 300 es
precision highp float;
uniform mat4 uVP;
uniform vec2 uRes, uMouse;
uniform float uRepelR, uRepelS;
uniform float uW;                // waist position in u (-1..1)
uniform vec3 uR, uM;             // radii and Fritsch-Carlson tangents at bottom, waist, top
uniform float uTwist, uSpin, uHTop, uHBot, uNow;
uniform vec4 uRip[${RIPPLES}];   // hit position (xyz) and start time
float profile(float u) {
  float x0, x1, y0, y1, m0, m1;
  if (u < uW) { x0 = -1.; x1 = uW; y0 = uR.x; y1 = uR.y; m0 = uM.x; m1 = uM.y; }
  else        { x0 = uW; x1 = 1.;  y0 = uR.y; y1 = uR.z; m0 = uM.y; m1 = uM.z; }
  float h = x1 - x0, t = clamp((u - x0) / h, 0., 1.), t2 = t * t, t3 = t2 * t;
  return (2. * t3 - 3. * t2 + 1.) * y0 + (t3 - 2. * t2 + t) * h * m0 + (-2. * t3 + 3. * t2) * y1 + (t3 - t2) * h * m1;
}
vec3 strandPos(float phi, float u) {
  float r = max(profile(u), 0.);
  float tb = (uW - u) / (uW + 1.), tt = (u - uW) / (1. - uW);
  float y = u < uW ? -(75. * pow(tb, .35) + uHBot * tb * tb) : 95. * pow(tt, .35) + uHTop * pow(tt, 1.5);
  float a = phi + uTwist * 6.2831853 * (u * .5 + .5) + uSpin;
  return vec3(cos(a) * r, y, sin(a) * r);
}
vec4 project(vec3 w) {
  vec4 c = uVP * vec4(w, 1.);
  if (uRepelR > 0. && c.w > 0.) {                     // cursor repel in screen pixels
    vec2 p = (c.xy / c.w * .5 + .5) * uRes;
    vec2 dv = p - uMouse;
    float d = length(dv);
    if (d < uRepelR && d > 1e-3) {
      float k = 1. - d / uRepelR;
      p += dv / d * k * k * uRepelR * .9 * uRepelS;
      c.xy = (p / uRes * 2. - 1.) * c.w;
    }
  }
  return c;
}
`;

  const LINE_VS = COMMON + `
in vec3 aP;                       // phi, u, alpha
uniform float uShock;
out float vA;
void main() {
  vec3 w = strandPos(aP.x, aP.y);
  for (int i = 0; i < ${RIPPLES}; i++) {              // shockwave rings bend the strands
    float age = uNow - uRip[i].w;
    if (age <= 0. || age > 2.5) continue;
    vec3 dv = w - uRip[i].xyz;
    float d = length(dv);
    float g = exp(-pow((d - age * 620.) / 70., 2.)) * exp(-age * 1.5);
    w += dv / max(d, 1.) * g * 46. * uShock;
  }
  gl_Position = project(w);
  vA = aP.z;
}`;
  const LINE_FS = `#version 300 es
precision highp float;
in float vA;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 o;
void main() { float a = vA * uAlpha; o = vec4(uColor * a, a); }`;

  const DOT_VS = COMMON + `
in vec4 aD;                       // phi, u, random, kind (0 surface, 1 cloud)
uniform float uFlow, uSize, uFlicker, uDpr;
out float vA, vFlash;
void main() {
  float rnd = aD.z;
  vec3 w;
  if (aD.w < .5) {
    float u = mod(aD.y + 1. + uFlow * (.6 + rnd), 2.) - 1.;
    w = strandPos(aD.x, u);
    w.xz *= 1. + (rnd - .5) * .16;
    w.y += (fract(rnd * 91.7) - .5) * 10.;
  } else {
    float a = aD.x + uSpin * .25, r = 250. + 1700. * pow(fract(rnd * 13.1), .7);
    w = vec3(cos(a) * r, (aD.y) * 900., sin(a) * r);
  }
  float grow = 1., flash = 0.;
  for (int i = 0; i < ${RIPPLES}; i++) {              // spring-damped ripples from comet hits
    float age = uNow - uRip[i].w;
    if (age <= 0. || age > 3.) continue;
    vec3 dv = w - uRip[i].xyz;
    float d = length(dv);
    float f = exp(-d * d / (2. * 190. * 190.));
    float s = exp(-age * 2.6) * sin(age * 13.);
    w += dv / max(d, 1.) * s * f * 60.;
    grow += abs(s) * f * 1.6;
    flash = max(flash, exp(-d * d / (2. * 28. * 28.)) * exp(-age * 5.));
  }
  vec4 c = project(w);
  gl_Position = c;
  float persp = clamp(900. / max(c.w, 1.), .35, 2.5);
  gl_PointSize = max(1., uSize * (.55 + .9 * fract(rnd * 7.3)) * persp * grow * uDpr);
  float tw = .5 + .5 * sin(uNow * (2. + 5. * fract(rnd * 3.7)) + rnd * 40.);
  vA = (1. - uFlicker * .75 * tw) * (aD.w < .5 ? 1. : .45);
  vFlash = flash;
}`;
  const DOT_FS = `#version 300 es
precision highp float;
in float vA, vFlash;
uniform vec3 uColor, uFlashColor;
uniform float uAlpha, uGlow;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float core = smoothstep(1., .45, d), glow = exp(-d * d * 3.) * uGlow;
  float a = clamp((core + glow * .6) * vA * uAlpha, 0., 1.);
  vec3 c = mix(uColor, uFlashColor * 2., vFlash);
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
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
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
  // Fritsch-Carlson tangents for three knots
  function fcTangents(x, y) {
    const d0 = (y[1] - y[0]) / (x[1] - x[0]), d1 = (y[2] - y[1]) / (x[2] - x[1]);
    let m0 = d0, m1 = d0 * d1 <= 0 ? 0 : (d0 + d1) / 2, m2 = d1;
    const fix = (m, d) => (d === 0 ? 0 : m);
    m0 = fix(m0, d0); m2 = fix(m2, d1);
    // keep each segment monotone: alpha^2 + beta^2 <= 9
    const limit = (ma, mb, d) => {
      if (d === 0) return [0, 0];
      const a = ma / d, b = mb / d, s = a * a + b * b;
      if (s > 9) { const t = 3 / Math.sqrt(s); return [t * a * d, t * b * d]; }
      return [ma, mb];
    };
    let r = limit(m0, m1, d0); m0 = r[0]; m1 = r[1];
    r = limit(m1, m2, d1); m1 = r[0]; m2 = r[1];
    return [m0, m1, m2];
  }
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, c, up) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map((v) => v / l);
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1];
  }
  function mul4(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  }

  /* ---------- mount ---------- */
  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl) {
      host.insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#888;font:13px system-ui">WebGL2 is not available</p>');
      return { set() {}, destroy() { canvas.remove(); }, get props() { return P; } };
    }
    const lineP = program(gl, LINE_VS, LINE_FS), dotP = program(gl, DOT_VS, DOT_FS);

    /* strand geometry: (phi, u, alpha) per vertex, one strip per strand */
    const lineVao = gl.createVertexArray(), lineBuf = gl.createBuffer(), lineIdx = gl.createBuffer();
    let lineIndexCount = 0, builtLines = -1;
    function buildLines() {
      const n = clamp(P.lines.count | 0, 1, 1000);
      if (n === builtLines) return;
      builtLines = n;
      const v = new Float32Array(n * SEG * 3), idx = new Uint32Array(n * (SEG + 1));
      let k = 0, q = 0;
      for (let i = 0; i < n; i++) {
        const phi = (i / n) * Math.PI * 2;
        for (let j = 0; j < SEG; j++) {
          const u = (j / (SEG - 1)) * 2 - 1;
          v.set([phi, u, 1 - Math.pow(Math.abs(u), 6) * 0.85], (i * SEG + j) * 3);   // fade at the far ends
          idx[q++] = k++;
        }
        idx[q++] = 0xffffffff;                         // primitive restart
      }
      gl.bindVertexArray(lineVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(lineP.p, "aP");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      lineIndexCount = idx.length;
    }

    /* dots: (phi, u, random, kind) */
    const dotVao = gl.createVertexArray(), dotBuf = gl.createBuffer();
    let dotCount = 0, builtDots = -1;
    function buildDots() {
      const n = clamp(P.dotsSetting.count | 0, 0, 40000);
      if (n === builtDots) return;
      builtDots = n; dotCount = n;
      const v = new Float32Array(Math.max(1, n) * 4);
      let s = 12345;
      const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < n; i++) {
        const cloud = rnd() < 0.3;
        v.set([rnd() * Math.PI * 2, cloud ? (rnd() - 0.5) * 2 : rnd() * 2 - 1, rnd(), cloud ? 1 : 0], i * 4);
      }
      gl.bindVertexArray(dotVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(dotP.p, "aD");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }

    /* comets: dynamic tails, drawn with the strand shader */
    const cometVao = gl.createVertexArray(), cometBuf = gl.createBuffer();
    let comets = [];
    function buildComets() {
      const n = clamp(P.cometsSetting.count | 0, 0, 60);
      while (comets.length < n) comets.push({ strand: Math.random(), u: Math.random() * 2 - 1, boost: 0, nextHit: 1 + Math.random() * 3 });
      comets.length = n;
      gl.bindVertexArray(cometVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, cometBuf); gl.bufferData(gl.ARRAY_BUFFER, Math.max(1, n) * TAIL * 3 * 4, gl.DYNAMIC_DRAW);
      const loc = gl.getAttribLocation(lineP.p, "aP");
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }

    /* the same funnel maths on the CPU, for comet heads */
    let knots = { w: 0, R: [0, 0, 0], M: [0, 0, 0] };
    function updateKnots() {
      const w = clamp(P.waistPosition, 2, 98) / 50 - 1;
      const R = [P.bottomRadius, P.waistRadius, P.topRadius];
      knots = { w, R, M: fcTangents([-1, w, 1], R) };
    }
    function strandPos(phi, u, spin) {
      const { w, R, M } = knots;
      let x0, x1, y0, y1, m0, m1;
      if (u < w) { x0 = -1; x1 = w; y0 = R[0]; y1 = R[1]; m0 = M[0]; m1 = M[1]; } else { x0 = w; x1 = 1; y0 = R[1]; y1 = R[2]; m0 = M[1]; m1 = M[2]; }
      const h = x1 - x0, t = clamp((u - x0) / h, 0, 1), t2 = t * t, t3 = t2 * t;
      const r = Math.max(0, (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1);
      const tb = (w - u) / (w + 1), tt = (u - w) / (1 - w);
      const y = u < w ? -(75 * Math.pow(tb, 0.35) + H_BOT * tb * tb) : 95 * Math.pow(tt, 0.35) + H_TOP * Math.pow(tt, 1.5);
      const a = phi + P.twist * Math.PI * 2 * (u * 0.5 + 0.5) + spin;
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }
    const H_TOP = 300, H_BOT = 110;

    /* pointer */
    let mouse = [-1e5, -1e5];
    const onMove = (e) => { const r = canvas.getBoundingClientRect(); mouse = [(e.clientX - r.left) * dpr, (r.bottom - e.clientY) * dpr]; kick(); };
    const onLeave = () => { mouse = [-1e5, -1e5]; };
    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);

    let W = 1, H = 1, dpr = 1;
    const ro = new ResizeObserver(() => {
      dpr = Math.min(devicePixelRatio || 1, 1.5);
      W = Math.max(1, Math.round(host.clientWidth * dpr)); H = Math.max(1, Math.round(host.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
      draw();
    });
    ro.observe(host);

    /* state */
    const rip = new Float32Array(RIPPLES * 4).fill(-99);
    let ripAt = 0, spin = 0, flow = 0, now = 0, age = 0;
    function hit(pos) { rip.set([pos[0], pos[1], pos[2], now], ripAt * 4); ripAt = (ripAt + 1) % RIPPLES; }

    let raf = 0, prev = 0, dead = false;
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(t) {
      raf = 0;
      const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 1 / 60;
      prev = t;
      const sp = (calm ? 0.15 : 1) * P.speed / 10, dir = P.direction === "up" ? 1 : -1;
      now += dt; age += dt;
      spin += dt * sp * 0.32 * -dir;
      flow += dt * sp * 0.05 * dir;
      // comets run along their strands; now and then one strikes a dot
      if (P.comets) for (const c of comets) {
        c.boost = Math.max(0, c.boost - dt * 1.5);
        c.u += dt * sp * (0.22 + c.boost * 0.5) * dir;
        if (c.u > 1.05 || c.u < -1.05) { c.u = dir > 0 ? -1 : 1; c.strand = Math.random(); }
        c.nextHit -= dt * sp;
        if (c.nextHit <= 0 && Math.abs(c.u) < 0.85 && age > 5) {
          hit(strandPos(c.strand * Math.PI * 2, c.u, spin));
          c.boost = 1; c.nextHit = 2 + Math.random() * 4;
        }
      }
      draw();
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function common(U) {
      const aspect = W / H, D = 21630 / clamp(P.zoom, 5, 200);
      const vp = mul4(perspective(50 * Math.PI / 180, aspect, 10, 20000), lookAt([0, D * 0.17, D], [0, 0, 0], [0, 1, 0]));
      gl.uniformMatrix4fv(U.uVP, false, vp);
      gl.uniform2f(U.uRes, W, H);
      gl.uniform2f(U.uMouse, mouse[0], mouse[1]);
      gl.uniform1f(U.uRepelR, P.repel ? P.repelSetting.radius * dpr : 0);
      gl.uniform1f(U.uRepelS, P.repelSetting.strength / 10);
      gl.uniform1f(U.uW, knots.w);
      gl.uniform3fv(U.uR, knots.R);
      gl.uniform3fv(U.uM, knots.M);
      gl.uniform1f(U.uTwist, P.twist);
      gl.uniform1f(U.uSpin, spin);
      gl.uniform1f(U.uHTop, H_TOP);
      gl.uniform1f(U.uHBot, H_BOT);
      gl.uniform1f(U.uNow, now);
      gl.uniform4fv(U.uRip, rip);
    }
    const fade = (a, b) => clamp((age - a) / (b - a), 0, 1);

    function draw() {
      if (dead) return;
      updateKnots(); buildLines(); buildDots();
      if (comets.length !== (P.comets ? clamp(P.cometsSetting.count | 0, 0, 60) : comets.length)) buildComets();
      const bg = rgb(P.background);
      gl.viewport(0, 0, W, H);
      gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);   // additive light

      // strands
      gl.useProgram(lineP.p); common(lineP.U);
      gl.uniform3fv(lineP.U.uColor, rgb(P.lines.color));
      gl.uniform1f(lineP.U.uAlpha, 0.15 * P.lines.glow / 10 * (240 / Math.max(60, builtLines)) ** 0.3 * fade(0, 2));
      gl.uniform1f(lineP.U.uShock, 1);
      gl.bindVertexArray(lineVao);
      gl.drawElements(gl.LINE_STRIP, lineIndexCount, gl.UNSIGNED_INT, 0);

      // dots
      if (P.dots && dotCount) {
        const S = P.dotsSetting;
        gl.useProgram(dotP.p); common(dotP.U);
        gl.uniform1f(dotP.U.uFlow, flow);
        gl.uniform1f(dotP.U.uSize, S.size / 20 * 1.3);
        gl.uniform1f(dotP.U.uFlicker, S.flicker / 10);
        gl.uniform1f(dotP.U.uDpr, dpr);
        gl.uniform3fv(dotP.U.uColor, rgb(S.color));
        gl.uniform3fv(dotP.U.uFlashColor, rgb(P.cometsSetting.color));
        gl.uniform1f(dotP.U.uAlpha, 0.4 * fade(1.5, 3.5));
        gl.uniform1f(dotP.U.uGlow, S.glow / 10);
        gl.bindVertexArray(dotVao);
        gl.drawArrays(gl.POINTS, 0, dotCount);
      }

      // comets: tails trail behind the head along the strand
      if (P.comets && comets.length) {
        const dir = P.direction === "up" ? 1 : -1, len = P.cometsSetting.length / 6 * 0.16;
        const v = new Float32Array(comets.length * TAIL * 3);
        comets.forEach((c, i) => {
          for (let j = 0; j < TAIL; j++) {
            const f = j / (TAIL - 1);
            v.set([c.strand * Math.PI * 2, c.u - dir * f * len * (1 + c.boost), Math.pow(1 - f, 1.6)], (i * TAIL + j) * 3);
          }
        });
        gl.useProgram(lineP.p); common(lineP.U);
        gl.uniform3fv(lineP.U.uColor, rgb(P.cometsSetting.color));
        gl.uniform1f(lineP.U.uAlpha, 1.4 * fade(3, 5));
        gl.uniform1f(lineP.U.uShock, 0);
        gl.bindVertexArray(cometVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, cometBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v);
        for (let i = 0; i < comets.length; i++) gl.drawArrays(gl.LINE_STRIP, i * TAIL, TAIL);
      }
      gl.bindVertexArray(null);
    }

    buildComets();
    kick();
    return {
      get props() { return P; },
      set(patch) {
        P = merge(P, patch || {});
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(); } else kick();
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

  root.Tornado = { mount, DEFAULTS };
})(window);
