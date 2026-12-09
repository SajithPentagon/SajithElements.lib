/**
 * Quantity Stepper that splits.
 *
 * At zero it is one "Add" button. Press it and the count becomes 1 and the button
 * divides into three joined drops: minus, the count, and plus. Take the count back
 * to zero and they pour together into one button again.
 *
 *   - Hold plus or minus to keep counting.
 *   - Keyboard: Tab to a button and press Space or Enter. Focus follows the split,
 *     so it is never lost.
 *   - Screen readers hear the new count each time it changes.
 *   - The control stays the same size throughout, so nothing around it moves.
 *
 * The three parts are one liquid shape: thin necks join them as they part and
 * snap when they are far enough apart. Each press sends a small bulge from the
 * button towards the number, the number rolls, and with a mouse the plus and
 * minus lean towards the cursor.
 * People who ask for reduced motion get an instant change.
 *
 * @param {HTMLElement} root  The .ui-qty element.
 * @param {{ value?: number, max?: number, gap?: number, speed?: number, attract?: number, gloss?: number, reach?: number, gpu?: boolean, onChange?: (value: number) => void }} [options]
 *   value     The starting count. Default: the hidden input's value, or 0.
 *   max       The highest count allowed. Default 99.
 *   gap       The space between the three parts when split, in pixels. Default 6.
 *   speed     How quickly it splits and joins. Higher is faster. Default 11.
 *   attract   How far plus and minus lean towards the cursor, in pixels. Default 3.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   reach     How far the edge reaches out towards a nearby cursor, 0 to 1.5. Default 1.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   onChange  Called with the new count.
 * @returns {{ set: (value: number) => void, destroy: () => void }}
 */
import { liquidSurface, reachShape } from "../liquid.js";

