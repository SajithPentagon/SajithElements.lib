// Small math helpers shared by the simulation and the stations.
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const mod = (a, n) => ((a % n) + n) % n;

/** Hermite smoothstep between e0 and e1. */
export function smooth(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Cubic ease-in-out on [0,1]. */
export function ease(t) {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Quintic minimum-jerk profile (robot-like motion). */
export function minJerk(t) {
  t = clamp(t, 0, 1);
  return t * t * t * (10 + t * (-15 + 6 * t));
}

/** True if a periodic event at n*period + phase happened in (t0, t1]. Requires t1 - t0 < period. */
export function crossed(t0, t1, period, phase) {
  const n1 = Math.floor((t1 - phase) / period);
  return n1 * period + phase > t0;
}

/** Interpolate angles along the shortest arc. */
export function lerpAngle(a, b, t) {
  const d = mod(b - a + Math.PI, Math.PI * 2) - Math.PI;
  return a + d * t;
}

/** Deterministic hash in [0,1). */
export function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
