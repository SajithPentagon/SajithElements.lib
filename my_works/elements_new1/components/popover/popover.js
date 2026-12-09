/**
 * Popover: a small panel attached to a button, for a few extra choices or details.
 *
 * Built on the browser's own popover, so it sits above everything, closes with Esc or a click
 * outside, and the button reports whether it is open. This script adds the placement and motion:
 *   - The panel is pulled out of its button like a drop of liquid: it stretches away on a
 *     liquid neck, the neck thins and pinches off, and what is left settles into a small
 *     pointer that wobbles once.
 *   - It opens below the button, or above when there is no room, and slides along to stay on screen.
 *   - The words inside rise in just after the panel.
 *   - Closing is a quick shrink back towards the button.
 * People who ask for reduced motion get a plain fade.
 *
 * Every open and close says why: onOpenChange(open, { reason, event, cancel })
 *   reason is "trigger", "api", "outside" or "escape". cancel() can stop it opening.
 *
 * @param {HTMLElement} popover  The <div class="ui-popover" popover> element.
 * @param {{
 *   trigger?: HTMLElement, side?: "bottom" | "top", align?: "center" | "start" | "end",
 *   offset?: number, neck?: number,
 *   onOpenChange?: (open: boolean, details: { reason: string, event?: Event, cancel: () => void }) => void,
 * }} [options]
 *   trigger  The button. Default: the element with popovertarget pointing at this popover.
 *   side     "bottom" (default) or "top". It flips when there is not enough room.
 *   align    Line the panel up with the button's "center" (default), "start" or "end".
 *   offset   Gap between button and panel, in pixels. Default 12.
 *   neck     How liquid the opening is, 0 (no neck) to 1.5. Default 1.
 * @returns {{ open: () => void, close: () => void, destroy: () => void }}
 */
