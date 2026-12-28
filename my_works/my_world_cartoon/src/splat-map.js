// The splat map of the waterfall forest: how much of each ground layer lies where, painted from what stands there.
// R: earth worn bare (paths, round the trunks), G: fallen leaves (under the crowns), B: moss (in the shade of the
// spruces). The ground shader (forest-environment.js) blends its textures by it.
import * as THREE from "three";
import { FOREST, POND } from "./layout.js";
import { rng } from "./forest.js";

const [X0, Z0, X1, Z1] = FOREST.bounds;
/** x, z, width, depth of the land the map covers. */
export const SPLAT_BOX = [X0, Z0, X1 - X0, Z1 - Z0];

/** The trodden paths, [[points, width]]: from the jetty round the near shore of the lake, to the cabin, and on to where the first view stands. */
export function trails({ deck, door }) {
  const shore = [2.75, 2.5, 2.25].map((a) => [POND.x + Math.cos(a) * (POND.rx + 5), POND.z + Math.sin(a) * (POND.rz + 5)]);
  return [
    [[[deck[0] - 9, deck[1] - 4], [deck[0] - 3, deck[1]], [deck[0] + 1.5, deck[1]]], 1.5],
    [[[deck[0] - 3, deck[1]], ...shore], 1.2],
    [[door, [(door[0] + shore[0][0]) / 2 + 0.3, (door[1] + shore[0][1]) / 2 + 0.6], [shore[0][0] + 0.6, shore[0][1] + 0.8]], 0.8],
    [[0.2, 0.55, 0.9, 1.25, 1.55].map((a) => [POND.x + Math.cos(a) * (POND.rx + 4.5), POND.z + Math.sin(a) * (POND.rz + 4.5)]).concat([[80, -266], [90, -252], [94, -236]]), 1.3],
  ];
}

/** trees: [{ x, z, h, kind }]; deck: where the path meets the jetty; door: the foot of the cabin's steps. */
export function paintSplat(trees, { deck, door }) {
  const W = 1024, H = Math.round((W * SPLAT_BOX[3]) / SPLAT_BOX[2]), k = W / SPLAT_BOX[2], c = document.createElement("canvas"), r = rng(616);
  c.width = W; c.height = H;
  const g = c.getContext("2d"), X = (x) => (x - X0) * k, Z = (z) => (z - Z0) * k;
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  const blob = (x, z, rad, rgb) => {
    const f = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), rad * k);
    f.addColorStop(0, `rgba(${rgb},1)`); f.addColorStop(0.55, `rgba(${rgb},0.65)`); f.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = f; g.fillRect(X(x - rad), Z(z - rad), rad * 2 * k, rad * 2 * k);
  };
  for (const t of trees) {
    if (t.x < X0 || t.x > X1 || t.z < Z0 || t.z > Z1) continue;
    const a = r() * 6.28, d = t.h * 0.1;
    if (t.kind === "spruce") blob(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, t.h * 0.24, "0,0,150");
    else blob(t.x + Math.cos(a) * d, t.z + Math.sin(a) * d, t.h * (0.38 + r() * 0.12), "0,170,0");
    blob(t.x, t.z, 0.9 + t.h * 0.03, "150,0,0");
  }
  const path = (pts, w) => {
    g.lineCap = g.lineJoin = "round";
    for (const [s, a] of [[2.1, 0.3], [1.3, 0.45], [0.7, 0.55]]) {
      g.strokeStyle = `rgba(255,0,0,${a})`; g.lineWidth = w * s * k; g.beginPath();
      pts.forEach(([x, z], i) => { const n = pts[i + 1]; if (!i) g.moveTo(X(x), Z(z)); else if (n) g.quadraticCurveTo(X(x), Z(z), X((x + n[0]) / 2), Z((z + n[1]) / 2)); else g.lineTo(X(x), Z(z)); });
      g.stroke();
    }
  };
  for (const [pts, w] of trails({ deck, door })) path(pts, w);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  return t;
}
