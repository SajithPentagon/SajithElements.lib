/**
 * Merging Chips.
 *
 * The chips are checkboxes, so choosing already works without this script.
 * This adds the liquid:
 *   - A chosen chip fills from the middle outwards.
 *   - Chosen chips that sit side by side reach for each other and join into one
 *     shape. Un-choose one and the shape pinches apart again.
 *   - With a mouse, a chosen chip swells slightly towards the cursor.
 * People who ask for reduced motion get the joined shapes with no movement.
 *
 * @param {HTMLElement} root  The .ui-chips element.
 * @param {{ speed?: number, join?: boolean, attract?: number, gloss?: number, gpu?: boolean, onChange?: (values: string[]) => void }} [options]
 *   speed     How quickly chips fill and join. Higher is faster. Default 12.
 *   join      Chosen neighbours join into one shape. Default true.
 *   attract   How far a chosen chip swells towards the cursor, in pixels. 0 turns it off. Default 3.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   onChange  Called with the list of chosen values.
 * @returns {() => void} Call it to remove the behaviour.
 */
import { liquidSurface } from "../liquid.js";

let uid = 0;
export function mergingChips(root, options = {}) {
  const { speed = 12, join = true, attract = 3, gloss = 0.35, gpu = true, onChange } = options;
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
  const outlined = () => root.dataset.variant === "bordered";

  const chips = [...root.querySelectorAll(".ui-chip")].map((el) => ({ el, input: el.querySelector("input"), on: 0, bridge: 0, pull: 0, pullTo: 0 }));

  // The liquid is drawn on the graphics chip when it can be (up to ten chips). Otherwise an SVG filter does the same job.
  const surface = gpu && chips.length <= 10 ? liquidSurface(root, { pad: 8, onLook: () => run() }) : null;
  const picture = surface ? root.querySelector(".ui-liquid") : null;
  picture?.classList.add("ui-chips__shape");
  let pointer = null;
  // One picture holds every chosen chip, so neighbours can join like liquid.
  const id = "ui-chips-goo-" + ++uid;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ui-chips__shape");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    `<defs><filter id="${id}" x="-10%" y="-30%" width="120%" height="160%" color-interpolation-filters="sRGB">` +
    // Blurring the shapes and then sharpening the result makes them join when they are close.
    `<feGaussianBlur in="SourceGraphic" stdDeviation="3"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="joined"/>` +
    // For the outlined look: keep a 1px rim of the joined shape and tint the inside.
    `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
    `<feFlood style="flood-color: color-mix(in srgb, var(--ui-ink) 9%, var(--ui-bg, #fff))"/><feComposite in2="inner" operator="in" result="fill"/>` +
    `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
    `<g filter="url(#${id})" fill="currentColor">${chips.map(() => "<rect/><rect/>").join("")}</g>`;
  if (!surface) root.prepend(svg);
  const merge = svg.querySelector("feMergeNode");
  const rects = [...svg.querySelectorAll("rect")];
  root.setAttribute("data-live", "");

  let frame = 0, last = 0;

  function rect(el, x, y, w, h, r) {
    el.setAttribute("x", x.toFixed(2)); el.setAttribute("y", y.toFixed(2));
    el.setAttribute("width", Math.max(0, w).toFixed(2)); el.setAttribute("height", Math.max(0, h).toFixed(2));
    el.setAttribute("rx", Math.max(0, Math.min(r, h / 2, w / 2)).toFixed(2));
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const calm = still();
    const rate = calm ? 1 : Math.min(1, dt * speed);
    const radius = parseFloat(getComputedStyle(chips[0].el).borderTopLeftRadius) || 999;
    merge.setAttribute("in", outlined() ? "fill" : "joined");
    let moving = false;
    // Measure every chip once per frame, relative to the picture they are drawn in.
    // The drawing's own corner is the origin (a fieldset's legend shifts where its children start).
    const pictureBox = picture?.getBoundingClientRect();
    const origin = surface ? { left: pictureBox.left + 8, top: pictureBox.top + 8 } : svg.getBoundingClientRect();
    const drawn = [];
    const boxes = chips.map((chip) => { const r = chip.el.getBoundingClientRect(); return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }; });

    chips.forEach((chip, i) => {
      const next = chips[i + 1];
      const goal = chip.input.checked ? 1 : 0;
      // A bridge forms to the next chip when both are chosen and they sit on the same row.
      const sameRow = next && Math.abs(boxes[i + 1].y - boxes[i].y) < 4;
      const bridgeGoal = join && goal && sameRow && next.input.checked ? 1 : 0;
      chip.on += (goal - chip.on) * rate;
      chip.bridge += (bridgeGoal - chip.bridge) * (calm ? 1 : Math.min(1, dt * speed * 0.8));
      chip.pull += (chip.pullTo * goal - chip.pull) * (calm ? 1 : Math.min(1, dt * 12));
      if (Math.abs(goal - chip.on) > 0.004 || Math.abs(bridgeGoal - chip.bridge) > 0.004 || Math.abs(chip.pullTo * goal - chip.pull) > 0.02) moving = true;

      const { x, y, w, h } = boxes[i];
      // The fill grows from the middle of the chip.
      const fw = w * chip.on, fh = h * Math.min(1, chip.on * 1.6);
      const lean = calm ? 0 : chip.pull;
      rect(rects[i * 2], x + (w - fw) / 2 + Math.min(0, lean), y + (h - fh) / 2, fw + Math.abs(lean), fh, radius);
      drawn.push({ x: x + (w - fw) / 2 + Math.min(0, lean), y: y + (h - fh) / 2, w: fw + Math.abs(lean), h: fh, r: Math.min(radius, fh / 2) });
      // The bridge: a neck across the gap that thickens as the two join.
      if (sameRow) {
        const gapW = boxes[i + 1].x - (x + w);
        const bh = h * chip.bridge;
        rect(rects[i * 2 + 1], x + w - h / 2, y + (h - bh) / 2, gapW + h, bh, 0);
        // Slightly shorter than the chips, because joining adds a little thickness where shapes overlap.
        const gh = Math.max(0, bh - 9 * chip.bridge);
        if (gh > 0.5) drawn.push({ x: x + w - h / 2, y: y + (h - gh) / 2, w: gapW + h, h: gh, r: 0 });
      } else rect(rects[i * 2 + 1], 0, 0, 0, 0, 0);
    });
    surface?.draw(drawn, { outline: outlined(), blend: 4, gloss: calm ? 0 : gloss, light: pointer });
    if (moving) run();
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  const onInput = () => { run(); onChange?.(chips.filter((chip) => chip.input.checked).map((chip) => chip.input.value)); };
  function onNear(event) {
    if (event.pointerType !== "mouse") return;
    if (surface) {
      const box = root.getBoundingClientRect();
      const pic = picture.getBoundingClientRect();
      const x = event.clientX - pic.left - 8, y = event.clientY - pic.top - 8;
      const close = x > -60 && y > -60 && x < box.width + 60 && y < box.height + 60;
      if (close || pointer) { pointer = close ? [x, y] : null; run(); }
    }
    if (still() || !attract) return;
    for (const chip of chips) {
      const box = chip.el.getBoundingClientRect();
      if (!box.width) continue;
      const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
      const inside = Math.abs(dy) < box.height;
      const next = inside && Math.abs(dx) < box.width / 2 + 40 && Math.abs(dx) > box.width / 2 ? Math.sign(dx) * attract * (1 - (Math.abs(dx) - box.width / 2) / 40) : 0;
      if (next !== chip.pullTo) { chip.pullTo = next; run(); }
    }
  }

  root.addEventListener("change", onInput);
  window.addEventListener("pointermove", onNear, { passive: true });
  const resize = new ResizeObserver(run);
  resize.observe(root);
  const watch = new MutationObserver(run);
  watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
  // Start in place, with no animation.
  chips.forEach((chip, i) => { chip.on = chip.input.checked ? 1 : 0; chip.bridge = join && chip.on && chips[i + 1]?.input.checked ? 1 : 0; });
  run();

  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    watch.disconnect();
    root.removeEventListener("change", onInput);
    window.removeEventListener("pointermove", onNear);
    svg.remove();
    surface?.remove();
    root.removeAttribute("data-live");
  };
}