export function createPopover(popover, options = {}) {
  const { side = "bottom", align = "center", offset = 12, neck = 1, onOpenChange } = options;
  const trigger = options.trigger || document.querySelector(`[popovertarget="${popover.id}"]`);
  if (!popover.hasAttribute("popover")) popover.setAttribute("popover", "auto");
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ui-popover__neck");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<path class="ui-popover__neck-fill"/><path class="ui-popover__neck-line"/>';
  popover.prepend(svg);
  popover.setAttribute("data-live", "");
  const [fillPath, linePath] = svg.querySelectorAll("path");
  // The browser links the button and the panel itself (popovertarget), including aria-expanded.

  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!popover.closest('[data-motion="reduce"]') || !!trigger?.closest('[data-motion="reduce"]');
  const n = Math.max(0, Math.min(1.5, neck));
  const S = {
    sx: spring(420, 30), sy: spring(300, 15),      // the panel: width settles quickly, height overshoots a little
    d: spring(260, 22),                            // gap between button and panel
    waist: spring(170, 24),                        // the neck's narrowest point
    nub: spring(520, 12),                          // the pointer left behind, which wobbles
  };
  let frame = 0, last = 0, placed = null, pinched = false, items = [], reason = "trigger", why = null, keyboard = false;

  // ---------- placement ----------
  function place() {
    const t = trigger.getBoundingClientRect();
    popover.style.left = "0px"; popover.style.top = "0px";
    const w = popover.offsetWidth, h = popover.offsetHeight, vw = innerWidth, vh = innerHeight, m = 8;
    const below = vh - t.bottom - offset - m, above = t.top - offset - m;
    const s = side === "top" ? (above >= h || above >= below ? "top" : "bottom") : (below >= h || below >= above ? "bottom" : "top");
    let x = align === "start" ? t.left : align === "end" ? t.right - w : t.left + t.width / 2 - w / 2;
    x = Math.max(m, Math.min(vw - w - m, x));
    const y = s === "bottom" ? t.bottom + offset : t.top - offset - h;
    popover.style.left = x + "px"; popover.style.top = y + "px";
    popover.dataset.side = s;
    // Where the neck joins: under the middle of the button, kept clear of the panel's corners.
    const r = parseFloat(getComputedStyle(popover).borderTopLeftRadius) || 0;
    const base = Math.min(30, t.width * 0.6, w - 2 * r);
    const c = Math.max(r + base / 2, Math.min(w - r - base / 2, t.left + t.width / 2 - x));
    placed = { side: s, w, h, c, base, tip: Math.min(t.width * 0.5, base * 0.8) };
    popover.style.transformOrigin = `${c}px ${s === "bottom" ? 0 : h}px`;
  }

  // ---------- drawing ----------
  function draw() {
    const p = placed, dir = p.side === "bottom" ? -1 : 1;   // which way the button is from the panel
    const sx = S.sx.value, sy = S.sy.value, d = Math.max(0, S.d.value);
    // The panel travels from the button's edge to its resting place.
    popover.style.transform = `translateY(${(-dir * (d - offset)).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    // The neck is drawn in the panel's own space, so it scales back against the panel's scale.
    const edge = p.side === "bottom" ? 0 : p.h;
    const c = p.c, B = p.base, T = p.tip;
    let path = "", line = "";
    if (!pinched) {
      const W = Math.max(0, S.waist.value);
      const len = d / Math.max(0.05, sy) + 1;
      const y0 = edge - dir * 1, y1 = edge + dir * len, ym = (y0 + y1) / 2;
      const bx = B / 2 / sx, tx = T / 2 / sx, wx = W / 2 / sx;
      path = `M${c - bx},${y0} C${c - bx},${lerp(y0, ym, 0.6)} ${c - wx},${lerp(y0, ym, 0.6)} ${c - wx},${ym} C${c - wx},${lerp(ym, y1, 0.4)} ${c - tx},${lerp(ym, y1, 0.4)} ${c - tx},${y1} L${c + tx},${y1} C${c + tx},${lerp(ym, y1, 0.4)} ${c + wx},${lerp(ym, y1, 0.4)} ${c + wx},${ym} C${c + wx},${lerp(y0, ym, 0.6)} ${c + bx},${lerp(y0, ym, 0.6)} ${c + bx},${y0} Z`;
      // The outline runs down each side of the neck, not across its ends.
      line = `M${c - bx},${y0} C${c - bx},${lerp(y0, ym, 0.6)} ${c - wx},${lerp(y0, ym, 0.6)} ${c - wx},${ym} C${c - wx},${lerp(ym, y1, 0.4)} ${c - tx},${lerp(ym, y1, 0.4)} ${c - tx},${y1} M${c + tx},${y1} C${c + tx},${lerp(ym, y1, 0.4)} ${c + wx},${lerp(ym, y1, 0.4)} ${c + wx},${ym} C${c + wx},${lerp(y0, ym, 0.6)} ${c + bx},${lerp(y0, ym, 0.6)} ${c + bx},${y0}`;
    } else {
      // What is left: a soft pointer on the panel, aimed at the button.
      const nh = Math.max(0, S.nub.value) / Math.max(0.05, sy), bw = Math.min(B, 22) / 2 / sx;
      const y0 = edge - dir * 1, y1 = edge + dir * nh;
      line = nh < 0.3 ? "" : `M${c - bw},${y0} C${c - bw * 0.45},${y0} ${c - bw * 0.35},${y1} ${c},${y1} C${c + bw * 0.35},${y1} ${c + bw * 0.45},${y0} ${c + bw},${y0}`;
      path = line && line + " Z";
    }
    fillPath.setAttribute("d", path);
    linePath.setAttribute("d", line);
    const q = clamp((Math.min(sx, sy) - 0.55) / 0.45);
    items.forEach((el, i) => {
      const k = smooth(clamp((q - i * 0.08) / 0.8));
      el.style.opacity = k.toFixed(3);
      el.style.translate = `0 ${(-dir * (1 - k) * 6).toFixed(2)}px`;
    });
  }
  function tick(now) {
    frame = 0;
    let dt = (now - last) / 1000;
    if (!(dt > 0)) dt = 1 / 120;
    dt = Math.min(0.05, dt);
    last = now;
    let done = true;
    while (dt > 1e-6) {
      const h = Math.min(dt, 1 / 240);
      for (const s of Object.values(S)) done = s.step(h) && done;
      dt -= h;
    }
    // The neck pinches off once the panel is most of the way out.
    if (!pinched && S.d.value > offset * 0.55) S.waist.set(0);
    if (!pinched && S.waist.value < 0.6 && S.waist.target === 0) {
      pinched = true;
      S.nub.jump(Math.max(2, S.d.value * 0.6)); S.nub.set(n > 0 ? 6 : 0);
      done = false;
    }
    draw();
    if (!done || !pinched) frame = requestAnimationFrame(tick);
    else settle();
  }
  function settle() {
    popover.style.transform = "";
    items.forEach((el) => { el.style.opacity = ""; el.style.translate = ""; });
    popover.dataset.state = "open";
  }

  // ---------- open and close ----------
  function opening() {
    place();
    popover.setAttribute("data-placed", "");
    items = [...popover.children].filter((el) => el !== svg);
    cancelAnimationFrame(frame); frame = 0;
    popover.dataset.state = "opening";
    if (still()) { pinched = true; S.sx.jump(1); S.sy.jump(1); S.d.jump(offset); S.nub.jump(n > 0 ? 6 : 0); draw(); settle(); return; }
    pinched = n === 0;
    const p = placed;
    S.sx.jump(Math.min(1, (p.base + 8) / p.w)); S.sy.jump(0.12); S.d.jump(0); S.waist.jump(p.base * (0.55 + 0.25 * n)); S.nub.jump(n > 0 ? 6 : 0);
    S.sx.set(1); S.sy.set(1); S.d.set(offset); S.waist.set(p.base * 0.5);
    draw();
    last = performance.now(); frame = requestAnimationFrame(tick);
    // A keyboard user goes straight into the panel.
    if (keyboard) requestAnimationFrame(() => popover.querySelector("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")?.focus({ preventScroll: true }));
  }

  const onBefore = (e) => {
    const open = e.newState === "open";
    const r = open ? reason : why?.reason || "api";
    let stopped = false;
    onOpenChange?.(open, { reason: r, event: why?.event, cancel: () => { stopped = true; } });
    if (stopped && open && e.cancelable) e.preventDefault();
    if (!open) { cancelAnimationFrame(frame); frame = 0; popover.style.transform = ""; popover.dataset.state = "closing"; }
    why = null; reason = "api";
  };
  const onToggle = (e) => {
    if (e.newState === "open") opening();
    else { popover.removeAttribute("data-placed"); popover.dataset.state = "closed"; }
  };
  // Work out why it is closing, from what happened just before.
  const onDocDown = (e) => {
    if (!popover.matches(":popover-open")) return;
    if (!popover.contains(e.target) && !trigger?.contains(e.target)) why = { reason: "outside", event: e };
  };
  const onKey = (e) => { if (e.key === "Escape" && popover.matches(":popover-open")) why = { reason: "escape", event: e }; };
  const onTriggerDown = (e) => { keyboard = false; reason = "trigger"; if (popover.matches(":popover-open")) why = { reason: "trigger", event: e }; };
  const onTriggerKey = (e) => { if (e.key === "Enter" || e.key === " ") { keyboard = true; reason = "trigger"; if (popover.matches(":popover-open")) why = { reason: "trigger", event: e }; } };
  const onScroll = () => { if (popover.matches(":popover-open") && placed) { const t = popover.style.transform; place(); popover.style.transform = t; } };

  popover.addEventListener("beforetoggle", onBefore);
  popover.addEventListener("toggle", onToggle);
  document.addEventListener("pointerdown", onDocDown, true);
  document.addEventListener("keydown", onKey, true);
  trigger?.addEventListener("pointerdown", onTriggerDown);
  trigger?.addEventListener("keydown", onTriggerKey);
  addEventListener("resize", onScroll);
  addEventListener("scroll", onScroll, true);

  return {
    open() { reason = "api"; if (!popover.matches(":popover-open")) popover.showPopover({ source: trigger }); },
    close() { why = { reason: "api" }; if (popover.matches(":popover-open")) popover.hidePopover(); },
    destroy() {
      cancelAnimationFrame(frame);
      popover.removeEventListener("beforetoggle", onBefore);
      popover.removeEventListener("toggle", onToggle);
      document.removeEventListener("pointerdown", onDocDown, true);
      document.removeEventListener("keydown", onKey, true);
      trigger?.removeEventListener("pointerdown", onTriggerDown);
      trigger?.removeEventListener("keydown", onTriggerKey);
      removeEventListener("resize", onScroll);
      removeEventListener("scroll", onScroll, true);
      svg.remove();
      popover.removeAttribute("data-live");
    },
  };
}

function spring(stiffness, damping) {
  let x = 0, target = 0;
  const s = {
    v: 0,
    get value() { return x; },
    get target() { return target; },
    set(t) { target = t; },
    jump(t) { x = target = t; s.v = 0; },
    step(dt) {
      s.v += (-stiffness * (x - target) - damping * s.v) * dt;
      x += s.v * dt;
      const size = Math.max(1, Math.abs(target));
      if (Math.abs(s.v) < 0.003 * size && Math.abs(x - target) < 0.0008 * size) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
