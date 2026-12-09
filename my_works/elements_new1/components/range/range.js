/**
 * Range slider, with a liquid value bubble.
 *
 * The slider is a real range input, so dragging, touch, the arrow keys and screen
 * readers work as they always do. This draws the track and thumb on top and adds:
 *   - A bubble with the current value that rises out of the thumb while you drag
 *     or use the keyboard. It is joined to the thumb like a drop of liquid, trails
 *     a little behind it, and sinks back in when you let go.
 *   - With a mouse, the thumb swells slightly as the cursor comes near.
 * People who ask for reduced motion get a bubble that appears and moves at once.
 *
 * @param {HTMLElement} root  The .ui-range element.
 * @param {{ format?: (value: number) => string, rise?: number, trail?: number, attract?: boolean, gloss?: number, gpu?: boolean, ascii?: boolean | object, onChange?: (value: number) => void }} [options]
 *   format    Turns the number into the text shown, for example (v) => "$" + v. Default: the number.
 *   rise      How high the bubble rises above the thumb, in pixels. Default 30.
 *   trail     How closely the bubble follows the thumb. Lower trails further behind. Default 180.
 *   attract   The thumb swells as the cursor comes near. Default true.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   ascii     Build the slider from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   onChange  Called with the new value as the person moves it.
 * @returns {{ set: (value: number) => void, destroy: () => void }}
 */
import { liquidSurface, rippleSet } from "../liquid.js";
import { asciiSurface } from "../ascii-surface.js";

