// Triplanar surface detail for meshes without UVs (all Forma/Sculta exports) and for procedural
// geometry: object-space projection of a packed detail texture adds paint orange-peel, grime,
// brushed-metal streaks, wood grain, concrete pores or brick courses, modulating colour, roughness
// and a derivative bump on top of any existing material. Object space keeps the detail glued to
// moving parts (robots, trucks, pallets) and to instanced meshes.
import * as THREE from "three";

//            scale  colVar grime  bump   roughV streak brick  grain
export const PRESETS = {
  paint:     [2.2,   0.03,  0.08,  0.10,  0.16,  0.0,   0],
  paintDark: [2.2,   0.06,  0.08,  0.12,  0.18,  0.0,   0],
  plastic:   [3.0,   0.02,  0.05,  0.06,  0.10,  0.0,   0],
  metal:     [1.6,   0.04,  0.08,  0.10,  0.14,  1.0,   0],
  iron:      [3.5,   0.16,  0.32,  0.9,   0.22,  0.2,   0],
  concrete:  [1.2,   0.11,  0.13,  0.9,   0.15,  0.0,   0],
  paving:    [0.35,  0.10,  0.12,  0.3,   0.12,  0.0,   0],
  refractory:[1.8,   0.12,  0.30,  0.7,   0.12,  0.0,   1],
  brick:     [1.4,   0.22,  0.35,  1.0,   0.12,  0.0,   1],
  rubber:    [6.0,   0.06,  0.15,  0.35,  0.10,  0.0,   0],
  wood:      [2.0,   0.10,  0.14,  0.8,   0.14,  1.0,   0,    1],
  paper:     [4.0,   0.07,  0.12,  0.25,  0.08,  0.3,   0],
  floor:     [0.45,  0.03,  0.16,  0.0,   0.10,  0.0,   0],
  ground:    [0.12,  0.06,  0.25,  0.0,   0.06,  0.0,   0],
};

/** How worn the edges get (0 … 1) and what shows underneath: bare steel, raw concrete, pale wood. */
const WEAR = {
  paint: [0.6, [0.42, 0.42, 0.43]], paintDark: [0.5, [0.4, 0.4, 0.41]], iron: [0.7, [0.45, 0.42, 0.4]], metal: [0.35, [0.75, 0.76, 0.78]], plastic: [0.25, [0.6, 0.6, 0.6]],
  concrete: [0.6, [0.62, 0.6, 0.56]], refractory: [0.6, [0.5, 0.42, 0.36]], wood: [0.6, [0.6, 0.5, 0.38]],
};
const REACH = 0.1;         // metres from an edge that aWear can tell

const GLB_PRESET = [
  [/^(glow_|screen|glass|guard_glass|window_glass|cab_glass|cullet_glass|lens|headlight|taillight|beacon_|lamp_|film_roll|label_gold|cab_white|box_white|cab_blue|livery_gold|reflex_|plate_|seam_|grille_bar|car_paint|car_glass)/, null],
  [/^(stainless|hopper_steel|chute_steel|cylinder_steel|fan_steel|fan_blade|fan_hub|stack_steel|peel_steel|roller_steel|rim_steel|tank_alu|gripper_alu|fork_steel|mesh_belt|vacuum_plate|shear_steel|rail_alu|rim_alloy)$/, "metal"],
  [/^(mould_iron|mould_steel|burner_steel)$/, "iron"],
  [/^concrete_plinth$/, "concrete"],
  [/^refractory$/, "refractory"],
  [/^chimney_brick$/, "brick"],
  [/^(rubber|tyre|gripper_rubber)$/, "rubber"],
  [/^(pallet_wood|pallet_block|cargo_floor)$/, "wood"],
  [/^(kraft|core_card|carton_print|label_paper|tape)$/, "paper"],
  [/^(robot_white|robot_dark|robot_accent|camera_body|lidar)$/, "plastic"],
  [/(dark|black)/, "paintDark"],
];
export function presetForGLB(name) {
  for (const [re, p] of GLB_PRESET) if (re.test(name)) return p;
  return "paint";
}

