import { cursorLight } from "../liquid.js";
import { asciiSurface } from "../ascii-surface.js";

/**
 * Switch, with a liquid thumb.
 *
 * The switch already works with the CSS alone. This adds the motion and dragging:
 *   - When it flips, the thumb's front edge sets off first and the back edge pours
 *     after it, so the thumb stretches across and then gathers. No bounce.
 *   - Drag the thumb across with a mouse or a finger, or just click.
 *   - With a mouse, the thumb leans a little towards the cursor when it is close.
 * People who ask for reduced motion get a thumb that simply changes side.
 *
 * @param {HTMLElement} root  The .ui-switch element.
 * @param {{ stretch?: number, attract?: number, gloss?: number, onChange?: (on: boolean) => void, ascii?: boolean | object }} [options]
 *   stretch   How far the thumb stretches as it crosses, from 0 (not at all) to 1.5. Default 1.
 *   attract   How far the thumb leans towards the cursor, in pixels. 0 turns it off. Default 3.
 *   onChange  Called with true or false when the person flips it.
 *   ascii     Build the track and thumb from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 * @returns {() => void} Call it to remove the behaviour.
 */
export function liquidSwitch(root, options = {}) {
  const { stretch = 1, attract = 3, gloss = 0.35, onChange, ascii = false } = options;
  const input = root.querySelector(".ui-switch__input");
  const track = root.querySelector(".ui-switch__track");
  const thumb = root.querySelector(".ui-switch__thumb");
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
  const travel = () => track.offsetWidth - 6 - (track.offsetHeight - 6);

  root.setAttribute("data-live", "");
  let a = input.checked ? travel() : 0, b = a;      // back and front edge, in pixels
  let lean = 0, leanTo = 0, drag = null, frame = 0, last = 0, pointer = null;
  // With `ascii`, the switch is characters instead. Off is a small raised dot at the start of a quiet
  // track. On, the dot has poured across into a solid bar, with a calm disc at its end for the thumb.
  const chars = ascii ? asciiSurface(track, () => {
    const calm = still(), pad = 3, t = track.offsetHeight - 6;
    const front = Math.max(0, Math.max(a, b) + lean), on = Math.min(1, Math.max(0, (a + b) / 2 / Math.max(1, travel())));
    const r = Math.min(parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || t / 2, t / 2), d = Math.max(0.01, (t - 16) * on);
    return { filled: root.dataset.variant !== "bordered", flat: true,
      block: { x: pad, y: pad, w: t + front, h: t, r },
      quiet: on > 0.05 ? { x: pad + front + t / 2 - d / 2, y: pad + t / 2 - d / 2, w: d, h: d } : null,
      light: calm ? null : pointer, ripples: [], still: calm };
  }, ascii === true ? {} : ascii) : null;
  if (chars) root.setAttribute("data-ascii", "");
  const unlight = chars ? () => {} : cursorLight(track, { gloss, size: 46, reach: 24 });

  function draw() {
    thumb.style.setProperty("--ui-sw-a", Math.min(a, b).toFixed(2) + "px");
    thumb.style.setProperty("--ui-sw-b", Math.max(a, b).toFixed(2) + "px");
    thumb.style.setProperty("--ui-sw-lean", lean.toFixed(2) + "px");
    if (chars) still() ? chars.redraw() : chars.start();
  }
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const max = travel();
    const goal = drag ? drag.at : input.checked ? max : 0;
    if (still() || drag) { a = b = goal; lean = 0; }
    else {
      // Whichever edge faces the goal leads. The other pours after it.
      const fast = Math.min(1, dt * 20), slow = Math.min(1, dt * (20 / (1 + stretch * 0.7)));
      const right = goal > (a + b) / 2;
      b += (goal - b) * (right ? fast : slow);
      a += (goal - a) * (right ? slow : fast);
      lean += (leanTo - lean) * Math.min(1, dt * 12);
    }
    draw();
    if (Math.abs(goal - a) > 0.05 || Math.abs(goal - b) > 0.05 || Math.abs(leanTo - lean) > 0.05) run();
    else { a = b = goal; draw(); }
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  const onInput = () => { run(); onChange?.(input.checked); };

  // Dragging the thumb across.
  function onDown(event) {
    if (event.button || input.disabled) return;
    drag = { x: event.clientX, from: input.checked ? travel() : 0, at: input.checked ? travel() : 0, moved: false, id: event.pointerId };
  }
  function onMove(event) {
    if (drag) {
      const dx = event.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 4) return;
      if (!drag.moved) { drag.moved = true; root.setAttribute("data-dragging", ""); root.setPointerCapture(drag.id); }
      drag.at = Math.max(0, Math.min(travel(), drag.from + dx));
      return run();
    }
    if (event.pointerType !== "mouse" || still() || input.disabled) return;
    const box = track.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
    const near = Math.max(0, 1 - Math.hypot(dx, dy) / 70);
    if (chars) pointer = near > 0 ? [event.clientX - box.left, event.clientY - box.top] : null;
    // It can only lean into the empty side of the track.
    const side = input.checked ? Math.min(0, Math.sign(dx)) : Math.max(0, Math.sign(dx));
    leanTo = side * near * attract;
    run();
  }
  function onUp() {
    if (!drag) return;
    const { moved, at } = drag;
    drag = null;
    root.removeAttribute("data-dragging");
    if (!moved) return;
    const on = at > travel() / 2;
    // The drag decides the state, so the click that follows must not flip it again.
    const swallow = (e) => e.preventDefault();
    root.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => root.removeEventListener("click", swallow, { capture: true }), 0);
    if (on !== input.checked) { input.checked = on; input.dispatchEvent(new Event("change", { bubbles: true })); }
    run();
  }

  input.addEventListener("change", onInput);
  input.addEventListener("ui-sync", run);          // the value was changed from code, not by the person
  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onUp);
  window.addEventListener("pointermove", onMove, { passive: true });
  const resize = new ResizeObserver(() => { if (!drag) { a = b = input.checked ? travel() : 0; draw(); } });
  resize.observe(track);
  draw();

  return () => {
    unlight();
    chars?.remove();
    root.removeAttribute("data-ascii");
    cancelAnimationFrame(frame);
    resize.disconnect();
    input.removeEventListener("change", onInput);
    input.removeEventListener("ui-sync", run);
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onUp);
    window.removeEventListener("pointermove", onMove);
    root.removeAttribute("data-live");
    ["--ui-sw-a", "--ui-sw-b", "--ui-sw-lean"].forEach((name) => thumb.style.removeProperty(name));
  };
}
