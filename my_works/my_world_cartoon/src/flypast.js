// The end of the Virtual Tour: three fighter jets come out of the sky, dive over the island beneath the view, pull up towards the
// camera and pass it, one on either side and one just below. They fly in the frame of the view they are started in.
import * as THREE from "three";

const WAY = 3.1, FAR = 1300, SKY = 368, LATE = 0.35;           // seconds from the distance to the camera; metres ahead and up where they appear; speed at the camera against the average (it is seen better)
const GONE = 1.3;                                  // seconds until the last of its vapour is past too
const PULL = 280;                                    // metres before the camera at which they start to pull up
/** Side at the start; metres it flies beneath the view; side and height as it passes the camera; delay; how far it banks. */
const JETS = [
  { x0: 0, low: 32, x: 0, y: -6.5, wait: 0, roll: 0 },
  { x0: -190, low: 46, x: -13, y: -1.5, wait: 0.28, roll: 0.75 },
  { x0: 190, low: 46, x: 13, y: -1.5, wait: 0.5, roll: -0.75 },
];

export function createFlypast({ assets, scene, camera, renderer, target }) {
  const root = new THREE.Group();
  root.name = "flypast"; root.userData.noCollide = true; root.visible = false;
  const fire = new THREE.ShaderMaterial({                                                     // afterburner: white-blue at the nozzle, orange and thinning out behind
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying float vK, vEdge; void main() { vK = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vEdge = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying float vK, vEdge; void main() { float k = 1.0 - vK, a = pow(1.0 - k, 1.5) * smoothstep(0.05, 0.75, vEdge); gl_FragColor = vec4(mix(vec3(1.0, 0.36, 0.08), vec3(1.0, 0.86, 0.72), pow(1.0 - k, 2.5)) * a * 1.5, 1.0); }",
  });
  const vapour = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec2 vUv; void main() { float a = pow(1.0 - vUv.x, 1.6) * smoothstep(0.0, 0.06, vUv.x) * (1.0 - abs(vUv.y * 2.0 - 1.0)) * 0.55; gl_FragColor = vec4(vec3(0.93, 0.96, 0.98), a); }",
  });
  // the landing light, by which they are seen from far off
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  { const g = cv.getContext("2d"), s = g.createRadialGradient(32, 32, 0, 32, 32, 32); s.addColorStop(0, "#fff"); s.addColorStop(0.18, "rgba(255,250,235,0.85)"); s.addColorStop(0.5, "rgba(255,240,210,0.16)"); s.addColorStop(1, "rgba(255,240,210,0)"); g.fillStyle = s; g.fillRect(0, 0, 64, 64); }
  const beam = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: new THREE.Color(2.2, 2.1, 1.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const strip = (len, w) => { const g = new THREE.PlaneGeometry(len, w).translate(-len / 2, 0, 0), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); return g; };
  const flame = new THREE.ConeGeometry(0.42, 6.5, 24, 6, true).rotateZ(Math.PI / 2);
  { const u = flame.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); }
  const jets = JETS.map((j) => {
    const g = assets.parts("jet_rafale").body, box = new THREE.Box3().setFromObject(g), back = box.min.x;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.noCollide = true; } });
    const mid = (box.min.y + box.max.y) * 0.5, body = new THREE.Group();
    g.position.y = -mid; body.add(g);
    for (const z of [-0.42, 0.42]) {
      const f = new THREE.Mesh(flame, fire); f.position.set(back - 2.6, 0, z); f.renderOrder = 8; body.add(f);
    }
    for (const s of [-1, 1]) for (const flat of [0, 1]) { const t = new THREE.Mesh(strip(150, 0.7), vapour); t.rotation.x = flat * Math.PI / 2; t.position.set(back * 0.55, 0, s * box.max.z * 0.96); t.renderOrder = 7; body.add(t); }
    const lamp = new THREE.Sprite(beam); lamp.position.set(box.max.x * 0.45, -0.9, 0); lamp.renderOrder = 9; body.add(lamp);
    body.traverse((o) => { o.userData.noCollide = true; });
    root.add(body);
    return { ...j, body, lamp };
  });
  scene.add(root);

  const frame = new THREE.Matrix4(), X = new THREE.Vector3(), Yv = new THREE.Vector3(), Z = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0);
  const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  /** Where a jet is, s seconds after it set out: right, up and back of the view. */
  const place = (j, s, out) => {
    const u = s / WAY, z = u < 1 ? -FAR + FAR * u * (2 - LATE - (1 - LATE) * u) : FAR * LATE * (u - 1);
    return out.set(j.x + (j.x0 - j.x) * ease((-z - 60) / (FAR - 60)), z < 0 ? j.y - j.low * ease(-z / PULL) + (SKY + j.low) * ease((-z - PULL * 0.6) / (FAR - PULL * 0.6)) : j.y + z * 0.1, z);
  };
  let t = -1, fresh = false;                        // fresh: the view they fly in is still to be taken
  return {
    root,
    /** Ready to be drawn without a hitch. */
    load() { const rt = renderer.getRenderTarget(); renderer.setRenderTarget(target()); const p = renderer.compileAsync(root, camera, scene); renderer.setRenderTarget(rt); return p; },
    start() { t = 0; fresh = true; },
    get flying() { return t >= 0; },
    update(dt) {
      if (t < 0) return;
      if (fresh) { fresh = false; camera.updateMatrixWorld(); frame.copy(camera.matrixWorld); root.visible = true; }
      t += dt;
      frame.extractBasis(X, Yv, Z);
      let any = false;
      for (const j of jets) {
        const s = t - j.wait;
        j.body.visible = s > 0 && s < WAY + GONE;
        any ||= s < WAY + GONE;
        if (!j.body.visible) continue;
        place(j, s, a).applyMatrix4(frame); place(j, s + 0.02, b).applyMatrix4(frame);
        j.body.position.copy(a);
        j.lamp.scale.setScalar(Math.max(1.4, a.distanceTo(camera.position) * 0.022)); j.lamp.visible = s < WAY;
        // nose along the way (+x), its back up in the view, rolled into the break
        b.sub(a).normalize(); up.copy(Yv).addScaledVector(b, -Yv.dot(b)).normalize(); Z.crossVectors(b, up);
        const roll = j.roll * Math.min(1, Math.max(0, (s - WAY + 1.0) / 0.8));
        j.body.quaternion.setFromRotationMatrix(M.makeBasis(b, up, Z)).multiply(q.setFromAxisAngle(AX, -roll));
      }
      if (!any) { t = -1; root.visible = false; }
    },
  };
}
