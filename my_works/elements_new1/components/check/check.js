/**
 * Checkbox and Radio: tick one or more things, or pick one of a few.
 *
 * Both start from real <input type="checkbox"> and <input type="radio">, so they work, submit with a
 * form and are read out properly before any script runs. With the CSS alone the tick draws itself in.
 * The script adds two things:
 *   - checkboxes(): press on a checkbox and drag across the others to tick (or untick) them all in one
 *     movement, as you would paint them.
 *   - radioGroup(): the dot flows from the old choice to the new one like a drop of liquid. Its front
 *     moves first and the back catches up, so it stretches on the way and settles into the new ring.
 * Keyboard: Space ticks; arrow keys move between radio options, as normal.
 * People who ask for reduced motion get no stretch: the dot simply moves.
 */

/**
 * @param {HTMLElement} container  Holds one or more <label class="ui-check">. Can be a single label.
 * A checkbox with data-all on its label ticks or unticks every other one in the container, and shows
 * a dash when only some of them are ticked.
 * @param {{ paint?: boolean, onChange?: (input: HTMLInputElement, checked: boolean) => void }} [options]
 *   paint     Drag across checkboxes to tick them all. Default true.
 *   onChange  Called for every checkbox that changes, by a click, a drag or the keyboard.
 * @returns {{ destroy: () => void }}
 */
