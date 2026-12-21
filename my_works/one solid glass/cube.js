/* One Solid Glass: a raymarched rounded glass cube in a studio of coloured light strips.
 *
 * Plain JS + raw WebGL2, no libraries. One fullscreen triangle, one fragment shader:
 *   - the cube is a signed-distance rounded box, raymarched only where a bounding-sphere
 *     test says it can be, so empty pixels cost nothing.
 *   - light enters by refraction and is traced through up to six internal bounces. At each
 *     wall it tries to leave (Fresnel-weighted); if it cannot (total internal reflection) it
 *     all stays inside. Red, green and blue leave at slightly different indices, so the
 *     strips break into chromatic fringes along the edges.
 *   - the studio is procedural: hard-edged coloured rectangles placed by azimuth and
 *     elevation, plus a faint haze. No HDRI texture.
 *   - it spins on a tilted axis; drag to turn it (with inertia); hovering eases a 0..1 value
 *     that lifts the Fresnel, brightens the strips and speeds the spin.
 *
 *   const c = OneSolidGlass.mount(element, { rounded: 14, dispersion: 50 });
 *   c.set({ speed: 0 });  c.destroy();
 *
 * Written from scratch after the look and controls of Originkit's "One Solid Glass".
 */
(function (root) {
  "use strict";

  const DEFAULTS = {
    background: "#000000",
    scale: 100,             // % size of the cube in the frame
    rounded: 14,            // % corner softness: 0 sharp box, 100 a sphere
    dispersion: 50,         // spread of the colour fringes
    tilt: 35,               // lean of the spin axis (degrees)
    hoverGlow: 60,          // % flare of reflections and strips on hover
    dragToRotate: true,
    dragSensitivity: 50,
    speed: 40,              // spin; 0 holds still
    hoverSpeedBoost: 50,    // % faster while hovered
    paused: false,
    colors: {
      strip1: "#fff1dc", strip2: "#ff6a14", strip3: "#7fdcff", strip4: "#2448ff",
      strip5: "#ffc23a", strip6: "#ff3d8b", strip7: "#ff3216",
      tint: "#f3f6ff",
    },
    advanced: {
      distance: 100,        // % camera distance (perspective)
      ior: 150,             // index of refraction x 100
      bounces: 6,
      strips: 100,          // % strip brightness
      haze: 20,             // % ambient haze in the studio
      resolution: 100,      // % render resolution
      grain: 0,
      vignette: 30,
      antialias: true,      // 2x2 supersampling while the canvas is small enough
    },
  };

  const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

  const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform float uView, uDist, uRound, uIor, uDisp, uHover, uGlow, uStrips, uHaze, uGrain, uVig, uTime;
uniform int uBounces, uAA;
uniform mat3 uRot;                 // object -> world
uniform vec3 uBg, uTint;
uniform vec3 uCol[7];

float sdBox(vec3 p) {
  float r = uRound;
  vec3 q = abs(p) - vec3(1. - r);
  return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r;
}
vec3 nrm(vec3 p) {
  const vec2 k = vec2(1., -1.) * .002;
  return normalize(k.xyy * sdBox(p + k.xyy) + k.yyx * sdBox(p + k.yyx) + k.yxy * sdBox(p + k.yxy) + k.xxx * sdBox(p + k.xxx));
}

// studio: hard-edged strips by azimuth / elevation (degrees), fixed in world space
float rect(float az, float el, vec4 s) {
  float da = abs(mod(az - s.x + 180., 360.) - 180.);
  return smoothstep(s.z + .7, s.z - .7, da) * smoothstep(s.w + .7, s.w - .7, abs(el - s.y));   // hard edge, a hair of AA
}
vec3 env(vec3 dObj) {
  vec3 d = uRot * dObj;
  float az = degrees(atan(d.x, -d.z)), el = degrees(asin(clamp(d.y, -1., 1.)));
  vec3 c = uBg * .6 + vec3(.9, .95, 1.) * uHaze * (.025 + .05 * smoothstep(-.3, 1., d.y));
  float k = uStrips * (1. + uGlow * uHover);
  c += uCol[0] * 3.2 * k * rect(az, el, vec4(-58., 8., 20., 38.));
  c += uCol[1] * 2.6 * k * rect(az, el, vec4(-96., -2., 7., 46.));
  c += uCol[2] * 2.4 * k * rect(az, el, vec4(18., 34., 28., 9.));
  c += uCol[3] * 2.4 * k * rect(az, el, vec4(62., 12., 6., 34.));
  c += uCol[4] * 2.6 * k * rect(az, el, vec4(112., -6., 14., 28.));
  c += uCol[5] * 2.2 * k * rect(az, el, vec4(172., 22., 24., 13.));
  c += uCol[6] * 2.4 * k * rect(az, el, vec4(-150., -36., 34., 6.));
  return c;
}
float fres(float c, float ior) { float r = (ior - 1.) / (ior + 1.); r *= r; return r + (1. - r) * pow(1. - c, 5.); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec3 shade(vec2 fc) {
  vec2 uv = (fc - uRes * .5) / (min(uRes.x, uRes.y) * .5) * uView;
  mat3 iR = transpose(uRot);
  vec3 ro = iR * vec3(0., 0., uDist), rd = iR * normalize(vec3(uv, -uDist));
  vec3 col = uBg;

  // bounding sphere: skip pixels that cannot reach the cube
  float b = dot(ro, rd), h = b * b - dot(ro, ro) + 3.02;
  if (h > 0.) {
    float t = max(-b - sqrt(h), 0.), tEnd = -b + sqrt(h);
    bool hit = false;
    for (int i = 0; i < 80; i++) {
      float d = sdBox(ro + rd * t);
      if (d < .0006) { hit = true; break; }
      t += d;
      if (t > tEnd) break;
    }
    if (hit) {
      vec3 p = ro + rd * t, n = nrm(p);
      float ci = max(-dot(rd, n), 0.);
      float F = min(1., fres(ci, uIor) * (1. + 1.5 * uGlow * uHover));
      vec3 refl = env(reflect(rd, n));

      // inside: one geometric path at the mid index; each exit splits R, G, B by index
      vec3 iors = uIor + vec3(-1., 0., 1.) * uDisp;
      vec3 dir = refract(rd, n, 1. / uIor);
      vec3 q = p - n * .003;
      vec3 trans = vec3(0.);
      float energy = 1.;
      for (int k = 0; k < 6; k++) {
        if (k >= uBounces || energy < .02) break;
        float s = 0.;
        for (int j = 0; j < 48; j++) {
          float d = -sdBox(q + dir * s);
          if (d < .0006) break;
          s += max(d, .002);
        }
        q += dir * s;
        vec3 m = nrm(q);
        float co = max(dot(dir, m), 0.);
        for (int c = 0; c < 3; c++) {
          vec3 out_ = refract(dir, -m, iors[c]);
          if (dot(out_, out_) > .5) trans[c] += energy * (1. - fres(co, iors[c])) * env(out_)[c];
        }
        vec3 mid = refract(dir, -m, uIor);
        float Fm = dot(mid, mid) < .5 ? 1. : fres(co, uIor);   // total internal reflection keeps it all
        energy *= Fm * .96;
        dir = reflect(dir, -m);
        q -= m * .003;
      }
      col = refl * F + trans * (1. - F) * uTint;
      col += vec3(1.) * pow(1. - ci, 6.) * .12 * (1. + uGlow * uHover);   // thin bright rim
    }
  }
  return col;
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec3 col = vec3(0.);
  if (uAA > 1) {                       // 2x2 rotated-grid supersampling against edge sparkle
    col += shade(fc + vec2(.125, .375)) + shade(fc + vec2(-.375, .125)) + shade(fc + vec2(.375, -.125)) + shade(fc + vec2(-.125, -.375));
    col *= .25;
  } else col = shade(fc);
  vec2 v = fc / uRes - .5;
  col *= 1. - uVig * smoothstep(.2, .85, length(v * vec2(uRes.x / uRes.y, 1.)));
  col += (hash(fc + fract(uTime) * 71.) - .5) * uGrain * .08;
  col = col / (1. + max(col - 1., 0.) * .5);                    // soft shoulder on hot strips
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
  // column-major 3x3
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
      const name = gl.getActiveUniform(prog, i).name.replace("[0]", "");
      U[name] = gl.getUniformLocation(prog, name);
    }

    /* state: spin angle, drag offsets with inertia, eased hover */
    const S = { spin: 0.6, yaw: 0, pitch: 0, vy: 0, vp: 0, hover: 0, over: false, drag: null };
    const setCursor = () => { canvas.style.cursor = P.dragToRotate ? (S.drag ? "grabbing" : "grab") : ""; };
    setCursor();
    const onEnter = () => { S.over = true; kick(); };
    const onLeave = () => { S.over = false; kick(); };
    function onDown(e) {
      if (!P.dragToRotate || e.button > 0) return;
      S.drag = [e.clientX, e.clientY, performance.now()];
      canvas.setPointerCapture(e.pointerId);
      setCursor();
    }
    function onMove(e) {
      if (!S.drag) return;
      const k = P.dragSensitivity / 50 * 0.008, dx = e.clientX - S.drag[0], dy = e.clientY - S.drag[1];
      const now = performance.now(), dt = Math.max(8, now - S.drag[2]) / 1000;
      S.yaw += dx * k; S.pitch += dy * k;
      S.vy = dx * k / dt; S.vp = dy * k / dt;
      S.drag = [e.clientX, e.clientY, now];
      kick();
    }
    function onUp() { if (!S.drag) return; S.drag = null; setCursor(); kick(); }
    canvas.addEventListener("pointerenter", onEnter);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);

    let W = 1, H = 1;
    const ro = new ResizeObserver(() => size());
    function size() {
      const k = Math.min(devicePixelRatio || 1, 2) * clamp(P.advanced.resolution, 25, 100) / 100;
      W = Math.max(1, Math.round(host.clientWidth * k)); H = Math.max(1, Math.round(host.clientHeight * k));
      canvas.width = W; canvas.height = H;
      draw(time);
    }
    ro.observe(host);

    let raf = 0, prev = 0, time = 0, dead = false;
    function kick() { if (!raf && !dead && !P.paused) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60;
      prev = now; time += dt;
      S.hover += ((S.over || S.drag ? 1 : 0) - S.hover) * (1 - Math.exp(-6 * dt));
      const boost = 1 + S.hover * P.hoverSpeedBoost / 50;
      if (!S.drag) {
        S.spin += dt * P.speed / 40 * 0.45 * boost;
        S.yaw += S.vy * dt; S.pitch += S.vp * dt;
        const f = Math.exp(-3 * dt); S.vy *= f; S.vp *= f;
      }
      draw(time);
      if (!P.paused) raf = requestAnimationFrame(frame); else prev = 0;
    }

    function draw(t) {
      if (dead) return;
      const A = P.advanced, C = P.colors;
      gl.viewport(0, 0, W, H);
      // world = drag * tilt * spin * a fixed lean that shows three faces
      const R = mul(mul(mul(ry(S.yaw), rx(S.pitch)), mul(rz(-P.tilt * RAD), ry(S.spin))), mul(rx(0.42), rz(0.3)));
      gl.uniformMatrix3fv(U.uRot, false, R);
      gl.uniform2f(U.uRes, W, H);
      gl.uniform1f(U.uView, 1.95 * 100 / Math.max(10, P.scale));
      gl.uniform1f(U.uDist, 7 * A.distance / 100);
      gl.uniform1f(U.uRound, clamp(P.rounded, 0, 100) / 100 * 0.999 + 0.0005);
      gl.uniform1f(U.uIor, A.ior / 100);
      gl.uniform1f(U.uDisp, P.dispersion / 50 * 0.035);
      gl.uniform1f(U.uHover, S.hover);
      gl.uniform1f(U.uGlow, P.hoverGlow / 60);
      gl.uniform1f(U.uStrips, A.strips / 100);
      gl.uniform1f(U.uHaze, A.haze / 20);
      gl.uniform1f(U.uGrain, A.grain / 100);
      gl.uniform1f(U.uVig, A.vignette / 100);
      gl.uniform1f(U.uTime, t);
      gl.uniform1i(U.uBounces, clamp(A.bounces | 0, 1, 6));
      gl.uniform1i(U.uAA, A.antialias && W * H <= 2.2e6 ? 2 : 1);
      gl.uniform3fv(U.uBg, rgb(P.background));
      gl.uniform3fv(U.uTint, rgb(C.tint));
      gl.uniform3fv(U.uCol, new Float32Array([1, 2, 3, 4, 5, 6, 7].flatMap((i) => rgb(C["strip" + i]))));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    kick();
    return {
      get props() { return P; },
      set(patch) {
        const oldRes = P.advanced.resolution;
        P = merge(P, patch || {});
        setCursor();
        if (P.advanced.resolution !== oldRes) size();
        if (P.paused) { cancelAnimationFrame(raf); raf = 0; prev = 0; draw(time); } else kick();
      },
      destroy() {
        dead = true; cancelAnimationFrame(raf); ro.disconnect();
        const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
        canvas.remove();
      },
    };
  }

  root.OneSolidGlass = { mount, DEFAULTS };
})(window);
