// Physically based material library + procedural textures + custom shader patches
// (per-instance hot-glass cooling, progressive label wrap, flowing molten glass, heat haze).
import * as THREE from "three";
import { applySurface, presetForGLB } from "./surface.js";
import { finish } from "./finish.js";
import { contactFloor } from "./shapes.js";

function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function noise(ctx, w, h, amt, alpha = 1) {
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
    img.data[i + 3] = 255 * alpha;
  }
  ctx.putImageData(img, 0, 0);
}

export function makeTextures() {


  const belt = canvasTex(64, 128, (g, w, h) => {
    g.fillStyle = "#17191c";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#2a2d31";
    for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 7);
    g.fillStyle = "#0c0d0f";
    g.fillRect(w / 2 - 1, 0, 2, h);
  });

  const roller = canvasTex(128, 16, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 8; i++) grd.addColorStop(i / 8, i % 2 ? "#c9ccd0" : "#8e9297");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(40,42,46,0.6)";
    g.fillRect(0, 0, 6, h);
  });

  const hazard = canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = "#f2b33d";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#1a1c20";
    for (let x = -h; x < w + h; x += 32) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0);
      g.fill();
    }
  });


  const fence = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(240,190,60,0.95)";
    g.lineWidth = 3;
    for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });



  const lava = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = "#ff7a18";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const r = Math.random() * 28 + 6;
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, r);
      const hot = Math.random() < 0.5;
      grd.addColorStop(0, hot ? "rgba(255,230,140,0.55)" : "rgba(200,60,0,0.45)");
      grd.addColorStop(1, "rgba(0,0,0,0)");
      g.save();
      g.translate(Math.random() * w, Math.random() * h);
      g.scale(2.2, 0.8);
      g.fillStyle = grd;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  });

  const screen = canvasTex(256, 160, (g, w, h) => {
    g.fillStyle = "#0b1a33";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#3aa0ff";
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < w; x += 4) g.lineTo(x, 110 - Math.sin(x / 18) * 22 - Math.random() * 8);
    g.stroke();
    g.fillStyle = "#3ddc84";
    for (let i = 0; i < 6; i++) g.fillRect(14 + i * 38, 20, 26, 26 + Math.random() * 30);
    g.fillStyle = "#f2b33d";
    g.fillRect(14, 140, 120, 8);
  });

  return { belt, roller, rollerPallet: roller.clone(), hazard, fence, lava, screen };
}

/** Bottle glass with per-instance heat: hot = glowing orange and opaque, cold = clear transmissive glass. */
export function createBottleMaterial(hq) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xf2faf7,
    metalness: 0,
    roughness: 0.04,
    ior: 1.5,
    thickness: 0.012,
    transmission: hq ? 1 : 0,
    transparent: !hq,
    opacity: hq ? 1 : 0.42,
    specularIntensity: 1,
    envMapIntensity: 1.5,
    clearcoat: 0.6,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color(0xd8f0e8),
    attenuationDistance: 0.6,
  });
  m.userData.heatStrength = { value: 7.0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHeatStrength = m.userData.heatStrength;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aHeat;\nvarying float vHeat;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHeat = aHeat;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
varying float vHeat;
uniform float uHeatStrength;
vec3 heatColor(float h) {
  vec3 dull = vec3(0.55, 0.05, 0.0);
  vec3 hot = vec3(1.0, 0.32, 0.02);
  vec3 white = vec3(1.0, 0.72, 0.32);
  return mix(dull, mix(hot, white, smoothstep(0.94, 1.0, h)), smoothstep(0.12, 0.7, h));
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float hotMix = smoothstep(0.06, 0.5, vHeat);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.28, 0.05), hotMix);
diffuseColor.a = mix(diffuseColor.a, 1.0, hotMix);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
totalEmissiveRadiance += heatColor(vHeat) * uHeatStrength * pow(max(vHeat, 0.0), 1.5);`)
      .replace("#include <transmission_fragment>",
        THREE.ShaderChunk.transmission_fragment.replace("material.transmission = transmission;",
          "material.transmission = transmission * (1.0 - smoothstep(0.04, 0.45, vHeat));"));
  };
  m.customProgramCacheKey = () => "bottle-heat-" + (hq ? 1 : 0);
  return m;
}

/** Paper label band: discards the part not yet wrapped (per-instance progress aLabel 0..1). */
export function createLabelMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aLabel;\nvarying float vLabel;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLabel = aLabel;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLabel;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vMapUv.x < 1.0 - vLabel) discard;");
  };
  m.customProgramCacheKey = () => "label-wrap";
  return m;
}

/** Animated heat haze above furnace openings (additive, very subtle). */
export function createHazeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0.22 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform float uStrength;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec2 p = vec2(vUv.x * 4.0, vUv.y * 3.0 - uTime * 0.9);
        float w = n(p + n(p * 2.0 + uTime * 0.3));
        float fade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y)) * smoothstep(0.0, 0.2, vUv.x) * (1.0 - smoothstep(0.8, 1.0, vUv.x));
        gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * w * fade * uStrength, 1.0);
      }`,
  });
}

