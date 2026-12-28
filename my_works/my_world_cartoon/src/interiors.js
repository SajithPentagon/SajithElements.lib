// What is behind the doors: the check-in hall of the terminal and the lobby of the office tower (blender/interiors.py), with the
// people in them, the departures board, and doors that open for whoever comes near. Shown only from nearby.
import * as THREE from "three";
import { YARD_Y as Y } from "./layout.js";
import { createPeople } from "./life.js";

const NEAR = 150, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k) => k * k * (3 - 2 * k);

function material(m) {
  const n = m.name;
  if (n === "porch_glass") { m.transparent = true; m.opacity = 0.26; m.depthWrite = false; m.side = THREE.DoubleSide; m.color.setHex(0xc4d8df); m.roughness = 0.15; }
  else if (n === "hall_leaf") m.side = THREE.DoubleSide;
  else if (n === "lamp_led") m.emissiveIntensity = 1.1;
  return m;
}
/** The parts of a model whose name starts with `part`. */
function pick(assets, model, part) {
  const g = new THREE.Group();
  for (const o of assets.models[model].children) {
    if (!o.name.startsWith(part)) continue;
    const c = o.clone(); material(c.material); c.castShadow = !c.material.transparent && !/floor|joint|mat$/.test(c.material.name); c.receiveShadow = true;
    if (c.material.transparent) c.renderOrder = 2;
    g.add(c);
  }
  return g;
}

function board() {
  const cv = document.createElement("canvas"), g = cv.getContext("2d"); cv.width = 1024; cv.height = 360;
  g.fillStyle = "#0e1a26"; g.fillRect(0, 0, 1024, 360); g.fillStyle = "#e9bd5a"; g.font = "700 34px Inter, 'Segoe UI', Arial, sans-serif"; g.fillText("Departures", 28, 46);
  const rows = [["14:40", "Lisbon", "LU 214", "A1", "Boarding"], ["14:55", "Oslo", "LU 087", "A2", "Boarding"], ["15:10", "Vienna", "LU 330", "A3", "Go to gate"], ["15:35", "Osaka", "LU 902", "A1", "On time"], ["15:50", "Nairobi", "LU 516", "A2", "On time"], ["16:20", "Toronto", "LU 741", "A3", "On time"]];
  g.font = "500 30px Inter, 'Segoe UI', Arial, sans-serif";
  rows.forEach((r, i) => { const y = 98 + i * 46; if (i % 2 === 0) { g.fillStyle = "#15273a"; g.fillRect(16, y - 33, 992, 45); } r.forEach((t, k) => { g.fillStyle = k === 4 && i < 3 ? "#8fd6a0" : "#eef3f6"; g.fillText(t, [32, 160, 440, 640, 770][k], y); }); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75, roughness: 0.4 }); m.userData.toon = true;
  return new THREE.Mesh(new THREE.PlaneGeometry(6.1, 2.12), m);
}

/** Doors that open when somebody is near: `near` holds the spots (x, z) of whoever may come. */
const wanted = (k, x, z, near, reach, dt) => { let on = false; for (const p of near) if (Math.hypot(p.x - x, p.z - z) < reach && !(p.y > Y + 5)) { on = true; break; } return clamp(k + (on ? dt : -dt) / 0.9, 0, 1); };

