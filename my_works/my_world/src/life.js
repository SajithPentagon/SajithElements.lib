// Small signs of life, modelled in Blender (blender/life.py): people at the terminal and on the paths of the office,
// a rowing boat moored at the jetty, and the cabin's chimney with its smoke.
import * as THREE from "three";
import { applySurface } from "./surface.js";
import { finishOf, matte } from "./finish.js";

/** Geometry by object and material, filled by assets.js before any place is built. */
export const lifeShapes = {};
export function readLife(root) { for (const o of root.children) { const [name, mat] = o.name.split("__"); (lifeShapes[name] ||= {})[mat] = o.geometry; } }

// a person, in metres before their own height is applied (blender/life.py): the joints, and how long each bone is
const HIP = [0.088, 0.92], SHOULDER = [0.180, 1.41], ANKLE = 0.09, THIGH = 0.44, SHIN = 0.39, UPPER = 0.27, FORE = 0.30, NECK = 1.46;
const BALL = 0.11, HEEL = -0.07;                                    // where the sole rolls, in front of and behind the ankle
const STANCE = 0.61;                                                // share of a stride that a foot spends on the ground
const SKIN = [0xc99474, 0x9a6a4a, 0xd9ab8c, 0x6d4a34, 0xb98361], HAIR = [0x2a211b, 0x4a3526, 0x17140f, 0x6b4a2e, 0x8a8580], LEGS = [0x2c3440, 0x3d3a36, 0x4a5563, 0x23262b, 0x6b6252];
const TAU = Math.PI * 2, frac = (x) => x - Math.floor(x), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Slow, never quite repeating drift between -1 and 1: glances, shifts of weight. */
const drift = (t, k) => 0.6 * Math.sin(t * 0.41 + k * 2.1) + 0.4 * Math.sin(t * 0.97 + k * 5.3);

/**
 * People who stand and walk. list: [{ at: [x, z], y, yaw } or { path: [[x, z], ...], y }], coat: colour, bag: pulls a suitcase, long: long hair.
 * Walkers go to the end of their path, wait a moment, step round and come back; they give way to whoever is in front of them.
 * A foot that is down stays exactly where it is: the hips travel over it, knees and ankles follow. One draw call per part of the body, for all of them.
 */
