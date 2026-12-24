// Smoke from the tyres of a landing aircraft: the wheels hang still until they meet the runway, and for a moment, until
// they turn as fast as the aircraft rolls, the rubber burns. First under the main wheels, then under the nose wheel.
import * as THREE from "three";
import { puffTexture } from "./wildfire.js";

const MAX = 320;
const SPIN_UP = 0.6;                                             // seconds the tyres smoke for

/** Where the wheels stand, read from the gear model (metres, nose along +X): nose wheels, left and right main wheels. */
export function wheelSpots(gear) {
  const v = new THREE.Vector3(), low = [];
  gear.updateWorldMatrix(true, true);
  const inv = gear.matrixWorld.clone().invert();
  gear.traverse((o) => {
    const a = o.isMesh && o.geometry.attributes.position;
    for (let i = 0; a && i < a.count; i++) if (v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv).y < 0.25) low.push([v.x, v.z]);
  });
  if (!low.length) return [];
  const xs = low.map((p) => p[0]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  const spot = (list) => {
    if (!list.length) return null;
    const c = (k) => { const l = list.map((p) => p[k]); return (Math.min(...l) + Math.max(...l)) / 2; };
    return { x: c(0), z: c(1) };
  };
  return [spot(low.filter((p) => p[0] > mid)), ...[-1, 1].map((s) => spot(low.filter((p) => p[0] <= mid && p[1] * s > 0)))]
    .map((p, i) => p && { ...p, nose: i === 0 }).filter(Boolean);
}

export function createTyreSmoke({ root, scene, y: Y }) {
  const pos = new Float32Array(MAX * 3), vel = new Float32Array(MAX * 3), par = new Float32Array(MAX * 4);   // par: age, life, size, turn
  let n = 0;
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aInfo = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("aPos", aPos); g.setAttribute("aInfo", aInfo);
  g.instanceCount = 0;
  const U = { uMap: { value: puffTexture() }, uGround: { value: Y }, uLight: { value: 1 }, uFogColor: { value: new THREE.Color() }, uFogNear: { value: 100 }, uFogFar: { value: 600 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aPos, aInfo;          // size, alpha, turn
      varying vec2 vUv; varying float vA, vFog, vH, vTop;
      uniform float uFogNear, uFogFar;
      void main() {
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = aPos + (right * position.x + up * position.y) * aInfo.x;
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        float c = cos(aInfo.z), s = sin(aInfo.z);
        vUv = mat2(c, s, -s, c) * position.xy + 0.5;
        vA = aInfo.y; vH = w.y; vTop = position.y + 0.5; vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uLight, uGround; uniform vec3 uFogColor;
      varying vec2 vUv; varying float vA, vFog, vH, vTop;
      void main() {
        float a = texture2D(uMap, vUv).r * vA * smoothstep(0.0, 0.5, vH - uGround);     // no hard line where it meets the runway
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.50, 0.51, 0.54), vec3(0.86, 0.87, 0.89), vTop) * uLight;
        gl_FragColor = vec4(mix(col, uFogColor, vFog * 0.8), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = "tyre-smoke";
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  root.add(mesh);

  const R = (a) => (Math.random() - 0.5) * 2 * a;
  const emit = (x, z, vx, vz, size, life) => {
    if (n >= MAX) return;
    pos.set([x, Y + 0.25, z], n * 3); vel.set([vx, 0.5 + Math.random() * 1.1, vz], n * 3); par.set([0, life, size, Math.random() * 6.28], n * 4);
    n++;
  };

  return {
    mesh,
    get count() { return n; },
    /** One aircraft, once per step. `spots`: see wheelSpots; m: how it moves (x, z, yaw, alt, pitch, v). */
    watch(p, spots, dt) {
      const m = p.m, k = p.kind === "dc8" ? 1.5 : 1, fx = Math.cos(m.yaw), fz = -Math.sin(m.yaw);
      p.tyres ??= spots.map(() => ({ up: false, burn: 0 }));
      spots.forEach((w, i) => {
        const t = p.tyres[i], h = m.alt + w.x * Math.sin(m.pitch);          // how high this wheel is
        if (h > 0.2) t.up = true;
        else if (t.up && h < 0.06) { t.up = false; if (p.gearDown && m.v > 12) t.burn = SPIN_UP; }
        if (t.burn <= 0) return;
        const fresh = t.burn === SPIN_UP, power = t.burn / SPIN_UP, size = k * (w.nose ? 0.65 : 1);
        const many = (fresh ? 7 : 0) + dt * 75 * power, c = Math.floor(many + Math.random());
        for (let j = 0; j < c; j++) {
          const back = w.x - Math.random() * m.v * dt, drag = m.v * (0.12 + Math.random() * 0.22);      // drawn along behind the wheel
          emit(m.x + fx * back - fz * w.z + R(0.25), m.z + fz * back + fx * w.z + R(0.25), fx * drag + R(1.1), fz * drag + R(1.1), size * (0.8 + Math.random() * 0.5), 1.5 + Math.random() * 1.4);
        }
        t.burn -= dt;
      });
    },
    step(dt) {
      const slow = Math.exp(-dt * 1.7);
      for (let i = 0; i < n; i++) {
        const a = i * 3, b = i * 4;
        if ((par[b] += dt) >= par[b + 1]) {
          n--;
          pos.copyWithin(a, n * 3, n * 3 + 3); vel.copyWithin(a, n * 3, n * 3 + 3); par.copyWithin(b, n * 4, n * 4 + 4);
          i--; continue;
        }
        vel[a] *= slow; vel[a + 2] *= slow; vel[a + 1] *= Math.exp(-dt * 0.6);
        pos[a] += (vel[a] + 0.5) * dt; pos[a + 1] += vel[a + 1] * dt; pos[a + 2] += vel[a + 2] * dt;       // 0.5: a light wind
      }
    },
    draw(night) {
      g.instanceCount = n;
      if (!n) return;
      for (let i = 0; i < n; i++) {
        const b = i * 4, k = par[b] / par[b + 1], size = par[b + 2] * (0.7 + 3.4 * Math.sqrt(k));
        aPos.array.set([pos[i * 3], pos[i * 3 + 1] + size * 0.22, pos[i * 3 + 2]], i * 3);
        aInfo.array.set([size, 0.5 * Math.min(1, k * 14) * (1 - k) ** 1.4, par[b + 3] + k * 0.6], i * 3);
      }
      aPos.needsUpdate = aInfo.needsUpdate = true;
      U.uLight.value = 1 - 0.86 * night;
      if (scene.fog) { U.uFogColor.value.copy(scene.fog.color); U.uFogNear.value = scene.fog.near; U.uFogFar.value = scene.fog.far; }
    },
  };
}
