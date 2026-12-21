// Entry point: renderer, lighting, post-processing, asset loading, plant assembly and the frame loop.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createEnvironmentScene } from "./environment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { makeTextures, createMaterials } from "./materials.js";
import { Assets } from "./assets.js";
import { makeSurfaceTextures } from "./textures.js";
import { makePaths, OVERVIEW, AIRPORT } from "./layout.js";
import { Simulation } from "./animations.js";
import { createFactory, createHighlight } from "./factory.js";
import { createSite, outside, height } from "./site.js";
import { createDrone } from "./drone.js";
import { createAirport } from "./airport.js";
import { createSeasons } from "./seasons.js";
import { createWildfire } from "./wildfire.js";
import { createOffice } from "./office.js";
import { createFireCopter } from "./firecopter.js";
import { CameraDirector } from "./camera.js";
import { createUI } from "./ui.js";
import { createFurnace } from "./stations/furnace.js";
import { createForming } from "./stations/forming.js";
import { createLehr } from "./stations/lehr.js";
import { createInspection } from "./stations/inspection.js";
import { createLabeller } from "./stations/labeller.js";
import { createPacking } from "./stations/packing.js";
import { createPalletising } from "./stations/palletising.js";
import { createShipping } from "./stations/shipping.js";

const params = new URLSearchParams(location.search);
const mobile = matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 700;
let quality = params.get("quality") || "low"; // Performance by default; High is one click away
const PREWARM = params.has("prewarm") ? parseFloat(params.get("prewarm")) : 480;

