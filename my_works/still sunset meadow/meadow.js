/* Still Sunset Meadow: a voxel meadow seen from down in the grass.
 *
 * Plain JS + raw WebGL2, no libraries. Every blade, petal, terrace block, hill block and cloud
 * block is one instance of a unit box, drawn with a real depth buffer so flowers stand inside
 * the grass. The scene renders to a colour + depth target; a gather pass then blurs it by depth:
 * a sharp middle field, a lightly blurred far band and a heavily blurred foreground.
 * Grass parts around the pointer on a grid of damped springs, sways in the wind, and the
 * mulberry32 seed rebuilds the identical field.
 *
 *   const m = Meadow.mount(element, { flowers: 8, seed: 3 });
 *   m.set({ dayCycle: { cycle: true } });
 *   m.destroy();
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    flowers: 6,               // 0-10 bloom density
    sky: { top: "#E2A8AE", horizon: "#F8A68E", sunGlow: "#FFCB8C" },
    grass: 7,                 // 0-10 blade density
    horizon: 50,              // 30-70 % from the top of the frame
    seed: 18,                 // 0-99
    voxelSize: 5,             // 0-10
    depthBlur: 6,             // 0-10
    haze: 5,                  // 0-10
    hover: 5,                 // 0-10 how far the grass parts around the pointer
    wind: 4,                  // 0-10
    speed: 5,                 // 0-10 animation speed
    cloudDrift: "left",       // "left" | "right" | "off"
    cloudSpeed: 3,            // 0-10
    dayCycle: { cycle: false, time: 18 },   // hours, 18 = sunset
    paused: false,
  };

  const SKY_VS = `#version 300 es
out vec2 vP;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vP = p; gl_Position = vec4(p, 0., 1.); }`;
  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vP;
uniform vec3 uTop, uHor, uGlow;
uniform vec2 uSun;
uniform float uHy, uAspect, uSunVis;
out vec4 o;
void main() {
  float t = clamp((vP.y - uHy) / (1. - uHy), 0., 1.);
  vec3 col = mix(uHor, uTop, pow(t, .75));
  vec2 d = (vP - uSun) * vec2(uAspect, 1.);
  float r = length(d);
  col += uGlow * (exp(-r * 2.3) * .55 + exp(-r * 7.) * .5) * uSunVis;
  float sq = max(abs(d.x), abs(d.y));
  col = mix(col, vec3(1., .97, .9), smoothstep(.1, .088, sq) * uSunVis);
  o = vec4(col, 1.);
}`;

  const SCENE_VS = `#version 300 es
in vec3 aP; in vec3 aN;
in vec4 iPos;   // x y z kind (0 plant, 1 static, 2 ground, 3 cloud)
in vec4 iSize;  // sx sy sz, bend scale (plants) or wrap half-width (clouds)
in vec4 iCol;   // rgb, ground level (plants) or anchor x (clouds)
uniform mat4 uVP;
uniform float uT, uWind, uCloud;
uniform sampler2D uPush;
uniform vec4 uPushRect;
out vec3 vW, vN, vC;
out float vG;
flat out float vK;
void main() {
  vec3 w = iPos.xyz + aP * iSize.xyz;
  float k = iPos.w;
  vG = 1.;
  if (k < .5) {
    float h = max(w.y - iCol.w, 0.);
    vG = clamp(h / (.13 * iSize.w + .001), 0., 1.);
    float f = pow(h / .2, 1.5) * iSize.w;
    vec2 uv = (iPos.xz - uPushRect.xy) / (uPushRect.zw - uPushRect.xy);
    vec2 push = all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.))) ? texture(uPush, uv).xy : vec2(0.);
    float ph = iPos.x * 1.7 + iPos.z * 1.3;
    vec2 wind = vec2(sin(uT * 1.4 + ph) + .6 * sin(uT * 2.3 + ph * 1.9), .5 * sin(uT * 1.1 + ph * .8)) * uWind;
    w.xz += (push + wind) * f;
    w.y -= length(push) * f * .35;
  } else if (k > 2.5) {
    float R = iSize.w, a = iCol.w;
    w.x += mod(a + uCloud + R, 2. * R) - R - a;
  }
  vW = w; vN = aN; vC = iCol.rgb; vK = k;
  gl_Position = uVP * vec4(w, 1.);
}`;
  const SCENE_FS = `#version 300 es
precision highp float;
in vec3 vW, vN, vC;
in float vG;
flat in float vK;
uniform vec3 uSunDir, uSunCol, uAmb, uFog, uEye;
uniform float uHaze, uTile;
out vec4 o;
void main() {
  vec3 c = vC;
  if (vK > 1.5 && vK < 2.5) {                       // voxel ground: checker tiles, a lighter path down the middle
    vec2 q = vW.xz / uTile;
    float ck = mod(floor(q.x) + floor(q.y), 2.);
    float aa = clamp(fwidth(q.x) + fwidth(q.y), 0., 1.);
    bool path = abs(vW.x) < .13 - vW.z * .012 && vW.z > -14.;
    vec3 a = path ? vec3(.62, .56, .2) : vec3(.25, .36, .1), b = path ? vec3(.5, .46, .16) : vec3(.19, .29, .08);
    c = mix(mix(a, b, ck), (a + b) * .5, aa);
  }
  vec3 n = normalize(vN);
  float face = n.y > .5 ? 1. : n.y < -.5 ? .45 : abs(n.x) > .5 ? .8 : .68;
  float dif = max(dot(n, uSunDir), 0.);
  vec3 col = c * (uAmb * face + uSunCol * dif * .65);
  if (vK < .5) col *= mix(.5, 1.12, vG);             // darker down in the grass
  if (vK > 2.5) col = c * (n.y > .5 ? 1.05 : n.y < -.5 ? .78 : abs(n.x) > .5 ? .93 : .88) * mix(vec3(1.), uSunCol, .12);   // clouds glow
  float d = length(vW - uEye);
  float fog = 1. - exp(-d * uHaze);
  if (vK > 2.5) fog *= .12;
  else if (vK > .5 && vK < 1.5) fog *= .55;
  col = mix(col, uFog, fog);
  o = vec4(col, 1.);
}`;

  const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vP;
uniform sampler2D uC, uD;
uniform vec2 uRes;
uniform float uN, uF, uBlur, uFocus;
out vec4 o;
float lin(float d) { return uN * uF / (uF - d * (uF - uN)); }
float coc(vec2 uv) {
  float z = lin(texture(uD, uv).r);
  float nr = clamp((uFocus - z) / (uFocus - .15), 0., 1.);
  float fr = clamp((z - 9.) / 25., 0., 1.) * (1. - clamp((z - 50.) / 15., 0., 1.)) * .25;
  return (nr * nr + fr) * uBlur * uRes.y * .045;
}
void main() {
  vec2 uv = vP * .5 + .5;
  float c = coc(uv);
  vec3 col = texture(uC, uv).rgb;
  if (c > .6) {
    vec3 acc = col; float wsum = 1.;
    for (int i = 0; i < 40; i++) {
      float fi = float(i) + .5;
      float r = c * sqrt(fi / 40.), a = fi * 2.39996;
      vec2 suv = uv + vec2(cos(a), sin(a)) * r / uRes;
      float sc = coc(suv);
      float w = smoothstep(r * .5 - 1., r * .5 + 1., sc) * .8 + .2;   // keep sharp pixels from smearing outward
      acc += texture(uC, suv).rgb * w; wsum += w;
    }
    col = acc / wsum;
  }
  o = vec4(col, 1.);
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
  const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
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
  function cubeMesh() {
    const v = [];
    const F = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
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
  function mul4(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
    return o;
  }
  // view matrix for an eye at (0, h, 0) pitched down by `pitch`, looking toward -z
  function view(h, pitch) {
    const c = Math.cos(pitch), s = Math.sin(pitch);
    // camera axes: x = (1,0,0), y = (0,c,-s)... forward = (0,-s,-c)
    const x = [1, 0, 0], y = [0, c, -s], z = [0, s, c];
    const e = [0, h, 0];
    const dot = (a) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x), -dot(y), -dot(z), 1];
  }

  const GRASS = ["#c9d63a", "#a9c43a", "#8fb336", "#dfe05a", "#b8cf3e", "#79a02e", "#e8e46e"].map(rgb);
  const BLOOM = ["#d8352a", "#f08a2c", "#f2f0ea", "#e06aa8", "#3a5ed8", "#8a4ad0", "#c83a8a", "#f2f0ea", "#ef7aa0"].map(rgb);
  const EYE_H = 0.24, NEAR = 0.04, FAR = 400;

  // sky palette through the day: the props give the sunset look at 18:00 (and sunrise at 06:00)
  function palette(P) {
    const t = ((P.dayCycle.time % 24) + 24) % 24;
    const s = Math.cos((t - 12) / 12 * Math.PI);                 // 1 at noon, -1 at midnight
    const dist = Math.min(Math.abs(t - 18), Math.abs(t - 6));
    const sunsetW = Math.exp(-((dist / 2.2) ** 2));
    const day = smooth(-0.4, 0.6, s);
    const base = (n, d) => mix3(rgb(n), rgb(d), day);
    const top = mix3(base("#0b1026", "#6fa8e8"), rgb(P.sky.top), sunsetW);
    const hor = mix3(base("#2a2f55", "#cfe6f5"), rgb(P.sky.horizon), sunsetW);
    const glow = mix3(base("#6a5a8a", "#fff4d6"), rgb(P.sky.sunGlow), sunsetW);
    const e = Math.sin((t - 6) / 12 * Math.PI), ax = Math.cos((t - 6) / 12 * Math.PI);
    const light = 0.25 + 0.75 * smooth(-0.3, 0.3, s);
    return { top, hor, glow, e, ax, light };
  }

  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
    if (!gl) { host.textContent = "WebGL2 is not available."; return { props: P, set() {}, destroy() {} }; }

    const skyP = program(gl, SKY_VS, SKY_FS), sceneP = program(gl, SCENE_VS, SCENE_FS), blurP = program(gl, SKY_VS, BLUR_FS);
    const emptyVao = gl.createVertexArray();

    /* cube + instances */
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, cubeMesh(), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(2 + i, 1);
    }
    gl.bindVertexArray(null);
    for (const [prog, names] of [[sceneP.p, ["aP", "aN", "iPos", "iSize", "iCol"]]]) names.forEach((n, i) => gl.bindAttribLocation(prog, i, n));
    gl.linkProgram(sceneP.p);
    // relink invalidates uniform locations; look them up again
    sceneP.U = {};
    for (let i = 0, n = gl.getProgramParameter(sceneP.p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(sceneP.p, i).name; sceneP.U[name] = gl.getUniformLocation(sceneP.p, name);
    }
    let instCount = 0, builtKey = "";

    /* camera (depends on aspect and horizon) */
    let W = 1, H = 1, dpr = 1, cam = null;
    function camera() {
      const aspect = W / H;
      const fovy = 2 * Math.atan(Math.tan(30 * Math.PI / 180) / Math.pow(Math.max(aspect, 1), 0.35));
      const hy = 1 - 2 * clamp(P.horizon, 30, 70) / 100;          // horizon in NDC
      const pitch = Math.atan(hy * Math.tan(fovy / 2));          // pitch down so the horizon lands there
      const vp = mul4(perspective(fovy, aspect, NEAR, FAR), view(EYE_H, pitch));
      cam = { aspect, fovy, hy, pitch, vp, th: Math.tan(fovy / 2) };
    }
    // world point for a screen fraction at a given distance along the view ray
    function rayAt(fx, fy, dist) {
      const { th, aspect, pitch } = cam;
      const nx = (fx * 2 - 1) * th * aspect, ny = (1 - fy * 2) * th;
      const c = Math.cos(pitch), s = Math.sin(pitch);
      // camera axes in world: x=(1,0,0), y=(0,c,-s), forward=(0,-s,-c)
      let d = [nx, ny * c - s, -ny * s - c];
      const l = Math.hypot(...d); d = d.map((v) => v / l);
      return [d[0] * dist, EYE_H + d[1] * dist, d[2] * dist, d];
    }

    /* the scene: seeded scatter of boxes */
    function build() {
      const rnd = mulberry32((P.seed | 0) * 7919 + 13);
      const vs = 0.5 + clamp(P.voxelSize, 0, 10) / 10;            // voxel scale
      const out = [];
      const push = (x, y, z, k, sx, sy, sz, w, c, g) => out.push(x, y, z, k, sx, sy, sz, w, c[0], c[1], c[2], g);
      const jitter = (c, a) => [clamp(c[0] * (1 + (rnd() - .5) * a), 0, 1), clamp(c[1] * (1 + (rnd() - .5) * a), 0, 1), clamp(c[2] * (1 + (rnd() - .5) * a), 0, 1)];
      const tanW = cam.th * cam.aspect;

      // ground
      push(0, -1, -145, 2, 600, 1, 300, 0, [0, 0, 0], 0);
      // raised terrace at the back right, with a dirt face
      const TZ = -20, TH = .7;
      push(23, 0, TZ - 40, 1, 40, TH, 80, 0, rgb("#6a4a28"), 0);
      push(23, TH, TZ - 40, 1, 40.02, .04, 80.02, 0, rgb("#8aa830"), 0);

      // grass and flowers: rows whose spacing grows with distance so the far field stays cheap
      const gd = clamp(P.grass, 0, 10), fd = clamp(P.flowers, 0, 10);
      const base = (0.075 - gd * 0.0042) * vs;
      const cluster = (x, z) => Math.floor((Math.sin(x * 0.9 + z * 0.37) * 43758.5 % 1 + 1) * 1000) % BLOOM.length;
      if (gd > 0 || fd > 0) {
        for (let z = -0.22; z > -46; ) {
          const sp = base * (1 + Math.abs(z) * 0.13);
          const half = Math.abs(z) * tanW * 1.05 + 0.6;
          const k = sp / base;                                     // far things grow so the field stays full
          for (let x = -half; x < half; x += sp) {
            const px = x + (rnd() - .5) * sp, pz = z + (rnd() - .5) * sp;
            const onTerrace = px > 3 && pz < TZ;
            if (onTerrace && pz < TZ - 8) continue;
            const g0 = onTerrace ? TH + .04 : 0;
            const onPath = Math.abs(px) < .13 + Math.abs(pz) * .012 && pz > -14 && !onTerrace;
            if (gd > 0 && (!onPath || rnd() < .06)) {
              const h = (0.045 + rnd() * 0.07 + (rnd() < .12 ? .06 : 0)) * vs * (onPath ? .4 : 1) * Math.min(k, 2.5);
              const wdt = 0.03 * vs * Math.min(k, 3);
              push(px, g0, pz, 0, wdt, h, wdt, 1, jitter(GRASS[(rnd() * GRASS.length) | 0], .2), g0);
            }
            if (fd > 0 && !onPath && rnd() < fd * 0.0042 * (1 + Math.min(Math.abs(z), 10) * .05)) {
              const s = (0.026 + rnd() * 0.012) * vs * Math.min(k, 2.2);
              const sh = (0.08 + rnd() * 0.09) * vs * Math.min(k, 2);
              const ci = rnd() < .5 ? cluster(px, pz) : (rnd() * BLOOM.length) | 0;
              const col = jitter(BLOOM[ci], .12), centre = jitter(rgb("#f2c23a"), .1);
              const daisy = BLOOM[ci][0] > .9 && BLOOM[ci][1] > .9;
              const ps = daisy ? s * 1.35 : s;
              push(px, g0, pz, 0, s * .35, sh, s * .35, 1, rgb("#4e7a22"), g0);                 // stem
              push(px, g0 + sh, pz, 0, ps, ps, ps, 1, centre, g0);                                  // centre
              for (const [ox, oz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
                push(px + ox * ps, g0 + sh - ps * .1, pz + oz * ps, 0, ps, ps, ps, 1, col, g0);
              if (rnd() < .5) push(px, g0 + sh + ps * .8, pz, 0, ps * .9, ps * .6, ps * .9, 1, col, g0);
            }
          }
          z -= sp;
        }
      }

      // blocky hills along the horizon
      for (let x = -140; x < 140; x += 3.2) {
        const n = Math.sin(x * 0.045 + P.seed) + Math.sin(x * 0.13 + P.seed * 2.1) * .6;
        if (n < 0.1) continue;
        const h = Math.ceil(n * 2.2) * 1.4;
        for (let j = 0; j < h; j += 1.4) push(x, j, -75 - rnd() * 6, 1, 3.2, 1.4, 3.2, 0, jitter(rgb("#d39a5c"), .08), 0);
      }

      // clouds, anchored to screen fractions measured off the still
      const CL = [[.33, .28, 1.0, "#f7aeb0"], [.53, .2, .9, "#fff6f0"], [.84, .34, 1.1, "#fff6f0"], [.92, .1, 2.6, "#f9dcc6"], [.1, .14, .7, "#fde6dc"]];
      if (cam.aspect < 1) CL.push([.25, .06, 1, "#fff2ea"], [.7, .02, 1.2, "#f2a3a6"]);   // portrait shows more sky
      CL.forEach(([fx, fy, sc, hex], i) => {
        const dist = 60 + i * 7;
        const p = rayAt(fx, fy, dist);
        const u = dist * 0.022 * sc, R = dist * tanW * 1.4 + 8, col = rgb(hex);
        const lay = (dx, dy, sx, sy) => push(p[0] + dx * u, p[1] + dy * u, p[2], 3, sx * u, sy * u, u * 2.2, R, col, p[0]);
        lay(0, 0, 4.2, 1); lay(-.3, 1, 2.6, .8); lay(.4, 1.6, 1.4, .6);
        if (rnd() < .6) lay(1.5, .3, 2, .8);
      });

      const data = new Float32Array(out);
      instCount = data.length / 12;
      gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    }

    /* push springs: a grid of damped springs over the near field */
    const PG = 32, RECT = [-3, -0.15, 3, -8];
    const pPos = new Float32Array(PG * PG * 2), pVel = new Float32Array(PG * PG * 2);
    const pushTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, pushTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, PG, PG, 0, gl.RG, gl.FLOAT, pPos);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let springsActive = false;
    function springs(dt, hit) {
      const amp = clamp(P.hover, 0, 10) * 0.028;
      let energy = 0;
      for (let j = 0; j < PG; j++) for (let i = 0; i < PG; i++) {
        const x = RECT[0] + (i + .5) / PG * (RECT[2] - RECT[0]), z = RECT[1] + (j + .5) / PG * (RECT[3] - RECT[1]);
        let tx = 0, tz = 0;
        if (hit && amp > 0) {
          const dx = x - hit[0], dz = z - hit[1], d = Math.hypot(dx, dz), R = .25 + Math.abs(hit[1]) * .09;
          const f = Math.exp(-(d * d) / (2 * R * R)) * amp * (1 + Math.abs(z) * .15);
          if (d > 1e-4) { tx = dx / d * f; tz = dz / d * f; }
        }
        const k = (j * PG + i) * 2;
        for (const [o, t] of [[0, tx], [1, tz]]) {
          pVel[k + o] += ((t - pPos[k + o]) * 70 - pVel[k + o] * 6) * dt;
          pPos[k + o] += pVel[k + o] * dt;
          energy += Math.abs(pVel[k + o]) + Math.abs(pPos[k + o] - t);
        }
      }
      springsActive = energy > 1e-3 || !!hit;
      gl.bindTexture(gl.TEXTURE_2D, pushTex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PG, PG, gl.RG, gl.FLOAT, pPos);
    }

    /* render target: colour + depth */
    let fbo = null, colTex = null, depTex = null;
    function target() {
      if (fbo) { gl.deleteFramebuffer(fbo); gl.deleteTexture(colTex); gl.deleteTexture(depTex); }
      const tex = (fmt, f, t) => {
        const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
        gl.texImage2D(gl.TEXTURE_2D, 0, fmt, W, H, 0, f, t, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return x;
      };
      colTex = tex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
      depTex = tex(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
      gl.bindTexture(gl.TEXTURE_2D, colTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colTex, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depTex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    /* sizing and pointer */
    let dead = false, raf = 0, prev = 0, t = 0, cloudX = 0, lastAspect = 0;
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      dpr = Math.min(1.5, devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W; canvas.height = H;
      target(); camera();
      if (Math.abs(W / H - lastAspect) > 0.02) { lastAspect = W / H; builtKey = ""; }
      kick();
    });
    ro.observe(host);
    let mouse = null;
    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      mouse = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
      kick();
    };
    const onLeave = () => { mouse = null; kick(); };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    function groundHit() {
      if (!mouse || !cam) return null;
      const d = rayAt(mouse[0], mouse[1], 1)[3];
      if (d[1] >= -0.01) return null;
      const s = (0.08 - EYE_H) / d[1];
      return [d[0] * s, d[2] * s];
    }

    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function frame(ts) {
      raf = 0;
      if (dead) return;
      const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
      prev = ts;
      if (!P.paused) {
        const sp = clamp(P.speed, 0, 10) / 5;
        t += dt * sp;
        const dir = P.cloudDrift === "right" ? 1 : P.cloudDrift === "left" ? -1 : 0;
        cloudX += dt * dir * clamp(P.cloudSpeed, 0, 10) * 0.6;
        if (P.dayCycle.cycle) P = merge(P, { dayCycle: { time: (P.dayCycle.time + dt * 0.4 * Math.max(sp, 0.2)) % 24 } });
      }
      springs(dt, groundHit());
      draw();
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function draw() {
      if (dead || !cam) return;
      const key = [P.flowers, P.grass, P.seed, P.voxelSize, P.horizon].join("|");
      if (key !== builtKey) { camera(); build(); builtKey = key; }
      const pal = palette(P);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 1); gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // sky
      const sunX = pal.ax * 0.97, sunY = cam.hy + 0.19 + pal.e * 1.3;
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(skyP.p);
      gl.uniform3fv(skyP.U.uTop, pal.top); gl.uniform3fv(skyP.U.uHor, pal.hor); gl.uniform3fv(skyP.U.uGlow, pal.glow);
      gl.uniform2f(skyP.U.uSun, sunX, sunY);
      gl.uniform1f(skyP.U.uHy, cam.hy); gl.uniform1f(skyP.U.uAspect, cam.aspect);
      gl.uniform1f(skyP.U.uSunVis, smooth(-0.25, 0.05, pal.e));
      gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

      // voxels
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS);
      gl.useProgram(sceneP.p);
      const U = sceneP.U;
      gl.uniformMatrix4fv(U.uVP, false, cam.vp);
      gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uWind, clamp(P.wind, 0, 10) * 0.012);
      gl.uniform1f(U.uCloud, cloudX);
      gl.uniform4f(U.uPushRect, RECT[0], RECT[1], RECT[2], RECT[3]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, pushTex); gl.uniform1i(U.uPush, 0);
      const sd = [pal.ax * 0.8, Math.max(pal.e, 0) * 1.2 + 0.25, -0.35], sl = Math.hypot(...sd);
      gl.uniform3f(U.uSunDir, sd[0] / sl, sd[1] / sl, sd[2] / sl);
      gl.uniform3fv(U.uSunCol, pal.glow.map((v) => v * pal.light));
      gl.uniform3fv(U.uAmb, mix3(pal.hor, [1, 1, 1], 0.55).map((v) => v * (0.45 + 0.75 * pal.light)));
      gl.uniform3fv(U.uFog, mix3(pal.hor, pal.glow, 0.25));
      gl.uniform3f(U.uEye, 0, EYE_H, 0);
      gl.uniform1f(U.uHaze, clamp(P.haze, 0, 10) * 0.0045);
      gl.uniform1f(U.uTile, 0.06 * (0.5 + clamp(P.voxelSize, 0, 10) / 10));
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, instCount);

      // depth blur to the screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(blurP.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, colTex); gl.uniform1i(blurP.U.uC, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depTex); gl.uniform1i(blurP.U.uD, 1);
      gl.uniform2f(blurP.U.uRes, W, H);
      gl.uniform1f(blurP.U.uN, NEAR); gl.uniform1f(blurP.U.uF, FAR);
      gl.uniform1f(blurP.U.uBlur, clamp(P.depthBlur, 0, 10) / 10);
      gl.uniform1f(blurP.U.uFocus, 1.5);
      gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(null);
    }

    kick();
    return {
      get props() { return P; },
      get count() { return instCount; },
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

  root.Meadow = { mount, DEFAULTS };
})(window);
