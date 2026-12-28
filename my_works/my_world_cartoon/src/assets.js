// GLB asset loading (Forma/Sculta exports in assets/models) and an instancing helper.
import * as THREE from "three";
import { createVehicles } from "./vehicles.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { realPaint, tuneGLBMaterial } from "./materials.js";
import { softNormals } from "./studio.js";

const AIRPORT = /^(hangar|terminal|jet_bridge|control_tower|radar_mast|radar_antenna|guard_cabin|boom_base|boom_arm|runway_light|taxi_sign|windsock|fence_post|flood_mast)$/;      // these take the paint of toon.js
const REAL = /^(jet_|heli_|car_|truck_|wheel$|forklift)/;      // aircraft and vehicles are the realistic ones, with their own colours

export const MODEL_NAMES = [
  "bottle", "furnace", "forming_machine", "mould_half", "lehr", "fan_blades", "inspection", "labeller", "label_roll",
  "pusher", "cullet_bin", "robot_base", "robot_turret", "robot_upper", "robot_fore", "robot_wrist", "gripper_bottles",
  "gripper_carton", "carton_closed", "pallet", "erector", "sealer", "wrapper_base", "wrapper_turntable", "wrapper_carriage",
  "dispenser", "truck_cab", "truck_body", "truck_door", "wheel", "forklift", "forklift_forks", "column", "truss", "rack",
  "cabinet", "silo", "motor", "car_sedan", "car_hatch", "car_suv", "car_pickup", "street_lamp",
  // airport
  "heli_md500", "heli_civil", "jet_dc8", "jet_pc24", "jet_rafale", "hangar", "terminal",
  "jet_bridge", "control_tower", "radar_mast", "radar_antenna", "guard_cabin",
  "boom_base", "boom_arm", "runway_light", "taxi_sign", "windsock", "fence_post", "flood_mast",
];

/** Planar UVs (largest two axes) for meshes that need a texture but were exported without UVs. */
function planarUV(geo, scale = 1) {
  geo.computeBoundingBox();
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  const axes = [["x", s.x], ["y", s.y], ["z", s.z]].sort((a, b) => b[1] - a[1]).map((a) => a[0]);
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const min = geo.boundingBox.min;
  for (let i = 0; i < pos.count; i++) {
    const v = { x: pos.getX(i) - min.x, y: pos.getY(i) - min.y, z: pos.getZ(i) - min.z };
    uv[i * 2] = scale ? v[axes[0]] * scale : v[axes[0]] / s[axes[0]];
    uv[i * 2 + 1] = scale ? v[axes[1]] * scale : v[axes[1]] / s[axes[1]];
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/**
 * Meshopt-compressed GLBs store quantized positions with a dequantizing node transform. Bake every
 * mesh's transform back into float geometry and flatten it under the root, so object space is in
 * metres again (the triplanar surface shader and planar UVs rely on that).
 */
function flatten(root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    const g = o.geometry;
    const pos = g.attributes.position;
    const f = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { f[i * 3] = pos.getX(i); f[i * 3 + 1] = pos.getY(i); f[i * 3 + 2] = pos.getZ(i); }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute("position", new THREE.BufferAttribute(f, 3));
    if (g.attributes.normal) {
      const n = g.attributes.normal, nf = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) { nf[i * 3] = n.getX(i); nf[i * 3 + 1] = n.getY(i); nf[i * 3 + 2] = n.getZ(i); }
      ng.setAttribute("normal", new THREE.BufferAttribute(nf, 3));
    }
    if (g.attributes.uv && o.material.map) {      // textured models (the downloaded aircraft)
      const t = g.attributes.uv, tf = new Float32Array(t.count * 2);
      for (let i = 0; i < t.count; i++) { tf[i * 2] = t.getX(i); tf[i * 2 + 1] = t.getY(i); }
      ng.setAttribute("uv", new THREE.BufferAttribute(tf, 2));
    }
    if (g.index) ng.setIndex(g.index);
    ng.applyMatrix4(o.matrixWorld);
    o.geometry = ng;
    o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.set(1, 1, 1);
    root.add(o);
  }
  for (const c of [...root.children]) if (!c.isMesh) root.remove(c);
}

