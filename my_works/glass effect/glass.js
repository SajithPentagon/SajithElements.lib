/*!
 * Liquid Glass: a refractive glass body (X / Torus / Sphere / Logo) floating over a backdrop plate.
 * Plain-script port of the "Glass Icon" (LiquidGlassCluster) React component from Originkit, kept in
 * source/LiquidGlassCluster.tsx. Same shader, same props; React and the hooks are gone so it runs from disk.
 *
 *   const glass = LiquidGlass.mount(hostElement, { shape: "Torus", glass: { frost: 50 } });
 *   glass.set({ shape: "X" });   // change any prop live, groups merge one level down
 *   glass.destroy();
 *
 * Extra over the original: backdrop.image and logo may also be a canvas, and `paused` stops the loop.
 * Changed: the default backdrop is a painted mesh gradient, since the source's inlined PNG is corrupt.
 */
(function () {
"use strict";

const BEVEL = 0.025, CORE_REFRACT = 1.0, IOR = 1.5, THICKNESS = 2.0;
const IDLE_FLOAT = 0.05, TILT_RANGE = 0.5, TILT_RATE = 5, DRAG_GAIN = 0.01;
const SPIN_YAW = 0.5, SPIN_PITCH = 0.2, FOV = (45 * Math.PI) / 180, CAM_DIST = 5, DEG = Math.PI / 180;

const DUMMY_LOGO = "data:image/png;base64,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";
// The source also inlined a 128x72 mesh-gradient PNG as the default backdrop, but its data does not decode
// (zlib error), so the default plate is painted here instead: a soft mesh gradient, upscaled cleanly.
let meshCache = null;
function meshBackdrop() {
  if (meshCache) return meshCache;
  const c = document.createElement("canvas"); c.width = 256; c.height = 144;
  const x = c.getContext("2d");
  x.fillStyle = "#1c1340"; x.fillRect(0, 0, 256, 144);
  [["#ff6ec7", 40, 30, 110], ["#6e8bff", 210, 40, 120], ["#ffb36b", 150, 130, 110], ["#53e0d1", 30, 130, 90]].forEach(([col, cx, cy, r]) => {
    const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 256, 144);
  });
  return (meshCache = c);
}

/* ---------- colour and value helpers ---------- */
function parseColor(input, fallback) {
  if (!input) return fallback;
  const s = String(input).trim();
  if (s[0] === "#") {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    if (h.length >= 6) {
      const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return [r, g, b];
    }
    return fallback;
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const p = m[1].split(",").map((v) => parseFloat(v));
    if (p.length >= 3) return [p[0] / 255, p[1] / 255, p[2] / 255];
  }
  return fallback;
}
function numOf(v, fallback) {
  if (typeof v === "number") return Number.isFinite(v) ? v : fallback;
  if (typeof v === "string") { const n = parseFloat(v); if (Number.isFinite(n)) return n; }
  return fallback;
}

/* ---------- matrices (column-major 3x3) ---------- */
function rotYX(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
  return new Float32Array([cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx]);
}
function transpose3(m) { return new Float32Array([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]]); }
function mul3(a, b) {
  const o = new Float32Array(9);
  for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
  return o;
}
function rotYXZ(yaw, pitch, roll) {
  const base = rotYX(yaw, pitch);
  if (roll === 0) return base;
  const c = Math.cos(roll), s = Math.sin(roll);
  return mul3(base, new Float32Array([c, s, 0, -s, c, 0, 0, 0, 1]));
}

/* ---------- studio softbox environment ---------- */
let envCanvasCache = null;
function buildEnvCanvas() {
  if (envCanvasCache) return envCanvasCache;
  const canvas = document.createElement("canvas");
  canvas.width = 1024; canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#1a1a1a"; ctx.fillRect(0, 0, 1024, 512);
  const softbox = (x, y, w, h, intensity) => {
    const grd = ctx.createLinearGradient(x, y, x, y + h);
    grd.addColorStop(0, `rgba(255, 255, 255, ${intensity})`);
    grd.addColorStop(1, `rgba(50, 50, 50, ${intensity * 0.2})`);
    ctx.fillStyle = grd; ctx.shadowColor = "#ffffff"; ctx.shadowBlur = 80;
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, 60); else ctx.rect(x, y, w, h);
    ctx.fill();
  };
  softbox(50, 100, 300, 312, 1); softbox(674, 100, 300, 312, 1); softbox(350, -50, 324, 150, 0.9);
  ctx.shadowBlur = 0;
  return (envCanvasCache = canvas);
}

