import { liquidSurface } from "../liquid.js";
import { asciiSurface } from "../ascii-surface.js";

/**
 * Liquid marker for the segmented control. The control works without this file;
 * with it, the marker flows like a drop of thick liquid:
 *   - the front glides to the new pick and the rest pours after it, with a full
 *     rounded head and a thinner tail, then eases to rest with no bounce
 *   - the letters change colour exactly where the marker's edge crosses them
 *   - it is drawn to the cursor: as the pointer comes near, the marker reaches out
 *     towards it, sideways and a little up or down, and lets go as the pointer leaves
 *   - it sinks slightly when pressed
 *   - it can be dragged, flowing behind the finger and landing on the nearest option
 * People who ask their device for reduced motion get a marker that simply jumps.
 *
 * @param {HTMLElement} control  The .ui-seg element.
 * @param {{ lead?: number, follow?: number, stretch?: number, attract?: number, gpu?: boolean, gloss?: number, bud?: boolean }} [options]
 *   lead    How quickly the front glides to its target. Default 230.
 *   follow  How quickly the back edge follows. Lower leaves a longer trail. Default 150.
 *   stretch The most the marker may lengthen while it travels, as a share of one option, 0 to 0.6. Default 0.28.
 *           Its height and corners never change.
 *   attract How far the marker reaches towards the cursor, in options. 0 turns it off. Default 0.25.
 *   ascii   Build the control from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   gpu     Draw the marker on the graphics chip. Default true; falls back by itself if it cannot.
 *   gloss   Strength of the light on the marker that follows the cursor, 0 to 1. Default 0.35.
 *   bud     A small drop appears under the option you point at, and the marker absorbs it when it arrives. Default true.
 * @returns {() => void} Call it to remove the behaviour.
 */