export function createPeople(list) {
  const root = new THREE.Group(), n = list.length, bags = list.filter((p) => p.bag).length, long = list.filter((p) => p.long).length;
  root.name = "people"; root.userData.noCollide = true;
  const mat = (rough) => matte(0xffffff, rough, { vertexColors: true });
  const M = { skin: mat(0.65), hair: mat(0.7), coat: mat(0.85), trouser: mat(0.85), shoe: mat(0.5), casebody: mat(0.45), casetrim: mat(0.5) };
  const part = (obj, m, count) => {
    const im = new THREE.InstancedMesh(lifeShapes[obj][m], M[m], Math.max(1, count));
    im.count = count; im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.noCollide = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(im); return im;
  };
  const P = { head: part("head", "skin", n), hair: part("hair", "hair", n - long), hairlong: part("hairlong", "hair", long), torso: part("torso", "coat", n), upper: part("upperarm", "coat", 2 * n), fore: part("forearm", "coat", 2 * n), hand: part("forearm", "skin", 2 * n),
    thigh: part("thigh", "trouser", 2 * n), shin: part("shin", "trouser", 2 * n), shoe: part("foot", "shoe", 2 * n), body: part("case", "casebody", bags), trim: part("case", "casetrim", bags) };
  let li = 0, si = 0, bi = 0;
  const c = new THREE.Color(), men = list.map((p, i) => {
    const o = { ...p, i, h: 0.94 + ((i * 37) % 11) * 0.011, hi: p.long ? li++ : si++, bi: p.bag ? bi++ : -1, t: (i * 2.7) % 9, dir: 1, wait: 0, s: 0, v: 0, side: 0, sv: 0, ph: (i * 0.31) % 1, spin: 0, swing: 0.85 + ((i * 5) % 7) * 0.06 };
    P.head.setColorAt(i, c.setHex(SKIN[i % 5])); (p.long ? P.hairlong : P.hair).setColorAt(o.hi, c.setHex(HAIR[(i * 3) % 5])); P.torso.setColorAt(i, c.setHex(p.coat));
    for (const k of [0, 1]) {
      const j = 2 * i + k; P.upper.setColorAt(j, c.setHex(p.coat)); P.fore.setColorAt(j, c); P.hand.setColorAt(j, c.setHex(SKIN[i % 5]));
      P.thigh.setColorAt(j, c.setHex(LEGS[(i * 2 + 1) % 5])); P.shin.setColorAt(j, c); P.shoe.setColorAt(j, c.setHex(i % 2 ? 0x1f2022 : 0x4a3426));
    }
    if (p.bag) { P.body.setColorAt(o.bi, c.setHex([0x2f4560, 0x7a3b34, 0x3b4248, 0x4f8f95][o.bi % 4])); P.trim.setColorAt(o.bi, c.setHex(0x23282c)); }
    if (p.path) {
      o.way = new THREE.CatmullRomCurve3(p.path.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal"); o.len = o.way.getLength(); o.s = (0.1 + 0.8 * ((i * 0.37) % 1)) * o.len;
      o.pace = 1.08 + ((i * 7) % 5) * 0.06;
      const a = o.way.getPointAt(o.s / o.len), d = o.way.getTangentAt(o.s / o.len); o.x = a.x; o.z = a.z; o.yaw = Math.atan2(d.x, d.z);
    } else { [o.x, o.z] = p.at; o.yaw = p.yaw ?? 0; }
    o.caseYaw = o.yaw; o.hipY = 0.9;
    o.feet = [-1, 1].map((d) => { const f = { d, up: false, x: 0, z: 0, yaw: o.yaw + d * 0.12, fx: 0, fz: 0, fyaw: 0 }; rest(o, f, 0); f.x = f.tx; f.z = f.tz; return f; });
    return o;
  });
  /** Where a foot belongs when the body is `ahead` metres further on. */
  function rest(o, f, ahead) {
    const w = 0.082 * o.h * f.d + (o.path ? 0 : 0.02 * f.d), sn = Math.sin(o.yaw), cs = Math.cos(o.yaw);
    f.tx = o.x + cs * w + sn * ahead; f.tz = o.z - sn * w + cs * ahead;
  }
  const mid = new THREE.Vector3(); for (const o of men) mid.x += o.x / n, mid.y += o.y / n, mid.z += o.z / n;

  // ---- where everybody goes
  const pt = new THREE.Vector3(), tan = new THREE.Vector3();
  const travel = (o, dt) => {
    if (!o.path) return;
    let want = 0;
    if (o.wait > 0) { o.wait -= dt; if (o.wait <= 0) o.dir *= -1; }
    o.way.getTangentAt(clamp(o.s / o.len, 0, 1), tan).multiplyScalar(o.dir);
    const rx = -tan.z, rz = tan.x, left = o.dir > 0 ? o.len - o.s : o.s;                                         // to the walker's right hand
    let give = 0, slow = 1;
    if (o.wait <= 0) for (const p of men) {
      if (p === o) continue;
      const dx = p.x - o.x, dz = p.z - o.z, f = dx * tan.x + dz * tan.z, r = dx * rx + dz * rz + o.side * o.dir;  // ahead; and across, from the path
      if (f < -0.7 || f > 2.6 || Math.abs(r) > 0.72) continue;
      give = r > 0.12 && !p.path ? r - 0.74 : r + 0.74;                                                           // pass on the freer side, on the right if in doubt
      if (Math.abs(give) > 0.62) give = r > 0 ? r - 0.74 : r + 0.74;
      if (f > 0 && f < 0.75 && Math.abs(r - o.side * o.dir) < 0.42) slow = 0.35;
    }
    o.sv += (clamp((clamp(give * o.dir, -0.62, 0.62) - o.side) * 1.6, -0.45, 0.45) * Math.min(1, o.v) - o.sv) * Math.min(1, dt * 4); o.side += o.sv * dt;
    const across = (o.sv * o.dir) / Math.max(o.v, 0.6), lean = Math.atan2(tan.x + rx * across, tan.z + rz * across), turn = near(lean - o.yaw);
    if (o.wait <= 0) want = Math.abs(turn) > 0.6 ? 0 : o.pace * slow * (1 - Math.abs(turn));
    want = Math.min(want, Math.sqrt(Math.max(0, 1.5 * (left - 0.02))));
    o.v += clamp(want - o.v, -1.5 * dt, 0.85 * dt);
    if (o.wait <= 0 && left < 0.06) { o.wait = 2.5 + ((o.i * 13) % 7); o.v = 0; }
    o.s = clamp(o.s + o.dir * o.v * dt, 0, o.len);
    o.spin += (clamp((o.wait > 0 ? 0 : turn) * 3.2, -1.9, 1.9) - o.spin) * Math.min(1, dt * 7); o.yaw += o.spin * dt;
    o.way.getPointAt(o.s / o.len, pt); o.way.getTangentAt(o.s / o.len, tan); o.x = pt.x - tan.z * o.side; o.z = pt.z + tan.x * o.side;
  };

  // ---- the body
  const A = new THREE.Matrix4(), T = new THREE.Matrix4(), B = new THREE.Matrix4(), H = new THREE.Matrix4(), I = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), s = new THREE.Vector3();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3(), knee = new THREE.Vector3(), pole = new THREE.Vector3();
  const turned = (out, x, y, z, rx, ry, rz) => out.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, "YXZ")), one);
  /** A bone from a to b that hangs down its own -y, its front turned to `front`. */
  const bone = (a, b, front) => { Y.subVectors(a, b).normalize(); X.crossVectors(Y, front).normalize(); Z.crossVectors(X, Y); return B.makeBasis(X, Y, Z).setPosition(a).premultiply(A); };
  /** Two bones from `from` to `to`, the joint between them pushed towards `pole`. */
  const reach = (l1, l2) => {
    Y.subVectors(to, from); const d = clamp(Y.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995); Y.normalize(); to.copy(from).addScaledVector(Y, d);
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d); knee.copy(pole).addScaledVector(Y, -pole.dot(Y)).normalize().multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - a * a))).add(from).addScaledVector(Y, a);
  };
  const step = (dt) => {
    for (const o of men) {
      o.t += dt; travel(o, dt);
      const i = o.i, g = clamp(o.v / 1.2, 0, 1), calm = 1 - ease(0.05, 0.6, g), sn = Math.sin(o.yaw), cs = Math.cos(o.yaw), away = drift(o.t, i);
      // the stride: feet go in turn while there is somewhere to go, and stop once both are under the body
      const stride = 1.24 * o.h * (0.5 + 0.5 * g), rate = Math.max(0.82, o.v / stride), astray = (f) => { rest(o, f, 0); return Math.hypot(f.x - f.tx, f.z - f.tz) > 0.055 || Math.abs(near(f.yaw - f.d * 0.12 - o.yaw)) > 0.3; };
      const go = o.v > 0.04 || Math.abs(o.spin) > 0.25 || o.feet.some((f) => f.up) || o.feet.some(astray);
      if (go) o.ph = frac(o.ph + rate * dt);
      let hip = 0.900 + 0.019 * calm;
      for (const f of o.feet) {
        const w = frac(o.ph + (f.d > 0 ? 0.5 : 0)), up = w >= STANCE;
        if (up && !f.up) { f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; }
        rest(o, f, o.v * (up ? (1 - w) / rate : 0) + (0.44 * STANCE * o.v) / rate);
        if (up) { const u = (w - STANCE) / (1 - STANCE), k = ease(0, 1, u) * 0.6 + u * 0.4; f.x = f.fx + (f.tx - f.fx) * k; f.z = f.fz + (f.tz - f.fz) * k; f.yaw = f.fyaw + near(o.yaw + f.d * 0.12 * (1 - 0.5 * g) - f.fyaw) * k; f.lift = Math.sin(Math.PI * u) * (0.035 + 0.02 * g); f.tilt = g * (0.82 - 1.12 * ease(0.02, 0.82, u)); }
        else {
          if (f.up) { f.x = f.tx; f.z = f.tz; }                                                                  // it lands
          const u = w / STANCE; f.lift = 0; f.tilt = g * (-0.30 * (1 - ease(0, 0.18, u)) + 0.82 * ease(0.60, 1, u) ** 1.3);
        }
        f.up = up;
        // the ankle: the sole rolls over the ball of the foot, or lands on the heel
        const r = f.tilt > 0 ? BALL : HEEL, st = Math.sin(f.tilt), ct = Math.cos(f.tilt), dx = (f.x - o.x) / o.h, dz = (f.z - o.z) / o.h, fy = near(f.yaw - o.yaw), az = r - r * ct + ANKLE * st;
        f.a ??= new THREE.Vector3(); f.a.set(cs * dx - sn * dz + Math.sin(fy) * az, ANKLE * ct + r * st + f.lift, sn * dx + cs * dz + Math.cos(fy) * az); f.turn = fy;
        if (!up) hip = Math.min(hip, f.a.y + Math.sqrt(Math.max(0.3, (0.822 + 0.007 * calm) ** 2 - (f.a.z ** 2) - (f.a.x - f.d * HIP[0]) ** 2)));
      }
      o.hipY += (hip - o.hipY) * Math.min(1, dt * 16);
      const w1 = TAU * frac(o.ph + 0.5), lead = Math.cos(w1) * g, sway = 0.020 * g * Math.cos(w1 - TAU * 0.3) + 0.024 * calm * away, low = o.hipY - HIP[1];
      A.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(0, o.yaw, 0, "YXZ")), s.setScalar(o.h));
      // hips and shoulders turn against each other; the head stays level and looks where it is going, or about
      const breath = Math.sin(o.t * 1.5 + i) * 0.006, phone = !o.path && !o.bag && i % 3 === 0, talk = !o.path && !phone && !o.bag;
      const lean = 0.035 * g + breath, twist = 0.10 * lead * o.swing + 0.05 * calm * drift(o.t * 0.7, i + 3), roll = -sway * 0.7;
      turned(T, sway, HIP[1] + low, 0, lean, twist, roll).multiply(I.makeTranslation(0, -HIP[1], 0));
      B.multiplyMatrices(A, T); P.torso.setMatrixAt(i, B);
      const look = calm * 0.55 * clamp(drift(o.t * 0.8, i + 7) * 1.8, -1, 1) * (phone ? 0.25 : 1) + clamp(o.spin * 0.22, -0.4, 0.4);
      turned(H, 0, NECK, 0, -lean * 0.8 + (phone ? 0.34 : 0.03 + 0.05 * calm * drift(o.t * 1.3, i + 1)), look - twist, -roll).multiply(I.makeTranslation(0, -NECK, 0)); B.multiply(H);
      P.head.setMatrixAt(i, B); (o.long ? P.hairlong : P.hair).setMatrixAt(o.hi, B);
      // the case stands beside its owner, or rolls behind on its front wheels
      if (o.bag) {
        o.caseYaw += near(o.yaw - o.caseYaw) * Math.min(1, dt * 3.5); const lag = clamp(near(o.caseYaw - o.yaw), -0.6, 0.6), k = ease(0.05, 0.55, g), tip = 0.55 * k;
        const hx = 0.30, hz = 0.03 - 0.26 * k, hy = 1.02 * Math.cos(tip) + 0.09 * Math.sin(tip), back = 1.02 * Math.sin(tip) - 0.09 * Math.cos(tip);
        turned(B, hx - Math.sin(lag) * back, 0.005, hz - Math.cos(lag) * back, tip, lag, 0).premultiply(A); P.body.setMatrixAt(o.bi, B); P.trim.setMatrixAt(o.bi, B);
        o.grip ??= new THREE.Vector3(); o.grip.set(hx, hy, hz);
      }
      for (let k = 0; k < 2; k++) {
        const f = o.feet[k], d = f.d, j = 2 * i + k;
        // leg
        from.set(d * HIP[0] + sway, HIP[1] + low - d * sway * 0.25, -d * 0.012 * lead * -1); to.copy(f.a); pole.set(Math.sin(f.turn) * 0.6 + d * 0.05, 0, 1); reach(THIGH, SHIN);
        P.thigh.setMatrixAt(j, bone(from, knee, pole)); P.shin.setMatrixAt(j, bone(knee, to, pole));
        turned(B, to.x, to.y, to.z, f.tilt, f.turn, 0).premultiply(A); P.shoe.setMatrixAt(j, B);
        // arm
        from.set(d * SHOULDER[0], SHOULDER[1], 0).applyMatrix4(T);
        if (o.bag && d > 0) { to.copy(o.grip); pole.set(0.8, -0.2, -1); reach(UPPER, FORE); P.upper.setMatrixAt(j, bone(from, knee, Z.set(0, 0, 1).clone())); bone(knee, to, Z.set(0, 0, 1).clone()); }
        else {
          const back = Math.cos(d > 0 ? w1 - 0.25 : w1 - 0.25 + Math.PI) * g * o.swing, say = talk ? ease(0.15, 0.8, drift(o.t * 0.9, i + k * 2.3)) : 0, held = phone && d > 0 ? 1 : 0, own = calm * drift(o.t * 0.6, i + k + 11);
          const up = 0.30 * back - 0.04 * g + 0.03 * own - 0.28 * say - 0.42 * held, bend = 0.16 + 0.20 * g + 0.17 * Math.max(0, -back) * 1.6 - 0.05 * back + 1.15 * say + 0.22 * say * Math.sin(o.t * 3.1 + k) + 1.45 * held;
          turned(I, d * SHOULDER[0], SHOULDER[1], 0, up, 0, d * (0.085 + 0.05 * say)).premultiply(T); B.multiplyMatrices(A, I); P.upper.setMatrixAt(j, B);
          B.multiply(turned(I, 0, -UPPER, 0, -bend, -d * (0.10 + 0.35 * (held + say)), 0));
        }
        P.fore.setMatrixAt(j, B); P.hand.setMatrixAt(j, B);
      }
    }
    for (const im of Object.values(P)) im.instanceMatrix.needsUpdate = true;
  };
  for (let k = 0; k < 40; k++) step(0.05);                           // everybody is in their stride from the first picture on
  return { root, men, update(dt, camera) { root.visible = camera.position.distanceTo(mid) < 260; if (root.visible && dt > 0) for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 0.034) step(Math.min(left, 0.034)); } };
}

