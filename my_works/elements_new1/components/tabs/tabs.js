import { cursorLight } from "../liquid.js";
import { asciiSurface } from "../ascii-surface.js";

/**
 * Tabs.
 *
 *   - Click or tap a tab, or use the keyboard: Left and Right move between tabs,
 *     Home and End jump to the first and last. Tab moves on into the panel.
 *   - Screen readers hear "tab, 2 of 4, selected" and which panel it controls.
 *   - The marker flows to the new tab like liquid: its front edge leads and the
 *     rest pours after it. Near the cursor, it leans towards the tab being pointed at.
 *   - Panels slide in from the side you are moving towards.
 *   - If the tabs do not fit, the row scrolls, fades at the edges, and keeps the
 *     current tab in view.
 * People who ask their device for reduced motion get a marker that jumps.
 *
 * @param {HTMLElement} root  The .ui-tabs element.
 * @param {{ onChange?: (index: number, tab: HTMLElement) => void, lean?: number, gloss?: number, ascii?: boolean | object }} [options]
 *   onChange  Called when the current tab changes.
 *   lean      How far the marker leans towards a tab under the cursor, in pixels. 0 turns it off. Default 10.
 *   ascii     Build the row and its marker from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 * @returns {{ select: (index: number) => void, destroy: () => void }}
 */
