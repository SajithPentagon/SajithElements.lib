// The plant's surroundings: forest-floor terrain blending into mown grass, a two-lane road along the
// front of the plant with a forest road leading away, the truck yard, front and side car parks with
// marked bays, kerbs, grass medians, parked cars, street lamps, park trees and a sky dome.
import * as THREE from "three";
import { YARD_Y, BUILDING, AIRPORT, OFFICE, POND } from "./layout.js";
import { createVegetation, rng, fbm2, foliageSeason, windAmp } from "./forest.js";
import { applySurface } from "./surface.js";
import { forestHeight } from "./terrain.js";

const B = BUILDING;

// ---------------------------------------------------------------- site plan (x0, z0, x1, z1), metres
export const SITE = {
  // cleared land (the forest starts beyond these, with an organic edge)
  clearings: [[-80, -44, 78, 59], [-420, 31, 940, 56], [-21, 40, 4, 420], AIRPORT.bounds, AIRPORT.approach, OFFICE.plot, POND.clearing],
  road: [-420, 37, 940, 49],            // two-lane road along the front of the plant (centre z = 43), on past the airport
  forestRoad: [-12, 49, -5, 420],       // road leading away from the front into the forest
  yard: [27.2, -22, 62, 37],            // truck yard (connects to the road)
  lotFront: [-58, 16, 27.2, 37],        // front car park
  lotLeft: [-58, -24, -29, 16],         // side (left / west) car park
  walkFront: [-29, 14, 27.2, 16],       // footpaths along the plant
  walkLeft: [-29, -16, -27, 14],
  medians: [[-58, 34.2, -12, 36.6], [-5, 34.2, 14, 36.6], [21, 34.2, 27.2, 36.6], [24.6, 18, 27.0, 33]],
};
const inR = (x, z, [x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
function sdRect(x, z, [x0, z0, x1, z1]) {
  const dx = Math.max(x0 - x, x - x1), dz = Math.max(z0 - z, z - z1);
  return dx < 0 && dz < 0 ? Math.max(dx, dz) : Math.hypot(Math.max(dx, 0), Math.max(dz, 0));
}
/** Signed distance outside the cleared land (> 0 in the forest). */
export const outside = (x, z) => Math.min(...SITE.clearings.map((r) => sdRect(x, z, r)));
const PAVED = [SITE.road, SITE.forestRoad, SITE.yard, SITE.lotFront, SITE.lotLeft, SITE.walkFront, SITE.walkLeft];
const SLAB = [B.x0 - 1, B.z0 - 1, B.x1 + 1.2, B.z1 + 1];
export const isPaved = (x, z) => PAVED.some((r) => inR(x, z, r)) || inR(x, z, SLAB);
const isGrass = (x, z) => outside(x, z) < -0.5 && (!isPaved(x, z) || SITE.medians.some((m) => inR(x, z, m)));
/** Gentle hills in the forest (flat on the cleared site). */
export const height = (x, z) => {
  const d = outside(x, z), k = Math.min(1, Math.max(0, d - 8) / 50);
  return forestHeight(x, z, (fbm2(x * 0.012, z * 0.012) - 0.35) * 9 * k * k);   // the waterfall's hill and valley
};

// ---------------------------------------------------------------- helpers
const Y = YARD_Y;
function rect(x0, z0, x1, z1, mat, parent, y, tile = 0) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  if (tile) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile);
  }
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** Instanced boxes from [x, y, z, sx, sy, sz, rotY]. */
function boxes(list, mat, parent, { cast = true } = {}) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  list.forEach(([x, y, z, sx, sy, sz, r = 0], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r), new THREE.Vector3(sx, sy, sz))));
  im.castShadow = cast;
  im.receiveShadow = true;
  parent.add(im);
  return im;
}
/** Instanced flat strips (road paint) from [x0, z0, x1, z1]. */
function paintStrips(list, mat, parent, y = Y + 0.004) {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  const im = new THREE.InstancedMesh(g, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x0, z0, x1, z1], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3((x0 + x1) / 2, y, (z0 + z1) / 2), q, new THREE.Vector3(Math.abs(x1 - x0), 1, Math.abs(z1 - z0)))));
  im.receiveShadow = true;
  parent.add(im);
  return im;
}
/** One InstancedMesh per sub-mesh of a model; per-instance paint colour on the "car_paint" mesh. */
function instanceModel(root, list, parent, { shadows = true } = {}) {
  root.updateMatrixWorld(true);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    const im = new THREE.InstancedMesh(g, o.material, list.length);
    list.forEach((it, i) => {
      im.setMatrixAt(i, m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.r), one));
      if (o.material.name === "car_paint") im.setColorAt(i, it.color);
    });
    im.castShadow = shadows && !o.material.transparent;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
  });
}

