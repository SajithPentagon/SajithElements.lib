// My office: a multi-storey glass office tower across the road from the airport, with the office floor
// (6th floor) built from the office seating plan.
//  - The tower: eight storeys of glass curtain wall with mullions and slab edges, lit windows at night,
//    rooftop plant, an entrance canopy and a forecourt.
//  - Opening the office lifts the storeys above it away and clears its glass, showing the floor inside.
//  - The floor: walls, glass meeting rooms and doorways where the plan has them, the service core and lifts,
//    cupboards, booths, a plain dark grey floor mat, every desk with its screen (blue / green fabric, as in the office),
//    white-framed mesh chairs, meeting tables, pantry appliances and room names on the floor.
//  - Every seat of the plan is a desk you can click: a ring shows whether it is free (green) or taken (red),
//    taken desks have someone at work, and a card shows the desk number, who sits there and their role.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { YARD_Y, OFFICE } from "./layout.js";
import { applySurface } from "./surface.js";
import { createVegetation } from "./forest.js";
import { SEATS, DESKS, SCREENS, DIVIDERS, TABLES, CHAIRS, SOFAS, DOORS, APPLIANCES } from "./office-plan.js";

const Y = YARD_Y;
const S = OFFICE.scale, [OX, OZ] = OFFICE.origin, H = OFFICE.storeyH;
const FY = Y + OFFICE.floor * H;                  // office floor level
const WALL_H = 2.8;
const wx = (px) => OX + px * S, wz = (py) => OZ + py * S;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const PLATE = [15, 15, 1905, 1425];               // the floor plate (plan px)

// ---------------------------------------------------------------- the plan's walls and rooms (plan px)
// [x0, y0, x1, y1, kind]  kind: "w" painted wall, "g" glass partition (doorways are cut where the plan has doors)
const WALLS = [
  [15, 245, 475, 245, "w"], [475, 15, 475, 445, "w"],                                  // call centre room
  [480, 180, 745, 180, "w"], [745, 15, 745, 180, "w"],                                 // dry pantry
  [480, 245, 605, 245, "w"], [605, 180, 605, 245, "w"],                                // server store
  [750, 180, 942, 180, "g"], [944, 15, 944, 180, "w"], [946, 180, 1208, 180, "g"],     // Hiroshima, Kawasaki
  [1208, 15, 1208, 365, "w"], [1377, 15, 1377, 365, "w"], [1208, 365, 1377, 365, "w"], // building pantry
  [480, 365, 1208, 365, "w"], [1380, 365, 1380, 445, "w"],                             // HR area / corridor
  [1615, 15, 1615, 340, "w"], [1615, 340, 1905, 340, "w"],                             // pantry
  [1687, 345, 1687, 432, "w"], [1687, 432, 1905, 432, "w"],                            // server room
  [1687, 432, 1687, 712, "g"], [1687, 712, 1905, 712, "w"],                            // Tokyo
  [1687, 712, 1687, 900, "g"], [1687, 900, 1905, 900, "w"],                            // Osaka
  [425, 1045, 425, 1125, "w"], [1343, 1045, 1343, 1125, "w"], [425, 1125, 1378, 1125, "w"],   // lower corridor
  [1125, 1125, 1125, 1425, "g"], [1378, 1125, 1378, 1425, "g"],                        // reception waiting area
  [15, 1122, 237, 1122, "w"], [237, 1122, 237, 1425, "g"],                             // GM room
  [240, 1230, 410, 1230, "w"], [410, 1230, 410, 1425, "g"],                            // AGM room
  [1700, 1278, 1905, 1278, "w"], [1700, 1278, 1700, 1425, "g"],                        // HR room
  // the core (open, no roof): stairs at the top, the fire stair, washrooms and a store along the bottom
  [430, 450, 990, 450, "w"], [430, 450, 430, 1040, "w"], [990, 450, 990, 1040, "w"], [430, 1040, 990, 1040, "w"],
  [430, 745, 990, 745, "w"], [710, 450, 710, 745, "w"], [615, 745, 615, 1040, "w"], [835, 745, 835, 1040, "w"],
];
// doorways the seat map does not mark (into the stairs, the washrooms and the store)
const EXTRA_DOORS = [{ x: 655, y: 450, along: "x" }, { x: 765, y: 450, along: "x" }, { x: 802, y: 1040, along: "x" }, { x: 940, y: 1040, along: "x" }];
// stairs: [x0, y0, x1, y1 (plan px), direction the first flight climbs: "s" (+y) or "n" (-y)]
const STAIRS = [[440, 460, 600, 740, "s"], [820, 460, 980, 740, "s"], [440, 750, 605, 1035, "n"]];
// solid blocks: [x0, y0, x1, y1, height, kind]
const BLOCKS = [
  [1240, 450, 1378, 1040, WALL_H, "lifts"],
  [385, 450, 428, 720, 2.0, "cupboard"], [385, 900, 428, 1055, 2.0, "cupboard"], [1380, 450, 1420, 810, 2.0, "cupboard"],
];
// booths: [x0, y0, x1, y1, open side]
const PODS = [[343, 630, 428, 840, "w"], [1380, 930, 1462, 1040, "e"], [1280, 1285, 1375, 1425, "w"]];
// floor finishes: [x0, y0, x1, y1, kind]
const ZONES = [
  [750, 15, 944, 180, "meet"], [944, 15, 1208, 180, "meet"], [1687, 432, 1905, 712, "meet"], [1687, 712, 1905, 900, "meet"],
  [480, 15, 745, 180, "tile"], [1208, 15, 1377, 365, "tile"], [1615, 15, 1905, 340, "tile"],
  [480, 180, 605, 245, "server"], [1687, 340, 1905, 432, "server"],
  [615, 745, 835, 1040, "tile"], [430, 450, 990, 745, "stone"], [430, 745, 615, 1040, "stone"], [835, 745, 990, 1040, "server"],
  [990, 445, 1240, 1045, "stone"], [1125, 1125, 1378, 1425, "stone"],
  [475, 365, 1380, 450, "corridor"], [425, 1040, 1343, 1125, "corridor"],
  [15, 1122, 237, 1425, "exec"], [237, 1230, 410, 1425, "exec"], [1700, 1278, 1905, 1425, "exec"],
];
// room names, as on the plan: [text, x, y, size, on top of (height), light text]
const LABELS = [
  ["Call Center Room", 125, 125, 1, 0, 1], ["Claims Call Center Side", 355, 128, 0.85, 0, 1], ["Dry Pantry", 612, 92, 1, 0, 0],
  ["Hiroshima", 845, 140, 1, 0, 1], ["Kawasaki", 1075, 140, 1, 0, 1], ["Building Pantry", 1292, 190, 1, 0, 0], ["Pantry", 1757, 255, 1.2, 0, 0],
  ["Server Store", 542, 215, 0.8, 0, 1], ["HR Desk", 1110, 312, 0.9, 0, 1], ["Server Room", 1795, 388, 1, 0, 1], ["Tokyo", 1741, 574, 1.2, 0, 1],
  ["Osaka", 1742, 811, 1.2, 0, 1], ["Sapporo", 386, 706, 0.8, 0, 1], ["Reception", 1050, 625, 1, 0, 0], ["Lifts", 1309, 745, 1.3, WALL_H, 0],
  ["Washrooms", 725, 1075, 0.9, 0, 1], ["Fire Stairs", 522, 1012, 0.7, 0, 0], ["Stairs", 655, 600, 0.8, 0, 0], ["Stairs", 765, 600, 0.8, 0, 0], ["Store", 912, 890, 0.8, 0, 1], ["POD 1 PAX", 1421, 985, 0.7, 0, 1], ["Standing Desk", 1652, 1085, 0.9, 0, 1],
  ["Senior Managers", 215, 1043, 0.9, 0, 1], ["GM Room", 120, 1268, 1, 0, 1], ["AGM Room", 321, 1300, 1, 0, 1], ["Reception Waiting Area", 1219, 1215, 0.8, 0, 0],
  ["POD 2-4 PAX", 1328, 1354, 0.7, 0, 1], ["HR Room", 1760, 1300, 1, 0, 1], ["Cupboards", 406, 585, 0.6, 2.0, 0], ["Cupboards", 1400, 630, 0.6, 2.0, 0],
];

