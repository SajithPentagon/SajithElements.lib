// Physically based material library + procedural textures + custom shader patches
// (per-instance hot-glass cooling, progressive label wrap, flowing molten glass, heat haze).
import * as THREE from "three";
import { paint } from "./toon.js";
import { S, clear, contactFloor, soft, studioPaint } from "./studio.js";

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
    g.fillStyle = "#3b464e";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#465159";
    for (let y = 0; y < h; y += 16) g.fillRect(0, y, w, 7);
    g.fillStyle = "#465159";
    g.fillRect(w / 2 - 1, 0, 2, h);
  });

  const roller = canvasTex(128, 16, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= 8; i++) grd.addColorStop(i / 8, i % 2 ? "#d5dde1" : "#aebbc3");
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(66,103,128,0.45)";
    g.fillRect(0, 0, 6, h);
  });

  const hazard = canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = "#d9b46f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#4a555d";
    for (let x = -h; x < w + h; x += 32) {
      g.beginPath();
      g.moveTo(x, h); g.lineTo(x + 16, h); g.lineTo(x + 16 + h, 0); g.lineTo(x + h, 0);
      g.fill();
    }
  });


  const fence = canvasTex(64, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = "rgba(150,163,171,0.95)";
    g.lineWidth = 2;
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
    g.fillStyle = "#2a3841";
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#a9c9da";
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x < w; x += 4) g.lineTo(x, 110 - Math.sin(x / 18) * 22 - Math.random() * 8);
    g.stroke();
    g.fillStyle = "#a5b5a3";
    for (let i = 0; i < 6; i++) g.fillRect(14 + i * 38, 20, 26, 26 + Math.random() * 30);
    g.fillStyle = "#d9b46f";
    g.fillRect(14, 140, 120, 8);
  });

  return { belt, roller, rollerPallet: roller.clone(), hazard, fence, lava, screen };
}

