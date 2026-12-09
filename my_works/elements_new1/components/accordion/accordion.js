import { asciiSurface } from "../ascii-surface.js";

/**
 * Accordion.
 *
 * Every item is a <details> element, so it already opens and closes without this
 * script. This adds:
 *   - Answers that open and close smoothly, and can be interrupted part-way.
 *   - One open at a time, if you want that (the default).
 *   - Up, Down, Home and End move between the questions.
 *   - One liquid highlight that flows from the item that was open to the one that
 *     is now, stretching on the way. With a mouse, each plus leans towards the cursor.
 * People who ask for reduced motion get answers that open at once.
 *
 * @param {HTMLElement} root  The .ui-acc element.
 * @param {{ single?: boolean, speed?: number, stretch?: number, attract?: number, ascii?: boolean | object, onToggle?: (index: number, open: boolean) => void }} [options]
 *   single    Opening one item closes the others. Default true.
 *   speed     How quickly answers open. Higher is faster. Default 14.
 *   stretch   How far the highlight stretches as it flows, from 0 to 1. Default 0.6.
 *   attract   How far each plus leans towards the cursor, in pixels. 0 turns it off. Default 3.
 *   ascii     Build the highlight from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   onToggle  Called with the item's position and whether it is now open.
 * @returns {{ open: (index: number) => void, close: (index: number) => void, destroy: () => void }}
 */
