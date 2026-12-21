/* Wave Grid: a field of tall blocks that lifts into expanding ripples under the pointer.
 *
 * Plain JS + raw WebGL2, no libraries. Live disturbances (x, z, start time, strength) are
 * packed into a 128x1 RGBA float texture. A height pass reads them for every block: each one is
 * an expanding ring whose crest travels outward, with an asymmetric window around the front
 * (flat ahead of the crest, a lingering wake behind), and overlapping rings are averaged by
 * weight instead of summed, so a fast drag reads as one legible wake.
 * Blocks are instanced boxes: only their tops move, so they stretch upward with their bases
 * planted. They tint toward the crest colour as they rise, and shadows are marched over the
 * same height field, so they deform with the blocks.
 *
 *   const w = WaveGrid.mount(element, { crest: "#ff3df0" });
 *   w.set({ tilt: 8 });
 *   w.destroy();
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    base: "#FFFFFF",
    crest: "#00FFFF",
    grid: 20,             // 4-30: how many blocks fill the field
    gap: 2,               // 0-10: seam width
    amplitude: 20,        // 0-20: how far blocks jump ("Lift")
    waveSpeed: 6,         // 1-20
    trail: 9,             // 1-20: how long the wake lingers
    tilt: 4,              // 0-20: lean off straight down
    shadows: true,
    sizePercent: 200,     // 50-300: zoom
    autoplay: false,      // drop rings on their own when nobody is pointing
    paused: false,
  };

  const SLOTS = 128;

  const FS_VS = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 0., 1.); }`;

  // one texel per block: weighted mean of every ring's lift at that block
  const HEIGHT_FS = `#version 300 es
precision highp float;
uniform highp sampler2D uDist;
uniform float uN, uNow, uSpeed, uTrail;
out vec4 o;
void main() {
  vec2 c = floor(gl_FragCoord.xy) - uN * .5 + .5;
  float sw = 0., swc = 0.;
  for (int i = 0; i < ${SLOTS}; i++) {
    vec4 d = texelFetch(uDist, ivec2(i, 0), 0);
    if (d.w <= 0.) continue;
    float age = uNow - d.z;
    if (age < 0. || age > uTrail * .9 + 3.) continue;
    float r = length(c - d.xy), front = age * uSpeed, x = r - front;
    float env = x > 0. ? exp(-x * x / .55) : exp(x / (.45 + uTrail * .13));      // flat ahead, a wake behind
    float v = env * exp(-age / (.35 + uTrail * .17)) * d.w * smoothstep(0., .12, age + .02);
    sw += v; swc += v * v;
  }
  float h = sw > 1e-4 ? swc / sw : 0.;
  h = 1. - exp(-h * 1.6);                                                          // plateaus at the top
  o = vec4(h, 0., 0., 1.);
}`;

  const BOX_VS = `#version 300 es
in vec3 aP; in vec3 aN;
uniform mat4 uVP;
uniform highp sampler2D uH;
uniform float uN, uS, uLift;
out vec3 vW, vN;
out float vL;
flat out ivec2 vC;
void main() {
  int n = int(uN);
  ivec2 c = ivec2(gl_InstanceID % n, gl_InstanceID / n);
  float h = texelFetch(uH, c, 0).r;
  vec2 ctr = vec2(c) - uN * .5 + .5;
  float top = h * uLift;
  vec3 w = vec3(ctr.x + aP.x * uS, aP.y > .5 ? top : -3., ctr.y + aP.z * uS);   // only the top moves
  vW = w; vN = aN; vL = h; vC = c;
  gl_Position = uVP * vec4(w, 1.);
}`;
  const BOX_FS = `#version 300 es
precision highp float;
in vec3 vW, vN;
in float vL;
flat in ivec2 vC;
uniform highp sampler2D uH;
uniform vec3 uBase, uCrest, uLd;
uniform float uN, uLift, uShadows, uS;
out vec4 o;
float topAt(vec2 p) {
  ivec2 c = ivec2(floor(p + uN * .5));
  if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(int(uN))))) return 0.;
  vec2 f = abs(fract(p + uN * .5) - .5);
  if (max(f.x, f.y) > uS * .5) return -9.;                                   // in a seam
  return texelFetch(uH, c, 0).r * uLift;
}
void main() {
  vec3 n = normalize(vN);
  vec3 col = mix(uBase, uCrest, smoothstep(.02, .75, vL));
  float dif = max(dot(n, uLd), 0.);
  float light = n.y > .5 ? .82 + .18 * dif : .42 + .5 * dif;
  if (n.y < .5) light *= mix(.55, 1., smoothstep(-.6, .1, vW.y));           // sides darken toward the base
  float sh = 1.;
  if (uShadows > .5 && uLift > 0.) {                                         // march the height field toward the light
    vec2 dir = normalize(uLd.xz);
    float slope = uLd.y / length(uLd.xz);
    vec3 p = vW + n * .01;
    for (int i = 1; i <= 14; i++) {
      float t = float(i) * .35;
      vec2 q = p.xz + dir * t;
      float hq = topAt(q);
      if (hq > p.y + t * slope + .01) { sh = .62; break; }
    }
  }
  col *= light * sh;
  o = vec4(pow(col, vec3(1. / 1.1)), 1.);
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
  function program(gl, vs, fs, attribs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    (attribs || []).forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const U = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace("[0]", "");
      U[name] = gl.getUniformLocation(p, name);
    }
    return { p, U };
  }
  function cubeMesh() {   // x,z in [-.5,.5], y in [0,1]; 5 faces (the bottom is never seen)
    const v = [];
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
    for (const n of F) {
      const u = n[0] ? [0, 1, 0] : [1, 0, 0], w = n[2] ? [0, 1, 0] : [0, 0, 1];
      const c = (s, t) => [n[0] * .5 + u[0] * s + w[0] * t, n[1] * .5 + u[1] * s + w[1] * t + .5, n[2] * .5 + u[2] * s + w[2] * t];
      for (const [s, t] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, -.5], [.5, .5], [-.5, .5]]) v.push(...c(s, t), ...n);
    }
    return new Float32Array(v);
  }
  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  }
  function lookAt(e, c, up) {
    let z = [e[0] - c[0], e[1] - c[1], e[2] - c[2]]; let l = Math.hypot(...z); z = z.map((v) => v / l);
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; l = Math.hypot(...x); x = x.map((v) => v / l);
    const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return { m: [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
      -(x[0] * e[0] + x[1] * e[1] + x[2] * e[2]), -(y[0] * e[0] + y[1] * e[1] + y[2] * e[2]), -(z[0] * e[0] + z[1] * e[1] + z[2] * e[2]), 1], x, y, z };
  }
  function mul4(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }

  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl) { host.textContent = "WebGL2 is not available."; return { props: P, set() {}, destroy() {} }; }

    const heightP = program(gl, FS_VS, HEIGHT_FS), boxP = program(gl, BOX_VS, BOX_FS, ["aP", "aN"]);
    const emptyVao = gl.createVertexArray();
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, cubeMesh(), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);

    // disturbances: 128 x 1 float texture, ring buffer
    const dist = new Float32Array(SLOTS * 4);
    let slot = 0, distDirty = true;
    const distTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, distTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SLOTS, 1, 0, gl.RGBA, gl.FLOAT, dist);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    // height field target (RGBA8 is always renderable; 0..1 lift)
    let hTex = null, hFbo = null, n = 0;
    function field(nn) {
      if (nn === n) return;
      n = nn;
      if (hTex) { gl.deleteTexture(hTex); gl.deleteFramebuffer(hFbo); }
      hTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, hTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      hFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, hFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    let W = 1, H = 1, dead = false, raf = 0, prev = 0, now = 0, cam = null, lastActive = -99;
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W; canvas.height = H;
      kick();
    });
    ro.observe(host);

    function camera() {
      const aspect = W / H, fovy = 35 * Math.PI / 180, ty = Math.tan(fovy / 2);
      const across = clamp(P.grid, 4, 30) * 1.4 * 100 / clamp(P.sizePercent, 50, 300);   // blocks across the shorter side
      const tilt = clamp(P.tilt, 0, 20) * 3 * Math.PI / 180;
      const D = (across / 2) / (ty * Math.min(aspect, 1));
      const eye = [0, D * Math.cos(tilt), D * Math.sin(tilt)];
      const v = lookAt(eye, [0, 0, 0], [0, 0, -1]);
      const vp = mul4(perspective(fovy, aspect, 0.5, D * 4), v.m);
      // field size: enough to bleed off every edge, more when tilted
      const span = across * Math.max(aspect, 1 / aspect) * (1.25 + Math.sin(tilt) * 1.6) + 6;
      field(Math.min(160, Math.ceil(span / 2) * 2));
      cam = { vp, eye, v, ty, aspect };
    }
    // pointer -> field coordinates on the plane y = 0
    function fieldAt(px, py) {
      if (!cam) return null;
      const x = px * 2 - 1, y = 1 - py * 2, { v, ty, aspect, eye } = cam;
      const d = [0, 1, 2].map((i) => -v.z[i] + v.x[i] * x * ty * aspect + v.y[i] * y * ty);
      if (d[1] >= -1e-4) return null;
      const t = -eye[1] / d[1];
      return [eye[0] + d[0] * t, eye[2] + d[2] * t];
    }
    function drop(x, z, s) {
      dist.set([x, z, now, s], slot * 4); slot = (slot + 1) % SLOTS; distDirty = true; lastActive = now; kick();
    }

    let last = null, lastT = -1;
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const onMove = (e) => {
      const p = fieldAt(...local(e));
      if (!p) return;
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.6 || now - lastT > 0.08) { drop(p[0], p[1], 0.85); last = p; lastT = now; }
    };
    const onDown = (e) => { const p = fieldAt(...local(e)); if (p) drop(p[0], p[1], 1.3); };
    const onLeave = () => { last = null; };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerleave", onLeave);

    let nextAuto = 0.4;
    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function frame(ts) {
      raf = 0;
      if (dead) return;
      const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
      prev = ts;
      if (!P.paused) {
        now += dt;
        if (P.autoplay && !last && now > nextAuto && cam) {
          const half = clamp(P.grid, 4, 30) * 1.4 * 100 / clamp(P.sizePercent, 50, 300);
          drop((Math.random() - .5) * half * 1.4, (Math.random() - .5) * half * 1.2, 1.1);
          nextAuto = now + 1.4 + Math.random() * 1.4;
        }
      }
      draw();
      const busy = now - lastActive < clamp(P.trail, 1, 20) * 0.9 + 3.5;
      if (!P.paused && (busy || P.autoplay)) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function draw() {
      if (dead) return;
      camera();
      if (distDirty) {
        gl.bindTexture(gl.TEXTURE_2D, distTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SLOTS, 1, gl.RGBA, gl.FLOAT, dist);
        distDirty = false;
      }
      // heights
      gl.bindFramebuffer(gl.FRAMEBUFFER, hFbo);
      gl.viewport(0, 0, n, n);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(heightP.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, distTex); gl.uniform1i(heightP.U.uDist, 0);
      gl.uniform1f(heightP.U.uN, n); gl.uniform1f(heightP.U.uNow, now);
      gl.uniform1f(heightP.U.uSpeed, clamp(P.waveSpeed, 0.5, 30) * 1.5);
      gl.uniform1f(heightP.U.uTrail, clamp(P.trail, 1, 20));
      gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

      // blocks
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      const bg = rgb(P.base).map((v) => v * 0.25);
      gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      gl.useProgram(boxP.p);
      const U = boxP.U;
      gl.uniformMatrix4fv(U.uVP, false, cam.vp);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hTex); gl.uniform1i(U.uH, 0);
      gl.uniform1f(U.uN, n);
      gl.uniform1f(U.uS, 1 - clamp(P.gap, 0, 10) * 0.028);
      gl.uniform1f(U.uLift, clamp(P.amplitude, 0, 20) / 20 * 1.6);
      gl.uniform3fv(U.uBase, rgb(P.base)); gl.uniform3fv(U.uCrest, rgb(P.crest));
      const ld = [-0.55, 0.75, -0.35], l = Math.hypot(...ld);
      gl.uniform3f(U.uLd, ld[0] / l, ld[1] / l, ld[2] / l);
      gl.uniform1f(U.uShadows, P.shadows ? 1 : 0);
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 30, n * n);
      gl.bindVertexArray(null);
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        P = merge(P, patch || {});
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(); } else kick();
      },
      ripple(x, y) { const p = fieldAt(x, y); if (p) drop(p[0], p[1], 1.3); },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerdown", onDown);
        host.removeEventListener("pointerleave", onLeave);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.WaveGrid = { mount, DEFAULTS };
})(window);