export function createHall({ assets, x, z, walkers = [] }) {
  const root = new THREE.Group(), inner = new THREE.Group(); root.name = "hall"; root.add(inner);
  const hall = pick(assets, "terminal_hall", "terminal_hall"); hall.position.set(x, Y, z); inner.add(hall);
  const b = board(); b.position.set(x, Y + 5.35, z + 1.73); inner.add(b);
  // from inside the panes are clear: only their outer face is drawn, and the sun shines in through them
  assets.models.terminal.traverse((o) => { if (o.isMesh && o.material.name === "porch_glass") material(o.material); });
  const K = Y + 0.635, at = (px, pz) => [x + px, z + pz];
  const people = createPeople([
    { path: [at(-1.0, 8.6), at(-2.2, 6.6), at(-7.4, 4.4), at(-13.8, 4.2)], y: K, coat: 0x4a6076, bag: true }, { path: [at(19.6, 8.4), at(17.4, 5.2), at(16.4, -4.6), at(15.8, -5.6)], y: K, coat: 0x8a5142, long: true, bag: true },
    { path: [at(-28.0, 7.4), at(-21.0, 7.0), at(-16.0, 7.2)], y: K, coat: 0x6c7a64 }, { path: [at(-15.8, -5.6), at(0.4, -5.4), at(10, -5.6)], y: K, coat: 0x34465a }, { at: at(-13.6, -0.6), yaw: Math.PI, y: K, coat: 0xb9a78a, long: true, bag: true },
    { at: at(-9.1, -0.7), yaw: Math.PI, y: K, coat: 0x3f6f7a }, { at: at(7.3, -0.6), yaw: Math.PI, y: K, coat: 0x5d5148, bag: true }, { at: at(-9.6, -2.75), yaw: 0, y: K, coat: 0x2f4560, long: true }, { at: at(6.8, -2.75), yaw: 0, y: K, coat: 0x2f4560 },
    { at: at(-26.6, 3.9), yaw: -1.5, y: K, coat: 0xa5563f }, { at: at(1.8, 6.3), yaw: 2.8, y: K, coat: 0x7d8790 },
  ]);
  inner.add(people.root);
  // six sliding leaves: one instanced mesh for each of their materials
  const leaf = pick(assets, "terminal_hall", "leaf"), doors = [-18.67, 0, 18.67].map((p) => ({ x: x + p, z: z + 11.7, k: 0 })), M = new THREE.Matrix4();
  const slides = leaf.children.map((o) => { const im = new THREE.InstancedMesh(o.geometry, o.material, 6); im.renderOrder = o.renderOrder; im.receiveShadow = true; im.frustumCulled = false; im.userData.noCollide = true; root.add(im); return im; });
  const place = () => { doors.forEach((d, i) => { for (const s of [0, 1]) { M.makeRotationY(s ? Math.PI : 0).setPosition(d.x + (s ? -1 : 1) * (0.02 + 1.16 * ease(d.k)), Y + 0.24, d.z - 0.02); for (const im of slides) im.setMatrixAt(i * 2 + s, M); } }); for (const im of slides) im.instanceMatrix.needsUpdate = true; };
  place();
  const near = [];
  return {
    root, inner, people,
    update(dt, camera) {
      const d = Math.hypot(camera.position.x - x, camera.position.z - z) < NEAR;
      inner.visible = d; for (const im of slides) im.visible = d;
      if (!d) return;
      people.update(dt, camera);
      near.length = 0; near.push(camera.position); for (const p of people.men) if (p.path) near.push({ x: p.x, z: p.z }); for (const list of walkers) for (const p of list.men) if (p.path) near.push({ x: p.x, z: p.z });
      let moved = false;
      for (const q of doors) { const was = q.k; q.k = wanted(q.k, q.x, q.z, near, near.length && Math.hypot(camera.position.x - q.x, camera.position.z - q.z) < 9 ? 6.5 : 2.6, dt); moved ||= was !== q.k; }
      if (moved) place();
    },
  };
}

/** The lobby stands at (x, z) of the facade, its door side towards -z. */
export function createLobby({ assets, x, z }) {
  const root = new THREE.Group(), inner = new THREE.Group(); root.name = "lobby"; root.add(inner);
  const room = pick(assets, "office_lobby", "office_lobby"); room.position.set(x, Y, z); room.rotation.y = Math.PI; inner.add(room);
  const K = Y + 0.23, at = (px, d) => [x + px, z + d];
  const people = createPeople([{ at: at(0.9, 7.75), yaw: Math.PI, y: K, coat: 0x2f4560, long: true }, { at: at(1.2, 6.0), yaw: 0.1, y: K, coat: 0x8d5a4a }, { path: [at(3.1, 1.2), at(3.6, 3.4), at(6.1, 5.2)], y: K, coat: 0x5f6d5c }, { at: at(-4.0, 6.1), yaw: 2.2, y: K, coat: 0xb8a68c }]);
  inner.add(people.root);
  const doors = [-3, 3].map((s) => {
    const g = pick(assets, "office_lobby", "swing"); g.traverse((o) => { o.userData.noCollide = true; });
    g.position.set(x + s + 0.89, Y, z - 2.22); g.rotation.y = Math.PI; root.add(g);
    return { g, x: x + s, z: z - 2.2, k: 0 };
  });
  return {
    root, inner, people,
    update(dt, camera) {
      const d = Math.hypot(camera.position.x - x, camera.position.z - z) < NEAR;
      root.visible = d;
      if (!d) return;
      people.update(dt, camera);
      const near = [camera.position, ...people.men.filter((p) => p.path)];
      for (const q of doors) { q.k = wanted(q.k, q.x, q.z, near, 5.5, dt); q.g.rotation.y = Math.PI - 1.45 * ease(q.k); }
    },
  };
}
