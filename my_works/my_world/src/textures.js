// three.js side of the procedural textures: wraps generated canvases / ImageBitmaps into PBR
// texture sets, generating them in a Web Worker (in parallel with model downloads) when possible.
import * as THREE from "three";
import { generateSurfaceCanvases } from "./texgen.js";

function tex(c, srgb, aniso = 8) {
  const t = new THREE.Texture(c);
  t.needsUpdate = true;
  t.flipY = false; // same orientation for worker ImageBitmaps and main-thread canvases
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
/** A PBR set whose three maps always share the same repeat / offset / rotation. */
export class TexSet {
  constructor(c) {
    this.map = tex(c.color, true);
    this.roughnessMap = tex(c.rough, false);
    this.bumpMap = tex(c.bump, false);
  }
  get all() { return [this.map, this.roughnessMap, this.bumpMap]; }
  repeat(x, y) { for (const t of this.all) t.repeat.set(x, y); return this; }
  rotate(r) { for (const t of this.all) { t.rotation = r; t.center.set(0.5, 0.5); } return this; }
  clone() {
    const s = Object.create(TexSet.prototype);
    s.map = this.map.clone(); s.roughnessMap = this.roughnessMap.clone(); s.bumpMap = this.bumpMap.clone();
    for (const t of s.all) t.needsUpdate = true;
    return s;
  }
  /** Material props for MeshStandardMaterial. */
  props(bumpScale = 1) { return { map: this.map, roughnessMap: this.roughnessMap, bumpMap: this.bumpMap, bumpScale }; }
}

function wrap(c) {
  const out = {};
  for (const [k, v] of Object.entries(c)) out[k] = v.alpha ? { map: tex(v.color, true, 4), alphaMap: tex(v.alpha, false, 4) } : v.color ? new TexSet(v) : tex(v, false, 4);
  for (const k of WILD) for (const t of !out[k] ? [] : out[k].isTexture ? [out[k]] : Object.values(out[k])) wild.set(t, t.anisotropy);
  return out;
}

// soil, stone and leaves fill most of the view outdoors and have no straight lines to keep crisp: in Fast quality they are
// filtered more lightly when seen at a slant (paving, floors and markings keep the full filter)
const WILD = ["grass", "litter", "rock", "turbulence", "bark", "fern", "needles", "leaves", "tuft"], wild = new Map();
export function filterWild(full) {
  for (const [t, most] of wild) { const n = full ? most : Math.min(most, 2); if (t.anisotropy !== n) { t.anisotropy = n; t.needsUpdate = true; } }
}

// balanced groups (by pixel work) for parallel workers
const GROUPS = [["floor"], ["detail", "slats", "needles", "tuft"], ["cladding", "roof", "grating", "leaves"], ["precast", "asphalt", "chain", "bark"], ["rock", "fern"], ["turbulence"]];

function runWorker(names) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./texture-worker.js", import.meta.url), { type: "module" });
    w.onmessage = (e) => { w.terminate(); resolve(e.data); };
    w.onerror = (e) => { w.terminate(); reject(e); };
    w.postMessage(names);
  });
}

// meadow and forest floor are modelled blade by blade in Blender (blender/ground.py): colour, and one picture with height (red) and roughness (green)
const GROUND = { grass: [new URL("../assets/textures/ground_meadow.webp", import.meta.url).href, new URL("../assets/textures/ground_meadow_h.webp", import.meta.url).href], litter: [new URL("../assets/textures/ground_floor.webp", import.meta.url).href, new URL("../assets/textures/ground_floor_h.webp", import.meta.url).href] };
const picture = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i; };
async function loadGround() {
  return Object.fromEntries(await Promise.all(Object.entries(GROUND).map(async ([k, u]) => { const [color, relief] = await Promise.all(u.map(picture)); return [k, { color, rough: relief, bump: relief }]; })));
}

/** Generate every surface texture set in parallel workers, and load the ground; resolves to { floor, cladding, ..., detail }. */
export async function makeSurfaceTextures() {
  const ground = loadGround();
  if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      const n = Math.max(1, Math.min(GROUPS.length, (navigator.hardwareConcurrency || 4) - 1));
      const buckets = Array.from({ length: n }, () => []);
      GROUPS.forEach((g, i) => buckets[i % n].push(...g));
      const parts = await Promise.all(buckets.map(runWorker));
      return wrap(Object.assign({}, ...parts, await ground));
    } catch (err) {
      console.warn("texture workers unavailable, generating on the main thread", err);
    }
  }
  return wrap({ ...generateSurfaceCanvases(GROUPS.flat()), ...(await ground) });
}

/**
 * Replace a geometry's UVs with world-scale planar coordinates (metres / tile), choosing the
 * projection plane per vertex from its normal, so textures keep their real size on any box.
 * (ox, oy, oz) is the mesh offset, so neighbouring panels continue the same pattern.
 */
export function metricUV(geo, tx, ty = tx, ox = 0, oy = 0, oz = 0) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i) + oz;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let a, b;
    if (ay >= ax && ay >= az) { a = x; b = z; } else if (ax >= az) { a = z; b = y; } else { a = x; b = y; }
    uv[i * 2] = a / tx;
    uv[i * 2 + 1] = b / ty;
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}