let uid = 0;
export function liquidRange(root, options = {}) {
  const { format = (value) => String(value), rise = 30, trail = 180, attract = true, gloss = 0.35, gpu = true, ascii = false, onChange } = options;
  const input = root.querySelector(".ui-range__input");
  const box = root.querySelector(".ui-range__box");
  const output = root.querySelector(".ui-range__value");
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
  const outlined = () => root.dataset.variant === "bordered";

  // What gets drawn: track, fill, then one picture holding the thumb and the bubble.
  const id = "ui-range-goo-" + ++uid;
  box.insertAdjacentHTML("beforeend",
    `<span class="ui-range__track"></span><span class="ui-range__fill"></span>` +
    `<svg class="ui-range__goo" aria-hidden="true"><defs>` +
    // Blurring two shapes and then sharpening the result makes them join when they are close.
    `<filter id="${id}" x="-50%" y="-200%" width="200%" height="500%" color-interpolation-filters="sRGB">` +
    `<feGaussianBlur in="SourceGraphic" stdDeviation="4"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" result="joined"/>` +
    // For the outlined look: keep a 1px rim of the joined shape and fill the inside with the surface colour.
    `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
    `<feFlood style="flood-color: var(--ui-surface)"/><feComposite in2="inner" operator="in" result="fill"/>` +
    `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
    `<g filter="url(#${id})" fill="currentColor"><circle class="ui-range__dot"/><circle class="ui-range__drop"/><circle class="ui-range__neck"/></g></svg>` +
    `<span class="ui-range__bubble-text" aria-hidden="true"></span><span class="ui-range__focus"></span>`);
  const merge = box.querySelector("feMerge feMergeNode");
  // The thumb and bubble are drawn on the graphics chip when they can be. Otherwise the SVG filter above does the same job.
  // With `ascii`, the slider is characters instead: a quiet track, with the value as a raised bar
  // whose round end is the handle. Letting go sends a ripple out from the handle.
  const rings = rippleSet(0.9);
  let bed = null, lamp = null;
  if (gpu && ascii) {
    bed = document.createElement("span");
    bed.className = "ui-range__chars";
    bed.setAttribute("aria-hidden", "true");
    box.prepend(bed);
  }
  const chars = bed ? asciiSurface(bed, () => {
    const calm = still(), t = bed.offsetHeight, r = t / 2, cx = x ?? r;
    return { filled: !outlined(), flat: true,
      block: { x: 0, y: 0, w: Math.min(bed.offsetWidth, cx + r), h: t, r: Math.min(parseFloat(getComputedStyle(bed).borderTopLeftRadius) || r, r) },
      light: calm ? null : active ? [cx, r] : lamp, ripples: calm ? [] : rings.list, reach: 90, still: calm };
  }, ascii === true ? {} : ascii) : null;
  if (chars) root.setAttribute("data-ascii", ""); else bed?.remove();
  const surface = gpu && !chars ? liquidSurface(box, { pad: 40, onLook: () => { x = null; run(); } }) : null;
  if (surface) { box.querySelector(".ui-liquid").classList.add("ui-range__goo-gpu"); box.querySelector(".ui-range__goo").style.display = "none"; }
  let pointer = null;
  const [dot, drop, neck] = box.querySelectorAll("circle");
  const text = box.querySelector(".ui-range__bubble-text");
  root.setAttribute("data-live", "");

  let x = null, bx = 0, v = 0;         // thumb x, bubble x and its speed
  let lift = 0, swell = 0, near = 0;   // 0 to 1: how far the bubble has risen, how swollen the thumb is
  let active = false, frame = 0, last = 0;

  const min = () => +input.min || 0, max = () => (input.max === "" ? 100 : +input.max);
  const p = () => (max() === min() ? 0 : (+input.value - min()) / (max() - min()));

  function say() {
    const shown = format(+input.value);
    if (output) output.textContent = shown;
    text.textContent = shown;
    input.setAttribute("aria-valuetext", shown);
    root.style.setProperty("--ui-range-p", p().toFixed(4));
  }

  function draw() {
    const t = parseFloat(getComputedStyle(root).getPropertyValue("--ui-range-thumb")) || 24;
    const r = t / 2, cy = box.clientHeight / 2;
    const r2 = 17;                                        // the bubble
    const by = cy - lift * rise;
    merge.setAttribute("in", outlined() ? "fill" : "joined");
    dot.setAttribute("cx", x.toFixed(2)); dot.setAttribute("cy", cy); dot.setAttribute("r", (r * (1 + swell * 0.14)).toFixed(2));
    drop.setAttribute("cx", bx.toFixed(2)); drop.setAttribute("cy", by.toFixed(2)); drop.setAttribute("r", Math.max(0, 2 + (r2 - 2) * lift).toFixed(2));
    // A small bead between them keeps them joined a little longer as they part.
    neck.setAttribute("cx", ((x + bx) / 2).toFixed(2)); neck.setAttribute("cy", ((cy + by) / 2).toFixed(2)); neck.setAttribute("r", Math.max(0, lift * (1 - lift) * 14).toFixed(2));
    text.style.transform = `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) translate(-50%, -50%)`;
    text.style.opacity = Math.max(0, lift * 2 - 1).toFixed(3);
    if (chars) still() ? chars.redraw() : chars.start();
    if (!surface) return;
    const circle = (cx, cyy, rr) => ({ x: cx - rr, y: cyy - rr, w: rr * 2, h: rr * 2, r: rr });
    // The handle follows the theme's corners: round for pill, a soft square for rounded.
    const themed = parseFloat(getComputedStyle(root).getPropertyValue("--ui-r"));
    const corner = Number.isFinite(themed) ? Math.min(1, themed / 28) : 1;
    root.style.setProperty("--ui-range-corner", (corner * 50).toFixed(1) + "%");
    const handle = circle(x, cy, r * (1 + swell * 0.14));
    handle.r *= corner;
    surface.draw([
      handle,
      circle(bx, by, Math.max(0, 2 + (r2 - 2) * lift) * (lift > 0.02 ? 1 : 0)),
      circle((x + bx) / 2, (cy + by) / 2, Math.max(0, lift * (1 - lift) * 14)),
    ], { outline: outlined(), blend: 12, gloss: still() ? 0 : gloss, light: pointer });
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const W = box.clientWidth;
    if (!W) return;
    const t = parseFloat(getComputedStyle(root).getPropertyValue("--ui-range-thumb")) || 24;
    const goal = t / 2 + (W - t) * p();
    const up = active ? 1 : 0;
    if (x === null || still()) { x = bx = goal; v = 0; lift = up; swell = 0; }
    else {
      x += (goal - x) * Math.min(1, dt * 40);
      // The bubble follows like something heavy in liquid: it catches up and never overshoots.
      const c = 2 * Math.sqrt(trail);
      v += ((x - bx) * trail - v * c) * dt;
      bx += v * dt;
      lift += (up - lift) * Math.min(1, dt * (up ? 14 : 9));
      swell += (Math.max(near, up) - swell) * Math.min(1, dt * 12);
    }
    const rippling = rings.step(dt);
    draw();
    if (rippling || Math.abs(goal - x) > 0.05 || Math.abs(x - bx) > 0.05 || Math.abs(v) > 0.5 || Math.abs(up - lift) > 0.005 || Math.abs(Math.max(near, up) - swell) > 0.01) run();
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  const onInput = () => { say(); run(); onChange?.(+input.value); };
  const on = () => { active = true; run(); };
  const off = () => { active = input.matches(":focus-visible"); if (chars && x !== null && !still()) rings.add(x, bed.offsetHeight / 2); run(); };
  const onBlur = () => { active = false; run(); };
  const onFocus = () => { if (input.matches(":focus-visible")) on(); };
  function onNear(event) {
    if (!attract || event.pointerType !== "mouse" || still() || x === null) return;
    const rect = box.getBoundingClientRect();
    const distance = Math.hypot(event.clientX - (rect.left + x), event.clientY - (rect.top + rect.height / 2));
    const next = Math.max(0, 1 - distance / 60);
    if (surface) pointer = distance < 120 ? [event.clientX - rect.left, event.clientY - rect.top] : null;
    if (chars) lamp = distance < 120 ? [event.clientX - rect.left, event.clientY - rect.top - (rect.height - bed.offsetHeight) / 2] : null;
    if (next !== near || (surface && distance < 120)) { near = next; run(); }
  }

  input.addEventListener("input", onInput);
  input.addEventListener("pointerdown", on);
  input.addEventListener("pointerup", off);
  input.addEventListener("pointercancel", off);
  input.addEventListener("keydown", on);
  input.addEventListener("focus", onFocus);
  input.addEventListener("blur", onBlur);
  window.addEventListener("pointermove", onNear, { passive: true });
  const resize = new ResizeObserver(() => { x = null; run(); });
  resize.observe(box);
  const watch = new MutationObserver(() => { x = null; run(); });
  watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
  say();
  run();

  return {
    set(value) { input.value = String(value); say(); run(); },
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      watch.disconnect();
      input.removeEventListener("input", onInput);
      input.removeEventListener("pointerdown", on);
      input.removeEventListener("pointerup", off);
      input.removeEventListener("pointercancel", off);
      input.removeEventListener("keydown", on);
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
      window.removeEventListener("pointermove", onNear);
      box.querySelectorAll(".ui-range__track, .ui-range__fill, .ui-range__goo, .ui-range__bubble-text, .ui-range__focus").forEach((el) => el.remove());
      surface?.remove();
      chars?.remove();
      bed?.remove();
      root.removeAttribute("data-ascii");
      root.removeAttribute("data-live");
    },
  };
}