// ---------------------------------------------------------------- textures
function labelTexture(text, light) {
  const cv = document.createElement("canvas"), g = cv.getContext("2d");
  const F = 64;
  g.font = `700 ${F}px Inter, "Segoe UI", Arial, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 24;
  cv.width = w; cv.height = F + 24;
  g.font = `700 ${F}px Inter, "Segoe UI", Arial, sans-serif`;
  g.fillStyle = light ? "rgba(255,255,255,0.92)" : "rgba(40,46,52,0.85)";
  g.textBaseline = "middle";
  g.fillText(text, 12, cv.height / 2 + 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { t, aspect: cv.width / cv.height };
}
function windowsTexture() {
  // lit / dark windows by night: one texel per 1.5 m bay per storey
  const cv = document.createElement("canvas");
  cv.width = 128; cv.height = OFFICE.storeys;
  const g = cv.getContext("2d");
  let seed = 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
    const on = rnd() < 0.55, k = on ? 0.55 + rnd() * 0.45 : 0.04;
    g.fillStyle = `rgb(${255 * k | 0},${222 * k | 0},${170 * k | 0})`;
    g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------- geometry helpers
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** A box in world space: centre, size and yaw. */
function boxGeo(cx, cy, cz, sx, sy, sz, yaw = 0) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  g.applyMatrix4(M4.compose(V.set(cx, cy, cz), Q.setFromAxisAngle(UP, yaw), SC.set(1, 1, 1)));
  return g;
}
/** Merge many geometries into one mesh. */
function merged(list, mat, parent, { cast = true, receive = true } = {}) {
  if (!list.length) return null;
  const m = new THREE.Mesh(mergeGeometries(list, false), mat);
  m.castShadow = cast; m.receiveShadow = receive;
  parent.add(m);
  for (const g of list) g.dispose();
  return m;
}
/** One instanced mesh of a (local) geometry from [x, y, z, yaw, sx?, sy?, sz?] placements. */
function instanced(geo, mat, list, parent, { cast = true, receive = true, colors = null } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([x, y, z, yaw, sx = 1, sy = 1, sz = 1], i) => im.setMatrixAt(i, M4.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), SC.set(sx, sy, sz))));
  if (colors) colors.forEach((c, i) => im.setColorAt(i, c));
  im.castShadow = cast; im.receiveShadow = receive;
  im.computeBoundingSphere();
  parent.add(im);
  return im;
}
const localBox = (cx, cy, cz, sx, sy, sz, rz = 0) => {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (rz) g.rotateZ(rz);
  g.translate(cx, cy, cz);
  return g;
};

// office chair (faces +X): five-star base, column, seat, mesh back in a white frame, armrests
function chairGeos() {
  const base = [], frame = [], fabric = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const g = localBox(0.16, 0.07, 0, 0.32, 0.035, 0.045);
    g.rotateY(a);
    base.push(g);
    const w = new THREE.SphereGeometry(0.028, 8, 6);
    w.translate(Math.cos(a) * 0.31, 0.028, -Math.sin(a) * 0.31);
    base.push(w);
  }
  const col = new THREE.CylinderGeometry(0.026, 0.03, 0.36, 10); col.translate(0, 0.26, 0); base.push(col);
  frame.push(localBox(0, 0.43, 0, 0.5, 0.04, 0.5));                                      // seat shell
  fabric.push(localBox(0.01, 0.47, 0, 0.46, 0.05, 0.46));                                // seat cushion
  frame.push(localBox(-0.26, 0.82, 0, 0.05, 0.62, 0.5, -0.12));                          // back frame
  fabric.push(localBox(-0.235, 0.82, 0, 0.03, 0.54, 0.42, -0.12));                       // mesh back
  for (const z of [-0.27, 0.27]) {
    frame.push(localBox(-0.02, 0.58, z, 0.05, 0.24, 0.04));
    frame.push(localBox(0.02, 0.7, z, 0.3, 0.04, 0.07));                                  // armrests
  }
  return { base: mergeGeometries(base), frame: mergeGeometries(frame), fabric: mergeGeometries(fabric) };
}
// seated person (faces +X)
function personGeos() {
  const skin = [], shirt = [], legs = [];
  const head = new THREE.SphereGeometry(0.11, 14, 10); head.translate(0.02, 1.2, 0); skin.push(head);
  const torso = new THREE.CapsuleGeometry(0.16, 0.34, 4, 10); torso.scale(0.8, 1, 1.15); torso.translate(-0.05, 0.86, 0); shirt.push(torso);
  for (const z of [-0.2, 0.2]) {
    const arm = new THREE.CapsuleGeometry(0.05, 0.26, 3, 8); arm.rotateZ(Math.PI / 2 - 0.35); arm.translate(0.12, 0.83, z); shirt.push(arm);
    const hand = new THREE.SphereGeometry(0.045, 8, 6); hand.translate(0.3, 0.76, z * 0.7); skin.push(hand);
  }
  for (const z of [-0.09, 0.09]) {
    const thigh = new THREE.CapsuleGeometry(0.07, 0.34, 3, 8); thigh.rotateZ(Math.PI / 2); thigh.translate(0.16, 0.55, z); legs.push(thigh);
    const shin = new THREE.CapsuleGeometry(0.06, 0.38, 3, 8); shin.translate(0.38, 0.27, z); legs.push(shin);
  }
  return { skin: mergeGeometries(skin), shirt: mergeGeometries(shirt), legs: mergeGeometries(legs) };
}

// ---------------------------------------------------------------- the office
export function createOffice({ mats, tex, scene, camera, canvas, seasons, outside, height }) {
  const root = new THREE.Group();
  root.name = "office";
  const std = (props, preset) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, ...props }); if (preset) applySurface(m, preset, mats.detailTex); return m; };

  // ---- materials
  const M = {
    paving: std({ color: 0xcfcac0, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, "concrete"),
    slab: std({ color: 0xe6e3dc, roughness: 0.7 }, "concrete"),
    spandrel: std({ color: 0x8f989e, roughness: 0.45, metalness: 0.4 }, "metal"),
    mullion: std({ color: 0xa7aeb3, roughness: 0.4, metalness: 0.5 }, "metal"),
    glass: std({ color: 0x41596a, roughness: 0.16, metalness: 0.35, envMapIntensity: 0.9, emissive: 0xffffff, emissiveIntensity: 0 }),
    roof: std({ color: 0xb9b8b2, roughness: 0.95 }, "concrete"),
    plant: std({ color: 0xc4c7c9, roughness: 0.55, metalness: 0.3 }, "metal"),
    carpet: std({ color: 0x4a4e52, roughness: 1 }),   // plain dark grey floor mat
    wall: std({ color: 0xffffff, roughness: 0.9 }, "paint"),   // white walls
    core: std({ color: 0xf7f7f5, roughness: 0.9 }, "paint"),
    liftDoor: std({ color: 0xc7ccd0, roughness: 0.3, metalness: 0.7 }, "metal"),
    cupboard: std({ color: 0xe6eff3, roughness: 0.6 }, "paint"),
    pod: std({ color: 0x1b7ea5, roughness: 0.8 }),
    sofa: std({ color: 0x1c6f90, roughness: 0.95 }),
    partGlass: new THREE.MeshStandardMaterial({ color: 0xd8ecf2, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false }),
    frost: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, transparent: true, opacity: 0.6, depthWrite: false }),
    frame: std({ color: 0xc2c6c9, roughness: 0.35, metalness: 0.6 }, "metal"),
    wood: std({ color: 0xd9b27c, roughness: 0.6 }, "wood"),
    walnut: std({ color: 0xa8622c, roughness: 0.55 }, "wood"),
    leg: std({ color: 0xcfd2d4, roughness: 0.35, metalness: 0.6 }, "metal"),
    deskLeg: std({ color: 0xf1f2f2, roughness: 0.45 }, "plastic"),            // white square desk legs, as in the photo
    grommet: std({ color: 0x9da3a8, roughness: 0.35, metalness: 0.7 }, "metal"),
    screenBlue: std({ color: 0x5e97d1, roughness: 1 }),
    screenGreen: std({ color: 0xaecb52, roughness: 1 }),
    divider: std({ color: 0xf4f4f2, roughness: 0.6 }, "plastic"),
    chairFrame: std({ color: 0xf3f3f1, roughness: 0.45 }, "plastic"),
    chairBase: std({ color: 0xb9bdc1, roughness: 0.35, metalness: 0.6 }, "metal"),
    chairFabric: std({ color: 0xffffff, roughness: 0.9 }),
    monitor: std({ color: 0x1b1e22, roughness: 0.35, metalness: 0.2, emissive: 0x2c4a66, emissiveIntensity: 0.35 }),
    appliance: std({ color: 0xe9eaeb, roughness: 0.5 }, "plastic"),
    dark: std({ color: 0x2b2f33, roughness: 0.6 }, "plastic"),
    steel: std({ color: 0xc9ccce, roughness: 0.3, metalness: 0.7 }, "metal"),
    water: new THREE.MeshStandardMaterial({ color: 0x66b6e8, roughness: 0.1, transparent: true, opacity: 0.75 }),
    skin: std({ color: 0xb98764, roughness: 0.8 }),
    shirt: std({ color: 0xffffff, roughness: 0.85 }),
    trousers: std({ color: 0x2f3742, roughness: 0.85 }),
  };
  const winTex = windowsTexture();
  M.glass.emissiveMap = winTex;

  // ======== forecourt
  const pv = [];
  const plate = { x0: wx(PLATE[0]), z0: wz(PLATE[1]), x1: wx(PLATE[2]), z1: wz(PLATE[3]) };
  const plaza = (x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, Y + 0.02, (z0 + z1) / 2); pv.push(g); };
  plaza(plate.x0 - 6, 49, plate.x1 + 6, plate.z0);                // entrance forecourt from the road
  plaza(plate.x0 - 3, plate.z0, plate.x1 + 3, plate.z1 + 3);      // apron round the tower
  merged(pv, M.paving, root, { cast: false });
  const kerb = [];
  for (const x of [plate.x0 - 6, plate.x1 + 6]) kerb.push(boxGeo(x, Y + 0.07, (49 + plate.z0) / 2, 0.25, 0.14, plate.z0 - 49));
  // planters with clipped shrubs along the forecourt
  const planters = [], shrubs = [];
  for (let i = 0; i < 6; i++) {
    const x = plate.x0 + 2 + i * ((plate.x1 - plate.x0 - 4) / 5);
    if (Math.abs(x - (plate.x0 + plate.x1) / 2) < 5) continue;
    planters.push(boxGeo(x, Y + 0.3, 56.5, 2.6, 0.6, 1.2));
    const s = new THREE.SphereGeometry(0.75, 12, 8); s.scale(1.6, 0.7, 0.7); s.translate(x, Y + 0.85, 56.5); shrubs.push(s);
  }
  merged([...kerb, ...planters], M.slab, root);
  merged(shrubs, std({ color: 0x4f7a3a, roughness: 1 }), root);

  // forest round the tower (the airport's and the plant's woods stop short of it)
  const veg = createVegetation({
    tex: tex.surf, y0: Y, height, center: [560, 150], radius: 200,
    outside: (x, z) => (Math.hypot(x - 290, z + 80) < 250 || Math.hypot(x, z - 10) < 216 ? -50 : outside(x, z)),
    isGrass: () => false,
  });
  root.add(veg.group);

  // ======== the tower
  const lower = new THREE.Group(), upper = new THREE.Group();
  root.add(lower, upper);
  const upperMats = new Map();
  const forUpper = (m) => { if (!upperMats.has(m)) { const c = m.clone(); c.userData = m.userData; upperMats.set(m, c); } return upperMats.get(m); };
  const W = plate.x1 - plate.x0, D = plate.z1 - plate.z0, CX = (plate.x0 + plate.x1) / 2, CZ = (plate.z0 + plate.z1) / 2;
  const officeGlass = M.glass.clone();
  officeGlass.transparent = true; officeGlass.depthWrite = false; officeGlass.emissiveMap = null; officeGlass.emissiveIntensity = 0;
  const faces = [   // [x0, z0, x1, z1] of each facade, walking round the plate
    [plate.x0, plate.z0, plate.x1, plate.z0], [plate.x1, plate.z0, plate.x1, plate.z1], [plate.x1, plate.z1, plate.x0, plate.z1], [plate.x0, plate.z1, plate.x0, plate.z0],
  ];
  const BAY = 1.5;
  for (let s = 0; s < OFFICE.storeys; s++) {
    const isUp = s > OFFICE.floor, isOffice = s === OFFICE.floor;
    const grp = isUp ? upper : lower;
    const mat = (m) => (isUp ? forUpper(m) : m);
    const y0 = Y + s * H;
    // slab with its exposed edge (spandrel band)
    merged([boxGeo(CX, y0 + (s === 0 ? 0.05 : -0.26), CZ, W + 0.5, s === 0 ? 0.3 : 0.5, D + 0.5)], mat(s === 0 ? M.slab : M.spandrel), grp);   // top just under the floor finishes
    // glass: one plane per facade per storey (uv → lit-window map by night)
    const glassGeos = [], mull = [];
    let u0 = s * 37;
    for (const [x0, z0, x1, z1] of faces) {
      const len = Math.hypot(x1 - x0, z1 - z0), yaw = -Math.atan2(z1 - z0, x1 - x0);
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;     // outward normal
      const g = new THREE.PlaneGeometry(len, H - 0.5);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * len / BAY) / 128, (s + 0.5) / OFFICE.storeys);
      u0 += len / BAY;
      g.applyMatrix4(M4.compose(V.set((x0 + x1) / 2 + nx * 0.1, y0 + 0.05 + (H - 0.5) / 2, (z0 + z1) / 2 + nz * 0.1), Q.setFromAxisAngle(UP, yaw), SC.set(1, 1, 1)));
      glassGeos.push(g);
      const n = Math.round(len / BAY);
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = x0 + (x1 - x0) * t, pz = z0 + (z1 - z0) * t;
        mull.push(boxGeo(px + nx * 0.2, y0 + H / 2 - 0.2, pz + nz * 0.2, i % 2 ? 0.08 : 0.14, H - 0.4, i % 2 ? 0.08 : 0.22, yaw));
      }
    }
    const gm = merged(glassGeos, isOffice ? officeGlass : mat(M.glass), grp, { cast: false, receive: false });
    gm.material.side = THREE.DoubleSide;
    if (isOffice) gm.renderOrder = 1;
    merged(mull, mat(M.mullion), grp);
    // dark interior behind the glass of the other storeys (no empty boxes seen through it)
    if (!isOffice && s > 0) merged([boxGeo(CX, y0 + H / 2 - 0.2, CZ, W - 1.2, H - 0.6, D - 1.2)], mat(M.dark), grp, { cast: false });
  }
  // roof: parapet, plant, lift overrun
  const ry = Y + OFFICE.storeys * H;
  const roofG = [boxGeo(CX, ry - 0.15, CZ, W + 0.5, 0.5, D + 0.5)];
  const par = [boxGeo(CX, ry + 0.55, plate.z0 - 0.1, W + 0.5, 0.9, 0.3), boxGeo(CX, ry + 0.55, plate.z1 + 0.1, W + 0.5, 0.9, 0.3), boxGeo(plate.x0 - 0.1, ry + 0.55, CZ, 0.3, 0.9, D + 0.5), boxGeo(plate.x1 + 0.1, ry + 0.55, CZ, 0.3, 0.9, D + 0.5)];
  const plantG = [boxGeo(wx(1310), ry + 1.9, wz(745), 4, 3.8, 13.5), boxGeo(wx(700), ry + 1.1, wz(745), 9, 2.2, 6), boxGeo(wx(1700), ry + 1.0, wz(300), 5, 2, 3.2), boxGeo(wx(1700), ry + 1.0, wz(1100), 5, 2, 3.2)];
  for (let i = 0; i < 4; i++) { const c = new THREE.CylinderGeometry(0.8, 0.8, 0.5, 16); c.translate(wx(620) + i * 2.2, ry + 2.45, wz(745)); plantG.push(c); }
  merged(roofG, forUpper(M.roof), upper); merged(par, forUpper(M.spandrel), upper); merged(plantG, forUpper(M.plant), upper);
  // entrance canopy and doors on the road side
  merged([boxGeo(CX, Y + 3.6, plate.z0 - 2.2, 12, 0.3, 4.6)], M.spandrel, lower);
  merged([boxGeo(CX - 5.6, Y + 1.8, plate.z0 - 4.2, 0.25, 3.6, 0.25), boxGeo(CX + 5.6, Y + 1.8, plate.z0 - 4.2, 0.25, 3.6, 0.25)], M.mullion, lower);
  merged([boxGeo(CX, Y + 1.25, plate.z0 - 0.05, 5, 2.5, 0.12)], std({ color: 0x1f2a31, roughness: 0.2, metalness: 0.4 }), lower);

  // ======== the office floor (inside, shown when the tower opens)
  const floor = new THREE.Group();
  floor.position.y = FY;
  root.add(floor);
  // floor finishes
  {
    const g = new THREE.PlaneGeometry(W, D); g.rotateX(-Math.PI / 2); g.translate(CX, 0.01, CZ);
    const m = new THREE.Mesh(g, M.carpet); m.receiveShadow = true; floor.add(m);
    const zoneMat = {
      meet: M.carpet, tile: std({ color: 0xe4ebdf, roughness: 0.5 }, "floor"), server: std({ color: 0x5a6066, roughness: 0.6 }, "floor"),
      stone: std({ color: 0xe8e4dc, roughness: 0.45 }, "floor"), corridor: M.carpet, exec: M.carpet,
    };
    const byKind = {};
    for (const [x0, y0, x1, y1, k] of ZONES) {
      const zg = new THREE.PlaneGeometry((x1 - x0) * S, (y1 - y0) * S); zg.rotateX(-Math.PI / 2); zg.translate(wx((x0 + x1) / 2), 0.02, wz((y0 + y1) / 2));
      (byKind[k] ||= []).push(zg);
    }
    for (const [k, list] of Object.entries(byKind)) merged(list, zoneMat[k], floor, { cast: false });
  }
  // walls and glass partitions, with doorways
  const wallG = [], glassG = [], frostG = [], frameG = [];
  for (const [x0, y0, x1, y1, kind] of WALLS) {
    const horiz = y0 === y1, a = horiz ? Math.min(x0, x1) : Math.min(y0, y1), b = horiz ? Math.max(x0, x1) : Math.max(y0, y1), line = horiz ? y0 : x0;
    const gaps = DOORS.concat(EXTRA_DOORS).filter((d) => (horiz ? d.along === "x" && Math.abs(d.y - line) < 16 && d.x > a && d.x < b : d.along === "y" && Math.abs(d.x - line) < 16 && d.y > a && d.y < b)).map((d) => (horiz ? d.x : d.y)).sort((p, q) => p - q);
    const pieces = [];
    let s0 = a;
    for (const c of gaps) { pieces.push([s0, c - 22]); pieces.push([c - 22, c + 22, true]); s0 = c + 22; }
    pieces.push([s0, b]);
    for (const [p0, p1, door] of pieces) {
      if (p1 - p0 < 1) continue;
      const len = (p1 - p0) * S, mid = (p0 + p1) / 2;
      const cx = horiz ? wx(mid) : wx(line), cz = horiz ? wz(line) : wz(mid), yaw = horiz ? 0 : Math.PI / 2;
      if (door) {   // header over the doorway
        (kind === "w" ? wallG : frameG).push(boxGeo(cx, 2.45, cz, len, 0.7, kind === "w" ? 0.14 : 0.06, yaw));
        continue;
      }
      if (kind === "w") wallG.push(boxGeo(cx, WALL_H / 2, cz, len + 0.14, WALL_H, 0.14, yaw));
      else {
        glassG.push(boxGeo(cx, WALL_H / 2, cz, len, WALL_H - 0.1, 0.02, yaw));
        frostG.push(boxGeo(cx, 1.15, cz, len, 0.32, 0.026, yaw));
        frameG.push(boxGeo(cx, 0.03, cz, len, 0.06, 0.06, yaw), boxGeo(cx, WALL_H - 0.03, cz, len, 0.06, 0.06, yaw));
        const n = Math.max(1, Math.round(len / 1.2));
        for (let i = 0; i <= n; i++) {
          const t = p0 + ((p1 - p0) * i) / n;
          frameG.push(boxGeo(horiz ? wx(t) : cx, WALL_H / 2, horiz ? cz : wz(t), 0.045, WALL_H, 0.045, yaw));
        }
      }
    }
  }
  merged(wallG, M.wall, floor);
  merged(frameG, M.frame, floor);
  const glassMesh = merged(glassG, M.partGlass, floor, { cast: false, receive: false });
  const frostMesh = merged(frostG, M.frost, floor, { cast: false, receive: false });
  glassMesh.renderOrder = frostMesh.renderOrder = 2;
  // core, lifts, cupboards
  const blockG = { lifts: [], cupboard: [] };
  for (const [x0, y0, x1, y1, h, kind] of BLOCKS) blockG[kind].push(boxGeo(wx((x0 + x1) / 2), h / 2, wz((y0 + y1) / 2), (x1 - x0) * S, h, (y1 - y0) * S));
  merged(blockG.lifts, M.core, floor); merged(blockG.cupboard, M.cupboard, floor);
  const liftDoors = [[495, 595], [630, 730], [760, 860], [895, 990]].map(([a, b]) => boxGeo(wx(1240) - 0.03, 1.1, wz((a + b) / 2), 0.06, 2.2, 1.2));
  merged(liftDoors, M.liftDoor, floor);

  // washrooms: four cubicles (partitions, doors, WCs) and a basin counter with a mirror
  {
    const part = [], doorsG = [], wc = [], counter = [], basins = [], mirror = [];
    const X0 = 620, XF = 765, rows = [755, 830, 905, 975, 1035];
    for (const y of rows.slice(1, -1)) part.push(boxGeo(wx((X0 + XF) / 2), 1.05, wz(y), (XF - X0) * S, 1.9, 0.04));
    for (let i = 0; i < 4; i++) {
      const y0 = rows[i], y1 = rows[i + 1], yc = (y0 + y1) / 2, h = (y1 - y0) * S;
      // front panels either side of the cubicle door, the door itself standing ajar
      part.push(boxGeo(wx(XF), 1.05, wz(y0) + 0.12, 0.04, 1.9, 0.24), boxGeo(wx(XF), 1.05, wz(y1) - 0.12, 0.04, 1.9, 0.24));
      doorsG.push(boxGeo(wx(XF) + 0.28, 1.05, wz(y0) + 0.26, 0.6, 1.9, 0.035, -0.95 + 0.0));
      wc.push(boxGeo(wx(X0) + 0.45, 0.22, wz(yc), 0.55, 0.44, 0.38), boxGeo(wx(X0) + 0.12, 0.55, wz(yc), 0.18, 0.4, 0.42));
      void h;
    }
    counter.push(boxGeo(wx(835) - 0.3, 0.84, wz(890), 0.55, 0.06, (990 - 790) * S), boxGeo(wx(835) - 0.32, 0.42, wz(890), 0.5, 0.82, (990 - 790) * S));
    for (const y of [825, 890, 955]) basins.push(boxGeo(wx(835) - 0.3, 0.89, wz(y), 0.38, 0.06, 0.48));
    mirror.push(boxGeo(wx(835) - 0.04, 1.55, wz(890), 0.02, 0.9, (990 - 800) * S));
    merged(part, std({ color: 0xd7dde0, roughness: 0.5 }, "plastic"), floor);
    merged(doorsG, std({ color: 0x9fb3bd, roughness: 0.5 }, "plastic"), floor);
    merged(wc.concat(basins), std({ color: 0xffffff, roughness: 0.25 }, "plastic"), floor);
    merged(counter, std({ color: 0x3a3f44, roughness: 0.35 }, "plastic"), floor);
    merged(mirror, std({ color: 0xd9e4ea, roughness: 0.05, metalness: 0.9 }), floor, { cast: false });
  }

  // stairs: dog-leg concrete stairs (a flight up to the half landing, a flight back up to the floor above)
  {
    const steps = [], rails = [], N = 12, RISE = H / 2 / N, TREAD = 0.28, FW = 1.2;
    for (const [x0, y0, x1, y1, dir] of STAIRS) {
      const sgn = dir === "s" ? 1 : -1;
      const cx = wx((x0 + x1) / 2), start = sgn > 0 ? wz(y0) + 1.2 : wz(y1) - 1.2;   // entry landing by the door
      const run = N * TREAD;
      for (let i = 0; i < N; i++) {
        // first flight: solid steps from the floor
        const top = (i + 1) * RISE, z = start + sgn * (i + 0.5) * TREAD;
        steps.push(boxGeo(cx - FW / 2 - 0.08, top / 2, z, FW, top, TREAD));
        // second flight: floating steps on a sloping slab, climbing back
        const top2 = H / 2 + (i + 1) * RISE, z2 = start + sgn * (run - (i + 0.5) * TREAD);
        steps.push(boxGeo(cx + FW / 2 + 0.08, top2 - 0.12, z2, FW, 0.24, TREAD));
      }
      // half landing, the second flight's slab, the wall between the flights, handrails
      const lz = start + sgn * (run + 0.65);
      steps.push(boxGeo(cx, H / 2 - 0.12, lz, 2 * FW + 0.16, 0.24, 1.3));
      const slab = new THREE.BoxGeometry(FW, 0.2, Math.hypot(run, H / 2));
      slab.rotateX(sgn * Math.atan2(H / 2, run));
      slab.translate(cx + FW / 2 + 0.08, H * 0.75 - 0.32, start + sgn * run / 2);
      steps.push(slab);
      steps.push(boxGeo(cx, 0.55, start + sgn * run / 2, 0.16, 1.1, run));
      const rail = (x, y0r, y1r, za, zb) => {
        const g = new THREE.BoxGeometry(0.05, 0.05, Math.hypot(zb - za, y1r - y0r));
        g.rotateX(-Math.atan2(y1r - y0r, zb - za));
        g.translate(x, (y0r + y1r) / 2, (za + zb) / 2);
        rails.push(g);
      };
      rail(cx - FW - 0.12, 0.95, H / 2 + 0.95, start, start + sgn * run);
      rail(cx + FW + 0.12, H + 0.95, H / 2 + 0.95, start, start + sgn * run);
      for (let i = 0; i <= 6; i++) {
        const z = start + sgn * run * (i / 6);
        rails.push(boxGeo(cx - FW - 0.12, (i / 6) * H / 2 + 0.47, z, 0.03, 0.95, 0.03));
        rails.push(boxGeo(cx + FW + 0.12, H - (i / 6) * H / 2 + 0.47 - 0.12, z, 0.03, 0.95, 0.03));
      }
    }
    merged(steps, std({ color: 0xc9c7c1, roughness: 0.85 }, "concrete"), floor);
    merged(rails, M.leg, floor);
  }
  // booths and their sofas
  const podG = [];
  for (const [x0, y0, x1, y1, open] of PODS) {
    const h = 2.3, t = 0.08;
    if (open !== "n") podG.push(boxGeo(wx((x0 + x1) / 2), h / 2, wz(y0), (x1 - x0) * S, h, t));
    if (open !== "s") podG.push(boxGeo(wx((x0 + x1) / 2), h / 2, wz(y1), (x1 - x0) * S, h, t));
    if (open !== "w") podG.push(boxGeo(wx(x0), h / 2, wz((y0 + y1) / 2), t, h, (y1 - y0) * S));
    if (open !== "e") podG.push(boxGeo(wx(x1), h / 2, wz((y0 + y1) / 2), t, h, (y1 - y0) * S));
    podG.push(boxGeo(wx((x0 + x1) / 2), h + 0.04, wz((y0 + y1) / 2), (x1 - x0) * S + 0.1, 0.08, (y1 - y0) * S + 0.1));   // roof
  }
  merged(podG, M.pod, floor);
  const sofaG = [];
  for (const [x0, y0, x1, y1] of SOFAS) {
    const pod = PODS.find((p) => x0 >= p[0] - 5 && x1 <= p[2] + 5 && y0 >= p[1] - 5 && y1 <= p[3] + 5) || [x0, y0, x1, y1];
    const cx = wx((x0 + x1) / 2), cz = wz((y0 + y1) / 2), w = (x1 - x0) * S, d = (y1 - y0) * S;
    sofaG.push(boxGeo(cx, 0.22, cz, w, 0.44, d));
    const outward = (y0 + y1) / 2 < (pod[1] + pod[3]) / 2 ? -1 : 1;   // the back is against the booth's end wall
    sofaG.push(boxGeo(cx, 0.6, cz + outward * (d / 2 - 0.08), w, 0.8, 0.16));
  }
  merged(sofaG, M.sofa, floor);

  // desks: tops, legs, screens, white dividers, monitors
  const topG = [], legG = [], deskLegG = [], grommetG = [], blueG = [], greenG = [], divG = [], monitors = [];
  for (const d of DESKS) {
    const cx = wx(d.x), cz = wz(d.y), w = d.w * S, dd = d.d * S, yaw = -d.rot;
    topG.push(boxGeo(cx, 0.725, cz, dd, 0.035, w, yaw));
    const ca = Math.cos(d.rot), sa = Math.sin(d.rot);
    for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const lx = u * (dd / 2 - 0.05), lz = v * (w / 2 - 0.05);
      deskLegG.push(boxGeo(cx + lx * ca - lz * sa, 0.355, cz + lx * sa + lz * ca, 0.05, 0.71, 0.05, yaw));
    }
    // cable grommet near the back edge
    grommetG.push(boxGeo(cx + ca * dd * 0.3, 0.745, cz + sa * dd * 0.3, 0.07, 0.006, 0.22, yaw));
    // monitor towards the back of the desk, facing the seat
    monitors.push([cx + ca * dd * 0.22, 0.73, cz + sa * dd * 0.22, yaw]);
  }
  for (const s of SCREENS) {
    const len = s.len * S, a = s.ang, off = len * (s.from + 0.5);
    const cx = wx(s.x) + Math.cos(a) * off, cz = wz(s.y) + Math.sin(a) * off;
    // fabric screen standing on the desk line: from knee height to 1.25 m, as in the photo
    (s.colour === "green" ? greenG : blueG).push(boxGeo(cx, 0.83, cz, len, 0.84, 0.045, -a));
  }
  for (const d of DIVIDERS) divG.push(boxGeo(wx(d.x), 0.95, wz(d.y), d.len * S, 0.45, 0.02, -d.ang));
  // meeting tables, exec desks, reception counter, standing desk, waiting bench
  const tableTop = [], execTop = [], frontG = [];
  for (const t of TABLES) {
    const [x0, y0, x1, y1] = t.b, cx = wx((x0 + x1) / 2), cz = wz((y0 + y1) / 2), w = (x1 - x0) * S, d = (y1 - y0) * S;
    if (t.kind === "reception" || t.kind === "standing") {
      tableTop.push(boxGeo(cx, 1.06, cz, w, 0.05, d));
      frontG.push(boxGeo(cx, 0.52, cz, t.kind === "reception" ? w * 0.85 : w * 0.95, 1.04, t.kind === "reception" ? d * 0.95 : 0.06));
    } else if (t.kind === "bench") {
      tableTop.push(boxGeo(cx, 0.43, cz, w, 0.06, d));
      legG.push(boxGeo(cx, 0.2, cz, w * 0.6, 0.4, d * 0.8));
    } else {
      (t.kind === "exec" ? execTop : tableTop).push(boxGeo(cx, 0.74, cz, w, 0.05, d));
      const lx = w / 2 - 0.15, lz = d / 2 - 0.15;
      if (t.kind === "exec") frontG.push(boxGeo(cx, 0.37, cz - d / 2 + 0.05, w - 0.1, 0.72, 0.04));
      else for (const [u, v] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) legG.push(boxGeo(cx + u * lx, 0.36, cz + v * lz, 0.06, 0.72, 0.06));
    }
  }
  merged(topG.concat(tableTop), M.wood, floor);
  merged(execTop, M.walnut, floor);
  merged(legG, M.leg, floor);
  merged(deskLegG, M.deskLeg, floor);
  merged(grommetG, M.grommet, floor);
  merged(blueG, M.screenBlue, floor);
  merged(greenG, M.screenGreen, floor);
  merged(divG, M.divider, floor);
  merged(frontG, M.divider, floor);
  const monGeo = mergeGeometries([localBox(0.02, 0.29, 0, 0.03, 0.32, 0.56), localBox(0.05, 0.08, 0, 0.04, 0.16, 0.04), localBox(0.05, 0.005, 0, 0.18, 0.01, 0.2)]);
  instanced(monGeo, M.monitor, monitors, floor);

  // chairs: every desk seat of the plan, meeting chairs and stools
  const cg = chairGeos();
  const seatPos = SEATS.map((s) => [wx(s.x), 0, wz(s.y), -s.face]);
  const extra = CHAIRS.map((c) => [wx(c.x), 0, wz(c.y), -c.face, ...(c.kind === "stool" ? [0.85, 1.3, 0.85] : [])]);
  // the GM room's meeting table has its chairs drawn as shapes: seat four round it
  for (const t of TABLES.filter((q) => q.kind === "meeting")) {
    const [x0, y0, x1, y1] = t.b;
    if (CHAIRS.some((c) => c.x > x0 - 40 && c.x < x1 + 40 && c.y > y0 - 40 && c.y < y1 + 40)) continue;
    const cx = (x0 + x1) / 2;
    for (const [y, f] of [[y0 + (y1 - y0) * 0.28, 0], [y0 + (y1 - y0) * 0.72, 0]]) {
      extra.push([wx(x0) - 0.45, 0, wz(y), -f]);
      extra.push([wx(x1) + 0.45, 0, wz(y), -Math.PI]);
    }
    void cx;
  }
  const all = seatPos.concat(extra);
  const LIME = new THREE.Color(0x9cc63b), TEAL = new THREE.Color(0x1aa0b8), NAVY = new THREE.Color(0x2a6f8f), GREY = new THREE.Color(0x9aa0a4);
  const fabricCols = SEATS.map((s, i) => ((i * 7) % 5 === 0 ? TEAL : LIME)).concat(CHAIRS.map((c) => (c.kind === "stool" ? GREY : NAVY)), extra.slice(CHAIRS.length).map(() => NAVY));
  instanced(cg.base, M.chairBase, all, floor);
  instanced(cg.frame, M.chairFrame, all, floor);
  instanced(cg.fabric, M.chairFabric, all, floor, { colors: fabricCols });

  // people at the taken desks
  const pg = personGeos();
  const busy = SEATS.map((s, i) => [s, i]).filter(([s]) => s.booked);
  const ppl = busy.map(([s]) => [wx(s.x) - Math.cos(s.face) * 0.05, 0, wz(s.y) - Math.sin(s.face) * 0.05, -s.face]);
  const SHIRTS = [0x3f6fb5, 0xe9e7e1, 0x9a5fb0, 0x3c3f45, 0x7fa6c9, 0xc9884a].map((c) => new THREE.Color(c));
  const SKINS = [0x8d5a3b, 0xc69676, 0xa8734f, 0xe0b899, 0x6f4a33].map((c) => new THREE.Color(c));
  if (ppl.length) {
    instanced(pg.skin, M.skin, ppl, floor, { colors: ppl.map((_, i) => SKINS[i % SKINS.length]) });
    instanced(pg.shirt, M.shirt, ppl, floor, { colors: ppl.map((_, i) => SHIRTS[i % SHIRTS.length]) });
    instanced(pg.legs, M.trousers, ppl, floor);
  }

  // appliances
  const appG = { appliance: [], dark: [], steel: [], water: [] };
  for (const a of APPLIANCES) {
    const x = wx(a.x), z = wz(a.y);
    if (a.kind === "printer") { appG.appliance.push(boxGeo(x, 0.5, z, 0.62, 1.0, 0.58)); appG.dark.push(boxGeo(x, 1.02, z, 0.5, 0.05, 0.42)); }
    else if (a.kind === "shredder") appG.dark.push(boxGeo(x, 0.35, z, 0.45, 0.7, 0.35));
    else if (a.kind === "water") { appG.appliance.push(boxGeo(x, 0.55, z, 0.32, 1.1, 0.32)); const c = new THREE.CylinderGeometry(0.13, 0.13, 0.42, 14); c.translate(x, 1.32, z); appG.water.push(c); }
    else if (a.kind === "fridge") appG.steel.push(boxGeo(x, 0.9, z, 0.7, 1.8, 0.66));
    else { appG.appliance.push(boxGeo(x, 0.45, z, 0.6, 0.9, 0.6)); appG.dark.push(boxGeo(x, 1.05, z, 0.42, 0.3, 0.36)); }
  }
  merged(appG.appliance, M.appliance, floor); merged(appG.dark, M.dark, floor); merged(appG.steel, M.steel, floor);
  merged(appG.water, M.water, floor, { cast: false });

  // room names on the floor
  for (const [text, x, y, size, h, light] of LABELS) {
    const { t, aspect } = labelTexture(text, light);
    const hh = 0.42 * size, ww = hh * aspect;
    const g = new THREE.PlaneGeometry(ww, hh); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.9 }));
    m.position.set(wx(x), h + 0.03, wz(y));
    m.renderOrder = 3;
    floor.add(m);
  }

  // seat status rings and pick targets
  const FREE = new THREE.Color(0x26b36b), TAKEN = new THREE.Color(0xe0484f);
  const ringGeo = new THREE.RingGeometry(0.42, 0.5, 32); ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const rings = instanced(ringGeo, ringMat, SEATS.map((s) => [wx(s.x), 0.04, wz(s.y), 0]), floor, { cast: false, receive: false, colors: SEATS.map((s) => (s.booked ? TAKEN : FREE)) });
  rings.renderOrder = 3;
  const pickGeo = new THREE.CylinderGeometry(0.5, 0.5, 1.3, 10); pickGeo.translate(0, 0.65, 0);
  const pick = instanced(pickGeo, new THREE.MeshBasicMaterial({ visible: false }), SEATS.map((s) => [wx(s.x), 0, wz(s.y), 0]), floor, { cast: false, receive: false });

  // ---- seat card
  const card = document.createElement("div");
  card.className = "card glass seat-card";
  card.hidden = true;
  document.body.appendChild(card);
  const floorName = `${OFFICE.floor + 1}th floor`;
  const area = (s) => {
    let best = null, bd = Infinity;
    for (const [text, x, y, , h] of LABELS) { if (h) continue; const d = Math.hypot(x - s.x, y - s.y); if (d < bd) { bd = d; best = text; } }
    return bd < 260 ? best : "Open office";
  };
  const showCard = (i, cx, cy) => {
    const s = SEATS[i];
    const title = s.desk ? `Desk ${s.desk}` : s.role;
    const who = s.name || (s.initials ? s.initials : s.booked ? "Allocated" : "Free desk");
    card.innerHTML = `<div class="sc-head"><span class="sc-badge ${s.booked ? "taken" : "free"}">${s.initials || (s.desk ?? "•")}</span>
      <div><div class="eyebrow">${title}</div><h3>${who}</h3></div><button class="sc-close" aria-label="Close">×</button></div>
      <p class="sc-status ${s.booked ? "taken" : "free"}">${s.booked ? "Unavailable" : "Available"}</p>
      <ul>${[["Role", s.title || s.role || (s.booked ? "—" : "Bookable")], ["Area", area(s)], ["Floor", floorName]].map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("")}</ul>`;
    card.hidden = false;
    const r = card.getBoundingClientRect();
    card.style.left = `${Math.min(innerWidth - r.width - 12, Math.max(12, cx + 14))}px`;
    card.style.top = `${Math.min(innerHeight - r.height - 12, Math.max(12, cy - r.height / 2))}px`;
    card.querySelector(".sc-close").onclick = () => { card.hidden = true; };
  };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = (e) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObject(pick, false)[0];
    return h ? h.instanceId : -1;
  };
  let down = null, hover = -1;
  const ringScale = (i, k) => { rings.getMatrixAt(i, M4); M4.decompose(V, Q, SC); rings.setMatrixAt(i, M4.compose(V, Q, SC.set(k, 1, k))); rings.instanceMatrix.needsUpdate = true; };
  canvas.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!open || lift < 0.95 || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
    const i = hit(e);
    if (i >= 0) showCard(i, e.clientX, e.clientY); else card.hidden = true;
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!open || lift < 0.95 || e.buttons) return;
    const i = hit(e);
    if (i === hover) return;
    if (hover >= 0) ringScale(hover, 1);
    hover = i;
    if (hover >= 0) ringScale(hover, 1.35);
    canvas.style.cursor = hover >= 0 ? "pointer" : "";
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") card.hidden = true; });

  // ---------------------------------------------------------------- open / close
  let open = false, lift = 0;
  for (const m of upperMats.values()) m.transparent = false;
  const setUpperFade = (o) => {
    for (const m of upperMats.values()) {
      const tr = o < 0.999;
      if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; }
      m.opacity = o;
    }
  };
  const booked = SEATS.filter((s) => s.booked).length;
  const stats = { seats: SEATS.length, booked, free: SEATS.length - booked, rooms: 4 };
  const setLift = (k) => {
    lift = k;
    const e = k * k * (3 - 2 * k);
    upper.position.y = e * 48;
    const o = 1 - smooth(0.25, 0.9, k);
    setUpperFade(o);
    upper.visible = o > 0.01;
    floor.visible = k > 0.001;
    officeGlass.opacity = 0.9 - 0.8 * smooth(0, 0.6, k);
    officeGlass.color.set(0x41596a).lerp(new THREE.Color(0xcfe3ea), smooth(0, 0.6, k));
    if (k < 0.95) { card.hidden = true; canvas.style.cursor = ""; }
  };
  setLift(0);

  return {
    root,
    stats,
    center: new THREE.Vector3(CX, FY, CZ),
    get isOpen() { return open; },
    /** Open (lift the storeys above the office away) or close the tower. */
    open(on = true, { instant = false } = {}) { open = on; if (instant) setLift(on ? 1 : 0); },
    /** Is a point (the camera target) at the office tower? */
    at(p) { const [x0, z0, x1, z1] = OFFICE.plot; return p.x > x0 && p.x < x1 && p.z > 30 && p.z < z1; },
    update(dt) {
      const target = open ? 1 : 0;
      if (lift !== target) {
        const step = dt / (open ? 2.4 : 1.6);
        setLift(open ? Math.min(1, lift + step) : Math.max(0, lift - step));
      }
      // lit windows by night
      const night = seasons.light.night;
      M.glass.emissiveIntensity = night * 0.9;
      for (const m of upperMats.values()) if (m.emissiveMap) m.emissiveIntensity = night * 0.9;
    },
  };
}
