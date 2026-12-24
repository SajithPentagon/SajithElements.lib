// The plant building and everything static: dock-height slab, steel frame, trusses, roof, clad walls
// with window bands, the loading-bay yard, floor markings, platforms + stairs, robot-cell fences,
// utilities (ducts, pipes, cable trays), high-bay lighting, racking, control room and the main
// bottle conveyor. Station machinery lives in src/stations/*.
import * as THREE from "three";
import { InstancedAsset } from "./assets.js";
import { rounded, roundedMerge } from "./studio.js";
import { metricUV } from "./textures.js";
import { buildBeltConveyor } from "./conveyor.js";
import { BUILDING, DOCK, YARD_Y, FORMING, LEHR, SILOS, PALLET, CARTON } from "./layout.js";

const B = BUILDING;
const COL_X = [-24, -18, -12, -6, 0, 6, 12, 18, 24];
const COL_Z = [-14.6, 12.6];
const FRONT_X = [-24, 0, 24];  // the open front: three posts carry the eaves beam, the view between them stays clear
const TRUSS_Z = -1;
const H = B.wallH;            // eaves / truss bottom chord height (the roof sits 1.9 m above it)
const COL_SY = H / 10;        // the column model is 10 m tall: stretch it to the building height

/** Floor areas of each manufacturing section (x0, z0, x1, z1), used for the focus highlight. */
export const SECTION_AREAS = {
  furnace: [-25.4, -14.8, -11.4, -3.0],
  forming: [-12.9, -11.7, -4.8, -7.6],
  lehr: [-4.8, -10.6, 9.9, -7.4],
  inspection: [10.8, -12.7, 15.4, -7.6],
  labeller: [5.9, -3.8, 9.7, -1.3],
  packing: [-10.6, -4.4, 3.3, 0.6],
  palletising: [-14.9, 4.3, -5.0, 9.7],
  shipping: [16.4, 6.6, 31.8, 12.7],
};

function box(w, h, d, mat, x, y, z, parent, { cast = true, receive = true, uv = null } = {}) {
  const geo = uv || mat.transparent ? new THREE.BoxGeometry(w, h, d) : rounded(w, h, d);
  if (uv) metricUV(geo, uv[0], uv[1], uv[2] || 0, uv[3] || 0, uv[4] || 0);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent?.add(m);
  return m;
}
function tube(points, r, mat, parent, seg = 10) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "catmullrom", 0.05);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 16), r, seg, false), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** Rounded boxes from a list of [x, y, z, sx, sy, sz, rotY], drawn as one mesh. */
function boxes(list, mat, parent, { cast = true } = {}) {
  const m = new THREE.Mesh(roundedMerge(list), mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function instanced(assets, name, list, parent, opts) {
  const ia = new InstancedAsset(assets.models[name], list.length, opts);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  list.forEach(([x, y, z, r = 0, sy = 1], i) => ia.set(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r), sy === 1 ? one : new THREE.Vector3(1, sy, 1))));
  ia.commit();
  parent.add(ia.group);
  return ia;
}
function strip(x0, z0, x1, z1, mat, parent, y = 0.004) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0)), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
/** Rectangular outline of floor tape. */
function frame(x0, z0, x1, z1, w, mat, parent) {
  strip(x0, z0, x1, z0 + w, mat, parent);
  strip(x0, z1 - w, x1, z1, mat, parent);
  strip(x0, z0, x0 + w, z1, mat, parent);
  strip(x1 - w, z0, x1, z1, mat, parent);
}
const POST = new Map();
/** A round post standing on y, its foot in a small collar. */
function post(r, h, mat, x, y, z, parent) {
  const key = `${r}|${h}`;
  if (!POST.has(key)) POST.set(key, new THREE.CylinderGeometry(r, r, h, 12));
  const m = new THREE.Mesh(POST.get(key), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m);
  return m;
}
function railing(points, mat, parent, h = 1.05) {
  // posts + top rail + knee rail along a polyline at floor y of each point
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0, z0] = points[i], [x1, y1, z1] = points[i + 1];
    tube([[x0, y0 + h, z0], [x1, y1 + h, z1]], 0.025, mat, parent, 8);
    tube([[x0, y0 + h * 0.5, z0], [x1, y1 + h * 0.5, z1]], 0.018, mat, parent, 8);
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.5));
    for (let k = 0; k <= n; k++) {
      if (k === n && i < points.length - 2) continue;
      const u = k / n;
      post(0.024, h, mat, x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + h / 2, z0 + (z1 - z0) * u, parent);
    }
  }
}
function fence(x0, z0, x1, z1, mats, parent, h = 2.0) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, h - 0.15), mats.fence);
  panel.position.set((x0 + x1) / 2, 0.15 + (h - 0.15) / 2, (z0 + z1) / 2);
  panel.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  const tex = mats.fence.map;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  parent.add(panel);
  const n = Math.max(1, Math.round(len / 1.4));
  for (let k = 0; k <= n; k++) post(0.034, h, mats.yellow, x0 + ((x1 - x0) * k) / n, h / 2, z0 + ((z1 - z0) * k) / n, parent);
  box(len, 0.05, 0.05, mats.yellow, (x0 + x1) / 2, h, (z0 + z1) / 2, parent).rotation.y = panel.rotation.y;
}