// ---------------------------------------------------------------- terrain material: grass <-> forest floor
/** Seasonal ground look (driven by seasons.js). */
export const groundSeason = { uGrassTint: { value: new THREE.Color(1, 1, 1) }, uLitterTint: { value: new THREE.Color(1, 1, 1) }, uSnow: { value: 0 }, uWet: { value: 0 } };
/** extend(shader) may add to the shader (the waterfall forest adds rock, gravel and wet banks). */
export function groundMaterial(grass, litter, extend = null) {
  const m = new THREE.MeshStandardMaterial({ ...grass.props(0.9), roughness: 1, vertexColors: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.litterMap = { value: litter.map };
    Object.assign(sh.uniforms, groundSeason);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aForest;\nvarying float vForest;\nvarying vec2 vWorldXZ;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvForest = aForest;\nvWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D litterMap;\nuniform vec3 uGrassTint, uLitterTint;\nuniform float uSnow, uWet;\nvarying float vForest;\nvarying vec2 vWorldXZ;")
      .replace("#include <map_fragment>", `#include <map_fragment>
  vec3 litterC = texture2D(litterMap, vWorldXZ / 4.0).rgb;
  float macro = texture2D(map, vWorldXZ / 97.0).g;           // large-scale variation (breaks tiling)
  // splatting by height: where grass and forest floor meet, the taller one shows (leaves lie in the hollows of the grass)
  float edge = vForest + (macro - 0.35) * 0.8 + (dot(litterC, vec3(0.6)) - dot(diffuseColor.rgb, vec3(0.6))) * 1.6 * smoothstep(0.0, 0.2, vForest) * (1.0 - smoothstep(0.8, 1.0, vForest));
  edge = smoothstep(0.12, 0.88, edge);
  diffuseColor.rgb = mix(diffuseColor.rgb * uGrassTint, litterC * uLitterTint, edge) * (0.82 + macro * 0.45) * (1.0 - 0.28 * uWet);   // rain darkens soil and grass
  // snow cover: settles in patches first, then blankets everything
  if (uSnow > 0.0) {
  float fine = texture2D(map, vWorldXZ / 11.0).g;
  float sn = uSnow * smoothstep(0.0, 0.25, uSnow * 1.35 - (1.0 - macro) * 0.3 - fine * 0.15);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97) * (0.9 + macro * 0.1 + fine * 0.06), sn);
  }`);
    extend?.(sh);
  };
  m.customProgramCacheKey = () => (extend ? "ground-forest" : "ground-blend");
  return m;
}

function skyDome() {
  const g = new THREE.SphereGeometry(650, 32, 16);
  const p = g.attributes.position, c = new THREE.BufferAttribute(new Float32Array(p.count * 3), 3);
  g.setAttribute("color", c);
  const t = new THREE.Color();
  /** Recolour the gradient: zenith, mid sky, horizon. */
  const set = (top, mid, hor) => {
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i) / 650;
      if (h > 0.12) t.copy(mid).lerp(top, Math.min(1, (h - 0.12) / 0.6)); else t.copy(hor).lerp(mid, Math.max(0, h / 0.12));
      c.setXYZ(i, t.r, t.g, t.b);
    }
    c.needsUpdate = true;
  };
  set(new THREE.Color(0x6f9ccc), new THREE.Color(0xb6cde0), new THREE.Color(0xdfe7ea));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1;
  m.name = "sky";
  return { mesh: m, set };
}

