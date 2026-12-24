// 6-axis robot assembled from Forma links, driven by analytic IK (J1 yaw, J2/J3 planar arm,
// J5 keeps the tool vertical, J6 sets tool yaw) and a Cartesian motion queue with
// minimum-jerk profiles.
import * as THREE from "three";
import { minJerk, lerpAngle } from "./util.js";

const L1 = 1.05, L2 = 1.05, J1H = 0.75, J2X = 0.18, J2H = 0.4, FLANGE = 0.185;

export class Robot {
  constructor(assets, parent, { x, z, yaw = 0, tool = "gripper_bottles", toolLen = 0.23 }) {
    this.base = new THREE.Vector3(x, 0, z);
    this.toolLen = toolLen;
    this.root = new THREE.Group();
    this.root.position.copy(this.base);
    parent.add(this.root);
    this.root.add(assets.get("robot_base"));
    this.turret = new THREE.Group();
    this.turret.position.y = J1H;
    this.turret.add(assets.get("robot_turret"));
    this.root.add(this.turret);
    this.upper = new THREE.Group();
    this.upper.position.set(J2X, J2H, 0);
    this.upper.add(assets.get("robot_upper"));
    this.turret.add(this.upper);
    this.fore = new THREE.Group();
    this.fore.position.set(L1, 0, 0);
    this.fore.add(assets.get("robot_fore"));
    this.upper.add(this.fore);
    this.wrist = new THREE.Group();
    this.wrist.position.set(L2, 0, 0);
    this.wrist.add(assets.get("robot_wrist"));
    this.fore.add(this.wrist);
    this.tool = new THREE.Group();
    this.tool.position.y = -FLANGE;
    this.tool.add(assets.get(tool));
    this.wrist.add(this.tool);

    this.tcp = new THREE.Vector3(x + Math.cos(yaw) * 1.2, 1.6, z - Math.sin(yaw) * 1.2);
    this.toolYaw = yaw;
    this.queue = [];
    this.move = null;
    this.held = [];       // objects carried by the tool: { obj, offset: Vector3, place(obj, pos, yaw) }
    this.solve();
  }

  /** Inverse kinematics for the current tcp/toolYaw. */
  solve() {
    const w = this.tcp.clone();
    w.y += FLANGE + this.toolLen;
    const dx = w.x - this.base.x, dz = w.z - this.base.z;
    const t1 = Math.atan2(-dz, dx);
    const r = Math.hypot(dx, dz) - J2X;
    const h = w.y - (J1H + J2H);
    const D = Math.min(Math.max(Math.hypot(r, h), 0.25), L1 + L2 - 0.002);
    const c3 = (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2);
    const a3 = Math.acos(Math.min(1, Math.max(-1, c3)));
    const t2 = Math.atan2(h, r) + Math.atan2(L2 * Math.sin(a3), L1 + L2 * Math.cos(a3));
    const t3 = -a3;
    this.turret.rotation.y = t1;
    this.upper.rotation.z = t2;
    this.fore.rotation.z = t3;
    this.wrist.rotation.z = -(t2 + t3);
    this.tool.rotation.y = this.toolYaw - t1;
  }

  /** Queue a Cartesian move. to: Vector3 (TCP), yaw: tool yaw, dur seconds, onDone callback. */
  moveTo(to, yaw, dur, onDone) {
    this.queue.push({ type: "move", to: to.clone(), yaw, dur, onDone });
    return this;
  }
  wait(dur, onDone) {
    this.queue.push({ type: "wait", dur, onDone });
    return this;
  }
  call(fn) {
    this.queue.push({ type: "wait", dur: 0, onDone: fn });
    return this;
  }
  get busy() {
    return !!this.move || this.queue.length > 0;
  }

  step(dt) {
    let left = dt;
    while (left > 0) {
      if (!this.move) {
        if (!this.queue.length) break;
        this.move = this.queue.shift();
        this.move.t = 0;
        this.move.from = this.tcp.clone();
        this.move.fromYaw = this.toolYaw;
      }
      const mv = this.move;
      const use = Math.min(left, mv.dur - mv.t);
      mv.t += use;
      left -= use;
      if (mv.type === "move") {
        const k = mv.dur > 0 ? minJerk(mv.t / mv.dur) : 1;
        this.tcp.lerpVectors(mv.from, mv.to, k);
        this.toolYaw = lerpAngle(mv.fromYaw, mv.yaw, k);
      }
      if (mv.t >= mv.dur - 1e-9) {
        this.move = null;
        mv.onDone?.();
      }
      if (use === 0 && mv.dur > 0) break;
    }
  }

  /** Update joints and carried objects. */
  render() {
    this.solve();
    if (!this.held.length) return;
    const c = Math.cos(this.toolYaw), s = Math.sin(this.toolYaw);
    for (const h of this.held) {
      // tool frame: yaw about Y; local +X -> (c, 0, -s)
      const ox = h.offset.x * c + h.offset.z * s;
      const oz = -h.offset.x * s + h.offset.z * c;
      h.place(h.obj, this.tcp.x + ox, this.tcp.y + h.offset.y, this.tcp.z + oz, this.toolYaw);
    }
  }
}