export function accordion(root, options = {}) {
  const { single = true, speed = 14, stretch = 0.6, attract = 3, ascii = false, onToggle } = options;
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');

  const items = [...root.querySelectorAll(":scope > .ui-acc__item")].map((el) => ({
    el,
    q: el.querySelector(".ui-acc__q"),
    panel: el.querySelector(".ui-acc__panel"),
    icon: el.querySelector(".ui-acc__icon"),
    want: el.open,          // where it is heading
    h: null,                // the panel's height while it moves; null when resting
  }));

  const flow = document.createElement("span");
  flow.className = "ui-acc__flow";
  flow.setAttribute("aria-hidden", "true");
  root.prepend(flow);
  root.setAttribute("data-live", "");

  // With `ascii`, the highlight is characters instead: a crisp outline with a faint field inside,
  // kept calm so the words on top read cleanly. Opening an item sends a ripple across it.
  const rings = [];
  let cursor = null;
  const chars = ascii ? asciiSurface(flow, () => {
    const calm = still(), w = flow.offsetWidth, h = flow.offsetHeight, now = performance.now();
    while (rings.length && now - rings[0] > 900) rings.shift();
    let light = null;
    if (cursor && !calm) {
      const box = flow.getBoundingClientRect();
      const x = cursor[0] - box.left, y = cursor[1] - box.top;
      if (x > -30 && y > -30 && x < box.width + 30 && y < box.height + 30) light = [x, y];
    }
    return { filled: root.dataset.variant !== "bordered", quiet: { x: -w * 0.45, y: -h * 0.45, w: w * 1.9, h: h * 1.9 },
      light, ripples: calm ? [] : rings.map((t) => ({ x: w - 34, y: Math.min(h / 2, 34), age: (now - t) / 900 })), reach: Math.max(160, w), still: calm };
  }, ascii === true ? {} : ascii) : null;
  if (chars) root.setAttribute("data-ascii", "");

  // The highlight's top and bottom edge, and how visible it is.
  let top = 0, bottom = 0, on = 0, placed = false, frame = 0, last = 0;

  const full = (item) => item.panel.scrollHeight;

  function set(item, open) {
    if (item.want === open) return;
    item.want = open;
    if (open) {
      item.el.open = true;
      item.el.removeAttribute("data-closing");
      if (item.h === null) { item.h = 0; item.panel.style.height = "0px"; }
    } else {
      if (item.h === null) item.h = full(item);
      item.el.setAttribute("data-closing", "");
    }
    onToggle?.(items.indexOf(item), open);
    if (open && chars) rings.push(performance.now());
    if (open && single) items.forEach((other) => other !== item && set(other, false));
    run();
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const calm = still();
    let moving = false;

    for (const item of items) {
      if (item.h === null) continue;
      const goal = item.want ? full(item) : 0;
      item.h = calm ? goal : item.h + (goal - item.h) * Math.min(1, dt * speed);
      if (Math.abs(goal - item.h) < 0.5) {
        // Arrived. An open panel goes back to its natural height so its content can reflow.
        item.h = null;
        item.panel.style.height = "";
        if (!item.want) { item.el.open = false; item.el.removeAttribute("data-closing"); }
      } else {
        item.panel.style.height = item.h.toFixed(1) + "px";
        moving = true;
      }
    }

    // The highlight follows the open item (the last one, if several are open).
    const target = items.filter((item) => item.want).pop();
    if (target) {
      const t = target.el.offsetTop, b = t + target.el.offsetHeight;
      if (!placed || calm) { top = t; bottom = b; placed = true; }
      else {
        // The edge facing the move leads; the other follows, so the shape stretches and then gathers.
        const fast = Math.min(1, dt * speed * 1.25), slow = Math.min(1, dt * speed * 1.25 / (1 + stretch * 1));
        const down = t > top + 0.5;
        const up = t < top - 0.5;
        top += (t - top) * (down ? slow : fast);
        bottom += (b - bottom) * (up ? slow : fast);
      }
      on = calm ? 1 : on + (1 - on) * Math.min(1, dt * speed);
      if (Math.abs(t - top) > 0.3 || Math.abs(b - bottom) > 0.3 || on < 0.99) moving = true;
    } else {
      on = calm ? 0 : on + (0 - on) * Math.min(1, dt * speed);
      if (on > 0.01) moving = true; else { on = 0; placed = false; }
    }
    flow.style.setProperty("--ui-acc-y", top.toFixed(1) + "px");
    flow.style.setProperty("--ui-acc-h", Math.max(0, bottom - top).toFixed(1) + "px");
    flow.style.setProperty("--ui-acc-on", on.toFixed(3));
    if (chars) calm ? chars.redraw() : chars.start();

    if (moving) run();
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  function onClick(event) {
    const q = event.target.closest(".ui-acc__q");
    const item = q && items.find((entry) => entry.q === q);
    if (!item) return;
    event.preventDefault();     // we open it ourselves, so it can be animated
    set(item, !item.want);
  }
  function onKey(event) {
    const at = items.findIndex((item) => item.q === document.activeElement);
    if (at < 0) return;
    const next = { ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    items[next].q.focus();
  }
  // "Find in page" and links can open an item without a click.
  function onNative(event) {
    const item = items.find((entry) => entry.el === event.target);
    if (!item || item.el.open === item.want || item.h !== null) return;
    item.want = item.el.open;
    if (item.want && single) items.forEach((other) => other !== item && set(other, false));
    run();
  }
  function onNear(event) {
    if (chars && event.pointerType === "mouse") cursor = [event.clientX, event.clientY];
    if (event.pointerType !== "mouse" || still() || !attract) return;
    for (const { icon } of items) {
      const box = icon.getBoundingClientRect();
      if (!box.width) continue;
      const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy);
      const pull = Math.max(0, 1 - distance / 80) * attract * Math.min(1, distance / 16);
      icon.style.setProperty("--ui-acc-pull-x", (distance ? (dx / distance) * pull : 0).toFixed(2) + "px");
      icon.style.setProperty("--ui-acc-pull-y", (distance ? (dy / distance) * pull : 0).toFixed(2) + "px");
    }
  }

  root.addEventListener("click", onClick);
  root.addEventListener("keydown", onKey);
  root.addEventListener("toggle", onNative, true);
  window.addEventListener("pointermove", onNear, { passive: true });
  const resize = new ResizeObserver(run);
  resize.observe(root);
  run();

  return {
    open: (index) => items[index] && set(items[index], true),
    close: (index) => items[index] && set(items[index], false),
    destroy() {
      cancelAnimationFrame(frame);
      resize.disconnect();
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKey);
      root.removeEventListener("toggle", onNative, true);
      window.removeEventListener("pointermove", onNear);
      items.forEach((item) => {
        item.panel.style.height = "";
        item.el.removeAttribute("data-closing");
        item.el.open = item.want;
        item.icon.style.removeProperty("--ui-acc-pull-x");
        item.icon.style.removeProperty("--ui-acc-pull-y");
      });
      chars?.remove();
      flow.remove();
      root.removeAttribute("data-ascii");
      root.removeAttribute("data-live");
    },
  };
}
