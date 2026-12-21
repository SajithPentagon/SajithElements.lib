/* Swell Ocean: a real-time FFT ocean at sunset.
 *
 * Plain JS + raw WebGL2, no libraries. Two Tessendorf cascades (a 260 m swell patch and a
 * 36 m detail patch, 128x128 each): a seeded Phillips spectrum is advanced in time every frame
 * and inverted with Stockham radix-2 FFT passes in fragment shaders, into float targets that
 * hold height, choppy displacement, slopes and the Jacobian. Foam builds where the surface
 * folds and fades over time.
 * The sea is a projected grid whose rows are spaced evenly by view angle out to the horizon,
 * shaded with a Fresnel sky reflection, a Beckmann sun-glitter path that widens with distance,
 * light glowing through backlit crests and haze into the horizon.
 * Hovering sends a cat's-paw gust under the cursor, holding raises a squall, tapping sends a ring.
 *
 *   const o = SwellOcean.mount(element, { sun: { elevation: 10 } });
 *   o.set({ sea: { wind: 8 } });
 *   o.destroy();
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    colors: { water: "#062A3A", glow: "#1FA89A", sky: "#2E4F7C", horizon: "#F4A259", sun: "#FFD7A1" },
    sea: { wind: 5, chop: 5, foam: 4 },
    sun: { elevation: 6, azimuth: 0, glow: 5 },
    look: { clouds: 4, haze: 5, glitter: 5 },
    scale: 100,
    placement: { xOffset: 0, yOffset: 0, angle: 0, tilt: 0 },
    entrance: { animate: true, delay: 0, duration: 3 },
    interaction: { gust: true, reach: 5, lookAround: 5, holdSquall: true, tap: true },
    speed: 5,
    advanced: { cameraHeight: 6, lookDown: 4, windDirection: 0, exposure: 5, detail: 5, seed: 1, dprCap: 2 },
    paused: false,
  };

  const N = 128, LOGN = 7;

  const FS_VS = `#version 300 es
out vec2 vP;
void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vP = p; gl_Position = vec4(p, 0., 1.); }`;

  // spectrum at time t, packed for two-for-one complex inverses
  const SPEC_FS = `#version 300 es
precision highp float;
uniform highp sampler2D uH0;
uniform float uT, uL;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 addI(vec2 a, vec2 b) { return vec2(a.x - b.y, a.y + b.x); }   // a + i*b
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float n = float(c.x < ${N / 2} ? c.x : c.x - ${N}), m = float(c.y < ${N / 2} ? c.y : c.y - ${N});
  vec2 k = 6.28318530718 / uL * vec2(n, m);
  float kl = length(k), w = sqrt(9.81 * kl);
  vec4 h0 = texelFetch(uH0, c, 0);
  vec2 e = vec2(cos(w * uT), sin(w * uT));
  vec2 h = cm(h0.xy, e) + cm(h0.zw, vec2(e.x, -e.y));
  vec2 ih = vec2(-h.y, h.x);                         // i*h
  vec2 sx = k.x * ih, sz = k.y * ih;                 // slopes
  float ik = kl > 1e-6 ? 1. / kl : 0.;
  vec2 dx = -k.x * ik * ih, dz = -k.y * ik * ih;     // -i k/|k| h
  vec2 jxx = k.x * k.x * ik * h, jzz = k.y * k.y * ik * h, jxz = k.x * k.y * ik * h;
  o0 = vec4(addI(h, dx), addI(dz, sx));
  o1 = vec4(addI(sz, jxx), addI(jzz, jxz));
}`;

  const FFT_FS = `#version 300 es
precision highp float;
uniform highp sampler2D uIn0, uIn1;
uniform float uSub;
uniform int uHor;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float idx = float(uHor == 1 ? c.x : c.y), hs = uSub * .5;
  int ev = int(floor(idx / uSub) * hs + mod(idx, hs)), od = ev + ${N / 2};
  ivec2 ce = uHor == 1 ? ivec2(ev, c.y) : ivec2(c.x, ev);
  ivec2 co = uHor == 1 ? ivec2(od, c.y) : ivec2(c.x, od);
  float a = 6.28318530718 * idx / uSub;
  vec2 w = vec2(cos(a), sin(a));
  vec4 e0 = texelFetch(uIn0, ce, 0), d0 = texelFetch(uIn0, co, 0), e1 = texelFetch(uIn1, ce, 0), d1 = texelFetch(uIn1, co, 0);
  o0 = vec4(e0.xy + cm(w, d0.xy), e0.zw + cm(w, d0.zw));
  o1 = vec4(e1.xy + cm(w, d1.xy), e1.zw + cm(w, d1.zw));
}`;

  // displacement (dx, h, dz) and surface (slope x, slope z, jacobian, foam) with foam memory
  const ASM_FS = `#version 300 es
precision highp float;
uniform highp sampler2D uA, uB, uPrev;
uniform float uChop, uFoamT, uFade;
layout(location = 0) out vec4 oD;
layout(location = 1) out vec4 oN;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 a = texelFetch(uA, c, 0), b = texelFetch(uB, c, 0);
  float J = (1. + uChop * b.y) * (1. + uChop * b.z) - uChop * uChop * b.w * b.w;
  float prev = texelFetch(uPrev, c, 0).w;
  float f = max(prev * uFade, smoothstep(uFoamT, uFoamT - .45, J));
  oD = vec4(uChop * a.y, a.x, uChop * a.z, 1.);
  oN = vec4(a.w, b.x, J, f);
}`;

  const COMMON = `
uniform vec3 uSkyC, uHorC, uSunC, uSunL;
uniform float uSunGlow, uClouds, uCloudT, uSquall;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 sky(vec3 d, bool withSun) {
  float y = max(d.y, 0.);
  vec3 col = mix(uHorC, uSkyC, pow(smoothstep(0., .5, y), .6));
  float sd = max(dot(d, uSunL), 0.);
  vec2 hz = normalize(d.xz + 1e-5), sz = normalize(uSunL.xz + 1e-5);
  col += uHorC * exp(-y * 9.) * (.25 + .55 * pow(max(dot(hz, sz), 0.), 3.));     // warm band along the horizon
  col += uSunC * uSunGlow * (pow(sd, 28.) * .32 + pow(sd, 160.) * .8);              // halo
  if (uClouds > 0. && d.y > 0.) {
    vec2 uv = d.xz / (d.y + .035) * .55 + vec2(uCloudT, uCloudT * .3);
    float n = fbm(uv * vec2(1., 2.6));
    float cov = .8 - uClouds * .06;
    float den = smoothstep(cov, cov + .28, n) * smoothstep(0., .1, d.y);
    vec3 shade = mix(uSkyC * .55 + vec3(.05, .035, .06), uHorC * .55, .35) * (1. - uSquall * .4);
    vec3 lit = mix(uHorC, uSunC, .5) * (1.1 + 1.5 * pow(sd, 6.));
    vec3 cc = mix(shade, lit, clamp(.25 + .45 * (1. - n) + .5 * pow(sd, 4.) + (1. - y) * .25, 0., 1.));
    col = mix(col, cc, den * .9);
  }
  if (withSun) col += uSunC * 30. * smoothstep(.99994, .99997, sd);               // disc
  return col * (1. - uSquall * .25);
}
vec3 tone(vec3 c) {
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  return pow(clamp(c, 0., 1.), vec3(1. / 2.2));
}`;

  const SKY_FS = `#version 300 es
precision highp float;
in vec2 vP;
uniform vec3 uR, uU, uF;
uniform vec2 uTan, uOff;
uniform float uRoll, uExpo, uHaze, uFade;
out vec4 o;
${COMMON}
void main() {
  vec2 p = vP - uOff;
  p = mat2(cos(uRoll), -sin(uRoll), sin(uRoll), cos(uRoll)) * p;
  vec3 d = normalize(uF + uR * p.x * uTan.x + uU * p.y * uTan.y);
  vec3 col;
  if (d.y >= 0.) col = sky(d, true);
  else {                                                    // beyond the grid: water melting into the haze
    vec3 far = mix(uHorC, sky(vec3(d.x, .002, d.z), false), .5);
    col = mix(sky(vec3(d.x, -d.y, d.z), false) * .5, far, uFade);
  }
  o = vec4(tone(col * uExpo), 1.);
}`;

  const SEA_VS = `#version 300 es
in vec2 aG;
uniform vec3 uEye, uR, uU, uF;
uniform vec2 uTan, uOff, uAz;
uniform float uRoll, uYaw, uElMin, uPix, uL1, uL2, uDetail;
uniform highp sampler2D uD1, uD2;
out vec3 vW;
out vec2 vP;
out float vH;
void main() {
  float el = mix(uElMin, -.0009, pow(aG.y, 1.15));
  float az = uYaw + mix(-uAz.x, uAz.x, aG.x);
  vec3 d = vec3(cos(el) * sin(az), sin(el), -cos(el) * cos(az));
  float t = uEye.y / -d.y;
  vec3 p = uEye + d * t;
  float foot = t * uPix / max(-d.y, .004);
  float l1 = log2(max(foot / (uL1 / ${N}.), 1.)), l2 = log2(max(foot / (uL2 / ${N}.), 1.));
  vec3 D = textureLod(uD1, p.xz / uL1, l1).xyz + textureLod(uD2, p.xz / uL2, l2).xyz * uDetail;
  vec3 w = p + D;
  vW = w; vP = p.xz; vH = D.y;
  vec3 v = w - uEye;
  float z = max(dot(v, uF), .01);
  vec2 ndc = vec2(dot(v, uR) / (z * uTan.x), dot(v, uU) / (z * uTan.y));
  ndc = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * ndc + uOff;
  float n = .5, f = 30000.;
  gl_Position = vec4(ndc * z, (z * (f + n) - 2. * f * n) / (f - n), z);
}`;

  const SEA_FS = `#version 300 es
precision highp float;
in vec3 vW;
in vec2 vP;
in float vH;
uniform highp sampler2D uN1, uN2;
uniform vec3 uEye, uWater, uGlowC;
uniform float uL1, uL2, uDetail, uGlitter, uHaze, uExpo, uFade, uNow, uFoamAmt;
uniform vec4 uGust;          // x, z, strength, radius
uniform vec4 uRip[4];        // x, z, start, strength
out vec4 o;
${COMMON}
void main() {
  vec4 a = texture(uN1, vP / uL1), b = texture(uN2, vP / uL2);
  vec2 s = a.xy + b.xy * uDetail;
  float dist = length(vW - uEye);
  float g = 0.;
  if (uGust.z > 0.) {                                      // cat's paw: a patch of fine ruffles
    vec2 dg = vP - uGust.xy;
    g = uGust.z * exp(-dot(dg, dg) / (uGust.w * uGust.w));
    s += (texture(uN2, vP / (uL2 * .29)).xy + texture(uN2, vP / (uL2 * .13) + .37).xy) * g * .9;
  }
  for (int i = 0; i < 4; i++) {                            // tap rings
    float age = uNow - uRip[i].z;
    if (age <= 0. || age > 7. || uRip[i].w <= 0.) continue;
    vec2 dv = vP - uRip[i].xy;
    float r = length(dv), front = age * 5.5;
    float ring = exp(-pow((r - front) / (2. + age * .6), 2.)) * exp(-age * .55);
    s += dv / max(r, .01) * sin(r * 2.2 - age * 9.) * ring * .32 * uRip[i].w;
  }
  s *= 1. + uSquall * .7;
  vec3 n = normalize(vec3(-s.x, 1., -s.y));
  vec3 V = normalize(uEye - vW);
  float nv = dot(n, V);
  if (nv < .02) { n = normalize(n + V * (.02 - nv)); nv = .02; }
  vec3 R = reflect(-V, n); R.y = abs(R.y);
  float F = .02 + .98 * pow(1. - nv, 5.);
  vec3 refl = sky(R, false);
  float rough = .055 + dist * .00009 + g * .12 + uSquall * .05;
  vec3 H = normalize(uSunL + V);
  float nh = max(dot(n, H), 1e-3), m2 = rough * rough, nh2 = nh * nh;
  float D = exp((nh2 - 1.) / (m2 * nh2)) / (3.14159 * m2 * nh2 * nh2);
  vec3 spec = uSunC * D * F * uGlitter * .3 * smoothstep(-.02, .03, uSunL.y);
  vec2 toSun = normalize(uSunL.xz + 1e-5), look = normalize(-V.xz + 1e-5);
  float sss = pow(max(dot(look, toSun), 0.), 3.) * max(vH, 0.) * (.35 + .65 * max(uSunL.y + .2, 0.));
  vec3 body = uWater * (.35 + .6 * max(uSunL.y, 0.)) + uGlowC * sss * .55;
  vec3 col = mix(body, refl, F) + spec;
  float foam = clamp((a.w + b.w * .4) * uFoamAmt * (1. + uSquall), 0., 1.) * exp(-dist * .0015);
  vec3 foamC = mix(uHorC, vec3(1.), .5) * (.55 + .45 * max(uSunL.y + .3, 0.));
  col = mix(col, foamC, foam * .8);
  vec3 haze = mix(uHorC, sky(vec3(-V.x, .002, -V.z), false), .5);
  col = mix(col, haze, 1. - exp(-dist * uHaze));
  col = mix(sky(vec3(-V.x, V.y, -V.z), false) * .5, col, uFade);
  o = vec4(tone(col * uExpo), 1.);
}`;

  /* ---------- helpers ---------- */
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  function merge(a, b) { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(a[k]) ? merge(a[k], b[k]) : b[k]; return o; }
  function lin(hex) {
    let h = String(hex || "#000").trim().replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map((v) => Math.pow(v, 2.2));
  }
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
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

  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) {
      host.textContent = "This ocean needs WebGL2 with float render targets.";
      return { props: P, set() {}, destroy() {} };
    }

    const specP = program(gl, FS_VS, SPEC_FS), fftP = program(gl, FS_VS, FFT_FS), asmP = program(gl, FS_VS, ASM_FS);
    const skyP = program(gl, FS_VS, SKY_FS), seaP = program(gl, SEA_VS, SEA_FS, ["aG"]);
    const emptyVao = gl.createVertexArray();

    function tex(fmt, type, filter, wrap) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, N, N, 0, gl.RGBA, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter === "mip" ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === "mip" ? gl.LINEAR : gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      return t;
    }
    function fbo(a, b) {
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, b, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      return f;
    }
    // one cascade: initial spectrum, FFT ping-pong pair, displacement + surface (two surfaces for foam memory)
    function cascade() {
      const c = {
        h0: tex(gl.RGBA32F, gl.FLOAT, "nearest", gl.REPEAT),
        p: [[tex(gl.RGBA32F, gl.FLOAT, "nearest", gl.REPEAT), tex(gl.RGBA32F, gl.FLOAT, "nearest", gl.REPEAT)],
            [tex(gl.RGBA32F, gl.FLOAT, "nearest", gl.REPEAT), tex(gl.RGBA32F, gl.FLOAT, "nearest", gl.REPEAT)]],
        disp: tex(gl.RGBA16F, gl.HALF_FLOAT, "mip", gl.REPEAT),
        surf: [tex(gl.RGBA16F, gl.HALF_FLOAT, "mip", gl.REPEAT), tex(gl.RGBA16F, gl.HALF_FLOAT, "mip", gl.REPEAT)],
        cur: 0, L: 1,
      };
      c.pf = [fbo(c.p[0][0], c.p[0][1]), fbo(c.p[1][0], c.p[1][1])];
      c.af = [fbo(c.disp, c.surf[0]), fbo(c.disp, c.surf[1])];
      return c;
    }
    const C1 = cascade(), C2 = cascade();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // seeded Phillips spectrum, normalised to a target rms height so wind reads predictably
    let specKey = "";
    function spectrum() {
      const A = P.advanced, sc = clamp(P.scale, 20, 400) / 100;
      const V = 2.2 + clamp(P.sea.wind, 0, 10) * 0.8;
      const Lw = V * V / 9.81;
      const dir = (A.windDirection || 0) * Math.PI / 180;
      const wd = [Math.sin(dir), -Math.cos(dir)];
      const L1 = 120 * sc, L2 = 17 * sc, cut = 2 * Math.PI / L2 * 4;
      const rnd = mulberry32((A.seed | 0) * 9973 + 7);
      const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      const rms = (0.06 + clamp(P.sea.wind, 0, 10) * 0.032) * sc;
      const build = (L, lo, hi) => {
        const ph = new Float32Array(N * N), xi = new Float32Array(N * N * 2);
        let sum = 0;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const n = i < N / 2 ? i : i - N, m = j < N / 2 ? j : j - N;
          const kx = 2 * Math.PI * n / L, kz = 2 * Math.PI * m / L, k = Math.hypot(kx, kz);
          let p = 0;
          if (k > 1e-6 && k >= lo && k < hi) {
            const c = (kx * wd[0] + kz * wd[1]) / k;
            p = Math.exp(-1 / (k * Lw * k * Lw)) / (k ** 4) * c * c * (c < 0 ? 0.25 : 1) * Math.exp(-k * k * (Lw * 0.0008) ** 2);
          }
          ph[j * N + i] = p; sum += p;
          xi[(j * N + i) * 2] = gauss(); xi[(j * N + i) * 2 + 1] = gauss();
        }
        return { ph, xi, sum };
      };
      const s1 = build(L1, 0, cut), s2 = build(L2, cut, 1e9);
      const amp = rms * rms / Math.max(s1.sum + s2.sum, 1e-30);   // variance = sum of P * amp
      for (const [c, s, L] of [[C1, s1, L1], [C2, s2, L2]]) {
        const d = new Float32Array(N * N * 4);
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const q = j * N + i, mi = (N - i) % N, mj = (N - j) % N, qm = mj * N + mi;
          const a = Math.sqrt(s.ph[q] * amp / 2), b = Math.sqrt(s.ph[qm] * amp / 2);
          d[q * 4] = s.xi[q * 2] * a; d[q * 4 + 1] = s.xi[q * 2 + 1] * a;
          d[q * 4 + 2] = s.xi[qm * 2] * b; d[q * 4 + 3] = -s.xi[qm * 2 + 1] * b;   // conj(h0(-k))
        }
        gl.bindTexture(gl.TEXTURE_2D, c.h0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, N, 0, gl.RGBA, gl.FLOAT, d);
        c.L = L;
      }
    }

    function simulate(c, t, dt) {
      gl.viewport(0, 0, N, N);
      gl.bindVertexArray(emptyVao);
      // spectrum -> p[0]
      gl.useProgram(specP.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.pf[0]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.h0); gl.uniform1i(specP.U.uH0, 0);
      gl.uniform1f(specP.U.uT, t); gl.uniform1f(specP.U.uL, c.L);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // FFT: rows then columns
      gl.useProgram(fftP.p);
      gl.uniform1i(fftP.U.uIn0, 0); gl.uniform1i(fftP.U.uIn1, 1);
      let src = 0;
      for (let hor = 1; hor >= 0; hor--) for (let s = 1; s <= LOGN; s++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.pf[1 - src]);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.p[src][0]);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.p[src][1]);
        gl.uniform1f(fftP.U.uSub, 1 << s); gl.uniform1i(fftP.U.uHor, hor);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        src = 1 - src;
      }
      // assemble with foam memory
      const prev = c.cur, next = 1 - c.cur;
      gl.useProgram(asmP.p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.af[next]);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.p[src][0]); gl.uniform1i(asmP.U.uA, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.p[src][1]); gl.uniform1i(asmP.U.uB, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.surf[prev]); gl.uniform1i(asmP.U.uPrev, 2);
      gl.uniform1f(asmP.U.uChop, clamp(P.sea.chop, 0, 10) / 5 * 1.1);
      gl.uniform1f(asmP.U.uFoamT, 0.2 + clamp(P.sea.foam, 0, 10) * 0.06 + squall * 0.25);
      gl.uniform1f(asmP.U.uFade, Math.exp(-dt * 0.9));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
      c.cur = next;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, c.disp); gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D, c.surf[next]); gl.generateMipmap(gl.TEXTURE_2D);
    }

    /* projected grid: columns by azimuth, rows by elevation angle */
    const GX = 360, GY = 220;
    const seaVao = gl.createVertexArray(); gl.bindVertexArray(seaVao);
    const g = new Float32Array(GX * GY * 2);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { g[(j * GX + i) * 2] = i / (GX - 1); g[(j * GX + i) * 2 + 1] = j / (GY - 1); }
    const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, g, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const idx = new Uint32Array((GX - 1) * (GY - 1) * 6);
    let q = 0;
    for (let j = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) {
      const a = j * GX + i, b = a + 1, c = a + GX, d = c + 1;
      idx.set([a, b, c, b, d, c], q); q += 6;
    }
    const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    /* state */
    let W = 1, H = 1, dead = false, raf = 0, prev = 0, simT = 0, cloudT = 0, now = 0;
    const born = performance.now();
    let squall = 0, yawOff = 0, pitchOff = 0, gust = { x: 0, z: 0, s: 0 };
    const rips = [];
    let pointer = null, down = null;
    const ro = new ResizeObserver(() => {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(clamp(P.advanced.dprCap || 2, 1, 3), devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
      canvas.width = W; canvas.height = H;
      kick();
    });
    ro.observe(host);
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const onMove = (e) => { pointer = local(e); kick(); };
    const onLeave = () => { pointer = null; down = null; kick(); };
    const onDown = (e) => { down = { t: performance.now(), p: local(e) }; kick(); };
    const onUp = (e) => {
      if (down && performance.now() - down.t < 260 && P.interaction.tap) {
        const hit = worldAt(local(e));
        if (hit) { rips.push({ x: hit[0], z: hit[1], t0: now, s: 1 }); if (rips.length > 4) rips.shift(); }
      }
      down = null; kick();
    };
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerup", onUp);

    /* camera */
    let cam = null;
    function camera() {
      const A = P.advanced, pl = P.placement;
      const aspect = W / H, tanY = Math.tan(22.5 * Math.PI / 180), tanX = tanY * aspect;
      const yaw = clamp(pl.xOffset, -100, 100) / 100 * 0 + yawOff;
      const age = (performance.now() - born) / 1000;
      const enter = P.entrance.animate ? smooth(0, 1, (age - clamp(P.entrance.delay, 0, 10)) / Math.max(0.1, clamp(P.entrance.duration, 0, 10))) : 1;
      const pitch = (clamp(A.lookDown, -10, 30) - clamp(pl.tilt, -30, 30) + (1 - enter) * -9) * Math.PI / 180 + pitchOff;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const F = [sy * cp, -sp, -cy * cp], R = [cy, 0, sy];
      const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
      const roll = clamp(pl.angle, -45, 45) * Math.PI / 180;
      const off = [clamp(pl.xOffset, -100, 100) / 100, clamp(pl.yOffset, -100, 100) / 100];
      const diag = Math.hypot(tanX, tanY) * (1 + Math.abs(off[0]) + Math.abs(off[1]));
      const az = Math.min(Math.atan(diag) * 1.25 + 0.05, 1.5);
      const elMin = -Math.min(pitch + Math.atan(diag) * 1.25 + 0.05, 1.5);
      cam = { F, R, U, tan: [tanX, tanY], roll, off, yaw, az, elMin, enter, eye: [0, clamp(A.cameraHeight, 1, 40), 0] };
    }
    function worldAt(p) {
      if (!cam) return null;
      let x = p[0] * 2 - 1 - cam.off[0], y = 1 - p[1] * 2 - cam.off[1];
      const c = Math.cos(cam.roll), s = Math.sin(cam.roll);
      [x, y] = [c * x + s * y, -s * x + c * y];
      const d = [0, 1, 2].map((i) => cam.F[i] + cam.R[i] * x * cam.tan[0] + cam.U[i] * y * cam.tan[1]);
      if (d[1] >= -0.002) return null;
      const t = cam.eye[1] / -d[1];
      return [d[0] * t, d[2] * t, t];
    }

    function kick() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
    function frame(ts) {
      raf = 0;
      if (dead) return;
      const dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0.016;
      prev = ts;
      if (!P.paused) {
        const sp = clamp(P.speed, 0, 10) / 5;
        now += dt;
        simT += dt * sp;
        cloudT += dt * sp * 0.006 * (1 + squall * 5);
        const I = P.interaction;
        const holding = down && performance.now() - down.t > 260 && I.holdSquall;
        squall += ((holding ? 1 : 0) - squall) * (1 - Math.exp(-dt * (holding ? 0.9 : 0.6)));
        const lt = pointer ? [(pointer[0] - 0.5), (pointer[1] - 0.5)] : [0, 0];
        const k = 1 - Math.exp(-dt * 1.5), la = clamp(I.lookAround, 0, 10);
        yawOff += (lt[0] * la * 0.014 - yawOff) * k;
        pitchOff += (lt[1] * la * 0.006 - pitchOff) * k;
        const hit = pointer && I.gust ? worldAt(pointer) : null;
        if (hit) {
          const f = 1 - Math.exp(-dt * 2.5);
          if (gust.s < 0.01) { gust.x = hit[0]; gust.z = hit[1]; }
          gust.x += (hit[0] - gust.x) * f; gust.z += (hit[1] - gust.z) * f;
          gust.r = 2 + hit[2] * 0.05 * clamp(I.reach, 0, 10);
        }
        gust.s += ((hit ? 1 : 0) - gust.s) * (1 - Math.exp(-dt * (hit ? 2 : 0.8)));
      }
      draw(dt);
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function common(U, pal) {
      gl.uniform3fv(U.uSkyC, pal.sky); gl.uniform3fv(U.uHorC, pal.hor); gl.uniform3fv(U.uSunC, pal.sun);
      gl.uniform3fv(U.uSunL, pal.L);
      gl.uniform1f(U.uSunGlow, clamp(P.sun.glow, 0, 10) / 5);
      gl.uniform1f(U.uClouds, clamp(P.look.clouds, 0, 10));
      gl.uniform1f(U.uCloudT, cloudT);
      gl.uniform1f(U.uSquall, squall);
      gl.uniform3fv(U.uR, cam.R); gl.uniform3fv(U.uU, cam.U); gl.uniform3fv(U.uF, cam.F);
      gl.uniform2fv(U.uTan, cam.tan); gl.uniform2fv(U.uOff, cam.off);
      gl.uniform1f(U.uRoll, cam.roll);
      gl.uniform1f(U.uExpo, 0.6 * Math.pow(2, (clamp(P.advanced.exposure, 0, 10) - 5) / 2.5));
      gl.uniform1f(U.uHaze, clamp(P.look.haze, 0, 10) * 0.00011);
      gl.uniform1f(U.uFade, cam.enter);
    }

    function draw(dt) {
      if (dead) return;
      const key = [P.sea.wind, P.scale, P.advanced.windDirection, P.advanced.seed].join("|");
      if (key !== specKey) { spectrum(); specKey = key; }
      camera();
      simulate(C1, simT, dt || 0.016);
      simulate(C2, simT, dt || 0.016);

      const el = clamp(P.sun.elevation, -10, 90) * Math.PI / 180, az = clamp(P.sun.azimuth, -180, 180) * Math.PI / 180;
      const pal = {
        sky: lin(P.colors.sky), hor: lin(P.colors.horizon), sun: lin(P.colors.sun),
        L: [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)],
      };

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(skyP.p); common(skyP.U, pal);
      gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(seaP.p); const U = seaP.U; common(U, pal);
      gl.uniform3fv(U.uEye, cam.eye);
      gl.uniform2f(U.uAz, cam.az, 0);
      gl.uniform1f(U.uYaw, cam.yaw);
      gl.uniform1f(U.uElMin, cam.elMin);
      gl.uniform1f(U.uPix, 2 * cam.tan[1] / H);
      gl.uniform1f(U.uL1, C1.L); gl.uniform1f(U.uL2, C2.L);
      gl.uniform1f(U.uDetail, clamp(P.advanced.detail, 0, 10) / 5);
      gl.uniform3fv(U.uWater, lin(P.colors.water)); gl.uniform3fv(U.uGlowC, lin(P.colors.glow));
      gl.uniform1f(U.uGlitter, clamp(P.look.glitter, 0, 10) / 5);
      gl.uniform1f(U.uNow, now);
      gl.uniform1f(U.uFoamAmt, clamp(P.sea.foam, 0, 10) / 4);
      gl.uniform4f(U.uGust, gust.x, gust.z, P.interaction.gust ? gust.s : 0, gust.r || 4);
      const rv = new Float32Array(16);
      rips.forEach((r, i) => rv.set([r.x, r.z, r.t0, r.s], i * 4));
      gl.uniform4fv(U.uRip, rv);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, C1.disp); gl.uniform1i(U.uD1, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, C2.disp); gl.uniform1i(U.uD2, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, C1.surf[C1.cur]); gl.uniform1i(U.uN1, 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, C2.surf[C2.cur]); gl.uniform1i(U.uN2, 3);
      gl.bindVertexArray(seaVao);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      for (let i = 3; i >= 0; i--) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); }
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
        host.removeEventListener("pointerdown", onDown);
        host.removeEventListener("pointerup", onUp);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.SwellOcean = { mount, DEFAULTS };
})(window);
