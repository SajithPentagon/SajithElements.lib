// Birds over every section: small flocks, each on a round trip of its own, past the scene and away again, each bird with its own beat, now and then
// gliding. The wing beat is baked from the model (scripts/build-birds.mjs) into a texture the vertex shader reads, so a
// flock is a single instanced draw. Routes are laid over what stands below (camera-guard.js), so no bird flies into it.
import * as THREE from "three";
import { rng } from "./forest.js";

/** A round of k laps about (x, z), from angle a0 (turns); y may rise from y0 to y1. */
const laps = (x, z, rx, rz, y0, y1, k = 1, a0 = 0) => Array.from({ length: Math.round(k * 8) }, (_, i) => { const a = (a0 + i / 8) * Math.PI * 2; return [x + Math.cos(a) * rx, z + Math.sin(a) * rz, y0 + ((y1 - y0) * i) / (k * 8)]; });
/** The trips they make, as closed routes of [x, z, height]: past the scene first, then away and back. n birds, spread s
 *  (m) round the leader; v in m/s. White with dark wingtips against the woods, dark over the pale apron. */
const FLOCKS = {
  forest: [
    // a lap over the lake, up beside the falls, round and round over the mountain top, and down the far side
    { n: 12, s: 5, v: 8, route: [...laps(70, -289, 25, 11, 14, 17, 1.5, 0.1), [36, -304, 26], [34, -328, 38], ...laps(65, -384, 34, 28, 46, 52, 2, 0.45), ...laps(68, -376, 62, 40, 54, 56, 1, 0.45), [122, -350, 46], [118, -316, 30], [104, -294, 18]] },
    // the other way about: it starts up on the mountain and comes down to the lake while the first is away
    { n: 9, s: 6, v: 9, from: 0.12, route: [...laps(60, -380, 70, 42, 56, 58, 2), [128, -340, 46], [116, -306, 30], ...laps(68, -290, 27, 13, 21, 18, 1.5, 0.02), [30, -300, 28], [18, -330, 46]] },
  ],
  office: [
    // through over the open floor, far out over the trees behind the tower, and round again
    { n: 11, s: 4, v: 9, route: [[432, 96, 36], ...laps(471, 101, 15, 4, 35, 35, 2.5, 0.5), [505, 104, 36], [545, 128, 38], [570, 185, 42], [530, 235, 44], [455, 240, 44], [392, 200, 42], [380, 130, 40], [400, 84, 38]] },
    { n: 9, s: 5, v: 9, from: 0.5, route: [[520, 62, 38], [505, 88, 36], ...laps(471, 101, 15, 4, 36, 36, 1.5, 0), [436, 96, 37], [385, 62, 38], [350, 20, 40], [380, -20, 42], [450, -30, 44], [530, -24, 44], [580, 10, 42], [565, 46, 40]] },
  ],
  airport: [
    // over the buildings only, never the runway, the taxiways or the helipads: round over the terminal, along the hangar roofs, away over the woods by the road
    { n: 13, s: 5, v: 9, dark: true, route: [...laps(236, -1, 24, 6, 16, 17, 2.5, 0.5), [292, 0, 21], [345, 2, 20], [400, 2, 20], [440, 4, 22], [452, 14, 31], [425, 48, 34], [370, 92, 38], [290, 112, 40], [215, 92, 36], [188, 40, 28]] },
    // the other way about: it starts over the hangars
    { n: 12, s: 5, v: 9, dark: true, from: 0.02, route: [...laps(398, 2, 44, 7, 19, 20, 2, 0).reverse(), [345, 10, 22], [290, 4, 21], [240, 0, 17], [205, 4, 20], [180, 30, 32], [210, 85, 38], [290, 125, 41], [375, 95, 38], [430, 45, 33]] },
    // a small one that stays round the terminal
    { n: 7, s: 4, v: 8, dark: true, from: 0.4, route: [...laps(238, 0, 27, 8, 20, 21, 2, 0.25), [205, 25, 30], [215, 60, 33], [265, 66, 33], [282, 24, 30]] },
  ],
  factory: [
    // through along the front, over the roof, far out over the woods to the west, and round
    { n: 13, s: 5, v: 9, route: [[-44, 38, 18], ...laps(0, 32, 25, 7, 14, 14, 1.5, 0.5), [36, 22, 20], [44, 8, 26], [24, -6, 31], [-10, -8, 32], [-56, -28, 32], [-120, -60, 36], [-175, -30, 38], [-170, 40, 38], [-120, 74, 34], [-74, 56, 26]] },
    { n: 9, s: 6, v: 9, from: 0.55, route: [[48, 34, 22], ...laps(2, 33, 24, 7, 15, 15, 1.5, 0), [-40, 42, 20], [-84, 76, 30], [-70, 130, 38], [0, 160, 40], [80, 145, 40], [128, 90, 38], [100, 44, 32]] },
  ],
};
const SPAN = 1.7;      // wingspan (m): a large crow, a touch bigger so it still reads across the view
const STEP = 3;        // metres between samples along a route