/** The material of a named part, with the grain or pores of what it is made of. */
const made = (name, detailTex, more = {}) => { const [color, rough, metalness, detail] = finishOf(name), m = matte(color, rough, { metalness, vertexColors: true, ...more }); return detail ? applySurface(m, detail, detailTex) : m; };

/** A clinker-built rowing boat; it lifts and rolls a little on the water. */
export function createBoat({ x, y, z, yaw, snowy, detailTex }) {
  const root = new THREE.Group();
  root.name = "boat"; root.position.set(x, y, z); root.rotation.y = yaw;
  for (const [m, g] of Object.entries(lifeShapes.boat)) { const o = new THREE.Mesh(g, snowy(made(m, detailTex, { side: THREE.DoubleSide }))); o.castShadow = o.receiveShadow = true; root.add(o); }
  let t = 0;
  return { root, update(dt, ice) { t += dt * (1 - ice); root.position.y = y + Math.sin(t * 1.1) * 0.022; root.rotation.set(Math.sin(t * 0.9 + 1) * 0.022, yaw + Math.sin(t * 0.31) * 0.02, Math.sin(t * 0.7) * 0.010); } };
}

/** The smoke of chimneys: soft puffs that rise, spread and drift with the wind. from: the mouths [x, y, z]; count: puffs for each; size: 1 is a house's chimney. */
export function createSmoke({ noise, from = [[0, 0, 0]], count = 16, size = 1, thick = 0.36 }) {
  const N = count * from.length, quad = new THREE.InstancedBufferGeometry(), u = { uTime: { value: 0 }, uWind: { value: 0.3 }, uLight: { value: 1 }, uSun: { value: new THREE.Color() }, uNoise: { value: noise }, uAt: { value: new THREE.Vector3() }, uSize: { value: size }, uThick: { value: thick }, uFar: { value: 1e6 } };
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.instanceCount = N;
  quad.setAttribute("aI", new THREE.InstancedBufferAttribute(new Float32Array(N).map((_, i) => i / N), 1));
  quad.setAttribute("aFrom", new THREE.InstancedBufferAttribute(new Float32Array(N * 3).map((_, i) => from[((i / 3) | 0) % from.length][i % 3]), 3));
  const smoke = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
uniform float uTime, uWind, uSize, uFar; uniform vec3 uAt; attribute float aI; attribute vec3 aFrom; varying float vFade; varying vec2 vUv; varying float vAge, vSeed;
void main() {
  float a = fract(uTime * 0.055 / sqrt(sqrt(uSize)) + aI), s = aI * 40.0; vAge = a; vSeed = aI; vUv = position.xy;
  vec3 p = uAt + aFrom + uSize * (vec3(0.0, 7.5 * a * (1.0 - 0.35 * a), 0.0) + vec3(1.0, 0.0, 0.35) * (uWind * 9.0 + 0.6) * a * a + vec3(sin(s + a * 5.0), 0.0, cos(s * 1.7 + a * 4.0)) * 0.45 * a);
  vec4 mv = viewMatrix * vec4(p, 1.0); vFade = 1.0 - smoothstep(0.35, 0.95, -mv.z / uFar); mv.xy += position.xy * uSize * (0.16 + 1.35 * sqrt(a) * a + 0.35 * a);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D uNoise; uniform float uTime, uLight, uThick; varying float vFade; uniform vec3 uSun; varying vec2 vUv; varying float vAge, vSeed;
void main() {
  float d = length(vUv), n = texture2D(uNoise, vUv * 0.16 + vSeed * 7.0 + vec2(0.0, -uTime * 0.012)).r;
  float a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.9) * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 1.6) * uThick * vFade;
  a = min(a, 0.94);
  if (a < 0.004) discard;
  gl_FragColor = vec4(mix(vec3(0.56, 0.59, 0.63), vec3(0.86, 0.85, 0.83) * uSun, 0.35 + 0.35 * n + 0.25 * vUv.y) * uLight, a);
}` }));
  smoke.frustumCulled = false; smoke.name = "chimney-smoke"; smoke.userData.noAO = smoke.userData.noCollide = true; smoke.renderOrder = 3;
  return { smoke, u, update(dt, { day, wind, sun, far = 1e6 }) {
    u.uTime.value = (u.uTime.value + dt) % 2000; u.uWind.value = wind; u.uFar.value = far; u.uLight.value = 0.07 + 0.93 * day; u.uSun.value.copy(sun).lerp(new THREE.Color(1, 1, 1), 0.5);
  } };
}

/** The chimney on the cabin's roof (x, y, z in the cabin's own metres) and the smoke that rises from it. */
export function createChimney({ parent, x, y, z, noise, snowy, detailTex }) {
  const g = new THREE.Group();
  g.name = "chimney"; g.position.set(x, y, z); g.scale.set(1.12, 1.32, 1.12); parent.add(g);
  for (const [m, geo] of Object.entries(lifeShapes.chimney)) { const o = new THREE.Mesh(geo, snowy(made(m, detailTex))); o.castShadow = o.receiveShadow = true; g.add(o); }
  const { smoke, u, update } = createSmoke({ noise });
  return { smoke, update(dt, sky) { update(dt, sky); g.localToWorld(u.uAt.value.set(0, 1.55, 0)); } };
}