/* ---------- signed distance field bake (Logo shape) ---------- */
const SDF_MAX = 512, SDF_PAD = 24, SDF_SPREAD = 32;
function edt1d(f, d, v, z, n) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function edt2d(mask, w, h) {
  const INF = 1e20, grid = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = mask[i] ? 0 : INF;
  const n = Math.max(w, h), f = new Float32Array(n), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; edt1d(f, d, v, z, h); for (let y = 0; y < h; y++) grid[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; edt1d(f, d, v, z, w); for (let x = 0; x < w; x++) grid[y * w + x] = d[x]; }
  return grid;
}
function bakeSDF(alpha, w, h) {
  const inside = new Uint8Array(w * h), outside = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) { const on = alpha[i * 4 + 3] > 127 ? 1 : 0; inside[i] = on; outside[i] = on ? 0 : 1; }
  const dOut = edt2d(inside, w, h), dIn = edt2d(outside, w, h);
  const signed = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) signed[i] = inside[i] ? Math.sqrt(dIn[i]) : -Math.sqrt(dOut[i]);
  // small separable blur: cleans the pixel-staircase out of the gradient (facets on the rim)
  const blurred = new Float32Array(w * h), tmp = new Float32Array(w * h), K = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += K[k + 2] * signed[y * w + Math.min(w - 1, Math.max(0, x + k))]; tmp[y * w + x] = s; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += K[k + 2] * tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x]; blurred[y * w + x] = s; }
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const b = Math.round(Math.max(0, Math.min(1, 0.5 + blurred[i] / (2 * SDF_SPREAD))) * 255);
    out[i * 4] = b; out[i * 4 + 1] = b; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
  }
  return out;
}
function fallbackAlpha(w, h) {
  const px = new Uint8ClampedArray(w * h * 4), hx = w / 2 - SDF_PAD, hy = h / 2 - SDF_PAD, r = Math.min(hx, hy) * 0.45;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x - w / 2) - (hx - r), dy = Math.abs(y - h / 2) - (hy - r);
    const d = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
    px[(y * w + x) * 4 + 3] = d < 0 ? 255 : 0;
  }
  return px;
}

/* ---------- shaders (GLSL ES 1.00) ---------- */
const FULLSCREEN_VS = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const PLATE_FS = `
precision highp float;
uniform sampler2D uPlate;
uniform vec2 uPlateFit;
uniform vec2 uRes;
void main() {
    vec2 uv = (gl_FragCoord.xy / uRes - 0.5) * uPlateFit + 0.5;
    gl_FragColor = texture2D(uPlate, clamp(uv, 0.0, 1.0));
}`;