// ---------------------------------------------------------------- build
export function createSite({ assets, mats, tex }) {
  const root = new THREE.Group();
  root.name = "site";
  const r = rng(77);

  // ---- terrain (forest floor + grass), with hills away from the site
  const tg = new THREE.PlaneGeometry(2000, 1700, 230, 196);   // x -750 … 1250, z -850 … 850: the plant, the airport and the land around
  tg.rotateX(-Math.PI / 2);
  tg.translate(250, 0, 0);
  const tp = tg.attributes.position, forest = new Float32Array(tp.count);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i);
    tp.setY(i, height(x, z));
    forest[i] = Math.min(1, Math.max(0, (outside(x, z) + 3) / 9));
  }
  tg.setAttribute("aForest", new THREE.BufferAttribute(forest, 1));
  const tuv = tg.attributes.uv;
  for (let i = 0; i < tp.count; i++) tuv.setXY(i, tp.getX(i) / 4, -tp.getZ(i) / 4);
  tg.computeVertexNormals();
  const grass = tex.surf.grass, litter = tex.surf.litter;
  for (const s of [grass, litter]) s.repeat(1, 1);
  const terrain = new THREE.Mesh(tg, groundMaterial(grass, litter));
  terrain.position.y = Y - 0.04;
  terrain.receiveShadow = true;
  terrain.name = "ground";
  terrain.renderOrder = 1;                       // after everything that stands on it: what is covered is not worked out
  root.add(terrain);

  // ---- paving
  const asphalt = mats.asphalt;
  for (const t of tex.surf.asphalt.all) t.repeat.set(1, 1);
  asphalt.polygonOffset = true;
  asphalt.polygonOffsetFactor = -1;
  asphalt.polygonOffsetUnits = -1;
  for (const k of ["road", "forestRoad", "yard", "lotFront", "lotLeft"]) rect(...SITE[k], asphalt, root, Y, 7);
  const concrete = new THREE.MeshStandardMaterial({ color: 0xcfccc4, roughness: 0.92 });
  applySurface(concrete, "concrete", mats.detailTex);
  // rain: paving darkens and turns glossy (sky reflections on wet asphalt)
  const wetBase = [asphalt, concrete].map((m) => ({ m, color: m.color.clone(), rough: m.roughness, env: m.envMapIntensity ?? 1 }));
  const setWet = (k) => {
    for (const b of wetBase) {
      b.m.color.copy(b.color).multiplyScalar(1 - 0.38 * k);
      b.m.roughness = b.rough * (1 - 0.72 * k);
      b.m.envMapIntensity = b.env * (1 + 1.6 * k);
    }
  };
  // raised footpaths
  for (const k of ["walkFront", "walkLeft"]) {
    const [x0, z0, x1, z1] = SITE[k];
    boxes([[(x0 + x1) / 2, Y + 0.06, (z0 + z1) / 2, x1 - x0, 0.12, z1 - z0]], concrete, root, { cast: false });
  }
  // grass medians with kerbs
  const kerbs = [];
  const grassTop = groundMaterial(grass, litter);   // same seasonal grass as the terrain
  for (const [x0, z0, x1, z1] of SITE.medians) {
    const mm = rect(x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, grassTop, root, Y + 0.14, 4);
    mm.geometry.setAttribute("aForest", new THREE.BufferAttribute(new Float32Array(mm.geometry.attributes.position.count), 1));
    kerbs.push([(x0 + x1) / 2, Y + 0.08, z0 + 0.075, x1 - x0, 0.16, 0.15], [(x0 + x1) / 2, Y + 0.08, z1 - 0.075, x1 - x0, 0.16, 0.15],
      [x0 + 0.075, Y + 0.08, (z0 + z1) / 2, 0.15, 0.16, z1 - z0], [x1 - 0.075, Y + 0.08, (z0 + z1) / 2, 0.15, 0.16, z1 - z0]);
  }
  // kerbs along the car-park / yard edges that face grass
  const kerbLine = (x0, z0, x1, z1) => kerbs.push([(x0 + x1) / 2, Y + 0.08, (z0 + z1) / 2, Math.max(0.15, Math.abs(x1 - x0)), 0.16, Math.max(0.15, Math.abs(z1 - z0))]);
  kerbLine(-58.1, -24, -58.1, 37); kerbLine(-58, -24.1, -29, -24.1); kerbLine(-29, -24, -29, -16);
  kerbLine(62.1, -22, 62.1, 37); kerbLine(27.2, -22.1, 62, -22.1); kerbLine(27.1, -22, 27.1, -16);
  boxes(kerbs, concrete, root, { cast: false });

  // ---- road paint
  const white = mats.markWhite, yellow = mats.markYellow;
  const [rx0, rz0, rx1, rz1] = SITE.road, rc = (rz0 + rz1) / 2;
  const dashes = [], lines = [];
  for (let x = rx0; x < rx1; x += 9) if (x + 4.5 < SITE.forestRoad[0] - 1 || x > SITE.forestRoad[2] + 1) dashes.push([x, rc - 0.07, x + 4.5, rc + 0.07]);
  lines.push([rx0, rz0 + 0.3, rx1, rz0 + 0.45]);
  lines.push([rx0, rz1 - 0.45, SITE.forestRoad[0] - 0.5, rz1 - 0.3], [SITE.forestRoad[2] + 0.5, rz1 - 0.45, rx1, rz1 - 0.3]);
  const [fx0, fz0, fx1, fz1] = SITE.forestRoad, fc = (fx0 + fx1) / 2;
  for (let z = fz0 + 3; z < fz1; z += 9) dashes.push([fc - 0.07, z, fc + 0.07, z + 4.5]);
  lines.push([fx0 + 0.3, fz0 + 0.5, fx0 + 0.45, fz1], [fx1 - 0.45, fz0 + 0.5, fx1 - 0.3, fz1]);
  // stop line at the junction
  lines.push([fx0 + 0.5, fz0 + 0.6, fc - 0.2, fz0 + 1.0]);

  // ---- parking bays
  const bays = [];   // { x, z, r (nose yaw), depth axis }
  const stall = 2.5, depth = 5.0;
  const rowX = (x0, n, z0, z1, noseZ) => {      // a row of bays along x; cars face +z (noseZ = 1) or -z
    for (let i = 0; i <= n; i++) lines.push([x0 + i * stall - 0.06, z0, x0 + i * stall + 0.06, z1]);
    for (let i = 0; i < n; i++) bays.push({ x: x0 + (i + 0.5) * stall, z: (z0 + z1) / 2, r: noseZ > 0 ? -Math.PI / 2 : Math.PI / 2, ax: "z", front: noseZ > 0 ? z1 : z0 });
  };
  const rowZ = (z0, n, x0, x1, noseX) => {      // a row of bays along z; cars face +x (noseX = 1) or -x
    for (let i = 0; i <= n; i++) lines.push([x0, z0 + i * stall - 0.06, x1, z0 + i * stall + 0.06]);
    for (let i = 0; i < n; i++) bays.push({ x: (x0 + x1) / 2, z: z0 + (i + 0.5) * stall, r: noseX > 0 ? 0 : Math.PI, ax: "x", front: noseX > 0 ? x1 : x0 });
  };
  rowX(-26, 19, 16.3, 16.3 + depth, -1);          // F1: nose to the plant
  rowX(-26, 19, 28.6, 28.6 + depth, 1);           // F2: nose to the median
  rowX(-50.5, 4, 16.3, 16.3 + depth, -1);         // F1 west part, leaving the side-park aisles open
  rowX(-34, 2, 16.3, 16.3 + depth, -1);
  rowX(-56, 11, 28.6, 28.6 + depth, 1);
  rowZ(-22, 14, -34, -29, 1);                     // L1: nose to the plant
  rowZ(-22, 14, -45.7, -40.7, -1);                // L2 / L3 back to back
  rowZ(-22, 14, -50.7, -45.7, 1);
  // accessible bays near the entrance (blue)
  const blue = new THREE.MeshStandardMaterial({ color: 0x2a5aa8, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 });
  const access = [9, 10].map((i) => bays[i]);
  paintStrips(access.map((b) => [b.x - 1.15, 16.4, b.x + 1.15, 16.3 + depth - 0.1]), blue, root, Y + 0.003);
  paintStrips(lines, white, root);
  paintStrips(dashes, white, root);
  // wheel stops
  const stops = [];
  for (const b of bays) {
    const off = b.front + (b.front > (b.ax === "z" ? b.z : b.x) ? -0.75 : 0.75);
    stops.push(b.ax === "z" ? [b.x, Y + 0.06, off, 1.7, 0.12, 0.16] : [off, Y + 0.06, b.z, 0.16, 0.12, 1.7]);
  }
  boxes(stops, concrete, root, { cast: false });

  // ---- parked cars: realistic paint palette, ~70 % occupancy, some reversed into the bay
  const palette = [[0xf2f2f0, 6], [0xb9bcc0, 6], [0x6d7177, 4], [0x18191b, 5], [0x1d2e52, 2], [0x7a1616, 2], [0x2b3d2f, 1], [0xb7a88a, 1], [0x31435a, 2], [0x8a8f96, 2]];
  const pick = () => { let t = r() * palette.reduce((a, p) => a + p[1], 0); for (const [c, w] of palette) if ((t -= w) <= 0) return new THREE.Color(c); return new THREE.Color(0xffffff); };
  const kinds = [["car_sedan", 0.33, 4.75], ["car_hatch", 0.25, 4.1], ["car_suv", 0.3, 4.65], ["car_pickup", 0.12, 5.3]];
  const perModel = Object.fromEntries(kinds.map(([k]) => [k, []]));
  const blobs = [];
  bays.forEach((b, i) => {
    if (access.includes(b) ? r() < 0.5 : r() < 0.3) return;
    let t = r(), kind = kinds[0];
    for (const k of kinds) { if ((t -= k[1]) <= 0) { kind = k; break; } }
    const [name, , len] = kind;
    const reversed = r() < 0.25;
    const inset = depth / 2 - len / 2 - 0.15;      // pulled up close to the bay front
    const sgn = b.front > (b.ax === "z" ? b.z : b.x) ? 1 : -1;
    const x = b.ax === "x" ? b.x + sgn * inset : b.x + (r() - 0.5) * 0.25;
    const z = b.ax === "z" ? b.z + sgn * inset : b.z + (r() - 0.5) * 0.25;
    const rot = b.r + (reversed ? Math.PI : 0) + (r() - 0.5) * 0.05;
    perModel[name].push({ x, y: Y, z, r: rot, color: pick() });
    blobs.push([x, z, rot, len]);
  });
  for (const [name, list] of Object.entries(perModel)) if (list.length) instanceModel(assets.models[name], list, root);
  // soft contact shadows under the cars (they also sit outside the sun's shadow frustum)
  const blobTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
    gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(0.6, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(g, blobMat, blobs.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    blobs.forEach(([x, z, rot, len], i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(x, Y + 0.01, z), q.setFromAxisAngle(up, rot), new THREE.Vector3(len + 0.5, 1, 2.4))));
    im.renderOrder = 1;
    root.add(im);
  }

  // ---- street lamps (car parks, road, forest road)
  const lamps = [];
  for (const x of [-50, -36, -22, 2, 10, 24]) lamps.push({ x, y: Y, z: 35.4, r: -Math.PI / 2 });      // on the medians, over the bays
  for (const x of [-20, -6, 8, 20]) lamps.push({ x, y: Y, z: 15.0, r: -Math.PI / 2 });               // footpath along the plant
  for (const z of [-10, 2]) lamps.push({ x: -28, y: Y, z, r: Math.PI });
  for (const z of [-23.3, 14.6]) lamps.push({ x: -45.7, y: Y, z, r: z < 0 ? -Math.PI / 2 : Math.PI / 2 });
  for (let x = -150; x <= 230; x += 34) if (Math.abs(x - fc) > 6) lamps.push({ x, y: Y, z: rz1 + 1.2, r: Math.PI / 2 });
  for (let z = 62; z <= 230; z += 32) lamps.push({ x: fx0 - 1.2, y: Y, z, r: 0 });
  instanceModel(assets.models.street_lamp, lamps.map((l) => ({ ...l, color: null })), root);
  // night lighting: the LED lens material, plus a warm pool of light on the ground under each head
  let lampLed = null;
  assets.models.street_lamp.traverse((o) => { if (o.isMesh && o.material.name === "lamp_led") lampLed = o.material; });
  const poolTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.35, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -6 });
  const pools = (() => {
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(g, poolMat, lamps.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(15, 1, 15);
    lamps.forEach((l, i) => im.setMatrixAt(i, m.compose(new THREE.Vector3(l.x + 1.45 * Math.cos(l.r), Y + 0.03, l.z - 1.45 * Math.sin(l.r)), q, sc)));
    im.renderOrder = 2;
    im.visible = false;
    root.add(im);
    return im;
  })();
  // the haze under each head: a soft cone of light, brightest at the lens
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: `varying float vH; varying vec3 vN, vV;
      void main() { vH = uv.y; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uK; varying float vH; varying vec3 vN, vV;
      void main() { float rim = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * uK * 0.16 * vH * vH * rim * rim, 1.0); }`,
  });
  const cones = (() => {
    const top = new THREE.Box3().setFromObject(assets.models.street_lamp).max.y - 0.25;
    const g = new THREE.CylinderGeometry(0.12, 3.4, top, 20, 1, true);
    const im = new THREE.InstancedMesh(g, coneMat, lamps.length), m = new THREE.Matrix4();
    lamps.forEach((l, i) => im.setMatrixAt(i, m.makeTranslation(l.x + 1.45 * Math.cos(l.r), Y + top / 2, l.z - 1.45 * Math.sin(l.r))));
    im.renderOrder = 3;
    im.visible = false;
    root.add(im);
    return im;
  })();
  /** 0 = lamps off (day) … 1 = full night. */
  const setNight = (k) => {
    if (lampLed) { lampLed.emissiveIntensity = 0.6 + k * 5; lampLed.emissive.setRGB(1, 0.92 - k * 0.1, 0.8 - k * 0.2); }
    poolMat.opacity = k * 0.55;
    pools.visible = k > 0.01;
    coneMat.uniforms.uK.value = k;
    cones.visible = k > 0.01;
  };

  // ---- park trees on the medians and around the car parks
  const ornamental = [];
  for (const [x0, z0, x1, z1] of SITE.medians) {
    const horizontal = x1 - x0 > z1 - z0;
    const len = horizontal ? x1 - x0 : z1 - z0;
    for (let s = 3; s < len - 2; s += 7.5) {
      const x = horizontal ? x0 + s : (x0 + x1) / 2, z = horizontal ? (z0 + z1) / 2 : z0 + s;
      ornamental.push({ x, z, kind: "broadleaf", h: 6 + r() * 2.5 });
      ornamental.push({ x: x + (horizontal ? 3.5 : 0), z: z + (horizontal ? 0 : 3.5), kind: "bush", h: 0.9 + r() * 0.4 });
    }
  }
  for (let z = -20; z <= 12; z += 8) ornamental.push({ x: -62 + r(), z, kind: r() < 0.5 ? "broadleaf" : "spruce", h: 8 + r() * 4 });
  for (let x = -54; x <= 20; x += 9) if (x < -15 || x > -2) ornamental.push({ x, z: 52.5 + r(), kind: r() < 0.6 ? "broadleaf" : "spruce", h: 9 + r() * 4 });

  const veg = createVegetation({ tex: tex.surf, y0: Y, outside, isGrass, height, ornamental });
  root.add(veg.group);
  const sky = skyDome();
  root.add(sky.mesh);

  return { root, update: (t) => veg.update(t), season: { ground: groundSeason, foliage: foliageSeason, sky: sky.set, wind: windAmp, setNight, setWet } };
}
