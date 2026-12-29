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
import { filterWild, makeSurfaceTextures } from "./textures.js";
import { makePaths, OVERVIEW, AIRPORT, BUILDING, YARD_Y, ISLAND } from "./layout.js";
import { Simulation } from "./animations.js";
import { createFactory, createHighlight } from "./factory.js";
import { createSite, outside, height, groundMaterial, SITE } from "./site.js";
import { createForestEnvironment } from "./forest-environment.js";
import { createSea, loadOcean } from "./sea.js";
import { createZoom } from "./zoom.js";
import { loadBoughs, orderTrees } from "./forest.js";
import { safeBloom, sharpenOutput, installSoftShadows, VolumetricLightPass } from "./lighting.js";
import { createDrone } from "./drone.js";
import { createAirport } from "./airport.js";
import { createSeasons } from "./seasons.js";
import { createWildfire } from "./wildfire.js";
import { createRainGround } from "./rain-ground.js";
import { createOffice } from "./office.js";
import { createFireCopter } from "./firecopter.js";
import { createAreas } from "./areas.js";
import { createBirds } from "./birds.js";
import { createGlobalLight } from "./global-light.js";
import { createCameraGuard } from "./camera-guard.js";
import { CameraDirector } from "./camera.js";
import { createWorldTour } from "./world-tour.js";
import { createUI } from "./ui.js";
import { createClouds, loadClouds } from "./clouds.js";
import { installToon, paintAll, snowy } from "./toon.js";
import { LOOK, createContactShade, studioPaintAll } from "./studio.js";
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
const opening = !["capture", "site", "mode"].some((k) => params.has(k));       // over the island, then the Virtual Tour
const PREWARM = params.has("prewarm") ? parseFloat(params.get("prewarm")) : 480;