export function createBirds({ scene, renderer, camera, target, areas, guard }) {
  const root = new THREE.Group();
  root.name = "birds";
  root.userData.noCollide = true;
  scene.add(root);
  const list = [];
  let geo = null, mat = null, time = 0;

  /** Load the bird; flocks appear once it is there. */
  const load = async () => {
    const res = await fetch(`${import.meta.env.BASE_URL}models/bird.bin`);
    if (!res.ok) throw new Error(`bird.bin: ${res.status}`);
    const raw = await res.arrayBuffer(), [n, frames, body] = new Uint16Array(raw, 0, 4), src = new Int16Array(raw, 8);
    const px = new Float32Array(n * frames * 4), k = (2 / 32767) * SPAN;
    for (let i = 0; i < n * frames; i++) for (let a = 0; a < 3; a++) px[i * 4 + a] = src[i * 3 + a] * k;
    const tex = new THREE.DataTexture(px, n, frames, THREE.RGBAFormat, THREE.FloatType);
    tex.needsUpdate = true;
    geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos.set(px.subarray(i * 4, i * 4 + 3), i * 3); nor[i * 3 + 1] = 1;
      const tip = Math.abs(px[i * 4 + 2]) > SPAN * 0.37;
      col.set(i >= body ? [0.85, 0.5, 0.05] : tip ? [1, 0.55, 0.16] : [1, 1, 1], i * 3);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    mat.onBeforeCompile = (s) => {
      s.uniforms.tBeat = { value: tex };
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
uniform sampler2D tBeat;
attribute float aBeat;`).replace("#include <begin_vertex>", `float beat = fract(aBeat) * ${frames}.0;
  int f0 = int(beat), f1 = (f0 + 1) % ${frames};
  vec3 transformed = mix(texelFetch(tBeat, ivec2(gl_VertexID, f0), 0).xyz, texelFetch(tBeat, ivec2(gl_VertexID, f1), 0).xyz, fract(beat));`);
    };
    const r = rng(77);
    for (const [section, defs] of Object.entries(FLOCKS)) for (const d of defs) {
      const g = new THREE.InstancedBufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
      const beat = new THREE.InstancedBufferAttribute(new Float32Array(d.n), 1).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("aBeat", beat);
      const mesh = new THREE.InstancedMesh(g, mat, d.n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < d.n; i++) mesh.setColorAt(i, d.dark ? new THREE.Color(r() < 0.5 ? 0x5566d6 : 0x3f9bea) : new THREE.Color().setScalar(0.9 + r() * 0.1));
      mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noCollide = true;
      root.add(mesh);
      const birds = Array.from({ length: d.n }, (_, i) => ({
        // a loose, uneven V behind the leader
        lag: i ? (Math.ceil(i / 2) * 0.55 + r() * 0.6) * d.s * 0.45 : 0, side: i ? (i % 2 ? 1 : -1) * (Math.ceil(i / 2) * 0.4 + r() * 0.5) * d.s * 0.45 : 0, up: (r() - 0.5) * d.s * 0.35,
        f: [0.13 + r() * 0.2, 0.11 + r() * 0.2, 0.17 + r() * 0.2], p: [r() * 6.3, r() * 6.3, r() * 6.3], rate: 1.25 + r() * 0.35, beat: r(), size: 0.85 + r() * 0.3, glide: r() * 20, bank: 0,
      }));
      list.push({ ...d, section, mesh, beat, birds, s0: 0, path: null });
    }
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(target());
    const ready = renderer.compileAsync(root, camera, scene);
    renderer.setRenderTarget(rt);
    await ready;
    root.userData.ready = true;
  };

  /** The route as a smooth closed curve, lifted over whatever stands within the flock's reach of it. */
  const lay = (f) => {
    const curve = new THREE.CatmullRomCurve3(f.route.map(([x, z, y]) => new THREE.Vector3(x, y, z)), true, "centripetal");
    curve.arcLengthDivisions = f.route.length * 24;
    const n = Math.round(curve.getLength() / STEP), pts = curve.getSpacedPoints(n);
    const x = Float32Array.from({ length: n }, (_, i) => pts[i].x), z = Float32Array.from({ length: n }, (_, i) => pts[i].z);
    const box = new THREE.Box3().setFromPoints(pts);
    let h = Float32Array.from({ length: n }, (_, i) => {
      let y = pts[i].y;
      for (let u = -1; u <= 1; u += 0.5) for (let v = -1; v <= 1; v += 0.5) y = Math.max(y, guard.need(x[i] + u * f.s, z[i] + v * f.s) + 2 + f.s * 0.35);
      return y;
    });
    const over = (r, fn) => h.map((_, i) => fn(Array.from({ length: 2 * r + 1 }, (_, k) => h[(i + k - r + n) % n])));
    h = over(4, (w) => Math.max(...w));
    for (let pass = 0; pass < 2; pass++) h = over(2, (w) => w.reduce((a, b) => a + b) / 5);
    const s = new Float32Array(n + 1);
    for (let i = 0; i < n; i++) s[i + 1] = s[i] + Math.hypot(x[(i + 1) % n] - x[i], z[(i + 1) % n] - z[i]);
    if (!f.path) f.s0 = -time * f.v;                       // the trip begins when its section is first there: by the scene
    if (!f.path) f.s0 += (f.from ?? 0) * s[n];
    f.path = { x, z, h, s, n, len: s[n] };
    f.ball = box.getBoundingSphere(new THREE.Sphere());
    f.ball.radius += f.s * 2 + 12;
  };
  const at = (P, d, out) => {
    d = ((d % P.len) + P.len) % P.len;
    let lo = 0, hi = P.n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.s[m] <= d) lo = m; else hi = m; }
    const k = (d - P.s[lo]) / (P.s[lo + 1] - P.s[lo]), b = (lo + 1) % P.n;
    return out.set(P.x[lo] + (P.x[b] - P.x[lo]) * k, P.h[lo] + (P.h[b] - P.h[lo]) * k, P.z[lo] + (P.z[b] - P.z[lo]) * k);
  };

  const p = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3();
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
  const update = (dt) => {
    if (!root.userData.ready || !guard.ready) return;
    time += dt;
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const f of list) {
      if (f.map !== guard.version && areas.isReady(f.section)) { lay(f); f.map = guard.version; }
      f.mesh.visible = !!f.path && camera.position.distanceTo(f.ball.center) - f.ball.radius < 260 && frustum.intersectsSphere(f.ball);
      if (!f.mesh.visible) continue;
      const lead = f.s0 + time * f.v;
      f.birds.forEach((q, i) => {
        const w = (k) => Math.sin(time * q.f[k] * 2 + q.p[k]);
        const d = lead - q.lag + w(0) * f.s * 0.3;
        at(f.path, d - 1.5, a); at(f.path, d + 1.5, b); at(f.path, d, p);
        let hx = b.x - a.x, hz = b.z - a.z; const l = Math.hypot(hx, hz) || 1; hx /= l; hz /= l;
        const off = q.side + w(1) * f.s * 0.28;
        p.x += -hz * off; p.z += hx * off; p.y += q.up + w(2) * f.s * 0.12;
        // bank into the bend
        at(f.path, d + 7, b);
        const turn = hx * (b.z - p.z + hx * off) - hz * (b.x - p.x - hz * off);
        q.bank += (THREE.MathUtils.clamp(turn * 0.11, -0.6, 0.6) - q.bank) * Math.min(1, dt * 2);
        // beat, faster when climbing; every so often a glide with the wings held out
        const cyc = (time + q.glide) % 11, glide = cyc < 2.2;
        if (!glide || Math.abs(q.beat - 0.55) > 0.05) q.beat = (q.beat + dt * q.rate) % 1;
        f.beat.array[i] = q.beat;
        E.set(q.bank, Math.atan2(-hz, hx), Math.atan2(b.y - a.y, 9) * 0.6, "YZX");
        M.compose(p, Q.setFromEuler(E), S.setScalar(q.size));
        f.mesh.setMatrixAt(i, M);
      });
      f.mesh.instanceMatrix.needsUpdate = true; f.beat.needsUpdate = true;
    }
  };
  return { root, load, update, flocks: list };
}