const GLASS_FS = `
precision highp float;
uniform vec2 uRes;
uniform float uAspect;
uniform float uTanHalf;
uniform sampler2D uPlate;
uniform vec2 uPlateFit;
uniform float uHasPlate;
uniform sampler2D uEnv;
uniform sampler2D uSDF;
uniform mat3 uRot;
uniform mat3 uRotT;
uniform vec3 uCenter;
uniform float uScale;
uniform float uBoundR;
uniform float uShape;
uniform float uHalfDepth;
uniform float uBevel;
uniform float uTorusTube;
uniform vec2 uLogoHalf;
uniform float uSdfUnits;
uniform float uDisp;
uniform float uFrost;
uniform vec3 uTint;

const float PI = 3.14159265359;
const float CORE_REFRACT = ${CORE_REFRACT.toFixed(4)};
const float IOR = ${IOR.toFixed(4)};
const float THICKNESS = ${THICKNESS.toFixed(4)};

float sdCross(vec2 p, vec2 b) {
    p = abs(p);
    p = (p.y > p.x) ? p.yx : p.xy;
    vec2 q = p - b;
    float k = max(q.y, q.x);
    vec2 w = (k > 0.0) ? q : vec2(b.y - p.x, -k);
    return sign(k) * length(max(w, 0.0));
}
vec2 r45(vec2 p) {
    const float c = 0.7071067811865476;
    return vec2((p.x + p.y) * c, (p.y - p.x) * c);
}
float sdLogo(vec2 p) {
    vec2 uv = p / (2.0 * uLogoHalf) + 0.5;
    uv.y = 1.0 - uv.y;
    vec2 e = abs(p) - uLogoHalf;
    float dBox = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0);
    float dTex = (0.5 - texture2D(uSDF, clamp(uv, 0.0, 1.0)).r) * 2.0 * uSdfUnits;
    return max(dTex, dBox);
}
float extrudeRound(float d2, float pz, float hd, float r) {
    vec2 q = vec2(d2 + r, abs(pz) - hd + r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}
float map(vec3 p) {
    if (uShape < 0.5) {
        return extrudeRound(sdCross(r45(p.xy), vec2(1.3, 0.35)), p.z, uHalfDepth, uBevel);
    } else if (uShape < 1.5) {
        vec2 q = vec2(length(p.xy) - 0.8, p.z);
        return length(q) - uTorusTube;
    } else if (uShape < 2.5) {
        return length(p) - 1.2;
    }
    return extrudeRound(sdLogo(p.xy), p.z, uHalfDepth, uBevel);
}
vec3 mapNormal(vec3 p) {
    const float e = 0.0015;
    vec2 k = vec2(1.0, -1.0);
    return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
}
vec4 plate(vec2 screenUv) {
    if (uHasPlate < 0.5) return vec4(0.0);
    vec2 uv = (screenUv - 0.5) * uPlateFit + 0.5;
    return texture2D(uPlate, clamp(uv, 0.0, 1.0));
}
float rand(vec2 co) { return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
    vec2 screenUv = gl_FragCoord.xy / uRes;
    vec2 ndc = screenUv * 2.0 - 1.0;
    vec3 D = normalize(vec3(ndc.x * uTanHalf * uAspect, ndc.y * uTanHalf, -1.0));
    vec3 rd = normalize(uRotT * D);
    vec3 ro = (uRotT * -uCenter) / uScale;

    float bb = dot(ro, rd);
    float cc = dot(ro, ro) - uBoundR * uBoundR;
    float hh = bb * bb - cc;
    if (hh < 0.0) discard;
    hh = sqrt(hh);
    float t = max(-bb - hh, 0.0);
    float tMax = -bb + hh;

    bool hit = false;
    for (int i = 0; i < 80; i++) {
        if (t > tMax) break;
        float d = map(ro + rd * t);
        if (d < 0.0009) { hit = true; break; }
        t += d * 0.9;
    }
    if (!hit) discard;

    vec3 pObj = ro + rd * t;
    vec3 nObj = mapNormal(pObj);
    vec3 vP = uCenter + uScale * (uRot * pObj);
    vec3 normal = normalize(uRot * nObj);
    vec3 viewDir = normalize(-vP);

    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 4.0);
    float coreFactor = pow(max(dot(normal, viewDir), 0.0), 2.0);
    vec2 lensOffset = (screenUv - 0.5) * (CORE_REFRACT * 0.15) * coreFactor;
    vec3 refractView = refract(-viewDir, normal, 1.0 / IOR);
    vec2 offset = refractView.xy * (THICKNESS * 0.1) - lensOffset;

    vec3 reflectDir = reflect(-viewDir, normal);
    vec2 equirectUv = vec2(atan(reflectDir.z, reflectDir.x) / (2.0 * PI) + 0.5, asin(clamp(reflectDir.y, -1.0, 1.0)) / PI + 0.5);
    vec3 reflection = texture2D(uEnv, equirectUv).rgb * 2.5;

    vec3 transmission = vec3(0.0);
    float bgAlpha = 0.0;
    vec2 uvR = screenUv + offset * (1.0 + uDisp);
    vec2 uvG = screenUv + offset;
    vec2 uvB = screenUv + offset * (1.0 - uDisp);

    if (uFrost > 0.001) {
        float rnd = rand(screenUv) * 6.2831853;
        const int SAMPLES = 24;
        const float GOLDEN_ANGLE = 2.39996323;
        float radius = 0.0;
        float radiusStep = 1.0 / float(SAMPLES);
        float blurMultiplier = uFrost * 0.025;
        for (int i = 0; i < SAMPLES; i++) {
            float theta = float(i) * GOLDEN_ANGLE + rnd;
            radius += radiusStep;
            vec2 bo = vec2(cos(theta), sin(theta)) * radius * blurMultiplier;
            transmission.r += plate(uvR + bo).r;
            vec4 g = plate(uvG + bo);
            transmission.g += g.g;
            bgAlpha += g.a;
            transmission.b += plate(uvB + bo).b;
        }
        transmission /= float(SAMPLES);
        bgAlpha /= float(SAMPLES);
    } else {
        transmission.r = plate(uvR).r;
        vec4 g = plate(uvG);
        transmission.g = g.g;
        bgAlpha = g.a;
        transmission.b = plate(uvB).b;
    }

    transmission *= uTint;
    vec3 clearGlassTint = mix(uTint, reflection, 0.5);
    transmission = mix(clearGlassTint, transmission, bgAlpha);
    vec3 finalColor = mix(transmission, reflection, fresnel * 0.8);
    float baseAlpha = max(0.25, fresnel * 0.85);
    float outAlpha = mix(baseAlpha, 1.0, bgAlpha);
    gl_FragColor = vec4(finalColor, outAlpha);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn("LiquidGlass shader:", gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; }
  return s;
}
function link(gl, vs, fs) {
  const v = compile(gl, gl.VERTEX_SHADER, vs), f = compile(gl, gl.FRAGMENT_SHADER, fs);
  if (!v || !f) return null;
  const p = gl.createProgram();
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  gl.deleteShader(v); gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn("LiquidGlass link:", gl.getProgramInfoLog(p)); return null; }
  return p;
}

/* ---------- defaults ---------- */
const DEFAULT_FONT = { fontFamily: "Inter, system-ui, -apple-system, sans-serif", fontSize: 96, fontWeight: 700, fontStyle: "normal", letterSpacing: 0, lineHeight: 1.1 };
const DEFAULT_BACKDROP = { type: "Image", image: null, video: "", text: "LIQUID\nGLASS", font: DEFAULT_FONT, textColor: "#FFFFFF" };
const DEFAULT_GLASS = { tint: "#FFFFFF", chromatic: 25, frost: 50 };
const DEFAULT_ORIENT = { angleX: 0, angleY: 0, angleZ: 0, offsetX: 0, offsetY: 0 };
const DEFAULTS = { background: "#000000", shape: "Torus", logo: DUMMY_LOGO, depth: 32, size: 60, speed: 100, direction: "Clockwise", paused: false };

function merge(cur, next) {
  const out = { ...cur, ...next };
  out.backdrop = { ...cur.backdrop, ...(next.backdrop || {}) };
  out.backdrop.font = { ...cur.backdrop.font, ...((next.backdrop && next.backdrop.font) || {}) };
  out.glass = { ...cur.glass, ...(next.glass || {}) };
  out.orient = { ...cur.orient, ...(next.orient || {}) };
  return out;
}
const plateKey = (p) => {
  const b = p.backdrop, f = b.font;
  return [b.type, b.image, b.video, b.text, b.textColor, f.fontFamily, f.fontSize, f.fontWeight, f.fontStyle, f.letterSpacing, f.lineHeight, p.background].join("|");
};

/* ---------- mount ---------- */
function mount(host, props) {
  let p = merge({ ...DEFAULTS, backdrop: { ...DEFAULT_BACKDROP, font: { ...DEFAULT_FONT } }, glass: { ...DEFAULT_GLASS }, orient: { ...DEFAULT_ORIENT } }, props || {});
  let rebuildSDF = true, rebuildPlate = true;

  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.style.overflow = "hidden";
  host.style.touchAction = "none";
  host.style.background = p.background;
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  host.appendChild(canvas);

  const api = { canvas, get props() { return p; }, set, destroy };
  const opts = { antialias: false, alpha: true, premultipliedAlpha: true };
  const gl = canvas.getContext("webgl2", opts) || canvas.getContext("webgl", opts);
  if (!gl) return api;
  const plateProg = link(gl, FULLSCREEN_VS, PLATE_FS), glassProg = link(gl, FULLSCREEN_VS, GLASS_FS);
  if (!plateProg || !glassProg) return api;

  const uPlatePass = { plate: gl.getUniformLocation(plateProg, "uPlate"), fit: gl.getUniformLocation(plateProg, "uPlateFit"), res: gl.getUniformLocation(plateProg, "uRes") };
  const u = {};
  ["Res", "Aspect", "TanHalf", "Plate", "PlateFit", "HasPlate", "Env", "SDF", "Rot", "RotT", "Center", "Scale", "BoundR", "Shape", "HalfDepth", "Bevel", "TorusTube", "LogoHalf", "SdfUnits", "Disp", "Frost", "Tint"]
    .forEach((n) => (u[n] = gl.getUniformLocation(glassProg, "u" + n)));
  const aPlatePos = gl.getAttribLocation(plateProg, "aPos"), aGlassPos = gl.getAttribLocation(glassProg, "aPos");

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  function makeTex(wrap) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
    return t;
  }
  const plateTex = makeTex(gl.CLAMP_TO_EDGE), sdfTex = makeTex(gl.CLAMP_TO_EDGE), envTex = makeTex(gl.REPEAT);
  const envCanvas = buildEnvCanvas();
  if (envCanvas) {
    gl.bindTexture(gl.TEXTURE_2D, envTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, envCanvas);
  }

  let vw = 1, vh = 1, dprCur = 1, sdfH = 1, sdfReady = false, logoAspect = 1;

  /* logo SDF */
  function uploadSDF(alpha, w, h, aspect) {
    const bytes = bakeSDF(alpha, w, h);
    sdfH = h; logoAspect = aspect;
    gl.bindTexture(gl.TEXTURE_2D, sdfTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    sdfReady = true;
  }
  const bakeFallback = () => uploadSDF(fallbackAlpha(320, 320), 320, 320, 1);
  let sdfToken = 0;
  function bakeLogo() {
    const src = p.logo;
    if (!src) return bakeFallback();
    const token = ++sdfToken;
    const fromImage = (img, iwN, ihN) => {
      if (token !== sdfToken) return;
      const scale = Math.min((SDF_MAX - SDF_PAD * 2) / Math.max(iwN, 1), (SDF_MAX - SDF_PAD * 2) / Math.max(ihN, 1), 1);
      const iw = Math.max(1, Math.round(iwN * scale)), ih = Math.max(1, Math.round(ihN * scale));
      const w = iw + SDF_PAD * 2, h = ih + SDF_PAD * 2;
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const c2d = c.getContext("2d");
      c2d.drawImage(img, SDF_PAD, SDF_PAD, iw, ih);
      let data;
      try { data = c2d.getImageData(0, 0, w, h); } catch (e) { return bakeFallback(); }   // tainted (cross-origin) image
      uploadSDF(data.data, w, h, w / h);
    };
    if (src instanceof HTMLCanvasElement) return fromImage(src, src.width, src.height);
    const img = new Image();
    if (!/^(data|blob):/.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => fromImage(img, img.width, img.height);
    img.onerror = () => { if (token === sdfToken) bakeFallback(); };
    img.src = src;
  }

  /* backdrop plate */
  let plateReady = false, plateAspect = 1, video = null, plateToken = 0, fontsWaited = false;
  function clearVideo() { if (!video) return; video.pause(); video.removeAttribute("src"); video.load(); video = null; }
  function uploadPlate(source, aspect) {
    plateAspect = aspect;
    gl.bindTexture(gl.TEXTURE_2D, plateTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    plateReady = true;
  }
  function bakePlateText() {
    const w = Math.max(2, vw), h = Math.max(2, vh);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    const b = p.backdrop, f = b.font;
    const fontPx = numOf(f.fontSize, 96) * dprCur, lineH = numOf(f.lineHeight, 1.1) * fontPx, tracking = numOf(f.letterSpacing, 0) * dprCur;
    x.fillStyle = p.background; x.fillRect(0, 0, w, h);   // ground the plate, or the glass reads as flat milk
    x.font = `${f.fontStyle || "normal"} ${f.fontWeight || 700} ${fontPx}px ${f.fontFamily || "Inter, system-ui, sans-serif"}`;
    x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = b.textColor || "#FFFFFF";
    if ("letterSpacing" in x) x.letterSpacing = `${tracking}px`;
    const lines = String(b.text || "").split("\n"), top = h / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => x.fillText(line, w / 2, top + i * lineH));
    uploadPlate(c, w / h);
    if (!fontsWaited && document.fonts) { fontsWaited = true; document.fonts.ready.then(() => { if (p.backdrop.type === "Text") rebuildPlate = true; }); }
  }
  function loadPlate() {
    clearVideo(); plateReady = false;
    const token = ++plateToken, b = p.backdrop;
    if (b.type === "Text") return bakePlateText();
    if (b.type === "Image") {
      const src = b.image || meshBackdrop();
      if (src instanceof HTMLCanvasElement) return uploadPlate(src, src.width / Math.max(src.height, 1));
      const img = new Image();
      if (!/^(data|blob):/.test(src)) img.crossOrigin = "anonymous";
      img.onload = () => { if (token === plateToken) uploadPlate(img, img.width / Math.max(img.height, 1)); };
      img.src = src;
      return;
    }
    if (b.type === "Video" && b.video) {
      const v = document.createElement("video");
      v.crossOrigin = "anonymous"; v.playsInline = true; v.loop = true; v.muted = true; v.src = b.video;
      v.play().catch(() => {});
      video = v;
    }
  }
  function pumpVideo() { if (video && video.readyState >= 2 && video.videoWidth) uploadPlate(video, video.videoWidth / Math.max(video.videoHeight, 1)); }

  /* sizing */
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dprCur = dpr;
    const w = Math.max(1, Math.round((canvas.clientWidth || host.clientWidth || 1) * dpr));
    const h = Math.max(1, Math.round((canvas.clientHeight || host.clientHeight || 1) * dpr));
    if (w === vw && h === vh) return;
    vw = w; vh = h; canvas.width = w; canvas.height = h;
    if (p.backdrop.type === "Text") rebuildPlate = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas); resize();

  /* interaction: hover tilt and drag orbit */
  let baseYaw = 0, basePitch = 0, tiltX = 0, tiltY = 0, tiltTargetX = 0, tiltTargetY = 0, dragging = false, lastX = 0, lastY = 0;
  function onPointerMove(e) {
    if (dragging) {
      baseYaw += (e.clientX - lastX) * DRAG_GAIN;
      basePitch = Math.max(-1.4, Math.min(1.4, basePitch + (e.clientY - lastY) * DRAG_GAIN));
      lastX = e.clientX; lastY = e.clientY;
      return;
    }
    const r = canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    tiltTargetX = (((e.clientX - r.left) / Math.max(r.width, 1)) * 2 - 1) * TILT_RANGE;
    tiltTargetY = (-((e.clientY - r.top) / Math.max(r.height, 1)) * 2 + 1) * TILT_RANGE;
  }
  function onPointerDown(e) { dragging = true; lastX = e.clientX; lastY = e.clientY; }
  function onPointerUp() { dragging = false; }
  function onLeave() { if (!dragging) { tiltTargetX = 0; tiltTargetY = 0; } }
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);

  /* render loop */
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let raf = 0, prev = performance.now(), elapsed = 0, dead = false;
  function frame(now) {
    raf = 0;
    if (dead) return;
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    if (!p.paused) raf = requestAnimationFrame(frame);
    elapsed += dt;
    if (rebuildSDF) { rebuildSDF = false; bakeLogo(); }
    if (rebuildPlate) { rebuildPlate = false; loadPlate(); }
    if (video) pumpVideo();
    if (p.shape === "Logo" && !sdfReady) return;

    const k = 1 - Math.exp(-TILT_RATE * dt);
    tiltX += (tiltTargetX - tiltX) * k;
    tiltY += (tiltTargetY - tiltY) * k;
    const spin = (p.speed / 50) * (p.direction === "Counterclockwise" ? -1 : 1);
    baseYaw += spin * SPIN_YAW * dt;
    basePitch += spin * SPIN_PITCH * dt;

    const o = p.orient;
    const yaw = baseYaw + tiltX + o.angleY * DEG;
    const pitch = Math.max(-1.45, Math.min(1.45, basePitch - tiltY)) + o.angleX * DEG;
    const rot = rotYXZ(yaw, pitch, o.angleZ * DEG), rotT = transpose3(rot);

    const halfFrame = CAM_DIST * Math.tan(FOV / 2);
    const targetHalf = Math.max(0.02, p.size / 100) * halfFrame;
    const nativeDepth = Math.max(0, p.depth / 100), torusTube = Math.max(0.02, nativeDepth * 0.5);
    let refHalf, boundR, shapeId, halfDepth = nativeDepth * 0.5, bevel = BEVEL, logoHalfX = 1, logoHalfY = 1;
    if (p.shape === "X") { shapeId = 0; refHalf = 1.3; boundR = Math.hypot(1.3, 0.35) + halfDepth + bevel; }
    else if (p.shape === "Torus") { shapeId = 1; refHalf = 0.8 + torusTube; boundR = 0.8 + torusTube; }
    else if (p.shape === "Sphere") { shapeId = 2; refHalf = 1.2; boundR = 1.2; }
    else {
      shapeId = 3; logoHalfX = logoAspect; refHalf = 1;
      halfDepth *= refHalf / 1.3; bevel *= refHalf / 1.3;
      boundR = Math.hypot(logoHalfX, logoHalfY, halfDepth) + bevel;
    }
    const scale = targetHalf / refHalf, floatY = Math.sin(elapsed * 2) * IDLE_FLOAT;

    const screenAspect = vw / vh;
    const fitX = screenAspect > plateAspect ? 1 : screenAspect / plateAspect;
    const fitY = screenAspect > plateAspect ? plateAspect / screenAspect : 1;
    const hasPlate = plateReady && p.backdrop.type !== "None" ? 1 : 0;

    gl.viewport(0, 0, vw, vh);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);

    if (hasPlate) {
      gl.useProgram(plateProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.uniform1i(uPlatePass.plate, 0);
      gl.uniform2f(uPlatePass.fit, fitX, fitY);
      gl.uniform2f(uPlatePass.res, vw, vh);
      gl.enableVertexAttribArray(aPlatePos);
      gl.vertexAttribPointer(aPlatePos, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.useProgram(glassProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, plateTex); gl.uniform1i(u.Plate, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, envTex); gl.uniform1i(u.Env, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sdfTex); gl.uniform1i(u.SDF, 2);
    gl.uniform2f(u.Res, vw, vh);
    gl.uniform1f(u.Aspect, screenAspect);
    gl.uniform1f(u.TanHalf, Math.tan(FOV / 2));
    gl.uniform2f(u.PlateFit, fitX, fitY);
    gl.uniform1f(u.HasPlate, hasPlate);
    gl.uniformMatrix3fv(u.Rot, false, rot);
    gl.uniformMatrix3fv(u.RotT, false, rotT);
    gl.uniform3f(u.Center, (o.offsetX / 100) * halfFrame * screenAspect, floatY + (o.offsetY / 100) * halfFrame, -CAM_DIST);
    gl.uniform1f(u.Scale, scale);
    gl.uniform1f(u.BoundR, boundR);
    gl.uniform1f(u.Shape, shapeId);
    gl.uniform1f(u.HalfDepth, halfDepth);
    gl.uniform1f(u.Bevel, bevel);
    gl.uniform1f(u.TorusTube, torusTube);
    gl.uniform2f(u.LogoHalf, logoHalfX, logoHalfY);
    gl.uniform1f(u.SdfUnits, (SDF_SPREAD * (2 * logoHalfY)) / Math.max(sdfH, 1));
    const g = p.glass;
    gl.uniform1f(u.Disp, g.chromatic / 1000);
    gl.uniform1f(u.Frost, g.frost / 100);
    const tint = parseColor(g.tint, [1, 1, 1]);
    gl.uniform3f(u.Tint, tint[0], tint[1], tint[2]);
    gl.enableVertexAttribArray(aGlassPos);
    gl.vertexAttribPointer(aGlassPos, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  raf = requestAnimationFrame(frame);

  function set(next) {
    const before = p;
    p = merge(p, next || {});
    if (p.logo !== before.logo) rebuildSDF = true;
    if (plateKey(p) !== plateKey(before)) rebuildPlate = true;
    host.style.background = p.background;
    if (!p.paused && !raf && !dead) { prev = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function destroy() {
    dead = true;
    cancelAnimationFrame(raf);
    sdfToken++; plateToken++; clearVideo(); ro.disconnect();
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();   // plain pages remount onto a new canvas, so freeing the context is safe here
    canvas.remove();
  }
  return api;
}

window.LiquidGlass = { mount, DUMMY_LOGO, meshBackdrop };
})();
