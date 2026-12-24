// The waterfall forest north of the runway: hill, cliffs, river, two falls, the pool with its jetty, and the woods
// round them. It replaces the flat forest there and lives in the scene's own render loop, light, seasons and fog.
//   terrain.js          landform and the river's course      rock-formations.js  cliffs, boulders, pebbles
//   river.js            water surface with planar mirror      waterfall.js        falls, splash, mist
//   water-shaders.js    GLSL and textures of the water        layout.js (FOREST)  every setting
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { YARD_Y, POND, FOREST } from "./layout.js";
import { Batch, Cards, createVegetation, foliageMaterial, goldenTrees, fbm2, noise2, rng, spaced } from "./forest.js";
import { applySurface, wearEdges } from "./surface.js";
import { C as FIRE } from "./wildfire.js";
import { COURSE, FALLS, SOURCE, createTerrain, inForest, water } from "./terrain.js";
import { ROCK_PARS, createRocks, rockMaterial, rockUniforms } from "./rock-formations.js";
import { WATER_Y, createRiver } from "./river.js";
import { createWaterfalls } from "./waterfall.js";
import { createFish } from "./fish.js";
import { CABIN, byCabin, cabinGap, createCabin } from "./cabin.js";
import { SPLAT_BOX, paintSplat } from "./splat-map.js";
import { waterUniforms } from "./water-shaders.js";

const Y = YARD_Y;
const JETTY = { x0: 45, x1: 59.5, z: -292.5, w: 2.0, y: Y + 0.42 };
const onDeck = (x, z) => x > JETTY.x0 - 3 && x < JETTY.x1 + 1.5 && Math.abs(z - JETTY.z) < 2.4;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Let the season's snow settle on the upward faces of a material (on top of its surface detail). */
function snowy(mat, snow) {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, rn) => {
    prev(sh, rn);
    sh.uniforms.uSnow = snow;
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uSnow;")
      .replace("#include <lights_physical_fragment>", "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.97), uSnow * smoothstep(0.35, 0.75, inverseTransformDirection(normal, viewMatrix).y) * 0.92);\n#include <lights_physical_fragment>");
  };
  mat.customProgramCacheKey = () => key() + "|snow";
  return mat;
}