const VERT_PARS = `
varying vec3 vTpPos;
varying vec3 vTpNrm;`;
const FRAG_WEAR = `
uniform vec4 tpC;   // edge wear: colour underneath, amount
varying vec3 vWear;`;
const FRAG_PARS = `
uniform sampler2D tpTex;
uniform vec4 tpA;   // scale, colour variation, grime, bump
uniform vec4 tpB;   // roughness variation, streak weight, brick, wood grain
varying vec3 vTpPos;
varying vec3 vTpNrm;
vec3 tpW() { vec3 n = pow(abs(normalize(vTpNrm)), vec3(4.0)); return n / (n.x + n.y + n.z + 1e-5); }
vec3 tpSample(float s, vec3 w) {
  vec3 p = vTpPos * s;
  return texture2D(tpTex, p.zy).rgb * w.x + texture2D(tpTex, p.xz).rgb * w.y + texture2D(tpTex, p.xy).rgb * w.z;
}
float tpBrick(vec2 p) {
  p /= vec2(0.24, 0.08);
  p.x += 0.5 * mod(floor(p.y), 2.0);
  vec2 f = fract(p);
  float m = min(min(f.x, 1.0 - f.x) * 0.24, min(f.y, 1.0 - f.y) * 0.08);
  return smoothstep(0.004, 0.009, m);
}
float tpBricks(vec3 w) {
  vec3 p = vTpPos;
  return tpBrick(p.zy) * w.x + tpBrick(p.xz) * w.y + tpBrick(p.xy) * w.z;
}
// Solid procedural wood: growth rings round a wandering heart line that runs along x, cut open by whatever
// face the surface is (long flames on the flat, rings on the ends), in 0.3 m boards. x: late wood, y: pores.
vec2 tpWood(vec3 p) {
  float id = floor(p.z / 0.3), h = fract(sin(id * 91.7 + 3.1) * 4375.85);
  float x = p.x + h * 17.0;
  vec3 warp = texture2D(tpTex, vec2(x * 0.11, p.z * 0.35 + h)).rgb - 0.5;
  vec2 q = vec2(p.y + 0.05 + h * 0.12, p.z - (id + 0.2 + h * 0.6) * 0.3) + warp.gr * vec2(0.07, 0.05);
  float d = length(q) * 62.0, ring = fract(d);
  float late = smoothstep(0.25, 0.88, ring) * (1.0 - smoothstep(0.9, 1.0, ring));
  late = mix(late, 0.42, smoothstep(0.35, 1.0, fwidth(d)));                  // rings finer than a pixel average out
  float pores = texture2D(tpTex, vec2(x * 0.45, (p.z + p.y) * 3.1)).b;
  return vec2(late, smoothstep(0.6, 0.85, pores));
}
vec3 tpPerturb(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = dFdx(surfPos), sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm), r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}`;

/** Add triplanar detail to a MeshStandard/Physical material (idempotent). */
export function applySurface(mat, preset, detailTex) {
  const p = typeof preset === "string" ? PRESETS[preset] : preset;
  if (!p || !mat || mat.userData.tp || !mat.isMeshStandardMaterial || mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return mat;
  const wear = typeof preset === "string" && WEAR[preset];
  const u = {
    tpTex: { value: detailTex },
    tpA: { value: new THREE.Vector4(p[0], p[1], p[2], p[3]) },
    tpB: { value: new THREE.Vector4(p[4], p[5], p[6], p[7] || 0) },
  };
  if (wear) { u.tpC = { value: new THREE.Vector4(...wear[1], wear[0]) }; mat.userData.wear = true; }
  mat.userData.tp = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>" + VERT_PARS + (wear ? "\nattribute vec3 aWear; varying vec3 vWear;" : ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTpPos = transformed;\nvTpNrm = objectNormal;" + (wear ? "\nvWear = aWear;" : ""));
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>" + FRAG_PARS + (wear ? FRAG_WEAR : ""))
      .replace("#include <color_fragment>", `#include <color_fragment>
vec3 tpw = tpW();
vec3 tpS = tpSample(tpA.x, tpw);
float tpBig = tpSample(tpA.x * 0.17, tpw).g;
float tpD = mix(tpS.r, tpS.b, tpB.y);
float tpG = smoothstep(0.42, 0.88, tpBig) * tpA.z;
float tpMortar = tpB.z > 0.5 ? tpBricks(tpw) : 1.0;
diffuseColor.rgb *= (1.0 + (tpD - 0.5) * 2.0 * tpA.y) * (1.0 - tpG);
diffuseColor.rgb = mix(diffuseColor.rgb * 0.55 + vec3(0.18), diffuseColor.rgb, tpMortar);
float tpH = tpD * 0.7 + tpMortar * 0.9;
if (tpB.w > 0.5) {
  vec2 wd = tpWood(vTpPos);
  diffuseColor.rgb *= mix(vec3(1.12, 1.08, 1.0), vec3(0.78, 0.70, 0.62), wd.x * 0.75) * (1.0 - 0.22 * wd.y);
  tpH = tpD * 0.25 + wd.x * 0.35 - wd.y * 0.3;
}` + (wear ? `
// edge wear: the finish is rubbed and chipped off along the real edges of the part, more in some stretches than in others
float tpEdge = (1.0 - max(vWear.x, max(vWear.y, vWear.z))) * ${REACH.toFixed(2)};
float tpSoft = max(fwidth(tpEdge), 0.0015), tpChip = 0.0015 + 0.013 * smoothstep(0.5, 0.9, tpBig * 0.55 + tpS.r * 0.5);
float tpWorn = (1.0 - smoothstep(tpChip - tpSoft, tpChip + tpSoft, tpEdge)) * min(1.0, tpChip / tpSoft) * tpC.w;
diffuseColor.rgb = mix(diffuseColor.rgb, tpC.rgb * (0.75 + 0.5 * tpS.r), tpWorn);
tpH -= tpWorn * 0.3;` : ""))
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (tpD - 0.5) * 2.0 * tpB.x + tpG * 0.35, 0.04, 1.0);` + (wear ? "\nroughnessFactor = mix(roughnessFactor, 0.5, tpWorn * 0.7);" : ""))
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
float tpFade = 1.0 - smoothstep(6.0, 34.0, length(vViewPosition));
if (tpA.w * tpFade > 0.001) normal = tpPerturb(-vViewPosition, normal, vec2(dFdx(tpH), dFdy(tpH)) * tpA.w * tpFade * 0.02, faceDirection);`);
  };
  const prev = mat.customProgramCacheKey.bind(mat);
  mat.customProgramCacheKey = () => prev() + (wear ? "|tpw" : "|tp");
  mat.needsUpdate = true;
  return mat;
}

