// The world in areas: the opening section is prepared behind the loader; each other one is loaded when it is first
// entered, and only what the camera can see is drawn.
//  - Picked from the menu, or come into across its border, a section loads under a blurred still of the scene.
//  - Loading is: compile its materials (the GPU driver works in parallel), send its textures and meshes to the graphics
//    card. Only then does it appear, so nothing stalls later.
//  - An area out of view, or wholly lost in the haze, is skipped. So is every pool of moving things (aircraft, cars,
//    pallets…) with none in view.
import * as THREE from "three";

const LAYER = 10;          // warm-up draws see only the meshes on this layer (and the lights)
const SLICE = 60;          // ms of loading between two frames of the loading note

export function createAreas({ scene, renderer, camera, target, areas, onLoaded = () => {} }) {
  for (const a of areas) { a.ready = a.staged !== true; a.off = null; }
  scene.traverse((o) => { if (o.isLight) o.layers.enable(LAYER); });

  // ---------------------------------------------------------------- moving pools
  const pools = [];
  scene.traverse((o) => {
    const p = o.userData.asset;
    if (!p) return;
    let r = 0;
    for (const im of p.meshes) { if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere(); const s = im.geometry.boundingSphere; r = Math.max(r, s.center.length() + s.radius); }
    pools.push({ group: o, meshes: p.meshes, count: p.count, r, area: areas.find((a) => a.pools?.().includes(o)) });
  });

  // ---------------------------------------------------------------- what is in view
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere(), M = new THREE.Matrix4();
  const show = (a, on) => {
    if (on && a.off) { for (const o of a.off) o.visible = true; a.off = null; }
    else if (!on && !a.off) { a.off = a.roots().filter((o) => o.visible); for (const o of a.off) o.visible = false; }
  };
  let held = 0;
  const update = () => {
    if (held) return;
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position, px = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)), fog = scene.fog.far;
    for (const a of areas) {
      const d = eye.distanceTo(a.center) - a.radius;
      ball.set(a.center, a.radius + 30);                                  // the margin keeps shadows that fall into view
      show(a, a.ready && d < Math.min(a.reach ?? 1e9, fog) && frustum.intersectsSphere(ball));
    }
    for (const p of pools) {
      const im = p.meshes[0];
      let on = false, live = 0;
      if (im) for (let i = 0; i < p.count; i++) {
        const e = im.instanceMatrix.array, k = i * 16;
        if (e[k + 13] < -40) continue;
        live = i + 1;
        if (on || p.area?.ready === false) continue;
        ball.center.set(e[k + 12], e[k + 13], e[k + 14]);
        const d = eye.distanceTo(ball.center);
        ball.radius = p.r * 1.3 + 6;
        on = d - p.r < fog && (p.r * px) / Math.max(d, 0.1) > 1 && frustum.intersectsSphere(ball);
      }
      p.group.visible = on;
      for (const m of p.meshes) m.count = live;
    }
  };

  // ---------------------------------------------------------------- bringing areas in
  const tiny = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const eye = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
  eye.position.set(150, 900, 0); eye.lookAt(150, 0, -60); eye.updateMatrixWorld();
  eye.layers.set(LAYER);
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
  /** Draw a few meshes into a 4 × 4 px target: that sends their geometry and textures to the graphics card. */
  const upload = (list, a) => {
    const was = list.map((o) => o.frustumCulled), sh = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, rt = renderer.getRenderTarget();
    const off = a.off, hid = pools.filter((p) => p.area === a && !p.group.visible); show(a, true);
    for (const p of hid) p.group.visible = true;
    for (const o of list) { o.layers.enable(LAYER); o.frustumCulled = false; }
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(tiny);
    renderer.render(scene, eye);
    renderer.setRenderTarget(rt);
    renderer.shadowMap.autoUpdate = sh; renderer.shadowMap.needsUpdate = need;
    list.forEach((o, i) => { o.layers.disable(LAYER); o.frustumCulled = was[i]; });
    if (off) show(a, false);
    for (const p of hid) p.group.visible = false;
  };
  const bring = async (a, step) => {
    const meshes = [], maps = new Set();
    for (const root of [...a.roots(), ...(a.pools?.() ?? [])]) root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh) return;
      meshes.push(o);
      for (const m of [].concat(o.material)) for (const v of Object.values(m)) if (v?.isTexture && !v.isRenderTargetTexture && v.image) maps.add(v);
    });
    const seen = new Set(), all = [];
    for (const o of meshes) {
      const k = [].concat(o.material).map((m) => m.uuid).join() + o.isInstancedMesh + !!o.instanceColor + o.receiveShadow + Object.keys(o.geometry.attributes);
      if (seen.has(k)) continue;
      seen.add(k);
      renderer.setRenderTarget(target());                                                 // the output format is part of the shader
      all.push(renderer.compileAsync(o, camera, scene));                                  // side by side, in the driver's own threads
      renderer.setRenderTarget(null);
    }
    let k = 0;
    await Promise.all(all.map((d) => d.then(() => step(0.6 * (++k / all.length)))));
    let t0 = performance.now(), i = 0;
    for (const t of maps) {
      renderer.initTexture(t);
      if (performance.now() - t0 > SLICE) { step(0.6 + 0.2 * (i / maps.size)); await nextFrame(); t0 = performance.now(); }
      i++;
    }
    let n = 64;
    for (i = 0; i < meshes.length;) {
      t0 = performance.now();
      upload(meshes.slice(i, i + n), a);
      i += n;
      const ms = performance.now() - t0;
      n = Math.max(2, Math.min(400, ms > SLICE ? n >> 1 : n * 2));
      step(0.8 + 0.2 * Math.min(1, i / meshes.length));
      await nextFrame();
    }
    a.ready = true;
  };
  const isReady = (section) => areas.every((a) => a.section !== section || a.ready);
  let busy = null;
  /** Load a section; progress(0…1). Loads run one after another. */
  const load = async (section, progress = () => {}) => {
    while (busy) await busy;
    const left = areas.filter((a) => a.section === section && !a.ready);
    if (!left.length) return;
    busy = (async () => { for (const [i, a] of left.entries()) await bring(a, (k) => progress((i + k) / left.length)); })();
    try { await busy; } finally { busy = null; }
    onLoaded(section);
  };

  /** The section the camera has come into and stayed in for a moment, if it is not loaded yet. */
  let stay = 0, inside = null;
  const entered = (dt) => {
    let now = null;
    for (const a of areas) if (!a.ready && a.enter && Math.hypot(camera.position.x - a.center.x, camera.position.z - a.center.z) < a.enter) now = a.section;
    stay = now && now === inside ? stay + dt : 0;
    inside = now;
    return !busy && stay > 0.25 ? now : null;
  };

  return {
    update,
    list: areas,
    isReady, load, entered,
    /** Everything shown (whatever the view) until the returned function is called. */
    reveal() {
      held++;
      const offs = areas.filter((a) => a.off && a.ready), hid = pools.filter((p) => !p.group.visible && p.area?.ready !== false);
      for (const a of offs) show(a, true);
      return () => { for (const a of offs) show(a, false); for (const p of hid) p.group.visible = false; held--; };
    },
  };
}
