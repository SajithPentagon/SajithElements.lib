// Bottle entities + instanced rendering (one draw call for all bottles, one for all labels).
// Every bottle is a plain object whose owner (forming, a conveyor, a robot, a carton...) writes
// pos / yaw / heat / label each frame. Pool slots are recycled; entity objects are never reused.
import * as THREE from "three";
import { HIDDEN } from "./assets.js";

export class BottleSystem {
  constructor(assets, mats, max = 480) {
    let geo = null;
    assets.models.bottle.traverse((o) => { if (o.isMesh && !geo) { geo = o.geometry.clone(); o.updateMatrixWorld(); geo.applyMatrix4(o.matrixWorld); } });
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.heat.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aHeat", this.heat);
    this.mesh = new THREE.InstancedMesh(geo, mats.bottle, max);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;

    const lg = new THREE.CylinderGeometry(0.0464, 0.0464, 0.105, 40, 1, true);
    lg.translate(0, 0.1, 0);
    this.label = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    this.label.setUsage(THREE.DynamicDrawUsage);
    lg.setAttribute("aLabel", this.label);
    this.labelMesh = new THREE.InstancedMesh(lg, mats.label, max);
    this.labelMesh.frustumCulled = false;
    this.labelMesh.castShadow = false;

    for (let i = 0; i < max; i++) {
      this.mesh.setMatrixAt(i, HIDDEN);
      this.labelMesh.setMatrixAt(i, HIDDEN);
    }
    this.free = [];
    for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this.active = new Set();
    this.nextId = 1;
    this.group = new THREE.Group();
    this.group.add(this.mesh, this.labelMesh);
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._one = new THREE.Vector3(1, 1, 1);
    this._up = new THREE.Vector3(0, 1, 0);
  }

  spawn(props = {}) {
    const slot = this.free.pop();
    if (slot === undefined) return null;
    const b = { id: this.nextId++, slot, pos: new THREE.Vector3(), yaw: 0, quat: null, heat: 1, label: 0, visible: false, stage: "new", ...props };
    this.active.add(b);
    return b;
  }

  release(b) {
    if (!b || b.dead) return;
    b.dead = true;
    this.active.delete(b);
    this.mesh.setMatrixAt(b.slot, HIDDEN);
    this.labelMesh.setMatrixAt(b.slot, HIDDEN);
    this.free.push(b.slot);
  }

  sync() {
    const m = this._m;
    for (const b of this.active) {
      if (!b.visible) {
        this.mesh.setMatrixAt(b.slot, HIDDEN);
        this.labelMesh.setMatrixAt(b.slot, HIDDEN);
        continue;
      }
      const q = b.quat || this._q.setFromAxisAngle(this._up, b.yaw);
      m.compose(b.pos, q, this._one);
      this.mesh.setMatrixAt(b.slot, m);
      this.heat.setX(b.slot, b.heat);
      if (b.label > 0.001) {
        this.labelMesh.setMatrixAt(b.slot, m);
        this.label.setX(b.slot, b.label);
      } else this.labelMesh.setMatrixAt(b.slot, HIDDEN);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.labelMesh.instanceMatrix.needsUpdate = true;
    this.heat.needsUpdate = true;
    this.label.needsUpdate = true;
  }
}
