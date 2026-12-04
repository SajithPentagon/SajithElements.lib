const root = document.documentElement;
const logo = document.querySelector('.logo');

const BASE_R = 340, WIDE_R = 480;
const SHRINK_SPEED = 0.14;   // higher = faster intro shrink (0–1)
const SHRINK_DELAY = 250;    // ms before the intro shrink starts

// the logo's centre is where the light lands first
function logoCenter() {
  const r = logo.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

const start = logoCenter();
let px = start.x, py = start.y;     // smoothed beam position
let mx = px, my = py;               // latest pointer position
let radius = Math.hypot(innerWidth, innerHeight) * 1.6;  // page fully lit
let targetRadius = radius;

// phases: 'intro' (shrinking onto logo) -> 'follow' (tracks the cursor)
let phase = 'intro';

const dot = document.querySelector('.cursor-dot');
function onMove(x, y) {
  mx = x; my = y;
  // the dot sits exactly on the pointer (no smoothing)
  dot.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  dot.classList.add('visible');
}
document.addEventListener('pointerleave', () => dot.classList.remove('visible'));

// grow the dot over anything clickable
const CLICKABLE = 'a, button, [role="button"]';
document.addEventListener('pointerover', e => {
  if (e.target.closest(CLICKABLE)) dot.classList.add('grow');
});
document.addEventListener('pointerout', e => {
  const from = e.target.closest(CLICKABLE);
  const to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest(CLICKABLE);
  if (from && from !== to) dot.classList.remove('grow');
});
addEventListener('pointermove', e => onMove(e.clientX, e.clientY));
addEventListener('touchmove', e => {
  const t = e.touches[0]; onMove(t.clientX, t.clientY);
}, { passive: true });

setTimeout(() => { targetRadius = BASE_R; }, SHRINK_DELAY);

// hold mouse down to widen the beam
let revealing = false;
const restRadius = () => (revealing ? FULL_R() : BASE_R);
addEventListener('pointerdown', () => { if (phase === 'follow' && !revealing) targetRadius = WIDE_R; });
addEventListener('pointerup',   () => { if (phase === 'follow') targetRadius = restRadius(); });

// hovering "Reserve a lantern" floods the whole page with light
const FULL_R = () => Math.hypot(innerWidth, innerHeight) * 1.6;
const reserveBtn = document.querySelector('.btn');
reserveBtn.addEventListener('pointerenter', () => {
  revealing = true;
  phase = 'follow';
  targetRadius = FULL_R();
});
reserveBtn.addEventListener('pointerleave', () => {
  revealing = false;
  targetRadius = BASE_R;
});

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

function tick(t) {
  let tx, ty;
  if (phase === 'intro') {
    const c = logoCenter();
    tx = c.x; ty = c.y;
    // once the beam has settled on the logo and the user moves, hand over to the cursor
    if (Math.abs(radius - BASE_R) < 8 && (mx !== start.x || my !== start.y)) phase = 'follow';
  } else {
    tx = mx; ty = my;
  }

  const ease = reduce ? 1 : 0.12;
  px += (tx - px) * ease;
  py += (ty - py) * ease;
  radius += (targetRadius - radius) * (reduce ? 1 : SHRINK_SPEED);

  // very gentle breathing once the beam has settled
  const flicker = reduce || Math.abs(radius - targetRadius) > 5 ? 0 : Math.sin(t / 600) * 4;

  root.style.setProperty('--x', px + 'px');
  root.style.setProperty('--y', py + 'px');
  root.style.setProperty('--r', (radius + flicker) + 'px');
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