export function checkboxes(container, options = {}) {
  const { paint = true, onChange } = options;
  const all = () => [...(container.matches(".ui-check") ? [container] : container.querySelectorAll(".ui-check"))];
  all().forEach((el) => el.setAttribute("data-live", ""));
  let state = null, touched = new Set(), quietClick = 0;

  const flip = (label, to) => {
    const input = label.querySelector("input");
    if (!input || input.disabled || touched.has(input)) return;
    touched.add(input);
    if (input.checked === to && !input.indeterminate) return;
    input.indeterminate = false;
    input.checked = to;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const onDown = (e) => {
    const label = e.target.closest(".ui-check");
    if (!paint || !label || !container.contains(label) || e.button !== 0 || e.pointerType === "touch") return;
    const input = label.querySelector("input");
    if (!input || input.disabled) return;
    e.preventDefault();   // no text selection while dragging
    input.focus({ preventScroll: true });
    label.setAttribute("data-press", "");
    state = input.indeterminate ? true : !input.checked;
    touched = new Set();
    flip(label, state);
    quietClick = 1;
  };
  const onMove = (e) => {
    if (state === null) return;
    const label = document.elementFromPoint(e.clientX, e.clientY)?.closest(".ui-check");
    if (label && container.contains(label)) flip(label, state);
  };
  const onUp = () => {
    if (state === null) return;
    state = null;
    all().forEach((el) => el.removeAttribute("data-press"));
    // The label's own click comes next; the drag already set the box, so that click is skipped.
    setTimeout(() => { quietClick = 0; }, 0);
  };
  const onClick = (e) => {
    if (quietClick && e.target.closest(".ui-check")) { e.preventDefault(); quietClick = 0; }
  };
  // The "all" checkbox, if there is one, follows the others and leads them.
  const parent = () => all().find((el) => el.hasAttribute("data-all"))?.querySelector("input");
  const kids = () => all().filter((el) => !el.hasAttribute("data-all")).map((el) => el.querySelector("input")).filter((i) => i && !i.disabled);
  function sync() {
    const p = parent();
    if (!p) return;
    const on = kids().filter((i) => i.checked).length;
    p.checked = on > 0 && on === kids().length;
    p.indeterminate = on > 0 && on < kids().length;
  }
  const onChangeEvt = (e) => {
    const input = e.target;
    if (!input.matches?.(".ui-check input")) return;
    if (input === parent()) {
      kids().forEach((k) => { if (k.checked !== input.checked) { k.checked = input.checked; onChange?.(k, k.checked); } });
    }
    sync();
    onChange?.(input, input.checked);
  };
  sync();
  container.addEventListener("pointerdown", onDown);
  addEventListener("pointermove", onMove);
  addEventListener("pointerup", onUp);
  addEventListener("pointercancel", onUp);
  container.addEventListener("click", onClick, true);
  container.addEventListener("change", onChangeEvt);
  return {
    destroy() {
      container.removeEventListener("pointerdown", onDown);
      removeEventListener("pointermove", onMove);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
      container.removeEventListener("click", onClick, true);
      container.removeEventListener("change", onChangeEvt);
      all().forEach((el) => el.removeAttribute("data-live"));
    },
  };
}

/**
 * @param {HTMLElement} group  The element that holds the <label class="ui-radio"> options, usually a
 *   <fieldset class="ui-radio-group">.
 * @param {{ stretch?: number, onChange?: (value: string, input: HTMLInputElement) => void }} [options]
 *   stretch   How far the dot stretches as it flows, from 0 to 1.5. Default 1.
 *   onChange  Called with the new value.
 * @returns {{ set: (value: string) => void, destroy: () => void }}
 */
export function radioGroup(group, options = {}) {
  const { stretch = 1, onChange } = options;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const inputs = () => [...group.querySelectorAll(".ui-radio input[type=radio]")];
  const drop = document.createElement("span");
  drop.className = "ui-radio__drop";
  drop.setAttribute("aria-hidden", "true");
  // A point at the drop's own starting corner, so positions are measured from where it really sits
  // (a fieldset's legend, borders and padding all move it).
  const origin = document.createElement("span");
  origin.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none";
  origin.setAttribute("aria-hidden", "true");
  if (getComputedStyle(group).position === "static") group.style.position = "relative";
  group.append(origin, drop);
  group.setAttribute("data-live", "");

  // The front and back of the drop, each a point that springs towards the chosen ring.
  const front = [spring(700, 0.86), spring(700, 0.86)], back = [spring(300, 0.8), spring(300, 0.8)];
  let frame = 0, last = 0, size = 0, shown = false;
  const centre = (input) => {
    const ring = input.closest(".ui-radio").querySelector(".ui-radio__ring");
    const o = origin.getBoundingClientRect(), r = ring.getBoundingClientRect();
    size = r.width;
    return [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2];
  };
  function draw() {
    const [fx, fy] = [front[0].value, front[1].value], [bx, by] = [back[0].value, back[1].value];
    const dx = fx - bx, dy = fy - by, len = Math.hypot(dx, dy);
    const d = getComputedStyle(group).getPropertyValue("--ui-radio-dot").trim();
    const dot = parseFloat(d) || size * 0.4;
    // A capsule from the back to the front, thinning a little as it stretches.
    const thin = dot / (1 + len / (dot * 6));
    drop.style.width = len + dot + "px";
    drop.style.height = thin + "px";
    drop.style.transform = `translate(${bx}px, ${by}px) rotate(${Math.atan2(dy, dx)}rad) translate(${-dot / 2}px, ${-thin / 2}px)`;
  }
  function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const still = [...front, ...back].map((s) => s.step(dt)).every(Boolean);
    draw();
    frame = still ? 0 : requestAnimationFrame(tick);
  }
  const run = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function go(jump) {
    const on = inputs().find((i) => i.checked);
    if (!on) { drop.removeAttribute("data-on"); shown = false; return; }
    const [x, y] = centre(on);
    const first = !shown;
    shown = true;
    drop.setAttribute("data-on", "");
    if (jump || first || calm.matches || !stretch) {
      [front[0], back[0]].forEach((s) => s.jump(x)); [front[1], back[1]].forEach((s) => s.jump(y));
      draw(); return;
    }
    back.forEach((s) => { s.k = 700 / (1 + 1.6 * stretch); });
    front[0].set(x); front[1].set(y); back[0].set(x); back[1].set(y);
    run();
  }
  const onChangeEvt = (e) => {
    if (!e.target.matches?.(".ui-radio input[type=radio]")) return;
    go();
    onChange?.(e.target.value, e.target);
  };
  group.addEventListener("change", onChangeEvt);
  const ro = new ResizeObserver(() => go(true));
  ro.observe(group);
  go(true);
  return {
    set(value) {
      const input = inputs().find((i) => i.value === value);
      if (input && !input.checked) { input.checked = true; go(); }
    },
    destroy() {
      cancelAnimationFrame(frame); ro.disconnect();
      group.removeEventListener("change", onChangeEvt);
      drop.remove(); origin.remove(); group.removeAttribute("data-live");
    },
  };
}

// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
  let x = 0, target = 0;
  const s = {
    k, z, v: 0,
    get value() { return x; },
    set(t) { target = t; },
    jump(t) { x = target = t; s.v = 0; },
    step(dt) {
      const c = 2 * s.z * Math.sqrt(s.k);
      s.v += (-s.k * (x - target) - c * s.v) * dt;
      x += s.v * dt;
      if (Math.abs(s.v) < 1 && Math.abs(x - target) < 0.05) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
