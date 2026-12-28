// Rock: the shared PBR rock surface (triplanar colour, roughness and normal maps, strata, moss, wet stone, snow) used
// by the cliffs in the ground mesh and by every stone, and the stones themselves: fractured cliff blocks, boulders
// and pebbles, instanced.
import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { FOREST, POND, YARD_Y } from "./layout.js";
import { noise2, rng } from "./forest.js";
import { COURSE, FALLS, LEVEL, LIP_ROCKS, SOURCE, water } from "./terrain.js";

const Y = YARD_Y;
export const ROCK_PARS = /* glsl */ `
uniform sampler2D uRockMap, uRockData;       // colour; normal slope (RG) + roughness (B)
uniform vec4 uFallA[2]; uniform vec2 uFallB[2];
uniform float uRockSnow, uRain; uniform sampler2D uTurb;
float rockEdge = 0.0;                          // how far this spot stands out: worn pale on the stones
varying vec3 vRk;
float fallSpray(vec3 p) {                      // wet stone round the falls
  float w = 0.0;
  for (int i = 0; i < 2; i++) {
    float side = max(abs(p.x - uFallA[i].x) - uFallA[i].z, 0.0), front = abs(p.z - uFallA[i].y);
    w = max(w, (1.0 - smoothstep(1.0, 7.0, length(vec2(side, front * 0.7)))) * smoothstep(uFallB[i].x + 1.0, uFallB[i].x - 1.5, p.y) * smoothstep(uFallB[i].y - 2.0, uFallB[i].y, p.y));
  }
  return w;
}
vec3 rkDx, rkDy;                               // how fast the position changes from pixel to pixel
#ifdef ROCK_BRANCH
  #define RKT(t, uv, dx, dy) textureGrad(t, uv, dx, dy)
#else
  #define RKT(t, uv, dx, dy) texture2D(t, uv)
#endif
void rockSurface(vec3 p, vec3 n, float wet, out vec3 col, out float rough, out vec3 nrm) {
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  vec3 q = p * 0.21;
  vec3 dx = RKT(uRockData, q.zy, (rkDx * 0.21).zy, (rkDy * 0.21).zy).rgb, dy = RKT(uRockData, q.xz, (rkDx * 0.21).xz, (rkDy * 0.21).xz).rgb, dz = RKT(uRockData, q.xy, (rkDx * 0.21).xy, (rkDy * 0.21).xy).rgb;
  col = RKT(uRockMap, q.zy, (rkDx * 0.21).zy, (rkDy * 0.21).zy).rgb * w.x + RKT(uRockMap, q.xz, (rkDx * 0.21).xz, (rkDy * 0.21).xz).rgb * w.y + RKT(uRockMap, q.xy, (rkDx * 0.21).xy, (rkDy * 0.21).xy).rgb * w.z;
  rough = dot(vec3(dx.b, dy.b, dz.b), w);
  vec3 s = vec3(0.0, dx.g - 0.5, dx.r - 0.5) * w.x + vec3(dy.r - 0.5, 0.0, dy.g - 0.5) * w.y + vec3(dz.r - 0.5, dz.g - 0.5, 0.0) * w.z;
  nrm = normalize(n - s * 1.7);
  vec3 big = RKT(uRockMap, p.xz * 0.037 + p.y * 0.021, rkDx.xz * 0.037 + rkDx.y * 0.021, rkDy.xz * 0.037 + rkDy.y * 0.021).rgb;
  float strata = sin(p.y * 3.1 + big.g * 9.0 + p.x * 0.12) * 0.5 + 0.5;
  col *= (0.72 + big.g * 0.95) * mix(1.0, 0.72 + 0.4 * strata, 1.0 - w.y);
  col = mix(col, col * vec3(1.08, 1.0, 0.88), smoothstep(0.3, 0.5, big.r));
  // turbulence: weathered stains and a net of fine cracks
  vec3 tu = RKT(uTurb, p.zy * 0.13, rkDx.zy * 0.13, rkDy.zy * 0.13).rgb * w.x + RKT(uTurb, p.xz * 0.13, rkDx.xz * 0.13, rkDy.xz * 0.13).rgb * w.y + RKT(uTurb, p.xy * 0.13, rkDx.xy * 0.13, rkDy.xy * 0.13).rgb * w.z;
  col *= (0.66 + 0.6 * tu.r) * (1.0 - 0.42 * tu.g);
  col = mix(col, col * vec3(1.16, 1.0, 0.8), smoothstep(0.55, 0.95, tu.b) * 0.5);
  // edge wear: ridges are rubbed bare and pale, creases keep the dirt
  float bare = smoothstep(0.12, 0.6, rockEdge + (tu.r - 0.45) * 0.5);
  col = mix(col * (1.0 - 0.35 * smoothstep(0.05, 0.5, -rockEdge)), col * 1.18 + vec3(0.04, 0.038, 0.034), bare);
  // moss lies where the stone faces up and thins out on the edges
  float moss = smoothstep(0.3, 0.78, nrm.y + (big.g - 0.33) * 2.1 + (rough - 0.8) * 0.5) * (1.0 - 0.55 * wet) * (1.0 - 0.3 * bare);
  col = mix(col, vec3(0.075, 0.115, 0.022) * (0.65 + 2.1 * col.g + big.g), moss * 0.88);
  rough = mix(rough, 1.0, moss);
  col *= 1.0 - 0.52 * wet;
  rough = mix(rough, 0.2, wet * (1.0 - moss * 0.6));
  col = mix(col, vec3(0.9, 0.93, 0.97), uRockSnow * smoothstep(0.35, 0.7, nrm.y) * (1.0 - wet * 0.7) * 0.94);
}`;
export function rockUniforms(tex, ground) {
  return {
    uRockMap: { value: tex.surf.rock.map }, uRockData: { value: tex.surf.rock.roughnessMap },
    uFallA: { value: FALLS.map((f) => new THREE.Vector4(f.x + f.dx * 1.2, f.z + f.dz * 1.2, f.hw, 0)) },
    uFallB: { value: FALLS.map((f) => new THREE.Vector2(Y + f.y0, Y + f.y1)) },
    uTurb: { value: tex.surf.turbulence }, uRockSnow: ground.uSnow, uRain: ground.uWet,
  };
}
export function rockMaterial(uniforms) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 1.1 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRk;\nattribute float aWater, aEdge; varying float vWater, vEdge;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
  vWater = aWater; vEdge = aEdge;
