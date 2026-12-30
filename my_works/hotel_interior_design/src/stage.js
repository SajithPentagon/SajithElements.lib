// Loads the places, gives them their surfaces and light, and draws the one you are in: mirror, picture, bloom.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"; import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js"; import { RenderPass } from "three/addons/postprocessing/RenderPass.js"; import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js"; import { OutputPass } from "three/addons/postprocessing/OutputPass.js"; import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { createLibrary, SURFACES } from "./materials.js"; import { createMirror } from "./mirror.js"; import { createCity } from "./city.js"; import { PLACES } from "./places.js"; import { floorUniforms } from "./floors.js"; import { garden, lobbyGarden, lawnTrees, cars } from "./garden.js";

const PICTURES = [...new Set([...Object.values(SURFACES).flatMap((s) => [s.map, s.nor]), "onyx", "rooms", "sky", "city", "city_e"].filter(Boolean))];
export async function createStage(canvas, progress) {
  const phone = matchMedia("(pointer: coarse)").matches, renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  let ratio = Math.min(devicePixelRatio, phone ? 1.5 : 1.75); renderer.setPixelRatio(ratio); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
  const camera = new THREE.PerspectiveCamera(50, 1, 0.08, 2500), names = Object.keys(PLACES), light = await (await fetch("models/light.json")).json();
  let done = 0; const total = PICTURES.length + (names.length + names.filter((n) => PLACES[n].stack).length) * 2 + 6, step = (x) => (progress(++done / total), x), image = new THREE.TextureLoader(), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const picture = (n) => image.loadAsync(`textures/${n}.webp`).then(step), textures = {}, models = {}, lights = {};
  const stacks = names.flatMap((n) => (PLACES[n].stack ? [PLACES[n].stack.model] : []));
  const PROPS = ["palm", "tree", "shrub", "reed", "car_sedan", "car_suv"], props = {};
  await Promise.all([...PROPS.map((n) => gl.loadAsync(`models/${n}.glb`).then((g) => { props[n] = step(g.scene); })), ...PICTURES.map(async (n) => { textures[n] = await picture(n); }), ...[...names, ...stacks].flatMap((n) => [gl.loadAsync(`models/${n}.glb`).then((g) => { models[n] = step(g.scene); }), picture(`${n}_light`).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.channel = 1; t.anisotropy = 4; lights[n] = t; })])]);
  const library = createLibrary({ textures, anisotropy: Math.min(8, renderer.capabilities.getMaxAnisotropy()) }), mirror = createMirror(renderer, phone ? 512 : 1024), pmrem = new THREE.PMREMGenerator(renderer), places = {};
  textures.sky.colorSpace = THREE.SRGBColorSpace; textures.sky.mapping = THREE.EquirectangularReflectionMapping;
  const skyLight = pmrem.fromEquirectangular(textures.sky).texture;

  for (const n of names) {
    const P = PLACES[n], scene = new THREE.Scene(), root = models[n], box = P.box ?? [[-1e3, -1e3, -1e3], [1e3, 1e3, 1e3]];
    scene.background = textures.sky; scene.backgroundRotation.y = scene.environmentRotation.y = P.sun * Math.PI; scene.backgroundIntensity = P.skyLight ?? 0.9;
    const uniforms = { uMean: { value: 1.2 }, uBoxMin: { value: new THREE.Vector3(...box[0]) }, uBoxMax: { value: new THREE.Vector3(...box[1]) }, uProbe: { value: new THREE.Vector3(...(P.probe ?? [0, 5, 0])) }, uMirror: { value: mirror.target.texture }, uMirrorM: { value: mirror.matrix }, uMirrorY: { value: P.mirrorY ?? 0 }, uMirrorBend: { value: P.bend }, uMirrorBlur: { value: P.blur }, ...(P.stack ? floorUniforms() : {}) };
    const place = { light: lights[n], lightScale: light[n], uniforms, room: !!P.box, mirrors: P.mirrors, probe: null, glow: P.glow }, made = {};
    root.traverse((o) => { if (!o.isMesh) return; const k = o.material.name; o.material = made[k] ??= library(k, place); o.frustumCulled = false; if (o.material.transparent) o.renderOrder = k === "sheer" ? 2 : 3; if (!o.geometry.attributes.uv1) o.material.lightMap = null; });
    scene.add(root);
    if (P.stack) {      // storeys that are all alike: one model, many times, each a little brighter or darker
      const { model, count, base, rise } = P.stack, g = models[model], own = { ...place, light: lights[model], lightScale: light[model] }, M = new THREE.Matrix4(), C = new THREE.Color(), mats = {}; g.updateMatrixWorld(true);
      g.traverse((o) => { if (!o.isMesh) return; const k = o.material.name, m = (mats[k] ??= library(k, own)); made[model + k] = m; if (!o.geometry.attributes.uv1) m.lightMap = null; if (m.lightMap && !m.userData.warm) { m.userData.warm = 1; m.color.multiply(C.setRGB(1, 0.8, 0.56)); } const im = new THREE.InstancedMesh(o.geometry, m, count); im.frustumCulled = false; if (m.transparent) im.renderOrder = k === "sheer" ? 2 : 3; for (let i = 0; i < count; i++) { im.setMatrixAt(i, M.makeTranslation(0, base + rise * i, 0).multiply(o.matrixWorld)); im.setColorAt(i, C.setScalar(m.transparent ? 1 : 0.86 + 0.24 * ((i * 0.618) % 1))); } scene.add(im); });
    }
    const city = createCity({ name: n, P, textures, palm: props.palm, plants: n === "hotel" ? garden(props) : n === "lobby" ? lobbyGarden(props) : lawnTrees(props) }); scene.add(city); city.userData.high = P.high; if (n === "hotel") scene.add(cars(props, skyLight));
    places[n] = { name: n, city, scene, root, made, uniforms, P, ready: false };
  }
  /** What the surfaces of a room mirror: a picture all round from its middle, taken twice so that metal is there the second time. */
  function takeProbe(p) {
    const all = Object.values(p.made).filter((m) => m.isMeshStandardMaterial), rot = new THREE.Euler(0, p.P.sun * Math.PI, 0);
    if (!p.P.box) for (const m of all) { m.envMap = skyLight; m.envMapRotation.copy(rot); m.needsUpdate = true; }
    else {
      const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.1, 2000, rt); cam.position.set(...p.P.probe); const floor = p.P.mirrors.map((k) => p.made[k]).filter(Boolean);
      for (const m of floor) { delete m.defines.MIRROR; m.needsUpdate = true; } let last = null, tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
      for (let i = 0; i < 3; i++) { cam.update(renderer, p.scene); const map = pmrem.fromCubemap(rt.texture).texture; for (const m of all) { m.envMap = map; m.needsUpdate = true; } last?.dispose(); last = map; }
      for (const m of floor) { m.defines.MIRROR = 1; m.needsUpdate = true; } rt.dispose(); renderer.toneMapping = tone;
    }
    p.ready = true;
  }

  const size = new THREE.Vector2(), target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), composer = new EffectComposer(renderer, target), view = new RenderPass(null, camera), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.6, 1.0);
  const finish = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uT: { value: 0 } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D tDiffuse; uniform float uT; varying vec2 vUv; void main() { vec4 c = texture2D(tDiffuse, vUv); vec2 d = vUv - 0.5; c.rgb *= 1.0 - dot(d, d) * 0.42; c.rgb += (fract(sin(dot(vUv + uT, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012; gl_FragColor = c; }" });
  composer.addPass(view); composer.addPass(bloom); composer.addPass(new OutputPass()); composer.addPass(finish);
  const stage = {
    renderer, camera, places, current: null, mirrorOn: true,
    show(n) { const p = places[n]; if (!p.ready) takeProbe(p); stage.current = p; view.scene = p.scene; renderer.toneMappingExposure = p.P.exposure; stage.resize(); },
    resize() { const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 66 : (stage.current?.P.fov ?? 54); camera.updateProjectionMatrix(); renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); renderer.getDrawingBufferSize(size); },
    setRatio(k) { ratio = k; stage.resize(); }, get ratio() { return ratio; },
    render(t) { const p = stage.current; if (!p) return; renderer.info.reset(); camera.updateMatrixWorld(); if (stage.mirrorOn) { const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; mirror.render(p.scene, camera, p.P.mirrorY ?? 0, (p.plain ??= (() => { const l = []; p.scene.traverse((o) => o.userData.noMirror && l.push(o)); return l; })())); renderer.toneMapping = tone; } finish.uniforms.uT.value = (t * 0.001) % 1; composer.render(); },
  };
  stage.resize(); addEventListener("resize", stage.resize); return stage;
}
