/* Cobalt Sprite: a raytraced glass capsule with a little creature inside.
 *
 * Plain JS + raw WebGL2, no libraries. One fullscreen triangle, one fragment shader,
 * everything analytic (no meshes, no render targets):
 *   - capsule = a thin spherical glass shell (outer r = 1, inner r = 1 - wall), cut by a
 *     tilted seam plane. Top half clear, bottom half frosted like a lampshade.
 *   - two refractions at IOR 1.5 through the shell; rays that cannot reach the inner
 *     surface stay in the wall and come back as a bright total-internal-reflection band.
 *   - studio lighting = five softboxes in a mirror-ball map, fixed in world space.
 *   - the sprite = a sphere with raised pill eyes laid on its surface; blinking flattens
 *     them into dashes. Its gaze eases toward the pointer under a turn limit.
 *   - seam lip, rim and refracted lines are drawn at a constant pixel width.
 *
 *   const s = CobaltSprite.mount(element, { spriteColor: "#1400F6", frost: 5 });
 *   s.set({ follow: "page" });  s.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "Cobalt Sprite".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#000000",
    spriteColor: "#1400F6",
    face: "eyes",          // "eyes" | "none"
    scale: 90,             // 100 = capsule diameter is 71% of the frame's shorter side
    frost: 5,              // 0 = clear glass all round
    follow: "frame",       // "page" | "frame" | "none"
    reach: 10,             // how far the face turns toward the pointer
    lean: 10,              // how far the capsule tips toward the pointer
    blink: 10,             // how often the eyes close; 0 holds them open
    float: 15,             // slow bob and sway
    paused: false,
    advanced: {
      restYaw: 0, restPitch: 0, roll: 0,   // gaze when there is no pointer (degrees)
      turnLimit: 35,                       // hard limit on the gaze turn (degrees)
      seamAngle: 20, seamTilt: 0,          // seam plane tipped toward the viewer, rolled (degrees)
      seamOffset: -8,                      // seam height, % of radius
      wall: 4, lip: 3,                     // shell thickness and lip ring, % of radius
      spriteSize: 56, spriteY: 12,         // sprite radius and height, % of radius
      eyeGap: 21, eyeHeight: 7.5, eyeWidth: 3.8, eyeY: 6,   // eye geometry on the sprite (degrees)
      gloss: 70, glow: 40, grain: 12,
      response: 6,                         // how fast gaze and lean catch up (per second)
    },
  };

  const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  const FRAG = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uCenter;
uniform float uScale, uTime;
uniform vec3 uBg, uSpr;
uniform mat3 uRot, uGaze;
uniform vec3 uSeamN;
uniform float uSeamOff, uWall, uLip, uSprR, uSprY;
uniform vec4 uEye;            // gap, half length, radius, height (radians on the sprite)
uniform float uBlink, uFace, uFrost, uGloss, uGlow, uGrain;

const float IOR = 1.5;
const vec3 LIGHT = vec3(-0.4364, 0.7758, 0.4558);

vec2 sph(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c; float b = dot(oc, rd); float h = b * b - dot(oc, oc) + r * r;
  if (h < 0.) return vec2(-1.);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
float sdBox(vec2 p, vec2 b) { vec2 a = abs(p) - b; return length(max(a, 0.)) + min(max(a.x, a.y), 0.); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// A softbox placed so it shows up where the front of the capsule has normal n, long side along T.
float softbox(vec3 d, vec3 n, vec3 T, vec2 sz) {
  vec3 c = reflect(vec3(0., 0., -1.), normalize(n));
  float k = dot(d, c); if (k <= 0.) return 0.;
  vec3 t1 = normalize(T - c * dot(T, c));
  vec3 t2 = cross(c, t1);
  vec2 q = vec2(dot(d, t1), dot(d, t2)) / k;
  return smoothstep(.04, -.01, sdBox(q, sz));
}
vec3 env(vec3 d) {
  vec3 c = vec3(.012) + vec3(.05, .055, .07) * smoothstep(-.2, 1., d.y);
  // a row of short strip lights that lands as dashes round the upper-right shoulder
  for (int i = 0; i < 5; i++) {
    float a = 1.52 - float(i) * .3;                         // angle round the rim
    float rad = .74 + .015 * float(i);
    vec2 xy = rad * vec2(cos(a), sin(a));
    vec3 n = vec3(xy, sqrt(max(1. - dot(xy, xy), .01)));
    c += (5. - .5 * float(i)) * softbox(d, n, vec3(-sin(a), cos(a), 0.), vec2(.11 - .01 * float(i), .055));
  }
  c += .6 * softbox(d, vec3(-.72, .22, .66), vec3(0., 1., 0.), vec2(.3, .04));
  c += .35 * softbox(d, vec3(0., -.74, .67), vec3(1., 0., 0.), vec2(.3, .04));
  return c;
}
vec3 milk(vec3 n) { return vec3(.72, .75, .82) * (.35 + .65 * (dot(uRot * n, LIGHT) * .5 + .5)); }

vec3 spriteShade(vec3 P, vec3 rd, vec3 cs, float px) {
  vec3 n = normalize(P - cs);
  vec3 nw = uRot * n, vw = uRot * rd;
  float dif = dot(nw, LIGHT) * .5 + .5;
  vec3 pale = mix(uSpr, vec3(.82, .86, 1.), .6);           // pale crown
  vec3 shade = uSpr * vec3(.22, .26, .55) + vec3(0., 0., .02); // cooler shadow
  vec3 c = mix(shade, uSpr, smoothstep(.05, .55, dif));
  c = mix(c, pale, smoothstep(.62, 1., dif) * .75);
  if (uFace > .5) {
    vec3 g = transpose(uGaze) * n;                          // x right, y up, z forward
    if (g.z > 0.) {
      vec2 e = vec2(atan(g.x, g.z), asin(clamp(g.y, -1., 1.)) - uEye.w);
      e.x = abs(e.x) - uEye.x;
      float b = uBlink;                                     // closed eyes flatten into dashes
      vec2 he = vec2(mix(0., uEye.z * 1.2, b), mix(uEye.y, 0., b));
      float r = mix(uEye.z, uEye.z * .45, b);
      float d = sdBox(e, he) - r;
      float aa = px / (uSprR * max(g.z, .15));
      float m = smoothstep(aa, -aa, d);
      float k = clamp(-d / r, 0., 1.);                      // 0 at the edge, 1 on the ridge
      vec3 eyeC = mix(vec3(.74, .78, 1.), vec3(1.), sqrt(k));
      c *= 1. - .28 * smoothstep(r * .9, 0., d) * step(0., d); // contact shadow round the raised eye
      c = mix(c, eyeC, m);
    }
  }
  float fr = pow(1. - max(dot(nw, -vw), 0.), 3.);
  c += pale * fr * .35;
  c += env(reflect(vw, nw)) * (.05 + .5 * fr) * uGloss;
  return c;
}

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uScale;
  float px = 1. / uScale;
  const float D = 7.;
  mat3 iR = transpose(uRot);
  vec3 ro = iR * vec3(0., 0., D);
  vec3 rd = iR * normalize(vec3(p, -D));
  float rIn = 1. - uWall;
  float dc = length(cross(ro, rd));                         // ray's distance from the centre

  // seam plane along the primary ray (the shell is thin, so its bend is ignored here)
  float dn = dot(rd, uSeamN);
  float tP = (uSeamOff - dot(ro, uSeamN)) / (abs(dn) < 1e-4 ? 1e-4 : dn);
  float rr = length(ro + rd * tP);
  float fw = fwidth(rr) + 1e-5;
  float lip = (1. - smoothstep(0., 1.4, abs(rr - 1.) / fw))
            + .8 * (1. - smoothstep(0., 1.4, abs(rr - rIn) / fw))
            + .55 * (1. - smoothstep(0., 1.4, abs(rr - (rIn - uLip)) / fw));
  float lipFill = step(rIn - uLip, rr) * step(rr, 1.);
  float darkLine = 1. - smoothstep(0., 1.2, abs(rr - (rIn - uLip * 2.2)) / fw);

  vec3 col = uBg;
  vec2 h = sph(ro, rd, vec3(0.), 1.);
  if (h.x > 0.) {
    vec3 P1 = ro + rd * h.x, N1 = P1;
    float cosi = max(-dot(rd, N1), 0.);
    float F = .04 + .96 * pow(1. - cosi, 5.);
    vec3 refl = env(uRot * reflect(rd, N1));
    bool lowF = dot(P1, uSeamN) < uSeamOff;
    float fa = uFrost;
    vec3 r2 = refract(rd, N1, 1. / IOR);
    vec2 hi = sph(P1, r2, vec3(0.), rIn);
    vec3 trans;
    float tS = 1e9;
    if (hi.x > 0.) {
      vec3 P2 = P1 + r2 * hi.x;
      vec3 r3 = refract(r2, P2 / rIn, IOR);
      if (dot(r3, r3) < .5) r3 = reflect(r2, P2 / rIn);
      vec3 cs = vec3(0., uSprY, 0.);
      vec2 hb = sph(P2, r3, vec3(0.), rIn);
      vec3 Pb = P2 + r3 * max(hb.y, 0.);
      bool lowB = dot(Pb, uSeamN) < uSeamOff;
      vec3 back = uBg + env(uRot * reflect(r3, -Pb / rIn)) * .05;
      if (lowB && fa > 0.) {                                 // inside of the frosted bowl
        float gB = exp(-6. * max(length(Pb - cs) - uSprR, 0.));
        back = mix(back, milk(-Pb / rIn), fa * .55);
        back += uSpr * gB * uGlow * fa * .9;
      }
      vec3 inner = back;
      vec2 hs = sph(P2, r3, cs, uSprR);
      if (hs.x > 0. && hs.x < hb.y) { inner = spriteShade(P2 + r3 * hs.x, r3, cs, px); tS = h.x + hi.x + hs.x; }
      if (lowF && fa > 0.) {                                 // seen through the frosted half: blurred into a glow, milky to the rim
        float ds = length(cross(cs - P2, r3));
        float bw = .04 + .35 * fa;
        float cov = smoothstep(uSprR + bw, uSprR - bw * .6, ds) * step(0., dot(cs - P2, r3));
        vec3 blurred = mix(back, uSpr * .95 + .03, cov * .92);
        blurred += uSpr * uGlow * .5 * exp(-6. * max(ds - uSprR, 0.)) * fa;
        inner = mix(inner, blurred, smoothstep(0., .6, fa));
        inner = mix(inner, milk(N1), fa * (.1 + .75 * pow(1. - cosi, 1.6)));
      }
      trans = inner;
    } else {
      trans = env(uRot * reflect(rd, -N1)) * .6 + vec3(.25);  // stuck in the wall: TIR band
    }
    col = trans * (1. - F * .6) + refl * (.1 + .9 * F);

    float vis = step(h.x - .05, tP) * step(tP, min(h.y + .05, tS));
    float lipK = vis * (lowF ? 1. - .6 * fa : 1.) * step(rr, 1. + 4. * fw);
    col += vec3(.95, .97, 1.) * min(lip, 1.2) * .85 * lipK;
    col = mix(col, col * .45 + .22, lipFill * .5 * lipK);
    col *= 1. - .45 * darkLine * lipK;

    float inEdge = (dc - rIn) / px;                          // dark refracted line at the inner wall
    col *= 1. - .35 * exp(-inEdge * inEdge / 1.5);
    col += vec3(.85, .9, 1.) * uGlow * .3 * exp(-(1. - dc) * 30.);
  }
  float edgePx = (dc - 1.) / px;
  col = mix(col, vec3(1.), exp(-edgePx * edgePx / 2.) * .9);   // the bright rim
  float o = max(dc - 1., 0.);
  col += vec3(.85, .9, 1.) * uGlow * (.35 * exp(-o * 22.) + .08 * exp(-o * 5.)) * step(1., dc);
  col += (hash(gl_FragCoord.xy + fract(uTime * 7.31) * 91.) - .5) * uGrain * (dc < 1. ? .04 : .015);
  fragColor = vec4(clamp(col, 0., 1.), 1.);
}`;

  /* ---------- helpers ---------- */
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Element);
  function merge(a, b) {
    const out = { ...a };
    for (const k in b) out[k] = isObj(b[k]) && isObj(a[k]) ? merge(a[k], b[k]) : b[k];
    return out;
  }
  function rgb(hex) {
    let h = String(hex || "#000").trim().replace("#", "");
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  const RAD = Math.PI / 180;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // column-major Ry(yaw) * Rx(pitch) * Rz(roll)
  function rot(yaw, pitch, roll) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch), cz = Math.cos(roll), sz = Math.sin(roll);
    const Ry = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
    const Rx = [1, 0, 0, 0, cx, sx, 0, -sx, cx];
    const Rz = [cz, sz, 0, -sz, cz, 0, 0, 0, 1];
    return mul(mul(Ry, Rx), Rz);
  }
  function mul(a, b) {
    const o = new Array(9);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    return o;
  }

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  /* ---------- mount ---------- */
  function mount(host, props) {
    let P = merge(DEFAULTS, props || {});
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none";
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.append(canvas);

    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: false });
    if (!gl) {
      host.insertAdjacentHTML("beforeend", '<p style="position:absolute;inset:0;display:grid;place-items:center;margin:0;color:#888;font:13px system-ui">WebGL2 is not available</p>');
      return { set() {}, destroy() { canvas.remove(); }, get props() { return P; } };
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindVertexArray(gl.createVertexArray());
    const U = {};
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const name = gl.getActiveUniform(prog, i).name;
      U[name] = gl.getUniformLocation(prog, name);
    }

    /* pointer */
    let pointer = null;               // [-1..1] relative to the frame, y up; null = rest
    const S = { gx: 0, gy: 0, lx: 0, ly: 0, nextBlink: 0, blinkAt: -9, double: false };
    function track(e) {
      const r = host.getBoundingClientRect();
      if (!r.width) return;
      pointer = [clamp((e.clientX - r.left - r.width / 2) / (r.width / 2), -1.4, 1.4), clamp(-(e.clientY - r.top - r.height / 2) / (r.height / 2), -1.4, 1.4)];
      kick();
    }
    const onWin = (e) => { if (P.follow === "page") track(e); };
    const onHost = (e) => { if (P.follow === "frame") track(e); };
    const onLeave = () => { if (P.follow === "frame") { pointer = null; kick(); } };
    const onDocLeave = (e) => { if (P.follow === "page" && !e.relatedTarget) { pointer = null; kick(); } };
    addEventListener("pointermove", onWin, { passive: true });
    document.addEventListener("pointerout", onDocLeave);
    host.addEventListener("pointermove", onHost, { passive: true });
    host.addEventListener("pointerleave", onLeave);

    /* size */
    let W = 1, H = 1;
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(host.clientWidth * dpr)); H = Math.max(1, Math.round(host.clientHeight * dpr));
      canvas.width = W; canvas.height = H;
      draw(last);
    });
    ro.observe(host);

    /* loop */
    let raf = 0, last = 0, prev = 0, dead = false;
    const t0 = performance.now();
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      const t = (now - t0) / 1000;
      const dt = prev ? Math.min(0.1, t - prev) : 0.016;
      prev = t;
      step(t, dt);
      draw(t);
      if (!P.paused) raf = requestAnimationFrame(frame);
      else prev = 0;
    }

    function step(t, dt) {
      const A = P.advanced, k = 1 - Math.exp(-(A.response || 6) * dt);
      const px = P.follow === "none" || !pointer ? 0 : pointer[0];
      const py = P.follow === "none" || !pointer ? 0 : pointer[1];
      const lim = A.turnLimit * RAD;
      const tgx = clamp(A.restYaw * RAD + px * P.reach * 2 * RAD, -lim, lim);
      const tgy = clamp(A.restPitch * RAD + py * P.reach * 2 * RAD, -lim, lim);
      S.gx += (tgx - S.gx) * k; S.gy += (tgy - S.gy) * k;
      S.lx += (px * P.lean * 1.2 * RAD - S.lx) * k; S.ly += (py * P.lean * 1.2 * RAD - S.ly) * k;
      // blinking: random intervals, now and then a double blink
      if (P.blink > 0) {
        if (!S.nextBlink) S.nextBlink = t + 1 + Math.random() * 2;
        if (t >= S.nextBlink) {
          S.blinkAt = t;
          S.double = Math.random() < 0.15;
          S.nextBlink = t + (40 / P.blink) * (0.55 + Math.random() * 0.9) + (S.double ? 0.35 : 0);
        }
      }
    }
    function blinkAmount(t) {
      const dur = 0.17;
      for (const off of S.double ? [0, 0.3] : [0]) {
        const ph = (t - S.blinkAt - off) / dur;
        if (ph > 0 && ph < 1) return Math.sin(Math.PI * ph);
      }
      return 0;
    }

    function draw(t) {
      last = t;
      if (dead) return;
      const A = P.advanced, fl = P.float;
      gl.viewport(0, 0, W, H);
      const minSide = Math.min(W, H);
      gl.uniform2f(U.uCenter, W / 2, H / 2 + Math.sin(t * 1.1) * fl * 0.0015 * minSide);
      gl.uniform1f(U.uScale, 0.355 * (P.scale / 100) * minSide);
      gl.uniform1f(U.uTime, t);
      gl.uniform3fv(U.uBg, rgb(P.background));
      gl.uniform3fv(U.uSpr, rgb(P.spriteColor));
      const sway = fl * RAD;
      gl.uniformMatrix3fv(U.uRot, false, rot(S.lx + Math.sin(t * 0.5) * sway * 0.08, -S.ly + Math.sin(t * 0.8 + 1) * sway * 0.05, Math.sin(t * 0.7) * sway * 0.07));
      gl.uniformMatrix3fv(U.uGaze, false, rot(S.gx, -S.gy, A.roll * RAD));
      const a = A.seamAngle * RAD, z = A.seamTilt * RAD;
      const n = [0, Math.cos(a), Math.sin(a)];
      gl.uniform3f(U.uSeamN, n[0] * Math.cos(z) - n[1] * Math.sin(z), n[0] * Math.sin(z) + n[1] * Math.cos(z), n[2]);
      gl.uniform1f(U.uSeamOff, A.seamOffset / 100);
      gl.uniform1f(U.uWall, clamp(A.wall, 0.5, 20) / 100);
      gl.uniform1f(U.uLip, A.lip / 100);
      gl.uniform1f(U.uSprR, clamp(A.spriteSize, 5, 85) / 100);
      gl.uniform1f(U.uSprY, A.spriteY / 100);
      gl.uniform4f(U.uEye, A.eyeGap * RAD, A.eyeHeight * RAD, A.eyeWidth * RAD, A.eyeY * RAD);
      gl.uniform1f(U.uBlink, P.blink > 0 ? blinkAmount(t) : 0);
      gl.uniform1f(U.uFace, P.face === "none" ? 0 : 1);
      gl.uniform1f(U.uFrost, 1 - Math.exp(-Math.max(0, P.frost) / 8));
      gl.uniform1f(U.uGloss, A.gloss / 70);
      gl.uniform1f(U.uGlow, A.glow / 40);
      gl.uniform1f(U.uGrain, A.grain / 12);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        P = merge(P, patch || {});
        if (P.follow === "none") pointer = null;
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(last); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        removeEventListener("pointermove", onWin);
        document.removeEventListener("pointerout", onDocLeave);
        host.removeEventListener("pointermove", onHost);
        host.removeEventListener("pointerleave", onLeave);
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.CobaltSprite = { mount, DEFAULTS };
})(window);