export function createFactory(ctx) {
  const { assets, mats, tex, paths } = ctx;
  const root = new THREE.Group();
  root.name = "factory";
  const walls = new THREE.Group(); walls.name = "walls";
  const roof = new THREE.Group(); roof.name = "roof";
  root.add(walls, roof);

  // ---------------------------------------------------------------- ground, slab, yard
  const W = B.x1 - B.x0 + 2, D = B.z1 - B.z0 + 2, cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
  const fs = tex.surf.floor;
  fs.repeat((B.x1 - B.x0 + 2) / 6, (B.z1 - B.z0 + 2) / 6);
  for (const t of fs.all) t.offset.set(0.5, 0.25);
  const floor = strip(B.x0 - 1, B.z0 - 1, B.x1 + 1, B.z1 + 1, mats.floor, root, 0);
  floor.name = "floor";
  box(W, -YARD_Y - 0.02, D, mats.slab, cx, (YARD_Y - 0.02) / 2, cz, root, { cast: false, uv: [2.4, 1.2] }); // top 2 cm below the floor (no z-fighting)
  // the ground, roads and car parks around the plant are built in site.js; only the dock markings live here
  for (const dz of [-1.75, 1.75]) strip(27.2, DOCK.z + dz - 0.06, 44, DOCK.z + dz + 0.06, mats.markYellow, root, YARD_Y + 0.004);
  strip(27.2, 4.0, 46, 4.15, mats.markWhite, root, YARD_Y + 0.004);
  // dock pit wall + steps down to the yard
  box(0.3, -YARD_Y, D, mats.wallBase, B.x1 + 1.15, YARD_Y / 2, cz, root, { uv: [2.4, 1.2] });

  // ---------------------------------------------------------------- steel structure
  const cols = [];
  COL_Z.forEach((z, i) => { for (const x of i ? FRONT_X : COL_X) cols.push([x, 0, z, Math.PI / 2, COL_SY]); });
  for (const z of [-8.6, -1, 6.6]) { cols.push([B.x0 + 0.4, 0, z, 0, COL_SY]); cols.push([B.x1 - 0.4, 0, z, 0, COL_SY]); }
  instanced(assets, "column", cols, root);
  instanced(assets, "truss", COL_X.map((x) => [x, H, TRUSS_Z, 0]), root);
  // eaves beams, purlins, bracing
  const steel = [];
  for (const z of COL_Z) steel.push([0, H + 0.1, z, 49, 0.4, 0.22]);
  for (let z = -14; z <= 12.5; z += 2.2) steel.push([0, H + 1.78, z, 49.2, 0.16, 0.1]);
  boxes(steel, mats.paintBlue, root);
  for (let i = 0; i < COL_X.length - 1; i += 4) {
    const x0 = COL_X[i], x1 = COL_X[i + 1], z = -14.6;
    // X-bracing, one X per storey of about 10 m
    const n = Math.max(1, Math.round(H / 10)), hh = (H - 0.8) / n;
    for (let k = 0; k < n; k++) {
      const ya = 0.4 + k * hh, yb = ya + hh;
      tube([[x0, ya, z + 0.05], [x1, yb, z + 0.05]], 0.03, mats.paintBlue, root, 6);
      tube([[x1, ya, z + 0.05], [x0, yb, z + 0.05]], 0.03, mats.paintBlue, root, 6);
    }
  }

  // ---------------------------------------------------------------- roof (toggle) with skylights
  const roofMat = mats.roof;
  for (let i = 0; i < 4; i++) {
    const z0 = B.z0 - 0.3 + i * 7.15;
    const pz = z0 + (i === 1 ? 2.5 : 3.55);
    const panel = box(B.x1 - B.x0 + 0.8, 0.08, i === 1 ? 5.0 : 7.1, roofMat, cx, H + 1.9, pz, roof, { uv: [3, 3, cx, 0, pz] });
    panel.castShadow = true;
    if (i === 1) box(B.x1 - B.x0 + 0.8, 0.04, 2.1, mats.windowGlass, cx, H + 1.92, z0 + 6.1, roof, { cast: false });
  }

  // three striped chimneys with round caps, puffing little clouds
  const stripeA = mats.machineBlue, stripeB = mats.paintWhite, puffs = [];
  for (const [x, z, h, r0] of [[-9.5, -9.5, 17, 2.1], [-1.6, -6.6, 11, 1.95], [5.8, -9.5, 16, 2.1]]) {
    const y0 = H + 1.94, n = 5, part = (a, b, mat) => {
      const rad = (t) => r0 * (1 - 0.3 * t), m = new THREE.Mesh(new THREE.CylinderGeometry(rad(b), rad(a), (b - a) * h, 32), mat);
      m.position.set(x, y0 + ((a + b) / 2) * h, z); m.castShadow = m.receiveShadow = true; roof.add(m);
    };
    for (let i = 0; i < n; i++) part(i / n, (i + 1) / n, i === 3 ? stripeA : stripeB);
    const cap = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.5], [0.7, 0.46], [1.02, 0.3], [1.1, 0.1], [1.0, -0.12], [0.7, -0.16]].map(([a, b]) => new THREE.Vector2(a * r0 * 0.82, b * 1.6)).reverse(), 32), mats.paintGrey);
    cap.position.set(x, y0 + h, z); cap.castShadow = true; roof.add(cap);
    for (let k = 0; k < 5; k++) puffs.push({ x, y: y0 + h + 0.9, z, t: k / 5 + x * 0.07, s: r0 });
  }
  const puffIm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: 0xf4f6f7, roughness: 1, emissive: 0xdfe8ec, emissiveIntensity: 0.12 }), puffs.length), pm = new THREE.Matrix4();
  puffIm.frustumCulled = false; puffIm.userData.noCollide = true; puffIm.name = "chimney-puffs"; roof.add(puffIm);
  const puff = (t) => {
    puffs.forEach((p, i) => { const k = (((t * 0.085 + p.t) % 1) + 1) % 1, s = p.s * (0.35 + 1.25 * Math.sqrt(k)) * Math.min(1, k * 9) * Math.min(1, (1 - k) * 5); puffIm.setMatrixAt(i, pm.makeScale(s, s * 0.94, s).setPosition(p.x + k * k * 9 + Math.sin(k * 7 + p.t * 9) * 0.7, p.y + k * 13, p.z)); });
    puffIm.instanceMatrix.needsUpdate = true;
  };
  puff(0);

  // ---------------------------------------------------------------- clad walls with window bands (toggle)
  const cl = mats.cladding;
  function wall(x0, z0, x1, z1, openings = []) {
    const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0);
    const g = new THREE.Group();
    g.position.set(x0, 0, z0);
    g.rotation.y = ang;
    walls.add(g);
    const span = (u0, u1, y0, y1, mat) => {
      if (u1 - u0 < 0.01) return;
      const mx = (u0 + u1) / 2, my = (y0 + y1) / 2;
      const uv = mat === cl ? [3, 3, mx, my, 0] : mat === mats.wallBase ? [2.4, 1.2, mx, my, 0] : null;
      box(u1 - u0, y1 - y0, mat === mats.windowGlass ? 0.03 : 0.12, mat, mx, my, 0, g, { cast: mat !== mats.windowGlass, uv });
    };
    // vertical bands, cut around openings (each [u0, u1, height])
    let u = 0;
    const ops = [...openings].sort((a, b) => a[0] - b[0]);
    for (const [o0, o1, oh] of ops) {
      span(u, o0, 0, 1.2, mats.wallBase); span(u, o0, 1.2, 6.2, cl);
      span(o0, o1, oh, 6.2, cl);
      u = o1;
    }
    span(u, len, 0, 1.2, mats.wallBase); span(u, len, 1.2, 6.2, cl);
    // window bands: the 6.2 m one, plus a clerestory band near the eaves on a tall building
    const bands = [[6.2, 8.4]];
    if (H > 14) bands.push([H - 4.8, H - 2.6]);
    let y = 8.4;
    const mull = [];
    for (const [b0, b1] of bands) {
      if (b0 > y) span(0, len, y, b0, cl);
      span(0, len, b0, b1, mats.windowGlass);
      for (let k = 0; k <= len; k += 3) mull.push([k, (b0 + b1) / 2, 0.04, 0.08, b1 - b0, 0.1]);
      mull.push([len / 2, b0 + 0.05, 0.04, len, 0.1, 0.12], [len / 2, b1 - 0.05, 0.04, len, 0.1, 0.12]);
      y = Math.max(y, b1);
    }
    span(0, len, y, H + 0.3, cl);
    boxes(mull, mats.mullion, g);
    return g;
  }
  wall(B.x0, B.z0, B.x1, B.z0);
  wall(B.x0, B.z1, B.x0, B.z0);
  wall(B.x1, B.z0, B.x1, B.z1, [[DOCK.z - DOCK.doorW / 2 - B.z0, DOCK.z + DOCK.doorW / 2 - B.z0, DOCK.doorH]]);
  // dock door frame, canopy and the lamp above the door (outside, always visible)
  const dockG = new THREE.Group();
  root.add(dockG);
  box(0.3, DOCK.doorH + 0.15, 0.18, mats.yellow, B.x1 + 0.05, (DOCK.doorH + 0.15) / 2, DOCK.z - DOCK.doorW / 2 - 0.09, dockG);
  box(0.3, DOCK.doorH + 0.15, 0.18, mats.yellow, B.x1 + 0.05, (DOCK.doorH + 0.15) / 2, DOCK.z + DOCK.doorW / 2 + 0.09, dockG);
  box(0.3, 0.18, DOCK.doorW + 0.36, mats.yellow, B.x1 + 0.05, DOCK.doorH + 0.09, DOCK.z, dockG);
  box(1.8, 0.12, 4.6, mats.paintGrey, B.x1 + 0.9, 4.6, DOCK.z, dockG);
  tube([[B.x1 + 1.75, 4.6, DOCK.z - 2.2], [B.x1 + 0.1, 5.8, DOCK.z - 2.2]], 0.03, mats.stainless, dockG, 6);
  tube([[B.x1 + 1.75, 4.6, DOCK.z + 2.2], [B.x1 + 0.1, 5.8, DOCK.z + 2.2]], 0.03, mats.stainless, dockG, 6);
  // front edge guard rail (the cutaway side) and the yard-side kerb rail
  const front = [];
  for (let x = B.x0 + 0.5; x <= B.x1 - 0.5; x += 2.0) front.push([x, 0, B.z1 + 0.7]);
  railing(front, mats.yellow, root, 1.0);

  // ---------------------------------------------------------------- floor markings
  const mY = mats.markYellow, mWh = mats.markWhite, mG = mats.markGreen;
  strip(-11.5, 2.1, 15.5, 3.9, mG, root, 0.003);                       // pedestrian walkway
  frame(-11.5, 2.0, 15.5, 4.0, 0.1, mY, root);
  for (let x = 16.2; x < 18.4; x += 0.6) strip(x, 2.1, x + 0.35, 3.9, mWh, root);
  strip(-24.5, -5.9, -12.5, -4.9, mG, root, 0.003);
  frame(-24.5, -6.0, -12.5, -4.8, 0.08, mY, root);
  for (const [k, a] of Object.entries(SECTION_AREAS)) if (k !== "shipping" && k !== "furnace") frame(a[0], a[1], a[2], a[3], 0.08, mY, root);
  // AGV lane with hazard border, forklift parking box
  const haz = mats.hazard;
  haz.map.wrapS = haz.map.wrapT = THREE.RepeatWrapping;
  const hz = (x0, z0, x1, z1) => {
    const m = strip(x0, z0, x1, z1, haz.clone(), root, 0.005);
    m.material.map = haz.map.clone();
    m.material.map.repeat.set(Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)) / 0.8, 1);
    if (Math.abs(z1 - z0) > Math.abs(x1 - x0)) m.material.map.rotation = Math.PI / 2;
    m.material.map.needsUpdate = true;
  };
  hz(16.4, 6.6, 25.8, 6.8);
  hz(16.4, 12.5, 25.8, 12.7);
  hz(16.4, 6.6, 16.6, 12.7);
  frame(18.2, 10.7, 19.8, 12.4, 0.07, mWh, root);
  for (const r of [[-7.5, -4.4, -2.5, 0.0], [-14.6, 4.4, -9.0, 9.6]]) {
    hz(r[0], r[1], r[2], r[1] + 0.16);
    hz(r[0], r[3] - 0.16, r[2], r[3]);
  }

  // ---------------------------------------------------------------- robot cell fences
  fence(-14.6, 4.5, -14.6, 7.6, mats, root);
  fence(-14.6, 4.5, -13.05, 4.5, mats, root);
  fence(-11.95, 4.5, -9.0, 4.5, mats, root);
  fence(-9.0, 4.5, -9.0, 7.7, mats, root);
  fence(-7.6, -4.4, -2.4, -4.4, mats, root);
  fence(-7.6, -4.4, -7.6, -1.25, mats, root);

  // ---------------------------------------------------------------- operator platform + stairs behind the IS machine
  const pY = 2.4, px0 = FORMING.x - 2.3, px1 = FORMING.x + 4.0, pz0 = -12.7, pz1 = -11.35;
  box(px1 - px0, 0.06, pz1 - pz0, mats.grating, (px0 + px1) / 2, pY, (pz0 + pz1) / 2, root, { uv: [0.5, 0.5] });
  box(px1 - px0, 0.2, 0.08, mats.yellow, (px0 + px1) / 2, pY - 0.1, pz1, root);
  for (let x = px0 + 0.1; x <= px1; x += 2.1) for (const z of [pz0 + 0.06, pz1 - 0.06]) box(0.12, pY, 0.12, mats.machineBlue, x, pY / 2, z, root);
  railing([[px0, pY, pz1], [px1, pY, pz1]], mats.yellow, root);
  railing([[px0, pY, pz0], [px0, pY, pz1]], mats.yellow, root);
  const steps = [], nSt = 12, run = 0.27;
  for (let i = 0; i < nSt; i++) steps.push([px1 + 0.15 + i * run, pY - (i + 1) * (pY / (nSt + 1)), (pz0 + pz1) / 2, run, 0.04, pz1 - pz0 - 0.1]);
  boxes(steps, mats.grating, root);
  const sx1 = px1 + nSt * run;
  for (const z of [pz0 + 0.02, pz1 - 0.02]) {
    tube([[px1, pY - 0.05, z], [sx1 + 0.2, 0.0, z]], 0.05, mats.paintBlue, root, 6);
    tube([[px1, pY + 1.0, z], [sx1 + 0.2, 1.0, z]], 0.025, mats.yellow, root, 8);
  }
  // control desk with screens on the platform
  box(1.3, 1.0, 0.5, mats.desk, FORMING.x - 1.0, pY + 0.5, pz0 + 0.35, root);
  box(1.1, 0.5, 0.04, mats.screen, FORMING.x - 1.0, pY + 1.3, pz0 + 0.3, root).rotation.x = -0.15;

  // ---------------------------------------------------------------- utilities: duct, pipes, cable trays
  const util = new THREE.Group();
  util.name = "utilities";
  root.add(util);
  const ductX = [LEHR.x - 3.5, LEHR.x + 0.5, LEHR.x + 4.5];
  tube([[LEHR.x - 4.5, 8.2, LEHR.z], [LEHR.x + 7.8, 8.2, LEHR.z]], 0.45, mats.duct, util, 20);
  tube([[LEHR.x + 7.8, 8.2, LEHR.z], [LEHR.x + 8.0, 8.25, LEHR.z], [LEHR.x + 8.05, 9.0, LEHR.z], [LEHR.x + 8.05, H + 2.8, LEHR.z]], 0.45, mats.duct, util, 20);
  for (const x of ductX) tube([[x, 3.55, LEHR.z - 0.2], [x, 8.0, LEHR.z - 0.2]], 0.22, mats.duct, util, 16);
  for (const x of [LEHR.x - 2, LEHR.x + 3]) box(0.08, H + 0.1 - 8.2, 0.08, mats.paintGrey, x, (H + 0.1 + 8.2) / 2, LEHR.z, util);
  const pipeRun = (y, z, r, mat) => tube([[-11, y, z], [24.5, y, z]], r, mat, util, 12);
  pipeRun(6.0, B.z0 + 0.45, 0.12, mats.pipeBlue);
  pipeRun(6.4, B.z0 + 0.45, 0.09, mats.pipeGrey);
  pipeRun(6.75, B.z0 + 0.45, 0.07, mats.pipeYellow);
  const brk = [];
  for (let x = -10; x <= 24; x += 3) brk.push([x, 6.35, B.z0 + 0.3, 0.08, 1.2, 0.3]);
  boxes(brk, mats.paintGrey, util);
  // gas line to the furnace burners
  tube([[-11, 6.75, B.z0 + 0.45], [-12.2, 6.75, B.z0 + 0.45], [-12.4, 6.6, -14.2], [-12.4, 4.6, -14.2]], 0.07, mats.pipeYellow, util, 10);
  // cable trays at truss height with drops to the cabinets
  const TRAY = 13.5, tray = [];      // well above the close-up views of the machines
  for (const z of [-6.2, 1.2]) tray.push([1, TRAY, z, 40, 0.06, 0.45]);
  tray.push([-12.6, TRAY, 1.2 + (-6.2 - 1.2) / 2, 0.45, 0.06, 7.4]);
  boxes(tray, mats.grating, util).userData.noCollide = true;
  const hang = [];
  for (let x = -18; x <= 21; x += 3) for (const z of [-6.2, 1.2]) hang.push([x, (TRAY + H) / 2, z, 0.03, H - TRAY, 0.03]);
  boxes(hang, mats.paintGrey, util, { cast: false }).userData.noCollide = true;
  tube([[-1.4, TRAY, -6.2], [-1.4, TRAY, -13.9], [-1.4, 2.0, -13.9]], 0.05, mats.cable, util, 8);
  tube([[4.2, TRAY, 1.2], [4.2, 2.6, 1.2], [4.2, 2.0, 0.9]], 0.04, mats.cable, util, 8);
  // silo fill pipes up through the roof
  for (const s of SILOS) tube([[s.x, 7.55, s.z], [s.x, H + 2.6, s.z]], 0.1, mats.pipeGrey, util, 10);

  // ---------------------------------------------------------------- high-bay lighting
  const lampGeo = new THREE.CylinderGeometry(0.28, 0.42, 0.32, 20, 1, true);
  const discGeo = new THREE.CircleGeometry(0.4, 20);
  discGeo.rotateX(Math.PI / 2);
  const lamps = [];
  for (const x of COL_X.slice(0, -1).map((x) => x + 3)) for (const z of [-11, -5, 1, 7, 11.5]) lamps.push([x, H - 1.1, z]);   // just under the trusses
  const lampIm = new THREE.InstancedMesh(lampGeo, mats.lampHousing, lamps.length);
  const discIm = new THREE.InstancedMesh(discGeo, mats.lamp, lamps.length);
  const mm = new THREE.Matrix4();
  lamps.forEach(([x, y, z], i) => {
    lampIm.setMatrixAt(i, mm.makeTranslation(x, y, z));
    discIm.setMatrixAt(i, mm.makeTranslation(x, y - 0.16, z));
  });
  root.add(lampIm, discIm);
  const wires = lamps.map(([x, y, z]) => [x, y + 1.0, z, 0.015, 1.8, 0.015]);
  boxes(wires, mats.cable, root, { cast: false });

  // ---------------------------------------------------------------- racking with stored stock, cabinets, control room
  const racks = [];
  for (const z of [1.6, 4.5, 7.4, 10.3]) racks.push([B.x0 + 1.1, 0, z, -Math.PI / 2]);
  for (const z of [-13.4, -10.5]) racks.push([B.x1 - 1.1, 0, z, Math.PI / 2]);
  instanced(assets, "rack", racks, root);
  const stockPal = [], stockCart = [];
  for (const [x, , z] of racks) for (const y of [0, 1.81, 3.31]) for (const dz of [-0.7, 0.7]) {
    if ((x * 7 + z * 3 + y * 5 + dz) % 3 > 2.2) continue;
    const by = y === 0 ? 0 : y + 0.06;
    stockPal.push([x, by, z + dz, Math.PI / 2]);
    for (let k = 0; k < 12; k++) {
      const layer = Math.floor(k / 6), i = k % 6;
      const lx = ((i % 3) - 1) * 0.39, lz = i < 3 ? 0.135 : -0.135;
      stockCart.push([x - lz, by + PALLET.h + layer * CARTON.h, z + dz + lx, Math.PI / 2]);
    }
  }
  instanced(assets, "pallet", stockPal, root);
  instanced(assets, "carton_closed", stockCart, root);
  const cabinets = [[-3.2, 0, -14.3, 0], [-1.9, 0, -14.3, 0], [3.0, 0, -14.3, 0], [4.3, 0, -14.3, 0], [3.4, 0, 0.9, Math.PI], [4.7, 0, 0.9, Math.PI], [-16.2, 0, 5.4, -Math.PI / 2], [17.2, 0, -13.9, 0]];
  instanced(assets, "cabinet", cabinets, root);

  const cr = new THREE.Group();
  cr.name = "control-room";
  root.add(cr);
  const rx0 = 20.6, rx1 = 25.6, rz0 = -1.2, rz1 = 3.4, rh = 3.0;
  box(rx1 - rx0, 0.12, rz1 - rz0, mats.desk, (rx0 + rx1) / 2, 0.06, (rz0 + rz1) / 2, cr);
  box(rx1 - rx0 + 0.2, 0.2, rz1 - rz0 + 0.2, mats.paintWhite, (rx0 + rx1) / 2, rh, (rz0 + rz1) / 2, cr);
  for (const [a, b] of [[[rx0, rz0], [rx1, rz0]], [[rx0, rz1], [rx1, rz1]], [[rx0, rz0], [rx0, rz1]]]) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    box(len, 1.0, 0.12, mats.paintWhite, mx, 0.5, mz, cr).rotation.y = ang;
    box(len, rh - 1.1, 0.03, mats.windowGlass, mx, 1.0 + (rh - 1.1) / 2, mz, cr, { cast: false }).rotation.y = ang;
    for (let k = 0; k <= len; k += 1.15) {
      const u = k / len;
      box(0.06, rh - 1.0, 0.06, mats.mullion, a[0] + (b[0] - a[0]) * u, 1 + (rh - 1) / 2, a[1] + (b[1] - a[1]) * u, cr);
    }
  }
  box(3.2, 0.75, 0.8, mats.desk, 22.9, 0.4, -0.4, cr);
  for (let i = 0; i < 3; i++) box(0.75, 0.45, 0.04, mats.screen, 21.9 + i * 1.0, 1.05, -0.55, cr).rotation.y = Math.PI;
  box(2.2, 1.2, 0.05, mats.screen, 23.0, 2.1, rz0 + 0.12, cr).rotation.y = Math.PI;

  // ---------------------------------------------------------------- main bottle conveyor
  const S = paths.S;
  const railGaps = [[0.4, 6.6], [S.lehr0 - 0.1, S.lehr1 + 0.1], [S.insp0 - 0.2, S.insp1 + 0.2], [S.reject - 0.3, S.reject + 0.3], [S.labIn, S.labOut]];
  const legSkip = [[0, 7.4], [S.lehr0 - 0.4, S.lehr1 + 0.4], [S.insp0 - 0.4, S.insp1 + 0.4], [S.labIn, S.labOut]];
  const mainConv = buildBeltConveyor(paths.main, mats, { width: 0.2, railGaps, legSkip, beltMat: mats.belt });
  mainConv.name = "main-conveyor";
  root.add(mainConv);
  // drive motors along the lines
  const motors = [];
  const p = new THREE.Vector3();
  for (const s of [S.lehr1 + 0.8, S.reject + 1.6, 36, 44, S.end - 0.3]) {
    paths.main.pointAt(s, p);
    const n = paths.main.normalAt(s, new THREE.Vector3());
    motors.push([p.x + n.x * 0.2, p.y - 0.06, p.z + n.z * 0.2, paths.main.yawAt(s) + Math.PI / 2]);
  }
  for (const s of [1.2, 9, 15]) {
    paths.carton.pointAt(s, p);
    const n = paths.carton.normalAt(s, new THREE.Vector3());
    motors.push([p.x + n.x * 0.36, p.y - 0.08, p.z + n.z * 0.36, paths.carton.yawAt(s) + Math.PI / 2]);
  }
  for (const s of [5, 14, 24, 31]) {
    paths.pallet.pointAt(s, p);
    motors.push([p.x, p.y - 0.1, p.z + 0.62, Math.PI / 2]);
  }
  instanced(assets, "motor", motors, root);

  root.traverse((o) => { if (o.isMesh && o.material?.transparent) o.castShadow = false; });
  // the tabletop chain runs continuously at line speed (bottles slip on it while they accumulate)
  const beltMaps = [mats.belt.map];
  return {
    root, walls, roof, mainConveyor: mainConv,
    update(t) { puff(t); for (const m of beltMaps) m.offset.y = -(t * 0.6) / 0.5; },
  };
}