const $ = (id) => document.getElementById(id);
const bootT0 = performance.now();
window.__bootTimes = [];
const progress = (k, text) => {
  window.__bootTimes.push([Math.round(performance.now() - bootT0), text || ""]);
  $("loader-fill").style.width = `${Math.round(k * 100)}%`;
  if ($("loader-pct")) $("loader-pct").textContent = `${Math.round(k * 100)}%`;
  if (text) $("loader-step").textContent = text;
};
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// Start the slow, independent work first so it overlaps renderer / environment / shader setup:
// procedural textures in parallel Web Workers, meshopt model downloads, label artwork.
progress(0.02, "Generating textures · loading Forma models");
const surfP = makeSurfaceTextures();
const assets = new Assets(null);
assets.fetch((k, name) => progress(0.05 + k * 0.55, `Loading Forma model: ${name}`));
const labelP = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/label.svg`);

// ---------------------------------------------------------------- renderer + scene
const canvas = $("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: params.has("capture") });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9d3de);
scene.fog = new THREE.Fog(0xc8d3d8, 110, 330);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(createEnvironmentScene(), 0, 0.1, 100, { size: 128 }).texture;
pmrem.dispose();
scene.environmentIntensity = 0.42;

// Wider field of view on narrow (portrait / phone) screens so they see about as much of the plant
// side to side as a desktop does: keep at least ~42° across, up to a 62° vertical view.
const fitFov = (aspect) => Math.min(62, Math.max(35, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) / aspect))));
const camera = new THREE.PerspectiveCamera(fitFov(innerWidth / innerHeight), innerWidth / innerHeight, 0.1, 1100);   // far enough for the wide shot of the plant and the airport
camera.position.set(...OVERVIEW.pos);
const controls = new OrbitControls(camera, canvas);
controls.target.set(...OVERVIEW.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.47;
controls.minDistance = 1.5;
controls.maxDistance = 480;   // far enough out to take in the plant and the airport together
controls.screenSpacePanning = true;

// lighting: sky + sun (shadows through the open cutaway front) + soft interior fill
const hemi = new THREE.HemisphereLight(0xe4ecff, 0x6d6457, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.0);
sun.position.set(22, 46, 30);
sun.target.position.set(0, 0, -1);
sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -66, right: 60, top: 40, bottom: -42, near: 5, far: 200 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xcfe0ff, 0.45);
fill.position.set(-30, 25, -10);
scene.add(fill);
const bay = new THREE.PointLight(0xfff4e6, 16, 26, 1.6);
bay.position.set(0, 8.5, -2);
scene.add(bay);

// ---------------------------------------------------------------- post-processing
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0 });
gtao.blendIntensity = 0.85;
composer.addPass(gtao);
// GTAO's normal/depth pre-pass already skips points and lines; also skip sprites (sun / moon discs), or
// the huge sky quads would be shaded as geometry and darken the sky
{
  const hide = gtao._overrideVisibility.bind(gtao);
  gtao._overrideVisibility = function () {
    hide();
    this.scene.traverse((o) => { if (o.isSprite && o.visible) { o.visible = false; this._visibilityCache.push(o); } });
  };
}
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.4, 2.6);
composer.addPass(bloom);
composer.addPass(new OutputPass());

let mats = null;
function applyQuality(q) {
  quality = q;
  const hq = q === "high";
  renderer.setPixelRatio(Math.min(devicePixelRatio, hq ? 2 : 1));
  composer.setPixelRatio(Math.min(devicePixelRatio, hq ? 2 : 1));
  composer.setSize(innerWidth, innerHeight);
  gtao.enabled = hq;
  bloom.strength = hq ? 0.55 : 0.45;
  const size = hq ? 4096 : 1024;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  renderer.shadowMap.type = hq ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  if (mats) {
    const b = mats.bottle;
    b.transmission = hq ? 1 : 0;
    b.transparent = !hq;
    b.opacity = hq ? 1 : 0.42;
    b.needsUpdate = true;
  }
}
applyQuality(quality);

// ---------------------------------------------------------------- build
async function boot() {
  const tex = makeTextures();
  tex.surf = await surfP;
  const labelMap = await labelP;
  labelMap.colorSpace = THREE.SRGBColorSpace;
  labelMap.anisotropy = 8;
  mats = createMaterials(tex, labelMap, quality === "high");
  applyQuality(quality);
  assets.mats = mats;
  await assets.load();

  progress(0.68, "Assembling the plant");
  await frame();
  const paths = makePaths();
  const ctx = { assets, mats, tex, paths };
  const sim = new Simulation(ctx);
  ctx.sim = sim;
  const factory = createFactory(ctx);
  scene.add(factory.root, sim.group);
  const site = createSite({ assets, mats, tex });
  scene.add(site.root);
  // the airport beside the plant: same scene, same sun, same frame loop
  const airport = createAirport({ assets, mats, tex, outside, height, sim, sun, scene, camera, controls });
  scene.add(airport.root);
  const add = (st) => { scene.add(st.group); return sim.add(st); };
  add(createFurnace(ctx));
  add(createForming(ctx));
  add(createLehr(ctx));
  add(createInspection(ctx));
  add(createLabeller(ctx));
  ctx.packing = add(createPacking(ctx));
  ctx.palletising = add(createPalletising(ctx));
  const shipping = add(createShipping(ctx));
  const highlight = createHighlight(mats);
  scene.add(highlight.group);

  // run the plant until it is in steady production
  const chunk = 120;
  for (let t = 0; t < PREWARM; t += chunk) {
    sim.prewarm(Math.min(chunk, PREWARM - t), 1 / 12);
    progress(0.7 + 0.25 * (t / Math.max(1, PREWARM)), "Starting production: furnace → forming → packing → dock");
    await frame();
  }
  sim.commit();
  progress(0.97, "Compiling shaders");
  await frame();
  // environment: season, time of day, wind and sunshine. URL (?season=winter&time=18.5&wind=0.8&weather=rain) wins,
  // otherwise the last settings picked (summer, 13:00, light breeze, sunny the first time)
  const seasons = createSeasons({ scene, renderer, camera, sun, hemi, fill, site });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("lumen-env") || "{}"); } catch {}
  const pnum = (k) => (params.has(k) ? parseFloat(params.get(k)) : undefined);
  seasons.set(params.get("season") || saved.season || "summer", { instant: true });
  seasons.setHour(pnum("time") ?? saved.hour ?? 13);
  seasons.setWind(pnum("wind") ?? saved.wind ?? 0.3);
  const startWeather = params.get("weather") || (params.has("sunny") ? (params.get("sunny") !== "0" ? "sunny" : "cloudy") : saved.weather || (saved.sunny === false ? "cloudy" : "sunny"));
  seasons.setWeather(startWeather, { instant: true });
  let saveT = 0;
  seasons.onChange(() => {
    clearTimeout(saveT);   // debounced: the time-lapse changes the hour every frame
    saveT = setTimeout(() => { try { localStorage.setItem("lumen-env", JSON.stringify({ season: seasons.name, hour: Math.round(seasons.hour * 4) / 4, wind: seasons.wind, weather: seasons.weather })); } catch {} }, 400);
  });
  // a summer wildfire in the forest beyond the runway (only burns in summer)
  const wildfire = createWildfire({ scene, seasons, height, assets });
  scene.add(wildfire.root);
  // a fire helicopter fights it with a bucket of water from the pond
  const firecopter = createFireCopter({ assets, scene, seasons, height, wildfire });
  scene.add(firecopter.root);
  // my office: a multi-storey tower across the road, its 6th floor built from the office seating plan
  const office = createOffice({ mats, tex, scene, camera, canvas, seasons, outside, height, assets });
  scene.add(office.root);
  renderer.compile(scene, camera);

  const director = new CameraDirector({ camera, controls, sim, shipping, highlight });
  const ui = createUI({ sim, director, factory, canvas, setQuality: applyQuality, seasons, airport, office, views: AIRPORT });
  ui.setQualityValue(quality);
  // a camera drone: flies in on load, waits at the top right; click it to fly its camera
  const drone = createDrone({ scene, camera, controls, director, canvas, height });
  scene.add(drone.root);
  for (const id of ["places", "views"]) $(id).addEventListener("click", () => { if (drone.active) drone.exit(); }, true);

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = fitFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  const timer = new THREE.Timer();
  timer.connect(document);
  let realT = 0;
  const loopOnce = (dt) => {
    realT += dt;
    sim.update(dt);
    factory.update(sim.time);
    site.update(realT);
    seasons.update(dt);
    airport.update(dt);
    wildfire.update(dt);
    firecopter.update(dt);
    office.update(dt);
    highlight.update(realT, dt);
    if (!drone.active) { director.update(dt); controls.update(dt); }
    drone.update(dt);
    ui.update(dt);
    composer.render(dt);
  };
  renderer.setAnimationLoop((ts) => {
    timer.update(ts);
    loopOnce(Math.min(timer.getDelta(), 0.1));
  });

  window.__factory = { THREE, gtao, drone, site, airport, wildfire, firecopter, office, seasons, sim, director, scene, camera, controls, renderer, factory, ui, stations: Object.fromEntries(sim.stations.map((s) => [s.key, s])), applyQuality, ready: true, renderer_info: () => renderer.info.render };
  // opening: start at the office tower and open it up to show the office floor; the locations bar goes
  // anywhere else (?site=factory|airport|terminal|runway|hangars|helipads goes straight there; ?mode= and test
  // captures start on the plant overview as before)
  { const ov = director.overview(); camera.position.set(...ov.pos); controls.target.set(...ov.target); } // plant fills the screen
  if (params.get("mode")) ui.setMode(params.get("mode"));
  else if (params.get("site")) ui.goSite(params.get("site"), { instant: true });
  else if (!params.has("capture")) { ui.intro(); drone.intro(); }
  if (!params.has("capture") && drone.phase === "idle") drone.dock();
  progress(1, "Ready");
  $("loader").classList.add("done");
}

boot().catch((err) => {
  console.error(err);
  progress(1, `Error: ${err.message}`);
});