const $ = (id) => document.getElementById(id);
const bootT0 = performance.now();
window.__bootTimes = [];
const SHARE = 0.65;
let share = opening ? SHARE : 1;                       // of the bar, for what comes before the rest of the island is loaded
const progress = (k, text) => {
  k *= share;
  window.__bootTimes.push([Math.round(performance.now() - bootT0), text || ""]);
  $("loader-fill").style.width = `${Math.round(k * 100)}%`;
  if ($("loader-pct")) $("loader-pct").textContent = `${Math.round(k * 100)}%`;
  if (text) $("loader-step").textContent = text;
};
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// Start the slow, independent work first so it overlaps renderer / environment / shader setup:
// procedural textures in parallel Web Workers, meshopt model downloads, label artwork.
progress(0.02, "Generating textures · loading Forma models");
const surfP = makeSurfaceTextures(), cloudsP = Promise.all([loadClouds(), loadBoughs(), loadOcean()]);
const assets = new Assets(null);
assets.fetch((k, name) => progress(0.05 + k * 0.55, `Loading Forma model: ${name}`));
const labelP = new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}textures/label.svg`);

// ---------------------------------------------------------------- renderer + scene
installSoftShadows(); installToon();   // before any material is compiled
const canvas = $("scene");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: params.has("capture") });
renderer.debug.checkShaderErrors = import.meta.env.DEV;   // reading the logs back stalls the GPU
// If the graphics driver resets, the generated textures are gone and the scene would stay half drawn: start again,
// in Fast quality and without the light shafts and the mirror (kept for this tab).
const lite = sessionStorage.getItem("world-cartoon-lite") === "1";
if (lite && !params.has("quality")) quality = "low";
let leaving = false;
addEventListener("pagehide", () => { leaving = true; });
canvas.addEventListener("webglcontextlost", () => setTimeout(() => {
  if (leaving || lite) return;             // once only: never a reload loop
  sessionStorage.setItem("world-cartoon-lite", "1");
  location.reload();
}, 300));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;      // away from the factory it is blended into the neutral one, see sharpenOutput()
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // with the soft filter from lighting.js

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc3ccd0);
scene.fog = new THREE.Fog(0xc8d3d8, 110, 330);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(createEnvironmentScene(), 0, 0.1, 100, { size: 128 }).texture;
pmrem.dispose();
scene.environmentIntensity = 0.42;

// Wider field of view on narrow (portrait / phone) screens so they see about as much of the plant
// side to side as a desktop does: keep at least ~42° across, up to a 62° vertical view.
const fitFov = (aspect) => Math.min(62, Math.max(35, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(21)) / aspect))));
const camera = new THREE.PerspectiveCamera(fitFov(innerWidth / innerHeight), innerWidth / innerHeight, 0.1, 4600);   // far enough to see the island from above and the sea to the horizon
camera.position.set(...OVERVIEW.pos);
const controls = new OrbitControls(camera, canvas);
controls.target.set(...OVERVIEW.target);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.47;
controls.minDistance = 1.5;
controls.maxDistance = 1200;   // far enough out to take in the whole island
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
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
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
    this.scene.traverse((o) => { if ((o.isSprite || o.userData.noAO) && o.visible) { o.visible = false; this._visibilityCache.push(o); } });
  };
}
const rays = new VolumetricLightPass({ composer, renderPass, camera, sun, ground: YARD_Y });
rays.enabled = !lite; rays.amount = 0.35;
composer.addPass(rays);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.5, 0.4, 2.6);
composer.addPass(bloom);
safeBloom(bloom);
const output = new OutputPass(), sharpen = sharpenOutput(output);
composer.addPass(output);
const FAST_SCALE = 0.8;       // Fast quality: share of the screen's resolution the scene is worked out at, always the same
// A phone packs 2 to 3 real pixels into one of the page's: there the scene gets a number of pixels its graphics chip can carry
// instead. It is settled once, just after the first opening (see settle), and remembered; it never changes while you look around.
const handheld = matchMedia("(pointer: coarse)").matches && devicePixelRatio > 1.3;
const STEPS = [1.5e6, 1.0e6, 0.65e6];
let detail = Math.min(STEPS.length - 1, Math.max(0, parseInt(localStorage.getItem("cartoon-detail") ?? "0", 10) || 0));
const screenRatio = (hq) => Math.min(devicePixelRatio, hq || handheld ? 2 : 1);
const sceneRatio = (hq) => (handheld ? Math.min(screenRatio(hq), Math.max(FAST_SCALE, Math.sqrt((hq ? STEPS[0] : STEPS[detail]) / (innerWidth * innerHeight)))) : screenRatio(hq) * (hq ? 1 : FAST_SCALE));
// on a phone the light shafts are left out: they read the depth of the picture they are added to, which some phone chips answer with flicker
if (handheld) rays.enabled = false;

let mats = null, falls = null, rain = null, areas = null, birds = null, covered = false, mapWorld = () => {};   // covered: a section is loading, the view waits
function resize() {
  const hq = quality === "high";
  renderer.setPixelRatio(screenRatio(hq));                                    // these two do nothing if nothing has changed
  composer.setPixelRatio(sceneRatio(hq));
  composer.setSize(innerWidth, innerHeight);
  scene.userData.scale = sceneRatio(hq) / screenRatio(hq);                     // for whatever is sized in pixels
  sharpen(composer.readBuffer.width, composer.readBuffer.height, hq ? 0 : handheld ? 0.35 : 0.7);
}
function applyQuality(q) {
  quality = q;
  const hq = q === "high";
  rays.setQuality(hq);
  filterWild(hq);
  falls?.setQuality(hq);
  rain?.setQuality(hq);
  resize();
  gtao.enabled = hq;
  bloom.strength = hq ? 0.3 : 0.25;
  const size = hq ? 4096 : 1024;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  sun.shadow.radius = hq ? 8 : 2.5;   // widest blur, in shadow-map texels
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
  await cloudsP;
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
  snowy(mats.roof, site.season.ground.uSnow);
  scene.add(site.root);
  // the airport beside the plant: same scene, same sun, same frame loop
  const airport = createAirport({ assets, mats, tex, outside, height, sim, sun, scene, camera, controls, snow: site.season.ground.uSnow });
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
  // otherwise the last settings picked (autumn, 14:30, light breeze, sunny the first time)
  const seasons = createSeasons({ scene, renderer, camera, sun, hemi, fill, site });
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("cartoon-env") || "{}"); } catch {}
  const pnum = (k) => (params.has(k) ? parseFloat(params.get(k)) : undefined);
  seasons.set(params.get("season") || saved.season || "autumn", { instant: true });
  seasons.setHour(pnum("time") ?? saved.hour ?? 14.5);
  seasons.setWind(pnum("wind") ?? saved.wind ?? 0.3);
  const startWeather = params.get("weather") || (params.has("sunny") ? (params.get("sunny") !== "0" ? "sunny" : "cloudy") : saved.weather || (saved.sunny === false ? "cloudy" : "sunny"));
  seasons.setWeather(startWeather, { instant: true });
  let saveT = 0;
  seasons.onChange(() => {
    clearTimeout(saveT);   // debounced: the time-lapse changes the hour every frame
    saveT = setTimeout(() => { try { localStorage.setItem("cartoon-env", JSON.stringify({ season: seasons.name, hour: Math.round(seasons.hour * 4) / 4, wind: seasons.wind, weather: seasons.weather })); } catch {} }, 400);
  });
  // a wildfire in the forest beyond the runway (in every season but winter)
  const wildfire = createWildfire({ scene, seasons, height, assets });
  scene.add(wildfire.root);
  // a fire helicopter fights it with a bucket of water from the pond
  const firecopter = createFireCopter({ assets, scene, seasons, height, wildfire });
  scene.add(firecopter.root);
  // my office: a multi-storey tower across the road, its 6th floor built from the office seating plan
  const office = createOffice({ mats, tex, scene, camera, canvas, seasons, outside, height, assets, snow: site.season.ground.uSnow });
  scene.add(office.root);
  // the waterfall forest, with the pool the helicopter draws from; its mirror leaves out what cannot be seen from the shore
  const far = [factory.root, sim.group, airport.root, office.root, ...sim.stations.map((s) => s.group), site.root.getObjectByName("vegetation")];
  falls = createForestEnvironment({ scene, renderer, camera, sun, seasons, tex, mats, height, outside, site, groundMaterial, hideInMirror: () => far, mirror: !lite });
  falls.setQuality(quality === "high");
  scene.add(falls.root);
  const sea = createSea({ tex, noise: falls.shared.tNoise.value, ground: site.season.ground, snowy: (m) => snowy(m, site.season.ground.uSnow), height });
  scene.add(sea.root);
  // rain: the open paving gets wet and gathers puddles, which mirror what stands around them
  const { road, forestRoad, yard, lotFront, lotLeft, walkFront, walkLeft, medians } = SITE;
  rain = createRainGround({ scene, renderer, camera, paving: [road, forestRoad, yard, lotFront, lotLeft, walkFront, walkLeft, ...airport.paving], islands: medians,
    roofs: [[BUILDING.x0, BUILDING.z0, BUILDING.x1, BUILDING.z1], [26, 6.1, 27.8, 10.7], ...airport.roofs],
    hide: () => [sim.group, ...sim.stations.map((s) => s.group), sea.root, falls.fish.root], mirror: !lite });
  rain.setQuality(quality === "high");
  scene.add(rain.root);
  const clouds = createClouds({ seasons, sun });
  for (const root of [factory.root, sim.group, ...sim.stations.map((s) => s.group)]) studioPaintAll(root);
  paintAll(scene);                                  // whatever has no toy colour yet
  // light that bounces off the land (every material learns to read its map before it is compiled)
  const bounce = createGlobalLight({ scene, renderer, sun, hemi, fill, reveal: () => areas.reveal(), roots: () => [site.root, ...(areas.isReady("airport") ? still : []), falls.root] });
  bounce.adopt();
  const contact = createContactShade({ renderer, scene, roots: [factory.root, ...sim.stations.map((s) => s.group)], floor: factory.root.getObjectByName("floor") });
  mats.setContact(contact.texture);
  // compile for the buffer the scene is really drawn into (its output format is part of every shader), in parallel
  // and behind the loader; then draw one frame there too, so nothing is left to freeze the opening
  if (opening) { camera.position.set(...ISLAND.opening.pos); camera.lookAt(...ISLAND.opening.target); }   // the opening view
  seasons.update(0); falls.update(0, false); sea.update(0, { camera, seasons, sun, fog: scene.fog });        // no mirror picture yet: it would compile everything on the spot
  renderer.setRenderTarget(composer.readBuffer);
  // the lights stay in the scene whatever is hidden: every shader depends on how many there are
  scene.updateMatrixWorld(true);
  const lamps = [];
  scene.traverse((o) => { if (o.isPointLight && o.parent !== scene) lamps.push(o); });
  for (const l of lamps) scene.attach(l);
  // the opening shows the lake; each other section is loaded when it is first entered. A direct link or a test loads everything first
  const staged = !["capture", "site", "mode"].some((k) => params.has(k));
  const at = (x, z) => new THREE.Vector3(x, 0, z), woods = (root) => root.getObjectByName("vegetation");
  const still = airport.root.children.filter((o) => !o.userData.asset), flying = airport.root.children.filter((o) => o.userData.asset);
  areas = createAreas({ scene, renderer, camera, target: () => composer.readBuffer, onLoaded: () => mapWorld(), areas: [
    { name: "factory", section: "factory", enter: 185, staged, roots: () => [factory.root, ...sim.stations.map((s) => s.group)], center: at(0, 0), radius: 60 },
    { name: "products", section: "factory", staged, roots: () => [sim.group], center: at(0, 0), radius: 75, reach: 130 },                  // bottles are below a pixel from there
    { name: "factory woods", section: "factory", staged, roots: () => [woods(site.root)], center: at(0, 10), radius: 225 },
    { name: "airport", section: "airport", enter: 225, staged, roots: () => still, pools: () => flying, center: at(300, -80), radius: 270 },
    { name: "office", section: "office", enter: 140, staged, roots: () => [office.root], center: at(471, 82), radius: 190 },
    { name: "forest", section: "forest", roots: () => [falls.root], center: at(70, -330), radius: 230 },
  ] });
  areas.update();
  const waiting = new Set(areas.list.filter((a) => !a.ready).flatMap((a) => [...a.roots(), ...(a.pools?.() ?? [])]));
  const compiled = Promise.all(scene.children.filter((o) => !waiting.has(o)).map((o) => {
    if (o !== site.root && o !== airport.root) return renderer.compileAsync(o, camera, scene);
    return Promise.all(o.children.filter((c) => !waiting.has(c)).map((c) => renderer.compileAsync(c, camera, scene)));
  }));
  renderer.setRenderTarget(null);
  await compiled;
  progress(0.99, "Drawing the first frame");
  await frame();
  composer.render(0);
  await frame();

  // no camera goes through or under anything: it rises over whatever is in its way
  const guard = createCameraGuard({ renderer, scene, camera, controls, height, factory, office, lite, reveal: () => areas.reveal(), open: [falls.root, sea.root, airport.hall.root, office.lobby.root], skip: [sim.group, wildfire.root, highlight.group], moving: [firecopter.root, ...shipping.trucks.map((t) => t.g)] });
  const director = new CameraDirector({ camera, controls, sim, shipping, highlight, guard });
  // sections: picked, one loads under a blurred still of the scene and the view then settles into it. Flown or panned across its
  // border (the drone too), everything waits while it loads, then goes on from the same spot
  const SECTION = { factory: "the glass factory", airport: "the airport", office: "the office tower", forest: "the lake" }, WHOLE = { island: Object.keys(SECTION) };
  /** Returns false if the section is there already; otherwise loads it under the blur and then runs go(). */
  const enter = (section, go = null) => {
    const parts = (WHOLE[section] ?? [section]).filter((s) => !areas.isReady(s));             // the island: all that is not there yet
    if (!parts.length) return false;
    if (covered) return true;
    covered = true;
    const say = (k) => { $("veil-text").textContent = `Loading ${SECTION[section] ?? "the island"} · ${Math.round(k * 100)}%`; };
    say(0);
    $("veil").classList.add("on");                                                      // the last picture stays, blurred
    (async () => {
      try {
        await new Promise((r) => setTimeout(r, 300));                                   // let it come up first
        for (const [i, s] of parts.entries()) await areas.load(s, (k) => say(((i + k) / parts.length) * 0.95));
        await mapping;
        if (parts.includes("airport")) airport.opening();
        go?.();
        if (go) director.tween?.progress(0.7);                                                  // only the last stretch of the flight is seen
        covered = false;
        await frame(); await frame();
        say(1);
      } finally {
        covered = false;
        $("veil").classList.remove("on");
      }
    })().catch((err) => console.error(err));
    return true;
  };
  const tour = createWorldTour({ camera, controls, director, guard, office, wildfire, firecopter, canvas });
  const ui = createUI({ tour, enter, sim, director, factory, canvas, setQuality: applyQuality, seasons, airport, office, views: AIRPORT });
  ui.setQualityValue(quality);
  // a camera drone: flies in on load, waits at the top right; click it to fly its camera
  const drone = createDrone({ scene, camera, controls, director, canvas, height, guard });
  scene.add(drone.root);
  tour.onStart = () => { drone.root.visible = false; };
  tour.onStop = () => { drone.root.visible = true; };
  for (const id of ["places", "views"]) $(id).addEventListener("click", () => { if (drone.active) drone.exit(); }, true);

  // double-click or double-tap: closer to what is there
  const zoom = createZoom({ renderer, scene, camera, controls, canvas, director, guard, busy: () => covered || drone.active || tour.active, onSpot: ui.onSpot });

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = fitFov(camera.aspect);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    resize();
    composer.render(0);                         // a new size empties the canvas: never show it empty
  });

  // the calm picture, the same in every place: filmic tones, a little less sun and more even light, hardly any glow
  // the seasons write these only when something changes, so their value is kept and every frame scales that one, not its own result
  const kept = new Map();
  const scaled = (o, key, by) => {
    let v = kept.get(o);
    if (!v) kept.set(o, v = { base: o[key], out: NaN });
    if (o[key] !== v.out) v.base = o[key];
    o[key] = v.out = v.base * by;
  };
  const look = () => {
    const k = LOOK.uLook.value;
    scaled(renderer, "toneMappingExposure", 1 - 0.27 * k);
    scaled(sun, "intensity", 1 - 0.12 * k); scaled(scene, "environmentIntensity", 1 + 0.1 * k); scaled(hemi, "intensity", 1 - 0.18 * k);
    bloom.strength = (quality === "high" ? 0.3 : 0.25) * (1 - 0.6 * k);
  };

  // Fast quality: shadows are redrawn every other frame
  let tick2 = 0;
  const pace = () => {
    const fast = quality !== "high";
    renderer.shadowMap.autoUpdate = !fast;
    if (fast && tick2++ % 2 === 0) renderer.shadowMap.needsUpdate = true;
  };

  // a phone: if the opening runs too slowly, one step fewer pixels, then left alone
  let watch = handheld && quality !== "high" && !params.has("capture") ? [] : null;
  const settle = (dt) => {
    if (!watch || covered || document.hidden) return;
    watch.push(dt);
    if (watch.length < 75) return;
    const slow = watch.slice(15).sort((a, b) => a - b)[30] > 0.045;            // the first few frames still upload things
    watch = slow && detail < STEPS.length - 1 ? [] : null;
    if (slow && watch) { detail++; resize(); }
    try { localStorage.setItem("cartoon-detail", detail); } catch {}
  };

  const timer = new THREE.Timer();
  timer.connect(document);
  let realT = 0;
  const loopOnce = (dt) => {
    if (covered) return;                        // a section is loading: the world waits, the graphics card is left to it
    realT += dt;
    sim.update(dt);
    factory.update(sim.time);
    site.update(realT);
    scene.userData.indoors = guard.rooms.under(camera.position);     // no rain, snow or leaves under a roof
    seasons.update(dt);
    airport.update(dt);
    wildfire.update(dt);
    firecopter.update(dt);
    office.update(dt);
    highlight.update(realT, dt);
    if (!drone.active) { guard.before(); director.update(dt); tour.settle(dt); controls.update(dt); guard.apply(dt, director.motion, director.mode === "follow"); }
    drone.update(dt);
    ui.update(dt);
    falls.update(dt, true, tick2 % 2 === 1);       // the mirror and the shadows take turns, so that every frame costs the same
    rain.update(dt, tick2 % 2 === 1);
    areas.update();
    birds?.update(dt);
    clouds.update(dt);
    sea.update(sim.paused ? 0 : dt, { camera, seasons, sun, fog: scene.fog });
    factory.smoke.update(sim.paused ? 0 : dt, { day: seasons.light.day, wind: seasons.wind, sun: sun.color, far: scene.fog.far });
    bounce.update(dt, seasons.name);
    look();
    pace();
    orderTrees(camera.position);
    composer.render(dt);
    const come = areas.entered(dt);
    if (come && !director.tween?.isActive()) enter(come);
    // from far out the whole island is seen: whatever part is not there yet is fetched
    else if (staged && !director.tween?.isActive() && camera.position.distanceTo(controls.target) > 430) enter("island");
  };
  renderer.setAnimationLoop((ts) => {
    timer.update(ts);
    settle(timer.getDelta());
    loopOnce(Math.min(timer.getDelta(), 0.1));
  });

  window.__factory = { THREE, rain, tour, zoom, sea, look, contact, bounce, get birds() { return birds; }, guard, areas, composer, falls, rays, sun, gtao, drone, site, airport, wildfire, firecopter, office, seasons, sim, director, scene, camera, controls, renderer, factory, ui, stations: Object.fromEntries(sim.stations.map((s) => [s.key, s])), applyQuality, ready: false, renderer_info: () => renderer.info.render };
  // opening: over the island; once all of it is there the camera draws back to the whole of it and the Virtual Tour counts down. The
  // locations bar goes anywhere else (?site=factory|airport|terminal|runway|hangars|helipads goes straight there; ?mode= and test
  // captures start on the plant overview as before)
  { const ov = director.overview(); camera.position.set(...ov.pos); controls.target.set(...ov.target); } // plant fills the screen
  if (params.get("mode")) ui.setMode(params.get("mode"));
  else if (params.get("site")) ui.goSite(params.get("site"), { instant: true });
  else if (opening) ui.intro();
  if (!params.has("capture") && !opening && drone.phase === "idle") drone.dock();
  // where things stand, for the camera: mapped again whenever a section has come in
  let mapping = Promise.resolve();
  mapWorld = () => (mapping = mapping.then(() => { bounce.refresh(); return guard.build(); }).catch((err) => console.error(err)));
  await mapWorld();
  bounce.bake();
  // fish in the water, birds over every section
  const fish = falls.fish.load({ renderer, scene, camera, target: () => composer.readBuffer }).catch((err) => console.error(err));
  birds = createBirds({ scene, renderer, camera, target: () => composer.readBuffer, areas, guard });
  await Promise.all([fish, birds.load().catch((err) => console.error(err))]);
  if (opening) {                                                                   // the tour flies over everything: all of it is loaded now
    covered = true;
    share = 1;
    try {
      const parts = WHOLE.island.filter((s) => !areas.isReady(s));
      for (const [i, s] of parts.entries()) await areas.load(s, (k) => progress(SHARE + (0.99 - SHARE) * ((i + k) / parts.length), `Loading ${SECTION[s]}`));
      await mapping;
      if (parts.includes("airport")) airport.opening();
    } catch (err) { console.error(err); }
    covered = false;
    await frame(); await frame();
  }
  window.__factory.ready = true;
  progress(1, "Ready");
  $("loader").classList.add("done");
  if (opening) { ui.opening(); drone.intro(); }
}

boot().catch((err) => {
  console.error(err);
  progress(1, `Error: ${err.message}`);
});
