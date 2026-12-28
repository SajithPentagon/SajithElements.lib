// Shoals of fish in the lake, the ponds and the river. Each shoal follows a closed round of its own just under the
// surface, every fish with its own pace and place, round the stones. The model (scripts/build-fish.mjs) is one instanced
// draw; the swimming is a wave along the body in the vertex shader. The water is too dense to see far into, so the fish
// are drawn right after it and sink into its colour with depth.
import * as THREE from "three";
import { POND, YARD_Y } from "./layout.js";
import { rng } from "./forest.js";
import { COURSE, SOURCE, water } from "./terrain.js";

const Y = YARD_Y;
/** A round in still water, about (x, z); wob makes it less of an oval. */
const ring = (x, z, rx, rz, wob = 0.12, a0 = 0) => Array.from({ length: 12 }, (_, i) => { const a = a0 + (i / 12) * Math.PI * 2, k = 1 + wob * Math.sin(a * 3 + x); return [x + Math.cos(a) * rx * k, z + Math.sin(a) * rz * k]; });
/** A round in the river between two points of its course: down one side, back up the other. */
const reach = (part, from, to, side = 0.42) => {
  const near = ([x, z]) => COURSE.reduce((b, q, i) => (q.reach === part && Math.hypot(q.x - x, q.z - z) < Math.hypot(COURSE[b].x - x, COURSE[b].z - z) ? i : b), COURSE.findIndex((q) => q.reach === part));
  const a = near(from), b = near(to), run = COURSE.slice(a, b + 1).filter((_, i) => i % 3 === 0), off = (q, k) => [q.x - q.tz * q.w * k, q.z + q.tx * q.w * k];
  const taper = (i) => Math.min(1, (Math.min(i, run.length - 1 - i) + 1) / 2);
  return [...run.map((q, i) => off(q, side * taper(i))), ...run.map((q, i) => off(q, -side * taper(i))).reverse()];
};
/** n fish, spread s (m) about the leader, v in m/s, size (m), deep: metres under the surface. */
const SHOALS = [
  // the lake below the falls
  { n: 8, s: 2.4, v: 0.95, size: 1.0, route: ring(POND.x + 1, POND.z + 4, 12, 5) },
  { n: 6, s: 1.9, v: 0.75, size: 0.8, route: ring(POND.x + 9, POND.z + 3, 6, 4.5, 0.1, 2).reverse() },
  { n: 5, s: 1.7, v: 0.8, size: 0.85, route: ring(POND.x - 9, POND.z + 4, 6, 4.5, 0.1, 1) },
  // the pond on the hilltop
  { n: 6, s: 1.9, v: 0.75, size: 0.85, route: ring(SOURCE.x, SOURCE.z + 1, 9, 5.5) },
  { n: 4, s: 1.4, v: 0.65, size: 0.7, route: ring(SOURCE.x + 3, SOURCE.z, 4.5, 3.5).reverse() },
  // the brook above the falls and the pool between them
  { n: 3, s: 0.9, v: 0.6, size: 0.55, route: reach(0, [60, -353], [63.5, -334], 0.35) },
  { n: 3, s: 0.9, v: 0.55, size: 0.6, route: ring(68.3, -313.6, 1.9, 3.2, 0.05) },
  // the river, from the lake's outlet to the edge of the forest
  { n: 5, s: 1.3, v: 0.9, size: 0.8, route: reach(2, [59, -277], [36, -261]) },
  { n: 4, s: 1.2, v: 0.85, size: 0.75, route: reach(2, [30, -260], [2, -261]) },
  { n: 4, s: 1.2, v: 0.85, size: 0.75, route: reach(2, [-8, -257], [-44, -260]) },
  { n: 4, s: 1.2, v: 0.85, size: 0.75, route: reach(2, [-60, -259], [-96, -259]) },
];
const REACH = 130;          // m: further off a fish is a dot

const vertexShader = /* glsl */ `
attribute vec4 aSwim;       // phase of the stroke, its strength, height of the water's surface, brightness
uniform float uTime;
varying vec2 vUv; varying vec3 vN, vW; varying float vUnder, vD, vTone;
void main() {
  vUv = uv; vTone = aSwim.w;
  float back = 0.5 - position.x, amp = (0.012 + 0.1 * back * back) * aSwim.y, w = aSwim.x + position.x * 6.5;
  vec3 p = position; p.z += sin(w) * amp;
  float lean = cos(w) * 6.5 * amp - sin(w) * 0.2 * back * aSwim.y;
  vN = normalize(mat3(modelMatrix * instanceMatrix) * normalize(vec3(normal.x - lean * normal.z, normal.y, normal.z)));
  vec4 q = modelMatrix * instanceMatrix * vec4(p, 1.0);
  vUnder = aSwim.z - q.y;
  // the surface bends the picture a little
  q.xz += vec2(sin(q.x * 2.1 + q.z * 3.3 + uTime * 1.9), cos(q.x * 3.1 - q.z * 2.3 + uTime * 1.6)) * 0.035 * clamp(vUnder * 2.0, 0.0, 1.0);
  vW = q.xyz;
  vec4 mv = viewMatrix * q; vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const fragmentShader = /* glsl */ `