export function createMaterials(tex, labelMap, hq) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const sf = tex.surf;
  sf.floor.repeat(1, 1);
  sf.asphalt.repeat(60, 60);
  sf.slats.repeat(1, 2.1);
  const m = {
    floor: std({ ...sf.floor.props(0.5), color: 0x66686b, roughness: 1.0, metalness: 0.0 }),
    slab: std({ ...sf.precast.props(0.8), color: 0xd8d8d8, roughness: 1.0 }),
    asphalt: std({ ...sf.asphalt.props(0.6), color: 0xffffff, roughness: 1.0 }),
    apron: std({ color: 0xa9adb2, roughness: 0.9 }),
    stainless: std({ color: 0xc6c9cd, metalness: 0.9, roughness: 0.28 }),
    paintBlue: std({ color: 0x1a2b4d, metalness: 0.45, roughness: 0.45 }),
    machineBlue: std({ color: 0x1c3157, metalness: 0.25, roughness: 0.45 }),
    mech: std({ color: 0x2c3034, metalness: 0.45, roughness: 0.5 }),
    paintWhite: std({ color: 0xe6e8eb, metalness: 0.1, roughness: 0.4 }),
    chimneyRed: std({ color: 0x9c3527, metalness: 0, roughness: 0.75 }), chimneyWhite: std({ color: 0xc9c7c0, metalness: 0, roughness: 0.8 }),      // aviation marking on painted concrete
    paintGrey: std({ color: 0x8a9099, metalness: 0.4, roughness: 0.5 }),
    yellow: std({ color: 0xf2b33d, metalness: 0.2, roughness: 0.45 }),
    rubber: std({ color: 0x111214, roughness: 0.85 }),
    belt: std({ ...sf.chain.props(0.4), color: 0xffffff, roughness: 1.0, metalness: 0.0 }),
    roller: std({ map: tex.roller, metalness: 0.85, roughness: 0.3 }),
    rollerPallet: std({ map: tex.rollerPallet, metalness: 0.85, roughness: 0.3 }),
    cladding: std({ ...sf.cladding.props(1.2), color: 0xffffff, metalness: 0.45, roughness: 1.0, side: THREE.DoubleSide }),
    wallBase: std({ ...sf.precast.props(0.8), color: 0xe4e4e4, roughness: 1.0 }),
    windowGlass: new THREE.MeshPhysicalMaterial({ color: 0xcfe4f5, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.28, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
    mullion: std({ color: 0x2b3442, metalness: 0.5, roughness: 0.4 }),
    roof: std({ ...sf.roof.props(1.2), color: 0xffffff, metalness: 0.55, roughness: 1.0, side: THREE.DoubleSide }),
    grating: std({ ...sf.grating.props(1.0), color: 0xffffff, metalness: 0.65, roughness: 1.0 }),
    hazard: std({ map: tex.hazard, roughness: 0.6 }),
    markYellow: std({ color: 0xf2b33d, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    markWhite: std({ color: 0xf2f3f4, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    markGreen: std({ color: 0x2d9b5a, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    fence: std({ map: tex.fence, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 }),
    kraft: std({ color: 0xa8814f, roughness: 0.85 }),
    kraftInner: std({ color: 0x9a7546, roughness: 0.9, side: THREE.DoubleSide }),
    tape: std({ color: 0xc6a874, roughness: 0.4 }),
    film: new THREE.MeshPhysicalMaterial({ color: 0xe8f2fb, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 }),
    gob: std({ color: 0xffa040, emissive: 0xff6a10, emissiveIntensity: 10, roughness: 0.3 }),
    molten: std({ map: tex.lava, emissiveMap: tex.lava, color: 0xff8a2a, emissive: 0xffffff, emissiveIntensity: 3.2, roughness: 0.35 }),
    lamp: std({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 8.0 }),
    lampHousing: std({ color: 0x2a2f37, metalness: 0.6, roughness: 0.4 }),
    scan: new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    beaconGreen: std({ color: 0x1f6d3c, emissive: 0x3dff88, emissiveIntensity: 0.4 }),
    beaconRed: std({ color: 0x6d1f1f, emissive: 0xff3030, emissiveIntensity: 0.1 }),
    beaconAmber: std({ color: 0x6d4f1f, emissive: 0xffaa20, emissiveIntensity: 0.1 }),
    screen: std({ map: tex.screen, emissiveMap: tex.screen, emissive: 0xffffff, emissiveIntensity: 1.4, roughness: 0.3 }),
    shutter: std({ ...sf.slats.props(0.8), color: 0xffffff, metalness: 0.5, roughness: 1.0, side: THREE.DoubleSide }),
    pipeBlue: std({ color: 0x2d5fa8, metalness: 0.5, roughness: 0.4 }),
    pipeGrey: std({ color: 0x9aa1aa, metalness: 0.75, roughness: 0.35 }),
    pipeYellow: std({ color: 0xe8b230, metalness: 0.4, roughness: 0.45 }),
    duct: std({ color: 0xb8bec5, metalness: 0.85, roughness: 0.32 }),
    cable: std({ color: 0x15171a, roughness: 0.7 }),
    desk: std({ color: 0xdfe2e6, roughness: 0.5 }),
    bottle: createBottleMaterial(hq),
    label: createLabelMaterial(labelMap),
    haze: createHazeMaterial(),
  };
  m.stainlessDS = m.stainless.clone();
  m.stainlessDS.side = THREE.DoubleSide;
  m.paintBlueDS = m.paintBlue.clone();
  m.paintBlueDS.side = THREE.DoubleSide;
  // triplanar surface detail on everything procedural (Forma GLB materials get it in tuneGLBMaterial)
  m.detailTex = sf.detail;
  const surf = {
    paint: ["paintBlue", "paintBlueDS", "machineBlue", "mech", "paintWhite", "paintGrey", "yellow", "pipeBlue", "pipeYellow", "lampHousing", "mullion"],
    metal: ["stainless", "stainlessDS", "duct", "pipeGrey", "roller", "rollerPallet"],
    plastic: ["desk"],
    rubber: ["rubber", "cable"],
    concrete: ["chimneyRed", "chimneyWhite"],
    paper: ["kraft", "kraftInner", "tape"],
    floor: ["floor", "slab", "wallBase"],
    ground: ["asphalt"],
  };
  for (const [preset, names] of Object.entries(surf)) for (const n of names) applySurface(m[n], preset, sf.detail);
  m.setContact = contactFloor(m.floor);
  return m;
}

/** Post-process GLB materials by name: transparent glass/guards, animated glow, screens. */
export function tuneGLBMaterial(mat, mats, vehicle = false) {
  const n = mat.name || "", detail = vehicle ? undefined : finish(mat);           // vehicles and aircraft come with their own colours
  if (mat.opacity < 1 || /guard_glass|window_glass|film_roll/.test(n)) {
    mat.transparent = true;
    mat.depthWrite = false;
    mat.side = THREE.DoubleSide;
    mat.envMapIntensity = 1.5;
  }
  if (/^glow_(molten|channel)/.test(n)) return mats.molten;
  if (n === "screen") return mats.screen;
  if (/stainless|steel|alu/.test(n)) mat.envMapIntensity = 1.2;
  // truck: glossy automotive paint, reflective tinted glass
  if (/^(cab_white|box_white|cab_blue)$/.test(n)) { mat.roughness = Math.min(mat.roughness, 0.18); mat.envMapIntensity = 1.4; }
  if (n === "lamp_head") { mat.roughness = 0.3; mat.metalness = 0.5; mat.envMapIntensity = 0.5; mat.color.setRGB(0.55, 0.57, 0.6); }
  if (n === "lamp_led") mat.emissiveIntensity = 0.6;
  if (n === "car_paint") { mat.color.setRGB(1, 1, 1); mat.roughness = 0.2; mat.metalness = 0.45; mat.envMapIntensity = 1.5; }
  if (vehicle && (n === "cab_glass" || n === "car_glass")) { mat.color.setRGB(0.02, 0.03, 0.04); mat.roughness = 0.03; mat.metalness = 1.0; mat.envMapIntensity = 2.6; }
  if (detail === undefined || detail) applySurface(mat, detail ?? presetForGLB(n), mats.detailTex);
  if (detail !== undefined) { mat.envMapIntensity = mat.metalness > 0.3 ? 0.85 : 0.7; return mat; }
  // satin finish: paint, metal and glass catch the light softly instead of mirroring the sky
  if (!mat.transparent && !/^lamp_|^beacon_|^runway_lens|^glow_/.test(n)) {
    const metal = /stainless|steel|alu|chrome|rim|rail|tank/.test(n);
    mat.roughness = Math.max(mat.roughness, /glass|window/.test(n) ? 0.3 : metal ? 0.45 : 0.55);
    mat.metalness = Math.min(mat.metalness, metal ? 0.55 : /glass|window/.test(n) ? 0.4 : 0.2);
    mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, metal ? 0.75 : 0.6);
  }
  return mat;
}