export class Assets {
  constructor(mats) {
    this.mats = mats;
    this.models = {};
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.raw = null;
  }
  /** Download + decode all models (can start before the materials exist). */
  fetch(onProgress) {
    let done = 0;
    this.raw = Promise.all(MODEL_NAMES.map(async (name) => {
      const gltf = await this.loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
      flatten(gltf.scene);
      onProgress?.(++done / MODEL_NAMES.length, name);
      return [name, gltf.scene];
    }));
    return this.raw;
  }
  /** Apply the material library to the downloaded models. */
  async load(onProgress) {
    if (!this.raw) this.fetch(onProgress);
    const list = await this.raw;
    Object.assign(this.models, createVehicles());
    for (const root of Object.values(this.models)) root.traverse((o) => { if (o.isMesh) o.material.userData.toon = true; });
    for (const [name, root] of list) {
      const cache = new Map(), real = REAL.test(name), studio = !real && !AIRPORT.test(name);
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        const src = o.material;
        if (!cache.has(src)) cache.set(src, real ? realPaint(src, this.mats) : tuneGLBMaterial(src, this.mats, name, studio));
        o.material = cache.get(src);
        if (studio && !o.material.transparent) o.geometry = softNormals(o.geometry);
        if (o.material === this.mats.molten) planarUV(o.geometry, 1.2);
        if (o.material === this.mats.screen) planarUV(o.geometry, 0);
        if (o.material.transparent) o.castShadow = false;
      });
      this.models[name] = root;
    }
  }
  /** The moving parts of an aircraft from the build script of my_world: { body, gear, rotor, tail } groups, plus the rotor axes. */
  parts(name) {
    const m = this.models[name], out = { ...m.userData, axes: { mast: m.userData.mast, tail: m.userData.tail } };
    for (const k of ["body", "gear", "rotor", "tail"]) {
      const g = new THREE.Group();
      for (const o of m.children) if (o.name.startsWith(k)) g.add(o.clone());
      out[k] = g.children.length ? g : null;
    }
    return out;
  }
  /** A placed copy (shares geometry and materials). */
  get(name) {
    const m = this.models[name];
    if (!m) throw new Error(`model not loaded: ${name}`);
    return m.clone(true);
  }
  place(name, parent, x, y, z, rotY = 0) {
    const o = this.get(name);
    o.position.set(x, y, z);
    o.rotation.y = rotY;
    parent.add(o);
    return o;
  }
}

const HIDDEN = new THREE.Matrix4().compose(new THREE.Vector3(0, -50, 0), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));

/** One InstancedMesh per sub-mesh of a GLB, with a free list. */
export class InstancedAsset {
  constructor(root, count, { shadows = true } = {}) {
    this.count = count;
    this.meshes = [];
    this.group = new THREE.Group();
    this.group.userData.asset = this;   // drawn only while one of them is in view (areas.js)
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      const im = new THREE.InstancedMesh(g, o.material, count);
      im.frustumCulled = false;
      im.castShadow = shadows && !o.material.transparent;
      im.receiveShadow = true;
      for (let i = 0; i < count; i++) im.setMatrixAt(i, HIDDEN);
      this.meshes.push(im);
      this.group.add(im);
    });
    this.free = [];
    for (let i = count - 1; i >= 0; i--) this.free.push(i);
    this.dirty = true;
  }
  alloc() {
    const i = this.free.pop();
    if (i === undefined) console.warn("InstancedAsset pool exhausted");
    return i;
  }
  release(i) {
    if (i === undefined || i === null) return;
    this.set(i, HIDDEN);
    this.free.push(i);
  }
  set(i, m) {
    for (const im of this.meshes) im.setMatrixAt(i, m);
    this.dirty = true;
  }
  commit() {
    if (!this.dirty) return;
    for (const im of this.meshes) im.instanceMatrix.needsUpdate = true;
    this.dirty = false;
  }
}
export { HIDDEN };