/**
 * Marks the sharp outer edges of a mesh for the edge wear: aWear is 1 on such an edge and falls off with distance (one value
 * per side of the triangle, so it stays exact inside it). Meshes without it simply show no wear.
 */
export function wearEdges(geo, { angle = 32, most = 16000 } = {}) {
  const P = geo.attributes.position, idx = geo.index ? geo.index.array : Uint32Array.from({ length: P.count }, (_, i) => i), tris = idx.length / 3;
  if (tris > most) return geo;
  const ids = new Map(), id = new Uint32Array(P.count);
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 5e3)},${Math.round(P.getY(i) * 5e3)},${Math.round(P.getZ(i) * 5e3)}`; let v = ids.get(k); if (v === undefined) ids.set(k, (v = ids.size)); id[i] = v; }
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new Float32Array(tris * 3), H = new Float32Array(tris * 3), edges = new Map(), limit = Math.cos((angle * Math.PI) / 180), size = ids.size;
  for (let t = 0; t < tris; t++) {
    A.fromBufferAttribute(P, idx[t * 3]); B.fromBufferAttribute(P, idx[t * 3 + 1]); C.fromBufferAttribute(P, idx[t * 3 + 2]);
    const la = B.distanceTo(C), lb = C.distanceTo(A), lc = A.distanceTo(B);
    B.sub(A); C.sub(A); B.cross(C); const area = B.length();
    if (area < 1e-10) continue;
    N.set([B.x / area, B.y / area, B.z / area], t * 3); H.set([area / la, area / lb, area / lc], t * 3);       // height above the side opposite each corner
    for (let k = 0; k < 3; k++) { const a = id[idx[t * 3 + ((k + 1) % 3)]], b = id[idx[t * 3 + ((k + 2) % 3)]], key = a < b ? a * size + b : b * size + a; const e = edges.get(key); if (e) e.push(t * 3 + k); else edges.set(key, [t * 3 + k]); }
  }
  const sharp = new Uint8Array(tris * 3);
  let any = 0;
  for (const e of edges.values()) {
    if (e.length !== 2) continue;
    const [p, q] = e, s = (p / 3) | 0, t = (q / 3) | 0;
    if (N[s * 3] * N[t * 3] + N[s * 3 + 1] * N[t * 3 + 1] + N[s * 3 + 2] * N[t * 3 + 2] > limit) continue;
    A.fromBufferAttribute(P, idx[q]).sub(B.fromBufferAttribute(P, idx[s * 3 + (((p % 3) + 1) % 3)]));                // the neighbour's far corner: below this face on an outer edge
    if (A.x * N[s * 3] + A.y * N[s * 3 + 1] + A.z * N[s * 3 + 2] > -1e-5) continue;
    sharp[p] = sharp[q] = 1; any++;
  }
  if (!any) return geo;
  const out = geo.index ? geo.toNonIndexed() : geo, wear = new Float32Array(tris * 9);
  for (let t = 0; t < tris; t++) for (let k = 0; k < 3; k++) for (let v = 0; v < 3; v++) wear[(t * 3 + v) * 3 + k] = !sharp[t * 3 + k] ? -20 : v === k ? 1 - H[t * 3 + k] / REACH : 1;
  out.setAttribute("aWear", new THREE.BufferAttribute(wear, 3));
  return out;
}
