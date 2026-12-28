// Bakes the ring of cumulus clouds round the horizon: marches rays through a layer of clouds on the graphics card and saves what
// a person on the ground sees of it, all the way round, 0 to 50 degrees up.   node scripts/bake-clouds.mjs
//   red: how much cloud, green / blue: how brightly it is lit by a sun high on the right / on the left. src/clouds.js mixes them.
import { existsSync, writeFileSync } from "node:fs";
import puppeteer from "puppeteer-core";

const W = 4096, H = 768, OUT = "assets/textures/clouds.webp";
const chrome = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome"].find((p) => p && existsSync(p));
const FS = `#version 300 es
precision highp float;
out vec4 o; uniform vec2 uRes;
const float BASE = 1.35, TOP = 2.75, PI = 3.14159265;
float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.11369, 0.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
const mat3 M = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);        // turned between octaves, so the grid of the noise does not show
float fbm(vec3 p, int n) { float a = 0.5, s = 0.0, w = 0.0; for (int i = 0; i < n; i++) { s += a * vn(p); w += a; a *= 0.5; p = M * p * 2.03 + 11.7; } return s / w; }
vec3 h3(vec3 p) { return vec3(hash(p), hash(p + 17.3), hash(p + 41.9)); }
float cell(vec3 p) { vec3 i = floor(p), f = fract(p); float d = 1.0; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 g = vec3(x, y, z), r = g + h3(i + g) - f; d = min(d, dot(r, r)); } return 1.0 - sqrt(d); }
// billows: rounded heads, as cauliflower
float bil(vec3 p, int n) { float a = 0.6, s = 0.0, w = 0.0; for (int i = 0; i < n; i++) { s += a * cell(p); w += a; a *= 0.5; p = M * p * 2.07 + 7.3; } return s / w; }
float dens(vec3 p, int n) {
  float h = (p.y - BASE) / (TOP - BASE); if (h <= 0.0 || h >= 1.0) return 0.0;
  float c = fbm(vec3(p.x * 0.40 + 31.0, 4.0, p.z * 0.40 + 12.0), 3), body = (c - 0.55) * 5.0;        // where the clouds are and how high they grow
  float d = body - h * 0.95 - 0.10; if (d < -0.75) return 0.0;
  d += (bil(p * 1.45, n) - 0.50) * 1.7 * smoothstep(-0.05, 0.22, h);
  return clamp(d * 3.5, 0.0, 1.0) * smoothstep(0.0, 0.06, h);
}
float lit(vec3 p, vec3 l) { float s = 0.0, t = 0.05; for (int i = 0; i < 5; i++) { s += dens(p + l * t, 2) * (0.05 + t * 0.4); t *= 1.75; } return exp(-s * 3.4) * 0.6 + exp(-s * 0.7) * 0.4; }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; float az = uv.x * 2.0 * PI, el = uv.y * PI * 50.0 / 180.0 + 0.004;
  vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), side = vec3(-sin(az), 0.0, cos(az));
  vec3 lr = normalize(side * 0.75 + vec3(0, 0.8, 0) - d * 0.25), ll = normalize(-side * 0.75 + vec3(0, 0.8, 0) - d * 0.25);
  float t0 = BASE / d.y, t1 = min(TOP / d.y, t0 + 14.0), n = 90.0, st = (t1 - t0) / n, t = t0 + st * hash(vec3(gl_FragCoord.xy, 1.0)), T = 1.0; vec2 L = vec2(0.0);
  float wd = 0.0, ws = 0.0;
  if (t0 < 34.0) for (int i = 0; i < 90; i++, t += st) {
    vec3 p = d * t; float x = dens(p, 4) * smoothstep(2.6, 4.2, t); if (x < 0.01) continue;
    float a = 1.0 - exp(-x * st * 9.0), h = (p.y - BASE) / (TOP - BASE), amb = 0.42 + 0.58 * smoothstep(0.0, 0.5, h);
    L += T * a * (vec2(lit(p, lr), lit(p, ll)) * 0.62 + 0.38 * amb); wd += T * a * t; ws += T * a; T *= 1.0 - a; if (T < 0.01) break;
  }
  float A = 1.0 - T; L = ws > 0.0 ? L / ws : vec2(0.85);
  A *= exp(-pow(max(0.0, (ws > 0.0 ? wd / ws : t0) - 3.0) / 15.0, 1.4)) * (1.0 - smoothstep(0.86, 1.0, uv.y));       // lost in the haze far out; none overhead
  o = vec4(A, L, 1.0);
}`;
const browser = await puppeteer.launch({ executablePath: chrome, headless: true, protocolTimeout: 300000, args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
const url = await page.evaluate(async (FS, W, H) => {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const gl = c.getContext("webgl2", { preserveDrawingBuffer: true, alpha: false }), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0), 0.0, 1.0); }")); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); gl.useProgram(p);
  gl.uniform2f(gl.getUniformLocation(p, "uRes"), W, H); gl.enable(gl.SCISSOR_TEST);
  const S = 128; for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) { gl.scissor(x, y, S, S); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); if (!(x % 512)) await new Promise((r) => setTimeout(r)); }      // in tiles, so the card never stalls
  return c.toDataURL("image/webp", 0.9);
}, FS, W, H);
await browser.close();
const buf = Buffer.from(url.split(",")[1], "base64");
writeFileSync(process.argv[2] || OUT, buf);
console.log(process.argv[2] || OUT, (buf.length / 1024).toFixed(0), "KB");
