// The realistic world lays grain, grime and worn edges over every surface here. The cartoon keeps the same calls, but its
// surfaces are clean: each kind of material only gets its own softness.
import { P, paint } from "./toon.js";

const SOFT = { paint: 0.4, paintDark: 0.5, plastic: 0.4, metal: 0.36, iron: 0.5, concrete: 0.75, refractory: 0.6, brick: 0.6, rubber: 0.7, wood: 0.62, paper: 0.7, floor: 0.6, ground: 0.8 };
export const PRESETS = SOFT;
export const presetForGLB = (name) => (/^(glow_|screen|glass)/.test(name) ? null : "paint");
export function applySurface(mat, preset) {
  if (mat?.isMeshStandardMaterial && SOFT[preset]) mat.roughness = SOFT[preset];
  return mat;
}
export const wearEdges = (geo) => geo;
export { P, paint };