#ifdef USE_INSTANCING
  vRk = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
#else
  vRk = (modelMatrix * vec4(position, 1.0)).xyz;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWater, vEdge;" + ROCK_PARS)
      .replace("#include <normal_fragment_maps>", `
  float rkRough; vec3 rkN, rkCol;
  rockEdge = vEdge;
  float rkWet = max(max(fallSpray(vRk), 1.0 - smoothstep(0.04, 0.32, vRk.y - vWater)), uRain * 0.8);
  rockSurface(vRk, inverseTransformDirection(normal, viewMatrix), rkWet, rkCol, rkRough, rkN);
  diffuseColor.rgb = rkCol; roughnessFactor = rkRough;
  normal = normalize((viewMatrix * vec4(rkN, 0.0)).xyz);`);
  };
  m.customProgramCacheKey = () => "forest-rock";
  return m;
}

/** How far each corner of a mesh stands out from its neighbours: > 0 on ridges, < 0 in cracks. */
export function edgeOf(m) {
  const P = m.attributes.position, N = m.attributes.normal, I = m.index.array, rise = new Float32Array(P.count), num = new Float32Array(P.count), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) for (let k = 0; k < 3; k++) {
    const p0 = I[i + k], p1 = I[i + ((k + 1) % 3)];
    a.fromBufferAttribute(P, p0); b.fromBufferAttribute(P, p1).sub(a); const l = b.length() || 1;
    rise[p0] -= b.dot(a.fromBufferAttribute(N, p0)) / l; num[p0]++;
    rise[p1] += b.dot(a.fromBufferAttribute(N, p1)) / l; num[p1]++;
  }
  return new THREE.BufferAttribute(rise.map((v, i) => Math.max(-1, Math.min(1, (v / Math.max(1, num[i])) * 3))), 1);
}
/** A stone broken along planes: the shape inside a set of random cuts, softened, then roughened by noise. */
function stoneGeo(seed, detail, blocky) {
  const r = rng(seed * 31 + 7), cuts = [], v = new THREE.Vector3();
  if (blocky) {      // bedded rock: near-parallel beds and joints, plus a few odd breaks
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) cuts.push([new THREE.Vector3(x + (r() - 0.5) * 0.35, y + (r() - 0.5) * 0.22, z + (r() - 0.5) * 0.35).normalize(), 0.72 + r() * 0.2]);
    for (let i = 0; i < 8; i++) cuts.push([new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(), 0.84 + r() * 0.24]);
  } else for (let i = 0; i < 17; i++) cuts.push([new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.72 + r() * 0.26]);
  const n3 = (x, y, z) => (noise2(x + seed, y + z * 0.7) + noise2(y + 7, z + x * 0.7) + noise2(z - 3 + seed, x + y * 0.7)) / 3;
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let s = 0;
    const sharp = blocky ? 26 : 13;
    for (const [n, d] of cuts) { const c = v.dot(n) / d; if (c > 0) s += Math.pow(c, sharp); }
    let R = 1 / Math.pow(Math.max(s, 1e-6), 1 / sharp);
    R = Math.min(R, 1.45);
    R *= 1 + (n3(v.x * 2.4 + 9, v.y * 2.4 + 9, v.z * 2.4 + 9) - 0.5) * 0.26 + (n3(v.x * 7 + 9, v.y * 7 + 9, v.z * 7 + 9) - 0.5) * 0.12;
    if (blocky) { const y = v.y * R; R *= 1 - 0.075 * Math.pow(Math.abs(Math.sin(y * 5.2 + n3(v.x * 2 + 5, 2, v.z * 2 + 5) * 3)), 10); }     // bedding cracks
    p.setXYZ(i, v.x * R, v.y * R, v.z * R);
  }
  g.computeVertexNormals();
  const sum = new Map(), key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const k = key(i), o = sum.get(k) || new THREE.Vector3(); sum.set(k, o.add(v.fromBufferAttribute(n, i))); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(key(i))).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  g.deleteAttribute("uv");
  const m = mergeVertices(g, 1e-4);
  m.setAttribute("aEdge", edgeOf(m));
  return m;
}