/** Pulsing floor outline for the focused section. */
export function createHighlight(mats) {
  const g = new THREE.Group();
  const mat = mats.scan.clone();
  mat.color.setHex(0x8fb9cf);
  mat.opacity = 0.9;
  const fill = new THREE.MeshBasicMaterial({ color: 0x8fb9cf, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending });
  const edges = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 1), mat); g.add(m); return m; });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fill);
  plane.rotation.x = -Math.PI / 2;
  g.add(plane);
  g.visible = false;
  let target = 0, k = 0;
  return {
    group: g,
    show(key) {
      const a = SECTION_AREAS[key];
      if (!a) { target = 0; return; }
      const [x0, z0, x1, z1] = a, w = x1 - x0, d = z1 - z0, t = 0.09;
      edges[0].scale.set(w, 1, t); edges[0].position.set((x0 + x1) / 2, 0.03, z0);
      edges[1].scale.set(w, 1, t); edges[1].position.set((x0 + x1) / 2, 0.03, z1);
      edges[2].scale.set(t, 1, d); edges[2].position.set(x0, 0.03, (z0 + z1) / 2);
      edges[3].scale.set(t, 1, d); edges[3].position.set(x1, 0.03, (z0 + z1) / 2);
      plane.scale.set(w, d, 1);
      plane.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
      target = 1;
      g.visible = true;
    },
    hide() { target = 0; },
    update(t, dt) {
      k += (target - k) * Math.min(1, dt * 4);
      g.visible = k > 0.01;
      mat.opacity = k * (0.55 + 0.35 * Math.sin(t * 4));
      fill.opacity = k * 0.07;
    },
  };
}