uniform sampler2D tFish, tRipple; uniform float uTime, uDay, uIce; uniform vec3 uSunDir, uSun, uFogColor; uniform vec2 uFog;
varying vec2 vUv; varying vec3 vN, vW; varying float vUnder, vD, vTone;
void main() {
  if (vUnder < 0.0) discard;
  vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), v = normalize(cameraPosition - vW), t = texture2D(tFish, vUv).rgb;
  t = mix(vec3(0.527, 0.254, 0.125), vec3(0.807, 0.738, 0.631), smoothstep(0.32, 0.5, dot(t, vec3(0.33))));             // goldfish: orange backs, pale bellies
  float lit = 0.08 + 0.92 * uDay;
  // light that dances through the ripples
  float net = texture2D(tRipple, vW.xz * 0.3 + uTime * 0.03).b * texture2D(tRipple, vW.xz * 0.37 - uTime * 0.025).b * 4.0;
  vec3 col = (t * 0.8 + 0.14) * vTone * (vec3(0.46, 0.55, 0.56) * (0.72 + 0.28 * n.y) * lit + uSun * max(dot(n, uSunDir), 0.0) * 0.12 * net);
  col += uSun * pow(max(dot(n, normalize(uSunDir + v)), 0.0), 24.0) * 0.06 * net;             // a flash of scales
  float clear = exp(-vUnder * 1.25 / max(v.y, 0.3));
  col = mix(vec3(0.012, 0.075, 0.075) * lit, col, clear);
  float seen = (0.12 + 0.56 * clear) * (1.0 - pow(1.0 - max(v.y, 0.0), 4.0)) * (1.0 - uIce) * smoothstep(${REACH}.0, ${REACH - 25}.0, vD);
  gl_FragColor = vec4(mix(col, uFogColor, smoothstep(uFog.x, uFog.y, vD)), seen);
}`;

/** height(x, z): the ground above YARD_Y; stones: { x, z, s } standing in the water. */
export function createFish({ height, stones, shared }) {
  const root = new THREE.Group(), r = rng(515), total = SHOALS.reduce((a, d) => a + d.n, 0);
  root.name = "fish";
  root.userData.noCollide = true; root.visible = false;
  let mesh = null, swim = null, time = 0;

  const shoals = SHOALS.map((d) => {
    const curve = new THREE.CatmullRomCurve3(d.route.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, "centripetal");
    const len = curve.getLength(), n = Math.round(len / 0.5), pts = curve.getSpacedPoints(n);
    let y = Float32Array.from({ length: n }, (_, i) => water(pts[i].x, pts[i].z).c.y);
    for (let pass = 0; pass < 3; pass++) y = y.map((_, i) => (y[(i + n - 1) % n] + y[i] * 2 + y[(i + 1) % n]) / 4);
    const box = new THREE.Box3().setFromPoints(pts.map((p, i) => p.setY(Y + y[i % n]))), ball = box.getBoundingSphere(new THREE.Sphere());
    ball.radius += d.s + 2;
    const fish = Array.from({ length: d.n }, () => {
      const a = r() * 6.283, q = Math.sqrt(r());
      return {
        lag: Math.cos(a) * q * d.s * 1.5, side: Math.sin(a) * q * d.s * 0.62, deep: 0.08 + r() * 0.24, size: d.size * (1.05 + r() * 0.55), tone: 0.85 + r() * 0.4,
        f: [0.15 + r() * 0.2, 0.2 + r() * 0.25, 0.3 + r() * 0.3], p: [r() * 6.3, r() * 6.3, r() * 6.3], stroke: r() * 6.3, x: NaN, z: 0, yaw: 0, turn: 0, y: 0,
      };
    });
    return { ...d, len, count: n, x: Float32Array.from({ length: n }, (_, i) => pts[i].x), z: Float32Array.from({ length: n }, (_, i) => pts[i].z), y, ball, fish, from: r() * len, stones: stones.filter((o) => pts.some((p) => Math.hypot(p.x - o.x, p.z - o.z) < d.s + o.s + 1.5)) };
  });

  /** Load the fish and compile it for the target it is drawn to. */
  const load = async ({ renderer, scene, camera, target }) => {
    const url = `${import.meta.env.BASE_URL}models/fish`, [raw, map] = await Promise.all([
      fetch(`${url}.bin`).then((res) => { if (!res.ok) throw new Error(`fish.bin: ${res.status}`); return res.arrayBuffer(); }),
      new THREE.TextureLoader().loadAsync(`${url}.webp`),
    ]);
    const [nv, ni] = new Uint32Array(raw, 0, 2), data = new THREE.InterleavedBuffer(new Float32Array(raw, 8, nv * 8), 8), geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.InterleavedBufferAttribute(data, 3, 0));
    geo.setAttribute("normal", new THREE.InterleavedBufferAttribute(data, 3, 3));
    geo.setAttribute("uv", new THREE.InterleavedBufferAttribute(data, 2, 6));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, 8 + nv * 32, ni), 1));
    swim = new THREE.InstancedBufferAttribute(new Float32Array(total * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aSwim", swim);
    map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4;
    mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ name: "Fish", uniforms: { ...shared, tFish: { value: map } }, vertexShader, fragmentShader, transparent: true, side: THREE.DoubleSide, forceSinglePass: true }), total);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.renderOrder = 1.5; mesh.count = 0;       // after the water, before the falls and their spray
    mesh.userData.noAO = mesh.userData.noCollide = true;
    root.add(mesh);
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(target());
    const ready = renderer.compileAsync(mesh, camera, scene);
    renderer.setRenderTarget(rt);
    await ready;
    renderer.initTexture(map);
    root.userData.ready = true;
  };

  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), p = new THREE.Vector3();
  const update = (dt, camera) => {
    if (!root.userData.ready) return;
    time += dt;
    let k = 0;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    if (shared.uIce.value < 0.98) for (const f of shoals) {
      if (camera.position.distanceTo(f.ball.center) - f.ball.radius > REACH || !frustum.intersectsSphere(f.ball)) { for (const q of f.fish) q.x = NaN; continue; }
      const lead = f.from + time * f.v + Math.sin(time * 0.21 + f.from) * f.v * 1.3;            // they dawdle, then hurry on
      for (const q of f.fish) {
        const w = (i) => Math.sin(time * q.f[i] + q.p[i]);
        const d = ((((lead - q.lag + w(0) * f.s * 0.33) / f.len) * f.count) % f.count + f.count) % f.count, i = Math.floor(d) % f.count, j = (i + 1) % f.count, t = d - Math.floor(d);
        const tx = f.x[j] - f.x[i], tz = f.z[j] - f.z[i], l = Math.hypot(tx, tz) || 1, off = q.side + w(1) * f.s * 0.2;
        let x = f.x[i] + tx * t - (tz / l) * off, z = f.z[i] + tz * t + (tx / l) * off;
        for (const o of f.stones) {                                                       // round the stones
          const ox = x - o.x, oz = z - o.z, R = o.s * 1.15 + q.size * 0.45, a = Math.hypot(ox, oz) || 0.01;
          if (a < R * 2.5) { const g = Math.pow(a ** 4 + R ** 4, 0.25) / a; x = o.x + ox * g; z = o.z + oz * g; }
        }
        // it turns towards a point a little ahead of its place and swims along its nose, faster when it is behind: never backwards
        const fresh = Number.isNaN(q.x), lx = fresh ? 0 : x - q.x, lz = fresh ? 0 : z - q.z;
        const want = Math.atan2(-(lz + (tz / l) * 0.9), lx + (tx / l) * 0.9), diff = Math.atan2(Math.sin(want - q.yaw), Math.cos(want - q.yaw));
        const step = fresh ? diff : THREE.MathUtils.clamp(diff * (1 - Math.exp(-dt * 5)), -dt * 2.8, dt * 2.8);
        q.yaw += step; q.turn += ((fresh ? 0 : THREE.MathUtils.clamp(step / Math.max(dt, 1e-3), -1, 1)) - q.turn) * Math.min(1, dt * 3);
        const hx = Math.cos(q.yaw), hz = -Math.sin(q.yaw), pace = fresh ? f.v : THREE.MathUtils.clamp(f.v + (lx * hx + lz * hz) * 1.2, f.v * 0.3, f.v * 1.9);
        if (!fresh) {
          x = q.x + hx * pace * dt; z = q.z + hz * pace * dt;
          for (const o of f.stones) { const ox = x - o.x, oz = z - o.z, R = o.s + q.size * 0.25, a = Math.hypot(ox, oz) || 0.01; if (a < R) { const m = Math.min(R - a, f.v * dt * 3) / a, b = Math.min(0, ox * hx + oz * hz); x += (ox - hx * b) * m; z += (oz - hz * b) * m; } }      // it slides round a stone, never back from it
        }
        const top = f.y[i] + (f.y[j] - f.y[i]) * t, bed = height(x, z), y = Math.max(bed + 0.14 * q.size + 0.05, top - q.deep - 0.12 * q.size - (w(2) * 0.5 + 0.5) * 0.12);
        // the wave runs from the head (+x) to the tail: that is what drives a fish forwards
        q.stroke += dt * (3 + 6 * pace / Math.sqrt(q.size));
        q.x = x; q.z = z; q.y = y; q.over = top - y; q.clear = y - bed;
        // now and then one rolls and shows its silver side
        E.set(q.turn * 0.35 + Math.max(0, w(1) * w(2) - 0.55) * 1.7, q.yaw, 0, "YZX");
        M.compose(p.set(x, Y + y, z), Q.setFromEuler(E), S.setScalar(q.size));
        mesh.setMatrixAt(k, M);
        swim.setXYZW(k++, q.stroke, 0.6 + 0.35 * pace, Y + top, q.tone);
      }
    }
    mesh.count = k; root.visible = k > 0;
    if (k) { mesh.instanceMatrix.needsUpdate = true; swim.needsUpdate = true; }
  };
  return { root, load, update, shoals };
}
