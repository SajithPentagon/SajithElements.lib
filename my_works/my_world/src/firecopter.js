// The fire helicopter: while the summer wildfire burns, a red-and-white helicopter fights it with a bucket
// slung under it on a long line ("Bambi bucket").
//  - It flies to the nearest water, the pond in the meadow upwind of the fire, comes to a hover and dips the
//    bucket (splash), lifts it full and dripping, flies to the fire and makes a run along the head of the
//    fire, opening the bucket: a veil of water falls and drifts, steam rises where it lands and the
//    flames there die down for a while. Then back to the pond, again and again.
//  - The bucket hangs on a rope and swings like a pendulum behind the helicopter as it speeds up, slows
//    down and turns; the helicopter pitches and banks with its motion.
//  - It arrives when the fire starts and leaves when the fire is out (another season, or rain).
import * as THREE from "three";
import { YARD_Y, POND } from "./layout.js";
import { C as FIRE, edge } from "./wildfire.js";

const Y = YARD_Y;
const ROPE = 15;                      // long line, metres
const WATER_Y = Y - 0.35;             // pond surface
const SPAWN = new THREE.Vector3(-380, Y + 140, -40);    // where it comes from and goes back to (beyond the plant)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function createFireCopter({ assets, scene, seasons, height, wildfire }) {
  const root = new THREE.Group();
  root.name = "fire-helicopter";
  const ground = (x, z) => (inPond(x, z) ? WATER_Y : Y + height(x, z));
  const inPond = (x, z) => ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2 < 1;

  // ---- the pond (water, a muddy margin and reeds)
  {
    const shore = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x6d6450, roughness: 1 }));
    shore.rotation.x = -Math.PI / 2; shore.scale.set(POND.rx + 3, POND.rz + 3, 1); shore.position.set(POND.x, Y + 0.02, POND.z);
    shore.receiveShadow = true;
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x2f5a63, roughness: 0.12, metalness: 0.15, envMapIntensity: 0.8 }));
    water.rotation.x = -Math.PI / 2; water.scale.set(POND.rx, POND.rz, 1); water.position.set(POND.x, Y + 0.06, POND.z);
    water.receiveShadow = true;
    root.add(shore, water);
    const reeds = [];
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * Math.PI * 2, k = 0.92 + Math.random() * 0.2;
      const g = new THREE.ConeGeometry(0.05, 1 + Math.random() * 0.8, 4);
      g.translate(POND.x + Math.cos(a) * POND.rx * k, Y + 0.5, POND.z + Math.sin(a) * POND.rz * k);
      reeds.push(g);
    }
    const rm = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 1.3, 4), new THREE.MeshStandardMaterial({ color: 0x6f7f3a, roughness: 1 }), reeds.length);
    const m = new THREE.Matrix4();
    reeds.forEach((g, i) => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new THREE.Vector3()); rm.setMatrixAt(i, m.makeTranslation(c.x, c.y, c.z)); g.dispose(); });
    root.add(rm);
  }

  // ---- the helicopter: the airport's model, in fire-service red
  const M = assets.models;
  const heli = new THREE.Group();
  heli.rotation.order = "YZX";
  const body = M.helicopter.clone(true);
  body.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    if (o.material.name === "heli_paint") { o.material = o.material.clone(); o.material.color.setRGB(0.78, 0.08, 0.06); }
  });
  const rotor = M.heli_rotor.clone(true), tail = M.heli_tail_rotor.clone(true);
  rotor.position.set(0, 3.05, 0);
  const tailHub = new THREE.Group(); tailHub.position.set(-6.95, 2.9, -0.2); tailHub.add(tail);
  heli.add(body, rotor, tailHub);
  root.add(heli);

  // ---- the bucket on its line
  const bucket = new THREE.Group();
  const shell = new THREE.CylinderGeometry(0.85, 0.55, 1.3, 20, 1, true);
  const bucketMat = new THREE.MeshStandardMaterial({ color: 0xd8361d, roughness: 0.7, side: THREE.DoubleSide });
  const bm = new THREE.Mesh(shell, bucketMat); bm.position.y = 0.65; bm.castShadow = true;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.05, 6, 24), new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.6 }));
  band.rotation.x = Math.PI / 2; band.position.y = 1.3;
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.3, 0.25, 14), band.material); valve.position.y = -0.05;
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.8, 20), new THREE.MeshStandardMaterial({ color: 0x4a86a6, roughness: 0.1 }));
  fill.rotation.x = -Math.PI / 2; fill.position.y = 1.15;
  const lines = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; lines.push(new THREE.Vector3(Math.cos(a) * 0.85, 1.3, Math.sin(a) * 0.85), new THREE.Vector3(0, 2.6, 0)); }
  const spreader = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: 0x222222 }));
  bucket.add(bm, band, valve, fill, spreader);
  root.add(bucket);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 5), new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.8 }));
  rope.geometry.translate(0, 0.5, 0);
  root.add(rope);

  // ---- water spray and steam: camera-facing puffs (CPU-simulated, packed live-first)
  const MAX = 1400;
  const P = { pos: new Float32Array(MAX * 3), vel: new Float32Array(MAX * 3), age: new Float32Array(MAX), life: new Float32Array(MAX), kind: new Uint8Array(MAX), n: 0 };
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const aInfo = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("aPos", aPos); g.setAttribute("aInfo", aInfo);
  g.instanceCount = 0;
  const sprayU = { uLight: { value: 1 }, uFogColor: { value: new THREE.Color() }, uFogNear: { value: 100 }, uFogFar: { value: 600 } };
  const spray = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: sprayU, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aPos, aInfo;          // size, alpha, kind (0 water, 1 steam)
      varying vec2 vUv; varying float vA, vKind, vFog;
      uniform float uFogNear, uFogFar;
      void main() {
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec4 mv = viewMatrix * vec4(aPos + (right * position.x + up * position.y) * aInfo.x, 1.0);
        gl_Position = projectionMatrix * mv;
        vUv = uv; vA = aInfo.y; vKind = aInfo.z; vFog = smoothstep(uFogNear, uFogFar, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight; uniform vec3 uFogColor;
      varying vec2 vUv; varying float vA, vKind, vFog;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.2, 1.0, d)) * vA;
        if (a < 0.004) discard;
        vec3 col = mix(vec3(0.86, 0.92, 0.98), vec3(0.93, 0.93, 0.92), vKind) * uLight;
        gl_FragColor = vec4(mix(col, uFogColor, vFog * 0.8), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  spray.frustumCulled = false;
  spray.renderOrder = 5;
  root.add(spray);
  const emit = (x, y, z, vx, vy, vz, life, kind) => {
    if (P.n >= MAX) return;
    const i = P.n++;
    P.pos.set([x, y, z], i * 3); P.vel.set([vx, vy, vz], i * 3); P.age[i] = 0; P.life[i] = life; P.kind[i] = kind;
  };
  const kill = (i) => {
    const j = --P.n;
    if (i === j) return;
    P.pos.copyWithin(i * 3, j * 3, j * 3 + 3); P.vel.copyWithin(i * 3, j * 3, j * 3 + 3);
    P.age[i] = P.age[j]; P.life[i] = P.life[j]; P.kind[i] = P.kind[j];
  };

  // ---- flight state
  const pos = SPAWN.clone(), vel = new THREE.Vector3(), prevVel = new THREE.Vector3();
  let yaw = 0, pitch = 0, roll = 0, yawRate = 0, spin = 1;
  let state = "away", hold = 0, water = 0, dropT = null, runDir = new THREE.Vector3(1, 0, 0);
  const hook = new THREE.Vector3(), b = new THREE.Vector3(), bPrev = new THREE.Vector3();
  const resetBucket = () => { hook.copy(pos).y -= 0.2; b.copy(hook).y -= ROPE; bPrev.copy(b); };
  resetBucket();
  heli.visible = bucket.visible = rope.visible = false;
  let status = "";

  const goal = new THREE.Vector3(), tmp = new THREE.Vector3();
  /** Steer towards goal: arrive (slow to a stop) or pass through at speed. Returns the distance left. */
  const fly = (dt, gx, gy, gz, vmax, { arrive = true, acc = 3.2, cruise = null } = {}) => {
    goal.set(gx, gy, gz);
    const dx = gx - pos.x, dz = gz - pos.z, dh = Math.hypot(dx, dz);
    // keep cruising height until close in, then descend to the goal
    const wantY = cruise !== null && dh > 90 ? cruise : gy;
    tmp.set(dx, wantY - pos.y, dz);
    const dist = tmp.length();
    const sp = arrive ? Math.min(vmax, Math.sqrt(2 * acc * 0.8 * Math.max(0, dist - 0.5))) : vmax;
    if (dist > 1e-3) tmp.multiplyScalar(sp / dist);
    tmp.y = THREE.MathUtils.clamp(tmp.y, -6, 7);
    vel.lerp(tmp, Math.min(1, dt * 0.9));
    return Math.hypot(dh, gy - pos.y);
  };

  const update = (dt, time) => {
    const fire = wildfire.level;
    if (state === "away") {
      if (fire < 0.6) return;
      state = "toPond"; pos.copy(SPAWN); vel.set(20, 0, -12); resetBucket(); water = 0;
      heli.visible = bucket.visible = rope.visible = true;
    }
    if (fire < 0.3 && state !== "leave") { state = "leave"; status = "Fire helicopter returning to base"; }

    const pondY = WATER_Y + ROPE + 0.2;   // hover height that puts the bucket in the water
    if (state === "toPond") {
      status = "Fire helicopter heading to the pond for water";
      const d = fly(dt, POND.x, pondY, POND.z, 30, { cruise: Y + 55 });
      if (d < 2.5 && vel.length() < 2.5) { state = "fill"; hold = 0; }
    } else if (state === "fill") {
      status = "Fire helicopter filling its bucket at the pond";
      hold += dt;
      fly(dt, POND.x, pondY - Math.min(1, hold * 0.6) * 1.2, POND.z, 2);
      if (b.y < WATER_Y + 1.2) {
        water = Math.min(1, water + dt / 4);
        if (Math.random() < dt * 14) emit(b.x + (Math.random() - 0.5) * 2, WATER_Y + 0.3, b.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 2 + Math.random() * 3, (Math.random() - 0.5) * 2, 1.4, 0);
      }
      if (hold > 6.5) {
        // pick a run across the head of the fire, into the wind
        const a = (Math.random() - 0.5) * 1.1;
        const [tx, tz] = edge(a, 0.97);
        dropT = new THREE.Vector3(tx, 0, tz);
        runDir.set(tx - POND.x, 0, tz - POND.z).normalize();
        state = "climb";
      }
    } else if (state === "climb") {
      status = "Fire helicopter lifting a full bucket";
      fly(dt, POND.x + runDir.x * 10, Y + 42, POND.z + runDir.z * 10, 6);
      if (pos.y > Y + 36) state = "toFire";
    } else if (state === "toFire") {
      status = "Fire helicopter flying to the fire";
      const runY = Y + height(dropT.x, dropT.z) + ROPE + 32;
      const sx = dropT.x - runDir.x * 55, sz = dropT.z - runDir.z * 55;
      const d = fly(dt, sx, runY, sz, 26, { arrive: false, cruise: Y + 48 });
      if (d < 14) state = "drop";
    } else if (state === "drop") {
      const runY = Y + height(dropT.x, dropT.z) + ROPE + 32;
      fly(dt, dropT.x + runDir.x * 80, runY, dropT.z + runDir.z * 80, 13, { arrive: false });
      // open the bucket once over the fire's edge
      const along = (pos.x - dropT.x) * runDir.x + (pos.z - dropT.z) * runDir.z;
      if (along > -22 && water > 0) {
        status = "Fire helicopter dropping water on the fire";
        water = Math.max(0, water - dt / 3);
        for (let k = 0; k < 260 * dt; k++) {
          const a = Math.random() * Math.PI * 2, rr = Math.random() * 0.45;
          emit(b.x + Math.cos(a) * rr, b.y - 0.1, b.z + Math.sin(a) * rr,
            (b.x - bPrev.x) / dt * 0.85 + (Math.random() - 0.5) * 1.6, -3 - Math.random() * 2, (b.z - bPrev.z) / dt * 0.85 + (Math.random() - 0.5) * 1.6, 6, 0);
        }
        if (water <= 0) wildfire.douse(dropT.x + runDir.x * 10, dropT.z + runDir.z * 10, 20);
      }
      if (along > 70) state = "toPond";
    } else if (state === "leave") {
      fly(dt, SPAWN.x, SPAWN.y, SPAWN.z, 34, { arrive: false, cruise: Y + 90 });
      if (pos.distanceTo(SPAWN) < 40 || fire < 0.01 && pos.distanceTo(FIRE_V) > 900) {
        state = "away"; heli.visible = bucket.visible = rope.visible = false; status = ""; P.n = 0;
      }
    }
    // dripping while full
    if (water > 0.05 && state !== "fill" && Math.random() < dt * 10) emit(b.x, b.y - 0.1, b.z, 0, -1, 0, 3, 0);

    // ---- integrate the helicopter, then orient it from its motion
    pos.addScaledVector(vel, dt);
    const sp = Math.hypot(vel.x, vel.z);
    const acc = tmp.copy(vel).sub(prevVel).divideScalar(Math.max(dt, 1e-3));
    prevVel.copy(vel);
    const want = sp > 3 ? Math.atan2(-vel.z, vel.x) : state === "fill" || state === "climb" ? Math.atan2(-runDir.z, runDir.x) : yaw;
    const dy = angDiff(yaw, want) * Math.min(1, dt * 1.4);
    yaw += dy;
    yawRate += (dy / Math.max(dt, 1e-3) - yawRate) * Math.min(1, dt * 3);
    const fx = Math.cos(yaw), fz = -Math.sin(yaw);
    const aFwd = acc.x * fx + acc.z * fz;
    pitch += (THREE.MathUtils.clamp(-sp * 0.0075 - aFwd * 0.035, -0.32, 0.14) - pitch) * Math.min(1, dt * 2);
    roll += (THREE.MathUtils.clamp(-yawRate * sp * 0.025, -0.45, 0.45) - roll) * Math.min(1, dt * 2);
    const hover = state === "fill" ? Math.sin(time * 1.3) * 0.15 : 0;
    heli.position.set(pos.x, pos.y + hover, pos.z);
    heli.rotation.set(roll, yaw, pitch);
    rotor.rotation.y += dt * 40 * spin;
    tail.rotation.z += dt * 95 * spin;

    // ---- bucket: a damped pendulum on the line, hanging from the belly hook
    heli.updateMatrixWorld();
    hook.set(0, 0.25, 0).applyMatrix4(heli.matrixWorld);
    const bx = b.x, by = b.y, bz = b.z;
    const damp = state === "fill" && b.y < WATER_Y + 1.5 ? 0.9 : 0.985;
    b.x += (b.x - bPrev.x) * damp; b.y += (b.y - bPrev.y) * damp - 9.8 * dt * dt; b.z += (b.z - bPrev.z) * damp;
    bPrev.set(bx, by, bz);
    tmp.copy(b).sub(hook);
    if (tmp.length() > ROPE) b.copy(hook).addScaledVector(tmp.normalize(), ROPE);
    const gy = ground(b.x, b.z) + (inPond(b.x, b.z) ? -0.9 : 0.1);
    if (b.y < gy) b.y = gy;
    tmp.copy(hook).sub(b);
    const len = tmp.length();
    bucket.position.copy(b);
    bucket.quaternion.setFromUnitVectors(UP, tmp.normalize());
    rope.position.copy(b).addScaledVector(tmp, 2.6);
    rope.quaternion.setFromUnitVectors(UP, tmp);
    rope.scale.set(1, Math.max(0.1, len - 2.6), 1);
    fill.visible = water > 0.02;
    fill.position.y = 0.25 + 0.9 * water;
  };

  const UP = new THREE.Vector3(0, 1, 0);
  const FIRE_V = new THREE.Vector3(FIRE.x, Y, FIRE.z);
  let time = 0;
  return {
    root,
    get status() { return status; },
    get state() { return state; },
    get water() { return water; },
    get heli() { return heli; },
    get runDir() { return runDir; },
    update(dt) {
      time += dt;
      update(dt, time);
      // particles: water falls, drags and spreads into a veil; steam rises where it lands
      const day = seasons.light.day;
      sprayU.uLight.value = 0.25 + 0.75 * day;
      const fog = scene.fog;
      sprayU.uFogColor.value.copy(fog.color); sprayU.uFogNear.value = fog.near; sprayU.uFogFar.value = fog.far;
      for (let i = P.n - 1; i >= 0; i--) {
        P.age[i] += dt;
        if (P.age[i] > P.life[i]) { kill(i); continue; }
        const k = i * 3;
        if (P.kind[i] === 0) {
          P.vel[k + 1] -= 9.8 * dt;
          const drag = Math.exp(-dt * 0.9);
          P.vel[k] *= drag; P.vel[k + 2] *= drag; P.vel[k + 1] = Math.max(P.vel[k + 1] * Math.exp(-dt * 0.25), -14);
        } else {
          P.vel[k + 1] = 1.6;
        }
        P.pos[k] += P.vel[k] * dt; P.pos[k + 1] += P.vel[k + 1] * dt; P.pos[k + 2] += P.vel[k + 2] * dt;
        if (P.kind[i] === 0 && P.pos[k + 1] < ground(P.pos[k], P.pos[k + 2]) + 0.3) {
          const x = P.pos[k], z = P.pos[k + 2];
          kill(i);
          if (!inPond(x, z) && Math.random() < 0.08) emit(x, ground(x, z) + 1, z, 0, 1.6, 0, 7, 1);
        }
      }
      for (let i = 0; i < P.n; i++) {
        const a = P.age[i] / P.life[i];
        aPos.array.set(P.pos.subarray(i * 3, i * 3 + 3), i * 3);
        if (P.kind[i] === 0) aInfo.array.set([0.7 + Math.min(1, P.age[i] / 1.4) * 4.5, 0.5 * (1 - a * a), 0], i * 3);
        else aInfo.array.set([4 + a * 12, 0.3 * Math.sin(Math.PI * Math.min(1, a * 1.3)), 1], i * 3);
      }
      g.instanceCount = P.n;
      aPos.needsUpdate = aInfo.needsUpdate = true;
    },
  };
}