/** Adds bare rock on steep ground, moss, gravel banks and wet edges to the site's ground material. */
const extendGround = (uniforms) => (sh) => {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aShore; varying float vShore; varying vec3 vRk;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShore = aShore; vRk = (modelMatrix * vec4(position, 1.0)).xyz;");
  sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n#define ROCK_BRANCH\nvarying float vShore; uniform sampler2D uSplat; uniform vec4 uSplatBox;" + ROCK_PARS)
    .replace("  // snow cover:", `  // texture splatting: a map painted from the trees and the paths (splat-map.js) says how much bare earth, fallen leaves and
  // moss lie here; each layer has a relief of its own, and the highest one shows
  {
    vec3 sp = texture2D(uSplat, (vWorldXZ - uSplatBox.xy) / uSplatBox.zw).rgb;
    vec3 tb = texture2D(uTurb, vWorldXZ / 8.3).rgb, tf = texture2D(uTurb, vWorldXZ / 2.3).rgb;
    vec3 cEarth = mix(vec3(0.075, 0.052, 0.034), vec3(0.19, 0.145, 0.1), tf.r * 0.6 + tb.r * 0.4) * (0.75 + 0.7 * texture2D(uRockMap, vWorldXZ * 0.45).g);
    vec3 cMoss = vec3(0.085, 0.125, 0.03) * (0.55 + 1.3 * macro + 0.5 * tf.r);
    vec4 k = vec4(1.0 - 0.75 * max(sp.r, max(sp.g, sp.b)), sp) + (vec4(dot(diffuseColor.rgb, vec3(1.4)), tf.r, dot(litterC, vec3(1.5)), tb.r) - 0.35) * 0.55;
    k -= step(vec4(-1.0, sp), vec4(0.04)) * vec4(0.0, 9.0, 9.0, 9.0);
    k = max(k - max(max(k.x, k.y), max(k.z, k.w)) + 0.16, 0.0);
    k /= k.x + k.y + k.z + k.w;
    diffuseColor.rgb = diffuseColor.rgb * k.x + (cEarth * k.y + litterC * uLitterTint * 1.1 * k.z + cMoss * k.w) * (1.0 - 0.28 * uWet);
  }
  // gravel and wet sand along the water
  float soak = 0.0;
  vec2 wx = dFdx(vWorldXZ), wy = dFdy(vWorldXZ);
  if (vShore < 0.95) {
  float shoreN = vShore + (macro - 0.35) * 0.5 + (textureGrad(map, vWorldXZ / 9.0, wx / 9.0, wy / 9.0).g - 0.35) * 0.35;
  float gravel = 1.0 - smoothstep(0.12, 0.5, shoreN);
  vec3 grit = textureGrad(uRockMap, vWorldXZ * 0.62, wx * 0.62, wy * 0.62).rgb;
  diffuseColor.rgb = mix(diffuseColor.rgb, (vec3(0.05, 0.045, 0.035) + grit * vec3(1.0, 0.94, 0.8) * 1.15) * (0.7 + 0.6 * textureGrad(uRockMap, vWorldXZ * 0.17, wx * 0.17, wy * 0.17).g), gravel);
  soak = 1.0 - smoothstep(-0.02, 0.16, vShore + (grit.g - 0.3) * 0.15);
  diffuseColor.rgb *= 1.0 - 0.45 * soak;
  }
  // snow cover:`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  vec3 gN = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  float rockK = smoothstep(0.2, 0.36, 1.0 - gN.y + (texture2D(uRockMap, vRk.xz * 0.06).g - 0.33) * 0.35);
  roughnessFactor = mix(roughnessFactor, 0.35, soak * 0.8);
  rkDx = dFdx(vRk); rkDy = dFdy(vRk);
  if (rockK > 0.01) {
    vec3 rkN, rkCol; float rkRough;
    rockSurface(vRk, gN, max(max(fallSpray(vRk), soak), uRain * 0.8), rkCol, rkRough, rkN);
    diffuseColor.rgb = mix(diffuseColor.rgb, rkCol, rockK);
    roughnessFactor = mix(roughnessFactor, rkRough, rockK);
    normal = normalize(mix(normal, (viewMatrix * vec4(rkN, 0.0)).xyz, rockK));
  }`);
};

export function createForestEnvironment({ scene, renderer, camera, sun, seasons, tex, mats, height, outside, site, groundMaterial, hideInMirror, mirror = true }) {
  const root = new THREE.Group();
  root.name = "waterfall-forest";
  const r = rng(4242), season = site.season.ground, shared = waterUniforms(tex.surf.turbulence);
  shared.uFoam.value = FOREST.foam; shared.uMist.value = FOREST.mist;

  // ---------------------------------------------------------------- land and rock
  const rockU = rockUniforms(tex, season), splat = { uSplat: { value: null }, uSplatBox: { value: new THREE.Vector4(...SPLAT_BOX) } }, rockMat = rockMaterial(rockU);
  root.add(createTerrain({ height, outside, terrain: site.root.getObjectByName("ground"), material: groundMaterial(tex.surf.grass, tex.surf.litter, extendGround({ ...rockU, ...splat })) }));
  const rocks = createRocks({ height, material: rockMat, clear: onDeck });
  root.add(rocks.group);

  // ---------------------------------------------------------------- jetty and bench (wood grain along each board)
  const jetty = new THREE.Group();
  {
    const wood = (color, rough = 0.72) => snowy(applySurface(new THREE.MeshStandardMaterial({ color, roughness: rough }), "wood", mats.detailTex), season.uSnow);
    const deckMat = wood(0xb58a5c), postMat = wood(0x80603f, 0.85);
    // every piece is modelled lying along x (the grain direction), then the whole set is turned into place
    const set = (list, mat, turn) => {
      const mesh = new THREE.Mesh(mergeGeometries(list.map(([x, y, z, l, h, d]) => new THREE.BoxGeometry(l, h, d).translate(x, y, z))), mat);
      turn?.(mesh);
      mesh.geometry = wearEdges(mesh.geometry);
      mesh.castShadow = mesh.receiveShadow = true;
      jetty.add(mesh);
    };
    const { x0, x1, z, w, y } = JETTY, across = (m) => { m.rotation.y = -Math.PI / 2; }, up = (m) => { m.rotation.z = Math.PI / 2; };
    const boards = [];
    for (let x = x0; x < x1; x += 0.235) boards.push([z + (r() - 0.5) * 0.05, y + (r() - 0.5) * 0.012, -x, w + (r() - 0.5) * 0.08, 0.05, 0.22]);
    set(boards, deckMat, across);
    set([[(x0 + x1) / 2, y - 0.12, z - w / 2 + 0.2, x1 - x0, 0.18, 0.1], [(x0 + x1) / 2, y - 0.12, z + w / 2 - 0.2, x1 - x0, 0.18, 0.1], [(x0 + x1) / 2 + 1, y + 0.95, z - w / 2, x1 - x0 - 2, 0.07, 0.12]], postMat);
    const posts = [];
    for (let x = x0 + 1.2; x <= x1; x += 2.4) for (const s of [-1, 1]) {
      const top = s < 0 && x > x0 + 2 ? y + 1.02 : y + 0.22;
      posts.push([(top + Y - 2.6) / 2, -x, z + s * w / 2, top - (Y - 2.6), 0.17, 0.17]);
    }
    set(posts, postMat, up);
    const bx = x1 - 3.1, by = y + 0.03, bench = [], legs = [];
    for (let i = 0; i < 4; i++) bench.push([z - 0.1, by + 0.46, -(bx + i * 0.12), 1.5, 0.035, 0.105]);
    for (let i = 0; i < 3; i++) bench.push([z - 0.1, by + 0.62 + i * 0.13, -(bx - 0.1 - i * 0.03), 1.5, 0.105, 0.035]);
    set(bench, deckMat, across);
    for (const dz of [-0.7, 0.5]) legs.push([by + 0.23, -bx - 0.34, z + dz, 0.46, 0.07, 0.07], [by + 0.46, -bx + 0.08, z + dz, 0.92, 0.07, 0.07]);
    set(legs, postMat, up);
    root.add(jetty);
  }

  // ---------------------------------------------------------------- the cabin beside the path to the jetty, and the trees it stands among
  const cabin = createCabin({ y: Y + Math.max(...[[2.4, 2.4], [2.4, -2.4], [-2.4, 2.4], [-2.4, -2.4], [5, 0]].map(([a, b]) => height(...byCabin(a, b)))) - 0.05, detailTex: mats.detailTex, snowy: (m) => snowy(m, season.uSnow) });
  root.add(cabin.root);
  const cabinTrees = [[-7.2, 3.4, "broadleaf", 13], [-3.6, 7.2, "broadleaf", 11], [-7.4, -2.4, "spruce", 17], [-5.2, -7.0, "broadleaf", 11], [1.0, -9.0, "broadleaf", 8], [-9.5, 7.5, "spruce", 19], [-9.5, -6.5, "spruce", 14], [2.0, 6.6, "bush", 1.5],
    [2.6, -4.1, "bush", 0.85], [4.6, -4.0, "bush", 0.7], [5.0, 4.0, "bush", 0.6], [5.4, -6.4, "bush", 1.3], [-0.8, -4.4, "bush", 0.8]]
    .map(([front, right, kind, h]) => { const [x, z] = byCabin(front, right); return { x, z, kind, h, keep: true }; });
  cabinTrees.slice(0, 2).forEach((t, i) => goldenTrees.value[i].set(t.x, t.z));      // the big crown behind the roof
  /** Open ground round the cabin, and towards the lake and the first view of it. */
  const yard = (x, z, low = false) => {
    if (cabinGap(x, z) < (low ? 0 : 3.2)) return true;
    const [ax, az] = [(x - CABIN.x) * 0.72 + (z - CABIN.z) * 0.69, (x - CABIN.x) * 0.69 - (z - CABIN.z) * 0.72];
    return !low && ax > 0 && ax < 17 && Math.abs(az) < 6;
  };

  // ---------------------------------------------------------------- water
  const river = createRiver({ height, stones: rocks.inWater, shared }), falls = createWaterfalls({ shared });
  const fish = createFish({ height, stones: rocks.inWater, shared });
  root.add(river.mesh, falls.group, fish.root);

  // ---------------------------------------------------------------- woods
  const steep = (x, z) => Math.hypot(height(x + 1.2, z) - height(x - 1.2, z), height(x, z + 1.2) - height(x, z - 1.2)) / 2.4;
  // open glades keep the views of the falls clear
  const GLADES = [FOREST.places.falls, FOREST.places.river, FOREST.places.source].map(({ pos: p, target: t }) => { const l = Math.hypot(t[0] - p[0], t[2] - p[2]); return { x: p[0], z: p[2], dx: (t[0] - p[0]) / l, dz: (t[2] - p[2]) / l, l: Math.min(l, 40), w: t[1] > 20 ? 11 : 6 }; });
  { const { pos: p, target: t } = FOREST.places.forest, l = Math.hypot(t[0] - p[0], t[2] - p[2]); GLADES.push({ x: p[0], z: p[2], dx: (t[0] - p[0]) / l, dz: (t[2] - p[2]) / l, l: 54, w: 20 }); }
  const glade = (x, z) => Math.min(...GLADES.map((g) => { const a = Math.min(g.l, Math.max(-3, (x - g.x) * g.dx + (z - g.z) * g.dz)); return Math.hypot(x - g.x - g.dx * a, z - g.z - g.dz * a) - g.w; }));      // < 0 inside
  const taken = (x, z) => Math.hypot((x - FIRE.x) / 80, (z - FIRE.z) / 46) < 1 || Math.hypot(x, z - 10) < 216 || Math.hypot(x - 290, z + 80) < 250;
  /** Room for a tree: > 0 where the bank ends, never on the cliffs, in the burn scar or where trees stand already. */
  const room = (x, z) => {
    if (taken(x, z) || !inForest(x, z) || glade(x, z) < 0) return -50;
    const { sd, c } = water(x, z), d = Math.min(sd - (c.pool ? 4.5 : 2.6), 40);
    return d < -8 || steep(x, z) > 0.95 ? -50 : d;
  };
  const big = [];
  for (const [x, z, kind, h] of [[84, -311, "spruce", 17], [53, -312, "spruce", 19], [57.5, -314.5, "broadleaf", 11], [87, -316, "broadleaf", 12], [79, -330, "spruce", 18], [51, -331, "spruce", 20], [56, -334, "spruce", 15], [73, -335, "broadleaf", 12], [97, -300, "broadleaf", 15], [101, -291, "spruce", 19],
    [96, -279, "broadleaf", 14], [38, -299, "spruce", 18], [36, -288, "broadleaf", 14], [40, -279, "spruce", 16]]) if (water(x, z).sd > 1.5 && !onDeck(x, z)) big.push({ x, z, kind, h });
  for (let i = 0; i < 60; i++) {      // bushes on the banks and ledges
    const c = COURSE[(r() * COURSE.length) | 0], s = r() < 0.5 ? -1 : 1, d = c.w + 2 + r() * 4, x = c.x - c.tz * s * d, z = c.z + c.tx * s * d;
    if (water(x, z).sd > 1.4 && !onDeck(x, z) && steep(x, z) < 1.1 && glade(x, z) > -3) big.push({ x, z, kind: "bush", h: 0.6 + r() * 0.8 });
  }
  big.push(...cabinTrees);
  const veg = createVegetation({
    clear: yard,
    tex: tex.surf, y0: Y, height, outside: room, isGrass: (x, z) => glade(x, z) < 1 && water(x, z).sd > 1.1 && !onDeck(x, z), center: [66, -372], radius: 172, focus: [[68, -298, 0], [SOURCE.x, SOURCE.z + 8, 16]], nearRadius: 42, shadowRadius: 48, conifers: 0.36, density: FOREST.treeDensity,
    ornamental: big, tufts: 7000, tuftShade: 0.5, tuftBox: [-20, -372, 170, 136],
  });
  root.add(veg.group);
  splat.uSplat.value = paintSplat(veg.trees, { deck: [JETTY.x0, JETTY.z], door: byCabin(6.8, 0) });

  // ferns: rosettes of arched fronds, thick along the water and under the edge of the trees
  const ferns = new THREE.Group();
  {
    const C = new Cards(17), N = 8;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * 6.283 + r() * 0.5, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-Math.sin(a), 0, Math.cos(a)), L = 0.75 + r() * 0.35, w = 0.23, S = 4;
      const at = (t) => d.clone().multiplyScalar(L * (t * 0.95)).add(V(0, L * (1.25 * t - 1.05 * t * t) * (0.85 + (k % 3) * 0.13), 0));
      for (let i = 0; i < S; i++) {
        const p = at(i / S), q = at((i + 1) / S), o = s.clone().multiplyScalar(w);
        C.quad(p.clone().sub(o), q.clone().sub(o), q.clone().add(o), p.clone().add(o), [i / S, 0, (i + 1) / S, 0, (i + 1) / S, 1, i / S, 1], () => V(d.x * 0.35, 1, d.z * 0.35).normalize(), (v) => 0.5 + 0.55 * Math.min(1, Math.hypot(v.x, v.z)));
      }
    }
    const fern = tex.surf.fern;
    for (const t of [fern.map, fern.alphaMap]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; }
    const batch = new Batch(C.geometry(), foliageMaterial(fern, { sway: 0.03, alphaTest: 0.38, kind: "grass" })), q = new THREE.Quaternion(), e = new THREE.Euler();
    const apart = spaced(0.62);
    for (let i = 0, n = 0; i < 14000 && n < 1500 * FOREST.treeDensity; i++) {
      const c = COURSE[(r() * COURSE.length) | 0], s = r() < 0.5 ? -1 : 1, d = c.w + 0.9 + r() * r() * 15, x = c.x - c.tz * s * d, z = c.z + c.tx * s * d;
      if (x < -60 || taken(x, z) || onDeck(x, z) || noise2(x * 0.16, z * 0.16) < 0.42 || water(x, z).sd < 0.9 || steep(x, z) > 1.3 || !apart(x, z) || cabinGap(x, z) < 0.3) continue;
      const h = 0.55 + r() * 0.75;
      batch.add(new THREE.Matrix4().compose(V(x, Y + height(x, z) - 0.05, z), q.setFromEuler(e.set((r() - 0.5) * 0.35, r() * 6.28, (r() - 0.5) * 0.35)), V(h, h * (0.8 + r() * 0.4), h)), new THREE.Color().setHSL(0.22 + r() * 0.07, 0.3 + r() * 0.25, 0.5 + r() * 0.28));
      n++;
    }
    for (const l of rocks.ledges) if (r() < 0.5) {      // hanging from the ledges of the cliffs
      const h = 0.45 + r() * 0.5;
      batch.add(new THREE.Matrix4().compose(V(l.x, Y + l.y, l.z), q.setFromEuler(e.set(0.35, r() * 6.28, 0)), V(h, h, h)), new THREE.Color().setHSL(0.24 + r() * 0.05, 0.35, 0.5 + r() * 0.25));
    }
    batch.build(ferns);
    root.add(ferns);
  }
  // reeds in the pool's quiet shallows
  {
    const list = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < 1400 && list.length < 260; i++) {
      const a = -0.3 + r() * 3.6, k = 0.88 + r() * 0.12, x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + Math.sin(a) * POND.rz * k;
      if (noise2(x * 0.3, z * 0.3) < 0.55 || onDeck(x, z) || Math.hypot(x - 59, z + 278) < 8) continue;
      list.push([x, z]);
    }
    const im = new THREE.InstancedMesh(new THREE.ConeGeometry(0.022, 1, 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x7c8a45, roughness: 1 }), list.length);
    list.forEach(([x, z], i) => im.setMatrixAt(i, m.compose(V(x, WATER_Y - 0.3, z), q.setFromEuler(e.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3)), V(1, 1.1 + r(), 1))));
    ferns.add(im);
  }

  // ---------------------------------------------------------------- motes by day, fireflies on warm nights
  const MOTES = 420, FLIES = 150;
  const pu = { uTime: shared.uTime, uScale: { value: 500 }, uMote: { value: 0 }, uFly: { value: 0 }, uWind: shared.uWind, uSun: shared.uSun, uSunDir: shared.uSunDir };
  const pts = (() => {
    const g = new THREE.BufferGeometry(), n = MOTES + FLIES, pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const fly = i >= MOTES, a = r() * 6.283, k = fly ? 0.8 + r() * 0.75 : Math.sqrt(r()) * 1.7;
      const x = POND.x + Math.cos(a) * POND.rx * k, z = POND.z + 4 + Math.sin(a) * POND.rz * k;
      pos.set([x, Math.max(WATER_Y, Y + height(x, z)) + (fly ? 0.4 + r() * 2.2 : 0.4 + r() * r() * 9), z], i * 3);
      seed.set([r(), r(), r(), fly ? 1 : 0], i * 4);
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: pu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uMote, uFly, uWind; uniform vec3 uSun, uSunDir;
        attribute vec4 aSeed; varying vec3 vCol;
        void main() {
          vec3 p = position; float t = uTime * (0.25 + aSeed.x * 0.35), w = aSeed.w;
          // wander on a closed path; the wind widens the motes' drift
          float amp = mix(1.2 + uWind * 3.0, 1.6, w);
          p += amp * vec3(sin(t + aSeed.y * 40.0) + 0.5 * sin(t * 2.3 + aSeed.z * 20.0), 0.35 * sin(t * 1.4 + aSeed.z * 50.0), cos(t * 0.8 + aSeed.x * 60.0));
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float blink = pow(max(0.0, sin(uTime * (0.9 + aSeed.x) + aSeed.y * 30.0)), 3.0);
          float glow = 0.3 + 1.5 * pow(max(0.0, dot(normalize(p - cameraPosition), uSunDir)), 6.0);        // motes flare against the sun
          vCol = mix(uSun * vec3(0.5, 0.48, 0.38) * glow * uMote, vec3(1.6, 2.4, 0.5) * blink * uFly, w) * smoothstep(0.5, 2.0, -mv.z);
          gl_PointSize = clamp(mix(0.045 + aSeed.z * 0.04, 0.22, w) * uScale / max(0.1, -mv.z), 1.0, 26.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d); gl_FragColor = vec4(vCol * a * a, 1.0); }`,
    }));
    m.frustumCulled = false;
    root.add(m);
    return m;
  })();

  // ---------------------------------------------------------------- per frame (called from the existing render loop)
  const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), pool = new THREE.Sphere(V(POND.x, WATER_Y, POND.z), POND.rx * 1.2), heart = V(68, Y + 10, FALLS[1].z);
  let time = 0, hq = false, tick = 0;
  return {
    root, river, falls, rocks, fish, cabin, WATER_Y,
    setQuality(high) {
      hq = FOREST.quality === "auto" ? high : FOREST.quality === "high";
      river.setMirrorSize(hq ? 1024 : 384);
    },
    update(dt, reflect = true, turn = tick++ % 2 === 0) {
      time += dt;
      const dist = camera.position.distanceTo(heart);
      const close = dist < 420;                          // from the plant and the office only the hill shows, through the haze
      river.mesh.visible = falls.group.visible = rocks.group.visible = close;
      ferns.visible = jetty.visible = dist < 150;
      cabin.root.visible = dist < 260;
      pts.visible = fish.root.visible = false;
      if (!close) return;
      rocks.setDistance(dist);
      falls.setDetail(dist, hq);
      const { day, night } = seasons.light;
      cabin.update(night, shared.uIce.value);
      const dir = shared.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
      shared.uSun.value.copy(sun.color).multiplyScalar(sun.intensity * (dir.y > 0 ? 1 : 0));
      shared.uTime.value = time % 3600;
      shared.uWind.value = seasons.wind;
      shared.uDay.value = Math.max(day, 0.06);
      shared.uIce.value += ((seasons.name === "winter" ? 1 : 0) - shared.uIce.value) * Math.min(1, dt * 1.5);
      shared.uFogColor.value.copy(scene.fog.color); shared.uSky.value.copy(scene.fog.color);
      shared.uFog.value.set(scene.fog.near, scene.fog.far);
      const s = seasons.name, dry = seasons.weather === "rain" ? 0 : 1, px = (scene.userData.scale ?? 1) * renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      pu.uMote.value = dry * day * (s === "winter" ? 0.25 : 1);
      pu.uFly.value = dry * night * (s === "summer" ? 1 : s === "spring" ? 0.6 : 0);
      pu.uScale.value = px; falls.setScale(px);
      pts.visible = dist < 160 && pu.uMote.value + pu.uFly.value > 0.01;

      camera.updateMatrixWorld();
      fish.update(dt, camera);

      // the mirror image: only when the pool is near and in view (every other frame in Fast quality, the one in which the shadows are not drawn)
      const u = river.uniforms.uMirror;
      u.value = mirror ? 1 - THREE.MathUtils.smoothstep(dist, 130, 165) : 0;
      if (u.value <= 0 || camera.position.y < WATER_Y || !frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(pool)) { return; }
      if (!reflect || (!hq && !turn)) return;
      const hidden = [...hideInMirror(), pts, river.mesh, fish.root, ferns, ...falls.particles].filter((o) => o?.visible);
      for (const o of hidden) o.visible = false;
      river.renderMirror(renderer, scene, camera);
      for (const o of hidden) o.visible = true;
    },
  };
}