let tabsCount = 0;
export function tabs(root, options = {}) {
  const { onChange, lean = 10, gloss = 0.35, ascii = false } = options;
  const list = root.querySelector('[role="tablist"]');
  const items = [...list.querySelectorAll('[role="tab"]')];
  const panels = [...root.querySelectorAll('[role="tabpanel"]')];
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');

  // Link each tab to its panel, for screen readers.
  const uid = "ui-tabs-" + ++tabsCount;
  items.forEach((tab, i) => {
    tab.id ||= `${uid}-tab-${i}`;
    if (panels[i]) {
      panels[i].id ||= `${uid}-panel-${i}`;
      tab.setAttribute("aria-controls", panels[i].id);
      panels[i].setAttribute("aria-labelledby", tab.id);
      panels[i].tabIndex = 0;
    }
  });

  const ink = document.createElement("span");
  ink.className = "ui-tabs__ink";
  ink.setAttribute("aria-hidden", "true");
  list.append(ink);
  root.setAttribute("data-live", "");
  // With `ascii`, the row is characters instead: a quiet track with the marker raised on it.
  // It sits behind the row, not inside it, so the row can still scroll sideways.
  const scene = { block: null, quiet: null };
  let pointer = null, bed = null;
  if (ascii) {
    bed = document.createElement("span");
    bed.className = "ui-tabs__chars";
    bed.setAttribute("aria-hidden", "true");
    root.prepend(bed);
  }
  const chars = bed ? asciiSurface(bed, () => {
    const calm = still();
    return { filled: root.dataset.variant !== "bordered", flat: true, block: scene.block, quiet: scene.quiet,
      light: calm ? null : pointer, ripples: [], still: calm };
  }, ascii === true ? {} : ascii) : null;
  if (chars) root.setAttribute("data-ascii", ""); else bed?.remove();
  const unlight = chars ? () => {} : cursorLight(ink, { gloss, size: 70, reach: 30 });

  let current = Math.max(0, items.findIndex((t) => t.getAttribute("aria-selected") === "true"));
  // The marker's two edges, in pixels from the left of the row. Each glides to its target.
  const left = { x: 0, v: 0, to: 0 };
  const right = { x: 0, v: 0, to: 0 };
  let frame = 0, last = 0, hovered = -1;

  // Bordered runs a bar under the label, a little narrower than the tab.
  const inset = () => (!chars && root.dataset.variant === "bordered" ? 12 : 0);
  function aim() {
    const tab = items[current];
    let a = tab.offsetLeft + inset(), b = tab.offsetLeft + tab.offsetWidth - inset();
    if (hovered >= 0 && hovered !== current && lean && !still()) {
      if (hovered > current) b += lean; else a -= lean;   // lean towards the tab under the cursor
    }
    left.to = a;
    right.to = b;
  }
  function paint() {
    const natural = Math.max(1, items[current].offsetWidth - 2 * inset());
    const stretch = Math.max(0, (right.x - left.x) / natural - 1);
    ink.style.setProperty("--ui-tabs-l", left.x.toFixed(2) + "px");
    ink.style.setProperty("--ui-tabs-w", Math.max(4, right.x - left.x).toFixed(2) + "px");
    ink.style.setProperty("--ui-tabs-thin", (1 - Math.min(0.06, stretch * 0.08)).toFixed(3));
    if (!chars) return;
    const h = list.offsetHeight, s = list.scrollLeft, tab = items[current];
    bed.style.height = h + "px";
    const r = Math.min(parseFloat(getComputedStyle(bed).borderTopLeftRadius) || 0, h / 2);
    const side = parseFloat(getComputedStyle(tab).paddingLeft) || 16;
    scene.block = { x: left.x - s, y: 0, w: Math.max(2 * r, right.x - left.x), h, r };
    // The current tab's name sits in a calm patch of the marker, so it always reads.
    scene.quiet = { x: tab.offsetLeft - s + side + 6, y: h / 2 - 7, w: Math.max(4, tab.offsetWidth - 2 * side - 12), h: 14 };
    still() ? chars.redraw() : chars.start();
  }
  function tick(now) {
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    for (let n = 0; n < 3; n++) {
      // The edge in front moves quickly; the one behind pours after it. No bounce.
      for (const [edge, leads] of [[left, left.to < left.x], [right, right.to > right.x]]) {
        const k = leads ? 240 : 150;
        edge.v += (k * (edge.to - edge.x) - 1.9 * Math.sqrt(k) * edge.v) * (dt / 3);
        edge.x += edge.v * (dt / 3);
      }
    }
    paint();
    const moving = [left, right].some((e) => Math.abs(e.to - e.x) > 0.15 || Math.abs(e.v) > 2);
    frame = moving ? requestAnimationFrame(tick) : 0;
    if (!moving) { left.x = left.to; right.x = right.to; left.v = right.v = 0; paint(); }
  }
  function flow(jump) {
    aim();
    if (jump || still()) { left.x = left.to; right.x = right.to; left.v = right.v = 0; return paint(); }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  function fades() {
    const more = [];
    if (list.scrollLeft > 2) more.push("start");
    if (list.scrollLeft < list.scrollWidth - list.clientWidth - 2) more.push("end");
    list.setAttribute("data-more", more.join(" "));
    if (chars) paint();
  }

  function select(index, { focus = false, quiet = false } = {}) {
    index = Math.max(0, Math.min(items.length - 1, index));
    const from = current;
    current = index;
    items.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    panels.forEach((panel, i) => {
      // Panels to the right wait on the right; panels to the left wait on the left.
      panel.style.setProperty("--ui-tabs-from", i < index ? -1 : 1);
      panel.toggleAttribute("data-active", i === index);
      panel.toggleAttribute("inert", i !== index);
    });
    if (focus) items[index].focus({ preventScroll: true });
    // Keep the current tab in view when the row scrolls.
    const tab = items[index];
    const start = tab.offsetLeft - 24, end = tab.offsetLeft + tab.offsetWidth + 24;
    if (start < list.scrollLeft) list.scrollLeft = start;
    else if (end > list.scrollLeft + list.clientWidth) list.scrollLeft = end - list.clientWidth;
    flow(quiet);
    if (!quiet && index !== from) onChange?.(index, tab);
  }

  const onClick = (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) select(items.indexOf(tab));
  };
  const onKey = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    let next = null;
    if (step) next = (current + step + items.length) % items.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = items.length - 1;
    if (next === null) return;
    event.preventDefault();
    select(next, { focus: true });
  };
  const onOver = (event) => {
    if (event.pointerType !== "mouse") return;
    const tab = event.target.closest('[role="tab"]');
    hovered = tab ? items.indexOf(tab) : -1;
    flow();
  };
  const onLeave = () => { hovered = -1; pointer = null; flow(); };
  const onPoint = (event) => {
    if (!chars || event.pointerType !== "mouse") return;
    const box = list.getBoundingClientRect();
    pointer = [event.clientX - box.left, event.clientY - box.top];
  };

  list.addEventListener("click", onClick);
  list.addEventListener("keydown", onKey);
  list.addEventListener("pointerover", onOver);
  list.addEventListener("pointerleave", onLeave);
  list.addEventListener("pointermove", onPoint, { passive: true });
  list.addEventListener("scroll", fades, { passive: true });
  const resize = new ResizeObserver(() => { fades(); flow(true); });
  resize.observe(list);
  const looks = new MutationObserver(() => flow(true));
  looks.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape", "data-block"] });
  select(current, { quiet: true });
  fades();

  return {
    select: (index) => select(index),
    destroy() {
      unlight();
      cancelAnimationFrame(frame);
      resize.disconnect();
      looks.disconnect();
      list.removeEventListener("click", onClick);
      list.removeEventListener("keydown", onKey);
      list.removeEventListener("pointerover", onOver);
      list.removeEventListener("pointerleave", onLeave);
      list.removeEventListener("pointermove", onPoint);
      list.removeEventListener("scroll", fades);
      chars?.remove();
      bed?.remove();
      root.removeAttribute("data-ascii");
      ink.remove();
      root.removeAttribute("data-live");
    },
  };
}