export function createRocks({ height, material, clear = () => false, more = () => {} }) {
  const group = new THREE.Group(), near = new THREE.Group(), far = new THREE.Group();
  group.name = "rocks";
  group.add(near, far);
  const r = rng(515), stones = { block: [], boulder: [], pebble: [] }, density = FOREST.rockDensity;
  const put = (kind, x, y, z, sx, sy, sz, yaw = r() * 6.28, tilt = 0.25) => stones[kind].push({ x, y, z, sx, sy, sz, yaw, tx: (r() - 0.5) * tilt, tz: (r() - 0.5) * tilt, w: water(x, z).c.y });

  // cliff blocks, bedded into both cliff faces: walk back from the front until the ground reaches the course's height
  for (const [i, f] of FALLS.entries()) {
    const reach = i ? 50 : 34, H = f.y0 - f.y1, n = (i ? 330 : 95) * density;
    for (let k = 0; k < n; k++) {
      // all sizes, from slabs to buttresses; bare cliff shows between them, more of it further out
      const px = f.x + (r() * 2 - 1) * reach, off = Math.abs(px - f.x) - f.hw, big = Math.pow(r(), 1.8), tall = r() < 0.3 ? 1.9 : 0.75, sx = 0.8 + big * 2.9;
      if (off < sx * 0.85 + 0.1 || r() < Math.max(0, off - 14) * 0.02) continue;
      const y = f.y1 + H * (0.02 + 0.93 * r());
      let z = f.z + 22;
      while (z > f.z - 26 && height(px, z) < y) z -= 0.4;
      if (z <= f.z - 26 || height(px, z - 3) - height(px, z + 3) < H * 0.32) continue;       // only where it is steep
      put("block", px, y, z - 0.35 * sx, sx, Math.min(sx * tall * (0.7 + r() * 0.4), H * 0.3), sx * (0.55 + r() * 0.5), (r() - 0.5) * 1.5, 0.42);
    }
    // fallen stone at the foot, heaviest beside the water
    for (let k = 0; k < (i ? 46 : 16) * density; k++) {
      const a = r() < 0.5 ? -1 : 1, off = r() * r() * reach * 0.6, x = f.x + a * (f.hw + 1.2 + off), z0 = f.z + 1 + r() * 5, s = (0.5 + r() * r() * 1.5) * (i ? 1 : 0.7);
      if (clear(x, z0) || Math.abs(height(x, z0) - f.y1) > 3) continue;
      put("boulder", x, height(x, z0) + s * 0.1, z0, s * (0.8 + r() * 0.6), s * (0.55 + r() * 0.35), s * (0.8 + r() * 0.5), r() * 6.28, 0.6);
    }
    // shoulders that hold the water at each lip
    for (const s of [-1, 1]) {
      put("block", f.x + s * (f.hw + 1.35), f.y0 - 0.3, f.z - 0.4, 1.5, 1.2, 1.7, s * 0.25, 0.1);
      put("block", f.x + s * (f.hw + 1.7), f.y1 + H * 0.45, f.z + 0.2, 1.7, H * 0.3, 1.5, -s * 0.2, 0.1);
      for (let k = 0; k < 4; k++) put("boulder", f.x + s * (f.hw * (0.75 + r() * 0.45)), f.y1 - 0.1, f.z + 1.6 + r() * 2.6, 0.5 + r() * 0.8, 0.4 + r() * 0.4, 0.5 + r() * 0.6, r() * 6.28, 0.7);
    }
  }
  // stones along the banks and in the stream
  const along = (kind, n, near0, near1, size) => {
    for (let i = 0; i < n * density; i++) {
      const c = COURSE[(r() * COURSE.length) | 0], a = r() < 0.5 ? -1 : 1, d = c.w + near0 + r() * (near1 - near0);
      const x = c.x - c.tz * a * d + (r() - 0.5), z = c.z + c.tx * a * d + (r() - 0.5), s = size(r);
      if (FALLS.some((f) => Math.abs(x - f.x) < f.hw + s && Math.abs(z - f.z - 1) < 3.5)) continue;
      if (clear(x, z)) continue;
      const hit = water(x, z), y = height(x, z);
      if (hit.sd < near0 - 0.8 || Math.abs(y - hit.c.y) > 2.2) continue;
      put(kind, x, y + s * 0.16, z, s * (0.8 + r() * 0.5), s * (0.55 + r() * 0.3), s * (0.8 + r() * 0.5));
    }
  };
  along("boulder", 330, -0.7, 2.6, (q) => 0.35 + q() * q() * 1.35);
  along("boulder", 210, -3.4, -0.6, (q) => 0.28 + q() * q() * 0.85);
  along("pebble", 1500, -0.9, 1.7, (q) => 0.07 + q() * q() * 0.26);
  // the rims of the lake and the source pond
  for (const P of [POND, SOURCE]) for (let a = 0; a < 6.28; a += 0.1 / density) {
    const k = 1.0 + r() * 0.1, x = P.x + Math.cos(a) * P.rx * k, z = P.z + Math.sin(a) * P.rz * k, s = 0.35 + r() * r() * 1.5, hit = water(x, z);
    if ((P === POND && z < -302) || hit.sd < -0.8 || !hit.c.pool || clear(x, z)) continue;
    put("boulder", x, height(x, z) + s * 0.15, z, s * (0.8 + r() * 0.5), s * (0.6 + r() * 0.25), s * (0.8 + r() * 0.5));
  }

  // the sill the pond runs over: stones either side and steps in the overflow
  for (let i = 0; i < 26; i++) {
    const t = r(), a = r() < 0.5 ? -1 : 1, x = SOURCE.x + a * (i < 14 ? 2.7 + r() * 1.5 : r() * 2), z = SOURCE.z + SOURCE.rz + 0.2 + t * 8, s = i < 14 ? 0.55 + r() * 0.9 : 0.25 + r() * 0.4;
    put("boulder", x, height(x, z) + s * 0.15, z, s * (0.8 + r() * 0.5), s * (0.6 + r() * 0.3), s * (0.8 + r() * 0.5), r() * 6.28, 0.5);
  }

  // rocks on the edges of the falls, their crowns just breaking the water that runs over them
  for (const o of LIP_ROCKS) put("boulder", o.x, o.f.y0 + o.h + 0.05 - o.s * 0.62, o.z, o.s, o.s * 0.78, o.s * 0.85, r() * 6.28, 0.3);

  // and the ledge under the big one, where the parted water would show the gravel of the bed
  for (const o of LIP_ROCKS) if (o.s > 1) put("block", o.x, o.f.y0 - 0.72, o.f.z - 0.72, 1.75, 0.62, 1.05, 0.05, 0.04);

  more(put, r);

  // instancing: detailed stones close up, plain ones from afar
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const build = (kind, variants, detail, parent, shadow) => {
    for (let v = 0; v < variants; v++) {
      const shape = stoneGeo(v + (kind === "block" ? 1 : 11), detail, kind === "block"), tiles = new Map();
      // one mesh per stretch of land, so what is out of view is culled
      stones[kind].forEach((o, i) => { if (i % variants !== v) return; const k = `${Math.floor(o.x / 45)},${Math.floor((o.z + 25) / 55)}`; if (!tiles.has(k)) tiles.set(k, []); tiles.get(k).push(o); });
      for (const list of tiles.values()) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", shape.attributes.position); g.setAttribute("normal", shape.attributes.normal); g.setAttribute("aEdge", shape.attributes.aEdge); g.setIndex(shape.index);
        g.setAttribute("aWater", new THREE.InstancedBufferAttribute(new Float32Array(list.map((o) => Y + o.w)), 1));
        const im = new THREE.InstancedMesh(g, material, list.length);
        list.forEach((o, i) => im.setMatrixAt(i, m.compose(V(o.x, Y + o.y, o.z), q.setFromEuler(e.set(o.tx, o.yaw, o.tz)), V(o.sx, o.sy, o.sz))));
        im.castShadow = shadow; im.receiveShadow = true;
        im.computeBoundingSphere();
        parent.add(im);
      }
    }
  };
  build("block", 5, 5, near, true); build("boulder", 5, 3, near, true); build("pebble", 3, 1, near, false);
  build("block", 3, 2, far, true); build("boulder", 3, 1, far, false);
  far.visible = false;
  return {
    group,
    /** Tops of the cliff blocks, for ferns to grow on. */
    ledges: stones.block.map((o) => ({ x: o.x, y: o.y + o.sy * 0.7, z: o.z + o.sz * 0.2 })),
    /** Stones standing in the water: the river draws foam round them. */
    inWater: stones.boulder.filter((o) => o.sx > 0.38 && water(o.x, o.z).sd < 0.6).map((o) => ({ x: o.x, z: o.z, s: Math.max(o.sx, o.sz) })),
    setDistance(d) { near.visible = d < 120; far.visible = !near.visible; },
  };
}