/** Bottle glass with per-instance heat: hot = glowing orange and opaque, cold = clear transmissive glass. */
export function createBottleMaterial(hq) {
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xd6e9e3,
    metalness: 0,
    roughness: 0.04,
    ior: 1.5,
    thickness: 0.012,
    transmission: hq ? 1 : 0,
    transparent: !hq,
    opacity: hq ? 1 : 0.36,
    specularIntensity: 1,
    envMapIntensity: 1.9,
    clearcoat: 0.6,
    clearcoatRoughness: 0.05,
    attenuationColor: new THREE.Color(0xd8f0e8),
    attenuationDistance: 0.6,
  });
  m.userData.heatStrength = { value: 3.6 };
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
  // matte paint, satin metal and clear glass in the palette of studio.js; the airport and the site share the asphalt and the road marks
  const std = soft, DS = { side: THREE.DoubleSide };
  const sf = tex.surf;
  sf.floor.repeat(1, 1);
  sf.asphalt.repeat(60, 60);
  sf.slats.repeat(1, 2.1);
  const mark = (color) => std(color, 0.7, 0, { polygonOffset: true, polygonOffsetFactor: -2 });
  const m = {
    floor: std(0xffffff, 0.42, 0, sf.floor.props()),
    slab: std(0xffffff, 0.8, 0, sf.precast.props()),
    asphalt: std(0xffffff, 0.85, 0, sf.asphalt.props()),
    apron: std(0xb9c0c4, 0.85, 0),
    stainless: std(S.metal, 0.36, 0.35),
    paintBlue: std(S.metal, 0.5, 0.12),                 // structures; the machines' own blue is the next one
    machineBlue: std(S.blue, 0.5, 0.08),
    paintWhite: std(S.body, 0.5),
    paintGrey: std(S.metal, 0.48, 0.2),
    yellow: std(S.accent, 0.5),
    mech: std(S.mech, 0.55, 0.15),
    rubber: std(0x2c343a, 0.8, 0),
    belt: std(0xffffff, 0.65, 0.05, sf.chain.props()),
    roller: std(0xffffff, 0.38, 0.3, { map: tex.roller }),
    rollerPallet: std(0xffffff, 0.38, 0.3, { map: tex.rollerPallet }),
    cladding: std(0xffffff, 0.7, 0, { ...sf.cladding.props(), ...DS }),
    wallBase: std(0xffffff, 0.8, 0, sf.precast.props()),
    windowGlass: clear(0.2),
    mullion: std(S.metal, 0.5, 0.15),
    roof: std(0xffffff, 0.6, 0.05, { ...sf.roof.props(), ...DS }),
    grating: std(0xffffff, 0.6, 0.15, sf.grating.props()),
    hazard: std(0xffffff, 0.7, 0, { map: tex.hazard }),
    markYellow: mark(S.accent), markWhite: mark(0xfafafa), markGreen: mark(0x7d8c7f),
    fence: std(0xffffff, 0.6, 0.1, { map: tex.fence, transparent: true, alphaTest: 0.3, ...DS }),
    kraft: std(S.kraft, 0.78, 0), kraftInner: std(0xb89c78, 0.82, 0, DS), tape: std(0xe4d8bf, 0.55, 0),
    film: clear(0.26, { color: 0xeaf2f5, roughness: 0.12 }),
    gob: std(0xffa040, 0.35, 0, { emissive: 0xff7a1a, emissiveIntensity: 2.6 }),
    molten: std(0xff9a4a, 0.4, 0, { map: tex.lava, emissiveMap: tex.lava, emissive: 0xffffff, emissiveIntensity: 1.7 }),
    lamp: std(0xffffff, 0.5, 0, { emissive: 0xfff4e0, emissiveIntensity: 1.5 }),
    lampHousing: std(S.mech, 0.5, 0.15),
    scan: new THREE.MeshBasicMaterial({ color: 0xa9d3e6, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    beaconGreen: std(0x6fa583, 0.35, 0, { emissive: 0x58c98a, emissiveIntensity: 0.4 }),
    beaconRed: std(0xb8685e, 0.35, 0, { emissive: 0xe05a4a, emissiveIntensity: 0.1 }),
    beaconAmber: std(S.accent, 0.35, 0, { emissive: 0xe8a840, emissiveIntensity: 0.1 }),
    screen: std(0xffffff, 0.3, 0, { map: tex.screen, emissiveMap: tex.screen, emissive: 0xffffff, emissiveIntensity: 0.7 }),
    shutter: std(0xffffff, 0.55, 0.1, { ...sf.slats.props(), ...DS }),
    pipeBlue: std(S.blue, 0.45, 0.1), pipeGrey: std(S.body, 0.45, 0.1), pipeYellow: std(S.accent, 0.5), duct: std(0xd3dade, 0.42, 0.28),
    cable: std(S.mech, 0.7, 0), desk: std(S.body, 0.5),
    bottle: createBottleMaterial(hq),
    label: createLabelMaterial(labelMap),
    haze: createHazeMaterial(),
  };
  m.asphalt.userData.studio = false;                    // part of the land
  m.haze.uniforms.uStrength.value = 0.1;
  m.stainlessDS = std(S.metal, 0.36, 0.35, DS);
  m.paintBlueDS = std(S.blue, 0.5, 0.08, DS);
  m.setContact = contactFloor(m.floor);
  m.detailTex = sf.detail;
  return m;
}

/** Give a model's material its paint: the factory's from studio.js, the airport's from toon.js. Glowing glass and screens come from the shared set. */
export function tuneGLBMaterial(mat, mats, model, studio) {
  const n = mat.name || "";
  if (/^glow_(molten|channel)/.test(n)) return mats.molten;
  if (n === "screen") return mats.screen;
  if (mat.opacity < 1 || /guard_glass|window_glass|film_roll/.test(n)) { mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide; }
  if (n === "lamp_led") mat.emissiveIntensity = 0.6;
  return studio ? studioPaint(mat, model) : paint(mat);
}

/** Aircraft and vehicles keep the colours and textures they came with; only the finish is evened out to satin. */
export function realPaint(mat, mats) {
  const n = mat.name || "";
  mat.userData.toon = true;
  if (n === "screen") return mats.screen;
  if (mat.opacity < 1 || /guard_glass|window_glass/.test(n)) { mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.envMapIntensity = 1.5; }
  if (n === "car_paint") { mat.color.setRGB(1, 1, 1); mat.metalness = 0.2; }                       // each car brings its own colour
  if (n === "cab_glass" || n === "car_glass") { mat.color.setRGB(0.02, 0.03, 0.04); mat.metalness = 0.4; }
  if (!mat.transparent && !/^lamp_|^beacon_|^glow_/.test(n)) {
    const metal = /stainless|steel|alu|chrome|rim|rail|tank/.test(n), glass = /glass|window/.test(n);
    mat.roughness = Math.max(mat.roughness, glass ? 0.3 : metal ? 0.45 : 0.55);
    mat.metalness = Math.min(mat.metalness, metal ? 0.55 : glass ? 0.4 : 0.2);
    mat.envMapIntensity = metal ? 0.75 : 0.6;
  }
  return mat;
}