let uid = 0;
export function quantityStepper(root, options = {}) {
  const input = root.querySelector('input[type="hidden"]');
  const { max = 99, gap = 6, speed = 11, attract = 3, gloss = 0.35, reach = 1, gpu = true, onChange } = options;
  const add = root.querySelector(".ui-qty__add");
  const [minus, plus] = root.querySelectorAll(".ui-qty__step");
  const count = root.querySelector(".ui-qty__count");
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
  const outlined = () => root.dataset.variant === "bordered";

  // The liquid is drawn on the graphics chip when it can be. Otherwise an SVG filter does the same job.
  const surface = gpu ? liquidSurface(root, { onLook: () => draw() }) : null;
  if (surface) root.querySelector(".ui-liquid").classList.add("ui-qty__shape");
  let pointer = null;
  // One picture holds the whole shape, so the parts can join and part like liquid.
  const id = "ui-qty-goo-" + ++uid;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ui-qty__shape");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    `<defs><filter id="${id}" x="-20%" y="-40%" width="140%" height="180%" color-interpolation-filters="sRGB">` +
    // Blurring the shapes and then sharpening the result makes them join when they are close.
    `<feGaussianBlur in="SourceGraphic" stdDeviation="3.5"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="joined"/>` +
    // For the outlined look: keep a 1px rim of the joined shape and fill the inside with the surface colour.
    `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
    `<feFlood style="flood-color: var(--ui-surface)"/><feComposite in2="inner" operator="in" result="fill"/>` +
    `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
    `<g filter="url(#${id})" fill="currentColor"><rect/><rect/><rect/><rect/><rect/></g>`;
  if (!surface) root.prepend(svg);
  const merge = svg.querySelector("feMergeNode");
  const [a, b, c, neckL, neckR] = svg.querySelectorAll("rect");
  root.setAttribute("data-live", "");

  let value = Math.max(0, Math.min(max, options.value ?? (+input?.value || 0)));
  let s = value > 0 ? 1 : 0;                // 0 = one button, 1 = fully split
  let bulge = 0, bulgeSide = 0;             // a bump that travels from a button to the number
  let frame = 0, last = 0, repeat = 0;

  function shape(rect, x, y, w, h) {
    rect.setAttribute("x", x.toFixed(2)); rect.setAttribute("y", y.toFixed(2));
    rect.setAttribute("width", Math.max(0, w).toFixed(2)); rect.setAttribute("height", Math.max(0, h).toFixed(2));
    rect.setAttribute("rx", Math.min(Math.max(0, h) / 2, Math.max(0, w) / 2, Number.isFinite(parseFloat(getComputedStyle(root).borderTopLeftRadius)) ? parseFloat(getComputedStyle(root).borderTopLeftRadius) : 999).toFixed(2));
  }
  function draw() {
    const W = root.clientWidth, H = root.clientHeight;
    if (!W) return;
    const g = gap * s;
    merge.setAttribute("in", outlined() ? "fill" : "joined");
    // The middle part swells a little on the side that was just pressed.
    const swellL = bulgeSide < 0 ? bulge * 5 : 0, swellR = bulgeSide > 0 ? bulge * 5 : 0;
    shape(a, 0, 0, H, H);
    shape(c, W - H, 0, H, H);
    shape(b, H + g - swellL, 0, W - 2 * H - 2 * g + swellL + swellR, H);
    // The necks: full height when joined, thinning as the parts separate, gone when they snap.
    const thin = Math.max(0, 1 - s * 1.35);
    const neckH = H * thin;
    // Each neck runs from the middle of an end button to the flat part of the count, so that joined they make one smooth pill.
    shape(neckL, H / 2, (H - neckH) / 2, H + g, neckH);
    shape(neckR, W - H * 1.5 - g, (H - neckH) / 2, H + g, neckH);
    [neckL, neckR].forEach((n) => n.setAttribute("rx", "0"));
    if (!surface) return;
    // The same five shapes, handed to the graphics chip, plus one that reaches for the cursor.
    let shapes = [a, b, c, neckL, neckR].map((el) => ({ x: +el.getAttribute("x"), y: +el.getAttribute("y"), w: +el.getAttribute("width"), h: +el.getAttribute("height"), r: +el.getAttribute("rx") }));
    // The necks are drawn thinner here, because joining adds thickness where shapes overlap.
    for (const neck of shapes.slice(3)) { const trim = Math.min(neck.h, 14); neck.y += trim / 2; neck.h -= trim; }
    // Fully joined, it is exactly one clean pill.
    if (s < 0.015) shapes = [{ x: 0, y: 0, w: W, h: H, r: +a.getAttribute("rx") }];
    const extra = still() ? null : reachShape(pointer, root, reach);
    if (extra) shapes.push(extra);
    surface.draw(shapes, { outline: outlined(), blend: 7, gloss: still() ? 0 : gloss, light: pointer });
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const goal = value > 0 ? 1 : 0;
    if (still()) { s = goal; bulge = 0; }
    else {
      s += (goal - s) * Math.min(1, dt * speed);
      bulge += (0 - bulge) * Math.min(1, dt * 9);
    }
    draw();
    if (Math.abs(goal - s) > 0.002 || bulge > 0.01) run();
    else { s = goal; bulge = 0; draw(); }
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  // The number rolls up when it grows and down when it shrinks.
  function roll(from, to) {
    const old = count.querySelector(".ui-qty__num");
    const next = document.createElement("span");
    next.className = "ui-qty__num";
    next.textContent = String(to);
    count.append(next);
    if (!old) return;
    if (still() || !old.animate) return old.remove();
    const dir = to > from ? 1 : -1;
    const timing = { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" };
    old.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${-60 * dir}%)`, opacity: 0 }], timing).onfinish = () => old.remove();
    next.animate([{ transform: `translateY(${60 * dir}%)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], timing);
  }

  function sync(from) {
    const open = value > 0;
    root.toggleAttribute("data-open", open);
    // Hidden parts must not be reachable by keyboard or screen reader.
    add.tabIndex = open ? -1 : 0;
    add.setAttribute("aria-hidden", String(open));
    [minus, plus].forEach((btn) => { btn.tabIndex = open ? 0 : -1; btn.setAttribute("aria-hidden", String(!open)); });
    plus.setAttribute("aria-disabled", String(value >= max));
    minus.setAttribute("aria-label", value === 1 ? "Remove" : "Remove one");
    if (input) input.value = String(value);
    if (from !== value) roll(from, value);
  }

  function set(next, side = 0, focus = true) {
    next = Math.max(0, Math.min(max, next));
    if (next === value) return;
    const from = value, had = document.activeElement;
    value = next;
    sync(from);
    count.setAttribute("aria-label", value ? `${value} selected` : "");
    if (side) { bulge = 1; bulgeSide = side; }
    // Keep keyboard focus on something that still exists.
    if (focus && root.contains(had)) {
      if (from === 0) plus.focus({ preventScroll: true });
      else if (value === 0) add.focus({ preventScroll: true });
    }
    run();
    onChange?.(value);
  }

  const step = (dir) => set(value + dir, dir);
  // Hold plus or minus to keep counting, slowly at first and then faster.
  function hold(dir) {
    step(dir);
    let wait = 420;
    const again = () => {
      if ((dir > 0 && value >= max) || (dir < 0 && value <= 1)) return;   // holding minus stops at 1, so it cannot remove by accident
      step(dir);
      wait = Math.max(70, wait * 0.82);
      repeat = setTimeout(again, wait);
    };
    repeat = setTimeout(again, wait);
  }
  const release = () => { clearTimeout(repeat); if (performance.now() - handled < 60000) handled = performance.now(); };
  const onDown = (event) => {
    const btn = event.target.closest(".ui-qty__step");
    if (!btn || event.button) return;
    hold(btn === plus ? 1 : -1);
    handled = performance.now();
  };
  let handled = 0;
  // Keyboard and assistive devices arrive as a click with no pointer press before it.
  const onClick = (event) => {
    if (event.target.closest(".ui-qty__add")) return set(1, 1);
    const btn = event.target.closest(".ui-qty__step");
    if (btn && performance.now() - handled > 500) step(btn === plus ? 1 : -1);
  };
  function onNear(event) {
    if (event.pointerType !== "mouse") return;
    if (surface) {
      const box = root.getBoundingClientRect();
      const x = event.clientX - box.left, y = event.clientY - box.top;
      const close = x > -60 && y > -60 && x < box.width + 60 && y < box.height + 60;
      if (close || pointer) { pointer = close ? [x, y] : null; if (!frame) draw(); }
    }
    if (still() || !attract) return;
    for (const btn of [minus, plus]) {
      const box = btn.getBoundingClientRect();
      if (!box.width) continue;
      const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy);
      const pull = Math.max(0, 1 - distance / 70) * attract * Math.min(1, distance / 14);
      btn.style.setProperty("--ui-qty-pull-x", (distance ? (dx / distance) * pull : 0).toFixed(2) + "px");
      btn.style.setProperty("--ui-qty-pull-y", (distance ? (dy / distance) * pull : 0).toFixed(2) + "px");
    }
  }

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("click", onClick);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("pointermove", onNear, { passive: true });
  const resize = new ResizeObserver(draw);
  resize.observe(root);
  const watch = new MutationObserver(draw);
  watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
  count.setAttribute("aria-live", "polite");
  count.innerHTML = `<span class="ui-qty__num">${value}</span>`;
  sync(value);
  draw();

  return {
    set: (next) => set(next, 0, false),
    destroy() {
      cancelAnimationFrame(frame);
      clearTimeout(repeat);
      resize.disconnect();
      watch.disconnect();
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("click", onClick);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("pointermove", onNear);
      svg.remove();
      surface?.remove();
      root.removeAttribute("data-live");
    },
  };
}