export function fluidSegmented(control, options = {}) {
  const { lead = 230, follow = 150, stretch = 0.28, attract = 0.25, gpu = true, gloss = 0.35, bud = true, ascii = false } = options;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  const path = document.createElementNS(NS, "path");
  svg.setAttribute("class", "ui-seg__liquid");
  svg.setAttribute("aria-hidden", "true");
  svg.append(path);
  // A second copy of the labels in the "picked" colour, shown only inside the marker's
  // shape. As the marker flows across a word, the letters change colour exactly at its edge.
  const ink = document.createElement("div");
  ink.className = "ui-seg__ink";
  ink.setAttribute("aria-hidden", "true");
  control.querySelectorAll("label").forEach((label) => {
    const copy = document.createElement("span");
    copy.textContent = label.textContent;
    if (label.querySelector("input:disabled")) copy.setAttribute("data-off", "");
    ink.append(copy);
  });
  control.append(svg, ink);
  control.setAttribute("data-liquid", "");
  // The marker is drawn on the graphics chip when it can be. The SVG path is still worked out,
  // because the letters' colour change is cut to its shape.
  // With `ascii`, the track and marker are characters instead: a quiet track with the marker raised on it.
  const scene = { block: null, quiet: null };
  let pointer = null;
  const chars = gpu && ascii ? asciiSurface(control, () => {
    const calm = still();
    return { filled: control.dataset.variant !== "bordered", flat: true, block: scene.block, quiet: scene.quiet,
      light: calm ? null : pointer, ripples: [], still: calm };
  }, ascii === true ? {} : ascii) : null;
  if (chars) control.setAttribute("data-ascii", "");
  const surface = gpu && !chars ? liquidSurface(control, { pad: 12, onLook: () => draw() }) : null;
  if (surface || chars) control.setAttribute("data-gpu", "");
  const drop = { x: 0, to: 0, at: 0 };   // the bud: how grown it is, and which option it sits under

  const radios = () => [...control.querySelectorAll('input[type="radio"]')];
  const labels = () => [...control.querySelectorAll("label")];
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!control.closest('[data-motion="reduce"]');

  // The marker's left and right edges each glide to their target with no bounce. The front
  // one is quick, the back one slow, and a little surface tension keeps them together.
  // A third value is how tall the marker is when pressed.
  let picked = Math.max(0, radios().findIndex((r) => r.checked));
  const left = { x: picked, v: 0, to: picked };
  const right = { x: picked + 1, v: 0, to: picked + 1 };
  const tall = { x: 1, v: 0, to: 1 };
  const bob = { x: 0, v: 0, to: 0 };    // pixels the marker drifts up or down towards the cursor
  let frame = 0;
  let last = 0;
  let heading = 0;     // which way the marker is flowing: -1, 0 or 1
  let lean = 0;        // the same, smoothed, so the head and tail swap over gradually
  let start = null;
  let dragging = false;

  function step(dt) {
    const aim = (left.to + right.to) / 2 - (left.x + right.x) / 2;
    if (Math.abs(aim) > 0.03) heading = Math.sign(aim);
    lean += (heading - lean) * Math.min(1, dt * 14);
    const length = right.x - left.x;
    const pull = 10 * (length - 1) + 4 * (right.v - left.v);   // surface tension and thickness

    // Damping is set close to the point where a spring stops bouncing, so everything eases in.
    const force = (edge, isFront, inward) => {
      const k = heading === 0 ? 160 : isFront ? lead : follow;
      return k * (edge.to - edge.x) - 1.85 * Math.sqrt(k) * edge.v + inward;
    };
    const fl = force(left, heading < 0, pull);
    const fr = force(right, heading > 0, -pull);
    left.v += fl * dt;
    right.v += fr * dt;
    left.x += left.v * dt;
    right.x += right.v * dt;
    tall.v += (-260 * (tall.x - tall.to) - 30 * tall.v) * dt;
    tall.x += tall.v * dt;
    bob.v += (-140 * (bob.x - bob.to) - 22 * bob.v) * dt;
    bob.x += bob.v * dt;
    drop.x += (drop.to - drop.x) * Math.min(1, dt * 16);
  }

  function draw() {
    const box = control.getBoundingClientRect();
    if (!box.width) return;   // hidden, nothing to draw yet
    const pad = parseFloat(getComputedStyle(control).paddingLeft) || 0;
    const count = radios().length || 1;
    const w = (box.width - 2 * pad) / count;
    const fullH = box.height - 2 * pad;
    const radius = Math.min(Number.isFinite(parseFloat(getComputedStyle(labels()[0] || control).borderTopLeftRadius)) ? parseFloat(getComputedStyle(labels()[0] || control).borderTopLeftRadius) : 8, fullH / 2);

    // The track's walls stop the marker; being pressed against one makes it bulge.
    let x0 = pad + Math.max(0, left.x) * w + 0.5;
    let x1 = pad + Math.min(count, right.x) * w - 0.5;
    if (x1 - x0 < 2 * radius) { const mid = (x0 + x1) / 2; x0 = mid - radius; x1 = mid + radius; }
    // One solid capsule from start to finish. The front edge leads and the back edge follows
    // a moment later, so the marker gets a little longer while it travels. Its height and
    // corners never change, and the extra length has a soft ceiling, so it cannot smear,
    // pinch in the middle or lose its shape.
    if (still()) { /* drawn exactly on the option */ }
    else {
      const most = Math.max(0, stretch) * w;
      const extra = Math.max(0, x1 - x0 - w);
      const cut = most > 0 ? extra - most * Math.tanh(extra / most) : extra;
      const tail = (1 + lean) / 2;          // 1 when the back edge is the left one
      x0 += cut * tail;
      x1 -= cut * (1 - tail);
    }
    const half = (fullH * tall.x - 1) / 2;
    const cy = pad + fullH / 2;
    const r = Math.min(radius, half);

    const f = (n) => n.toFixed(2);
    const d =
      `M${f(x0 + r)} ${f(cy - half)}H${f(x1 - r)}` +
      `A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(cy - half + r)}V${f(cy + half - r)}` +
      `A${f(r)} ${f(r)} 0 0 1 ${f(x1 - r)} ${f(cy + half)}H${f(x0 + r)}` +
      `A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(cy + half - r)}V${f(cy - half + r)}` +
      `A${f(r)} ${f(r)} 0 0 1 ${f(x0 + r)} ${f(cy - half)}Z`;
    path.setAttribute("d", d);
    ink.style.clipPath = `path("${d}")`;
    if (chars) {
      scene.block = { x: x0, y: cy - half, w: x1 - x0, h: half * 2, r };
      // The chosen word sits in a calm patch of the marker, so it always reads.
      const at = Math.max(0, radios().findIndex((radio) => radio.checked)), word = labels()[at]?.querySelector("span");
      const tw = word ? Math.min(w - 8, word.scrollWidth) : w * 0.5;
      scene.quiet = { x: (x0 + x1) / 2 - tw / 2 + 6, y: cy - 7, w: Math.max(4, tw - 12), h: 14 };
      still() ? chars.redraw() : chars.start();
      return;
    }
    if (!surface) return;

    const shapes = [{ x: x0, y: cy - half, w: x1 - x0, h: half * 2, r }];
    // The bud: a small drop under the option being pointed at.
    if (drop.x > 0.02) {
      const dr = 3 * drop.x;
      const bx = pad + (drop.at + 0.5) * w, by = pad + fullH - 6;
      // Drawn only while the marker is clear of it, so the two never merge into a lump.
      if (bx + dr + 10 < x0 || bx - dr - 10 > x1) shapes.push({ x: bx - dr, y: by - dr, w: dr * 2, h: dr * 2, r: dr });
    }
    surface.draw(shapes, { outline: control.dataset.variant === "bordered", blend: 0.01, gloss: still() ? 0 : gloss, light: pointer });
  }

  function tick(now) {
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    for (let i = 0; i < 4; i++) step(dt / 4);
    draw();
    const moving = [left, right, tall, bob].some((s) => Math.abs(s.x - s.to) > 0.002 || Math.abs(s.v) > 0.02) || Math.abs(drop.to - drop.x) > 0.02;
    frame = moving ? requestAnimationFrame(tick) : 0;
    if (!moving) { [left, right, tall, bob].forEach((s) => { s.x = s.to; s.v = 0; }); heading = 0; lean = 0; draw(); }
  }

  function go() {
    if (still()) {
      [left, right, tall, bob].forEach((s) => { s.x = s.to; s.v = 0; });
      draw();
      return;
    }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  function settle(index) {
    left.to = index;
    right.to = index + 1;
    tall.to = 1;
    bob.to = 0;
    go();
  }

  function onChange() {
    picked = Math.max(0, radios().findIndex((r) => r.checked));
    drop.to = 0;
    settle(picked);
  }

  // Where the pointer is, counted in options: 1.5 is the middle of the second one.
  function place(event) {
    const box = control.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(control).paddingLeft) || 0;
    const count = radios().length;
    const at = (event.clientX - box.left - pad) / ((box.width - 2 * pad) / count);
    return { count, at, index: Math.min(count - 1, Math.max(0, Math.floor(at))) };
  }

  function onDown(event) {
    if (event.button) return;
    near = false;
    start = { x: event.clientX, id: event.pointerId };
    tall.to = 0.94;   // sink a little
    go();
  }

  function onMove(event) {
    if (!start) return;
    const { count, at } = place(event);
    if (event.pointerId !== start.id) return;
    // After a small movement it becomes a drag, so a plain tap is never mistaken for one.
    if (!dragging) {
      if (Math.abs(event.clientX - start.x) < 6) return;
      dragging = true;
      control.setPointerCapture(start.id);
      control.setAttribute("data-drag", "");
    }
    const edge = Math.min(count - 1, Math.max(0, at - 0.5));
    left.to = edge;
    right.to = edge + 1;
    go();
  }

  function onUp(event) {
    if (!start || event.pointerId !== start.id) return;
    const wasDragging = dragging;
    start = null;
    dragging = false;
    control.removeAttribute("data-drag");
    if (!wasDragging) return settle(picked);

    // Letting go over an option that can't be picked returns the marker to where it was.
    const { index } = place(event);
    const target = radios()[index];
    if (event.type === "pointerup" && target && !target.disabled && index !== picked) {
      target.checked = true;
      target.dispatchEvent(new Event("change", { bubbles: true }));
      target.focus({ preventScroll: true });
    } else {
      settle(picked);
    }
  }

  // The cursor attracts the marker. The pull is strongest over the control and fades
  // to nothing about two control-heights away. Mouse only; touch has no hover.
  let near = false;
  function onNear(event) {
    if (start || !attract || event.pointerType !== "mouse" || still()) return;
    const box = control.getBoundingClientRect();
    if (!box.width) return;
    const { count, at } = place(event);
    const dy = event.clientY - (box.top + box.height / 2);
    const above = Math.max(0, Math.abs(dy) / box.height - 0.5);           // 0 while over the control
    const beside = Math.max(0, -at, at - count);                          // 0 while between its ends
    const strength = Math.max(0, 1 - above / 1.5) * Math.max(0, 1 - beside / 1.5);
    if (!strength) {
      if (near) { near = false; settle(picked); }
      return;
    }
    near = true;
    const away = at - (picked + 0.5);                                     // cursor relative to the marker's middle
    const reach = Math.sign(away) * Math.min(attract, Math.max(0, Math.abs(away) - 0.5) * 0.6) * strength;
    const drift = Math.max(-0.5, Math.min(0.5, away)) * 0.1 * strength;   // a small shift while inside it
    left.to = picked + drift + (reach < 0 ? reach : reach * 0.12);
    right.to = picked + 1 + drift + (reach > 0 ? reach : reach * 0.12);
    bob.to = 0;
    go();
  }

  const events = [
    ["change", onChange], ["pointerdown", onDown], ["pointermove", onMove],
    ["pointerup", onUp], ["pointercancel", onUp],
  ];
  events.forEach(([name, fn]) => control.addEventListener(name, fn));
  window.addEventListener("pointermove", onNear, { passive: true });
  // For the graphics-chip marker: where the cursor is (for the light), and which option it is over (for the bud).
  function onPoint(event) {
    if (event.pointerType !== "mouse") return;
    const box = control.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    const close = x > -50 && y > -50 && x < box.width + 50 && y < box.height + 50;
    const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
    const over = inside ? place(event).index : -1;
    const wants = bud && !still() && !dragging && over >= 0 && over !== picked && !radios()[over]?.disabled ? 1 : 0;
    if (wants) drop.at = over;
    if (close || pointer || wants !== drop.to) { pointer = close ? [x, y] : null; drop.to = wants; if (!frame) { if (still()) draw(); else go(); } }
  }
  if (surface || chars) window.addEventListener("pointermove", onPoint, { passive: true });
  const resize = new ResizeObserver(draw);
  resize.observe(control);
  // Redraw when the shape, size or look is switched on the control itself.
  const watch = new MutationObserver(draw);
  watch.observe(control, { attributes: true, attributeFilter: ["data-shape", "data-size", "data-variant"] });
  draw();

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onNear);
    window.removeEventListener("pointermove", onPoint);
    surface?.remove();
    chars?.remove();
    control.removeAttribute("data-gpu");
    control.removeAttribute("data-ascii");
    resize.disconnect();
    watch.disconnect();
    events.forEach(([name, fn]) => control.removeEventListener(name, fn));
    control.removeAttribute("data-liquid");
    svg.remove();
    ink.remove();
  };
}
