/**
 * Dropdown Select: pick one option from a list.
 *
 * It starts from a real <select>, so it works and submits with a form before any script runs.
 * The script turns it into a list that unfolds out of the field itself:
 *   - The list opens around your current choice, which stays exactly where it was, and the rest of
 *     the list pours out above and below it.
 *   - A liquid marker follows the pointer or the arrow keys. Its leading edge moves first and the
 *     trailing edge catches up, and the words change colour exactly where the marker crosses them.
 *   - Picking folds the list back into your choice, which slides into the field.
 *   - Press on the field, drag to an option and let go to pick in one movement.
 * Keyboard: Enter, Space or the arrow keys open it; arrows, Home, End and typing a letter move;
 * Enter or Space picks; Esc closes without changing anything; Tab closes and moves on.
 * People who ask for reduced motion get a plain fade.
 *
 * @param {HTMLSelectElement} select  The <select> inside a <div class="ui-select">.
 * @param {{
 *   unfold?: number, attract?: number, maxHeight?: number, inline?: boolean,
 *   onChange?: (value: string, details: { option: HTMLOptionElement, event?: Event }) => void,
 * }} [options]
 *   unfold     How liquid the opening and closing are, 0 (a plain fade) to 1.5. Default 1.
 *   attract    How far the marker reaches towards the pointer, 0 to 1. Default 0.25.
 *   maxHeight  Tallest the list gets before it scrolls, in pixels. Default 320.
 *   inline     Draw the list inside the component instead of above the page. Default false.
 *   onChange   Called after a new option is picked. A normal "change" event fires on the <select> too.
 * @returns {{ open: (o?: { focus?: boolean }) => void, close: () => void, set: (value: string) => void,
 *   highlight: (index: number) => void, pick: (index: number) => void, refresh: () => void, destroy: () => void }}
 */
export function createSelect(select, options = {}) {
  const { unfold = 1, attract = 0.25, maxHeight = 320, inline = false, onChange } = options;
  const root = select.closest(".ui-select") || select.parentElement;
  const uid = "ui-sel-" + Math.random().toString(36).slice(2, 8);
  const label = root.querySelector(".ui-select__label");
  if (label && !label.id) label.id = uid + "-label";
  const NS = "http://www.w3.org/2000/svg";
  const CHEVRON = '<svg class="ui-select__chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg>';
  const CHECK = '<svg class="ui-select__check" viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>';

  // ---------- build ----------
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "ui-select__trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", uid + "-list");
  trigger.innerHTML = `<span class="ui-select__value" id="${uid}-value"></span>${CHEVRON}`;
  trigger.setAttribute("aria-labelledby", (label ? label.id + " " : "") + uid + "-value");
  if (select.disabled) trigger.disabled = true;
  const panel = document.createElement("div");
  panel.className = "ui-select__panel";
  const pop = !inline && typeof panel.showPopover === "function";
  if (pop) panel.setAttribute("popover", "manual");
  panel.innerHTML = `<div class="ui-select__skin"></div><div class="ui-select__scroll"><div class="ui-select__list" role="listbox" id="${uid}-list" tabindex="-1"${label ? ` aria-labelledby="${label.id}"` : ""}><span class="ui-select__marker" aria-hidden="true"></span><div class="ui-select__rows"></div><div class="ui-select__ink" aria-hidden="true"></div></div></div>`;
  const skin = panel.querySelector(".ui-select__skin"), scroll = panel.querySelector(".ui-select__scroll");
  const list = panel.querySelector(".ui-select__list"), rowsEl = panel.querySelector(".ui-select__rows");
  const marker = panel.querySelector(".ui-select__marker"), ink = panel.querySelector(".ui-select__ink");
  const valueEl = trigger.querySelector(".ui-select__value");
  select.after(trigger, panel);
  select.tabIndex = -1;
  select.setAttribute("aria-hidden", "true");
  root.setAttribute("data-live", "");
  if (inline) root.setAttribute("data-inline", "");

  let rows = [];   // { el, opt, top, h }
  function refresh() {
    rows = [];
    const html = [], inkHtml = [];
    let n = 0;
    for (const node of select.children) {
      const group = node.tagName === "OPTGROUP" ? node : null;
      if (group) { html.push(`<div class="ui-select__group" role="presentation">${esc(group.label)}</div>`); inkHtml.push(`<div class="ui-select__group">${esc(group.label)}</div>`); }
      for (const opt of group ? group.children : [node]) {
        if (opt.tagName !== "OPTION" || opt.hidden) continue;
        const hint = opt.dataset.hint ? `<span class="ui-select__hint">${esc(opt.dataset.hint)}</span>` : "";
        const dis = opt.disabled || group?.disabled;
        html.push(`<div class="ui-select__opt" role="option" id="${uid}-o${n}" data-i="${n}"${dis ? ' aria-disabled="true"' : ""}><span class="ui-select__text">${esc(opt.textContent)}</span>${hint}${CHECK}</div>`);
        inkHtml.push(`<div class="ui-select__opt"><span class="ui-select__text">${esc(opt.textContent)}</span>${hint}${CHECK}</div>`);
        rows.push({ opt, disabled: !!dis });
        n++;
      }
    }
    rowsEl.innerHTML = html.join("");
    ink.innerHTML = inkHtml.join("");
    rowsEl.querySelectorAll('[role="option"]').forEach((el, i) => { rows[i].el = el; });
    ink.querySelectorAll(".ui-select__opt").forEach((el, i) => { rows[i].inkEl = el; });
    mark();
  }
  // Shows the chosen option in the field, and ticks it in the list.
  function mark() {
    const i = picked();
    valueEl.textContent = select.selectedOptions[0]?.textContent || "";
    rows.forEach((r, k) => { r.el.setAttribute("aria-selected", String(k === i)); r.inkEl?.toggleAttribute("data-on", k === i); });
  }
  const picked = () => rows.findIndex((r) => r.opt === select.selectedOptions[0]);
  refresh();

  // ---------- motion ----------
  const still = () => unfold <= 0 || matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
  const S = {
    t: spring(320, 0.82), b: spring(320, 0.82), l: spring(440, 0.9), r: spring(440, 0.9), rad: spring(440, 1),   // the shape, as insets
    y: spring(300, 0.86),                                                                                          // the whole list, when it folds into a choice
    mt: spring(520, 0.9), mb: spring(520, 0.9), mo: spring(400, 1),                                               // the marker's edges, and its opacity
  };
  let state = "closed", frame = 0, last = 0, geo = null, active = -1, pickAt = -1, keyboard = false, speed = 1;
  let press = null, typed = "", typedAt = 0, pointerY = null;

  function readSpeed() {
    const base = parseFloat(getComputedStyle(root).getPropertyValue("--ui-base")) || 220;
    speed = Math.max(0.4, Math.min(2.5, 220 / base));
  }

  // Where everything goes: the list is placed so the current choice sits exactly over the field.
  function place() {
    const T = trigger.getBoundingClientRect();
    panel.style.width = "auto"; panel.style.height = "auto";
    scroll.style.maxHeight = "none";
    const vw = innerWidth, vh = innerHeight, m = 8;
    const content = list.offsetHeight, natural = list.scrollWidth + 2;
    const W = Math.min(vw - 2 * m, Math.max(T.width, natural));
    const H = Math.min(content, maxHeight, vh - 2 * m);
    const i = Math.max(0, picked());
    const row = rows[i]?.el;
    const rowMid = row ? row.offsetTop + row.offsetHeight / 2 : H / 2;
    let top = T.top + T.height / 2 - rowMid, st = 0;
    if (!inline && (top < m || top + H > vh - m)) {
      // Not enough room: keep the list on screen, and scroll it so the choice still sits on the field where it can.
      const t2 = Math.max(m, Math.min(vh - m - H, top));
      st = Math.max(0, Math.min(content - H, rowMid - (T.top + T.height / 2 - t2)));
      top = t2;
    }
    const left = Math.max(m, Math.min(vw - m - W, T.left));
    const R = root.getBoundingClientRect();
    const x = inline ? left - R.left : left, y = inline ? top - R.top : top;
    Object.assign(panel.style, { left: x + "px", top: y + "px", width: W + "px", height: H + "px" });
    scroll.style.maxHeight = H + "px";
    scroll.scrollTop = st;
    onScroll();
    const tr = parseFloat(getComputedStyle(trigger).borderTopLeftRadius) || 0;
    const pr = Math.min(parseFloat(getComputedStyle(skin).getPropertyValue("--ui-sel-r")) || 18, H / 2);
    geo = { W, H, top, left, T, tr: Math.min(tr, T.height / 2), pr, content };
  }

  // The shape that closes over the field: the field's own size and corners, inside the list's space.
  function fieldInsets(rowIndex) {
    const g = geo, T = g.T;
    let rowTop = T.top - g.top, rowH = T.height;
    if (rowIndex >= 0 && rows[rowIndex]) {
      const el = rows[rowIndex].el, mid = el.offsetTop + el.offsetHeight / 2 - scroll.scrollTop;
      rowTop = mid - T.height / 2;
    }
    return { t: rowTop, b: g.H - rowTop - rowH, l: T.left - g.left, r: g.left + g.W - T.right, rad: g.tr };
  }

  function draw() {
    const g = geo;
    const t = Math.max(0, S.t.value), b = Math.max(0, S.b.value), l = Math.max(0, S.l.value), r = Math.max(0, S.r.value);
    const rad = Math.max(0, S.rad.value);
    const h = Math.max(0, g.H - t - b), w = Math.max(0, g.W - l - r);
    Object.assign(skin.style, { top: t + "px", left: l + "px", width: w + "px", height: h + "px", borderRadius: Math.min(rad, h / 2, w / 2) + "px" });
    scroll.style.clipPath = `inset(${t}px ${r}px ${b}px ${l}px round ${Math.min(rad, h / 2, w / 2)}px)`;
    panel.style.translate = `0 ${S.y.value.toFixed(2)}px`;
    // The marker, and the words inside it.
    const mt = S.mt.value, mb = Math.max(mt, S.mb.value), mo = Math.max(0, Math.min(1, S.mo.value));
    Object.assign(marker.style, { top: mt + "px", height: mb - mt + "px", opacity: mo.toFixed(3) });
    ink.style.clipPath = mo < 0.02 ? "inset(100% 0 0 0)" : `inset(${mt}px 4px calc(100% - ${mb}px) 4px round var(--ui-sel-row-r))`;
    ink.style.opacity = mo.toFixed(3);
  }

  function tick(now) {
    frame = 0;
    let dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    let done = true;
    while (dt > 1e-6) {
      const h = Math.min(dt, 1 / 240);
      for (const s of Object.values(S)) done = s.step(h * speed) && done;
      dt -= h;
    }
    draw();
    if (!done) frame = requestAnimationFrame(tick);
    else if (state === "closing") finish();
  }
  const run = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  // ---------- the marker ----------
  function moveMarker(i, { jump = false } = {}) {
    active = i;
    rows.forEach((r, k) => r.el.toggleAttribute("data-active", k === i));
    if (i < 0) { list.removeAttribute("aria-activedescendant"); S.mo.set(0); run(); return; }
    list.setAttribute("aria-activedescendant", rows[i].el.id);
    const el = rows[i].el;
    let top = el.offsetTop, bot = top + el.offsetHeight;
    // The marker leans towards the pointer between rows.
    if (pointerY !== null && attract > 0) {
      const mid = (top + bot) / 2, pull = Math.max(-1, Math.min(1, (pointerY - mid) / el.offsetHeight)) * attract * el.offsetHeight * 0.3;
      top += pull; bot += pull;
    }
    // The leading edge is quicker than the trailing one, so the marker stretches as it travels.
    const down = top > S.mt.target;
    S.mt.k = down ? 300 : 620; S.mb.k = down ? 620 : 300;
    if (jump || still() || S.mo.value < 0.05) { S.mt.jump(top); S.mb.jump(bot); } else { S.mt.set(top); S.mb.set(bot); }
    S.mo.set(1);
    if (still()) S.mo.jump(1);
    // Keep it in view.
    if (el.offsetTop < scroll.scrollTop) scroll.scrollTop = el.offsetTop - 4;
    else if (bot > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = bot - scroll.clientHeight + 4;
    run();
  }
  const enabled = (i) => rows[i] && !rows[i].disabled;
  function step(from, dir) {
    for (let i = from + dir; i >= 0 && i < rows.length; i += dir) if (enabled(i)) return i;
    return from;
  }
  const first = () => step(-1, 1), lastIdx = () => step(rows.length, -1);

  // ---------- open and close ----------
  function open({ viaKeyboard = false, focus = true } = {}) {
    if (state === "open" || state === "opening" || trigger.disabled) return;
    keyboard = viaKeyboard;
    readSpeed();
    cancelAnimationFrame(frame); frame = 0;
    if (pop) panel.showPopover();
    root.setAttribute("data-open", "");
    trigger.setAttribute("aria-expanded", "true");
    place();
    state = "opening";
    pickAt = -1;
    const f = fieldInsets(picked());
    S.y.jump(0);
    if (still()) {
      for (const k of ["t", "b", "l", "r"]) S[k].jump(0);
      S.rad.jump(geo.pr);
      panel.style.opacity = "0"; requestAnimationFrame(() => { panel.style.transition = "opacity var(--ui-fast) linear"; panel.style.opacity = "1"; });
    } else {
      panel.style.transition = ""; panel.style.opacity = "";
      const u = Math.max(0, Math.min(1.5, unfold));
      for (const k of ["t", "b", "l", "r"]) { S[k].jump(f[k]); S[k].set(0); }
      S.rad.jump(f.rad); S.rad.set(geo.pr);
      // A more liquid opening is softer: it pours out more slowly and overshoots a little more.
      S.t.k = S.b.k = 230 / (0.6 + u * 0.4); S.t.z = S.b.z = 0.9 - u * 0.12;
    }
    pointerY = null;
    moveMarker(Math.max(picked(), first()), { jump: true });
    draw();
    run();
    state = "open";
    if (focus) list.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onOutside, true);
    addEventListener("resize", onViewport);
    addEventListener("scroll", onViewport, true);
  }

  function close({ pick = -1, event } = {}) {
    if (state !== "open") return;
    const changed = pick >= 0 && rows[pick].opt !== select.selectedOptions[0];
    if (pick >= 0) { select.selectedIndex = [...select.options].indexOf(rows[pick].opt); mark(); }
    state = "closing";
    pickAt = pick;
    trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", onOutside, true);
    removeEventListener("resize", onViewport);
    removeEventListener("scroll", onViewport, true);
    if (list.contains(document.activeElement) || keyboard) {
      // After a mouse or touch pick, the field gets focus back without a focus ring.
      trigger.toggleAttribute("data-quiet", !keyboard);
      trigger.focus({ preventScroll: true });
    }
    if (changed) {
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
      onChange?.(select.value, { option: rows[pick].opt, event });
    }
    if (still()) { finish(); return; }
    // Fold back into the field: around the new choice, which slides to where the field is.
    const i = pick >= 0 ? pick : picked();
    const f = fieldInsets(i);
    for (const k of ["t", "b", "l", "r"]) S[k].set(f[k]);
    S.rad.set(f.rad);
    S.t.k = S.b.k = 360; S.t.z = S.b.z = 0.92;
    const el = rows[i]?.el;
    if (el) {
      const mid = el.offsetTop + el.offsetHeight / 2 - scroll.scrollTop;
      S.y.set(geo.T.top + geo.T.height / 2 - geo.top - mid);
    }
    if (pick < 0) S.mo.set(0);
    run();
  }

  function finish() {
    cancelAnimationFrame(frame); frame = 0;
    state = "closed";
    root.removeAttribute("data-open");
    if (pop && panel.matches(":popover-open")) panel.hidePopover();
    panel.style.translate = ""; panel.style.transition = ""; panel.style.opacity = "";
    moveMarker(-1);
  }

  // ---------- events ----------
  const rowAt = (e) => { const el = e.target.closest?.(".ui-select__opt[role='option']"); return el && rowsEl.contains(el) ? +el.dataset.i : -1; };
  const onTriggerDown = (e) => {
    if (e.button !== 0 || trigger.disabled) return;
    if (state === "open") { e.preventDefault(); close({ event: e }); return; }
    e.preventDefault();
    press = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
    open();
  };
  const onTriggerKey = (e) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); open({ viaKeyboard: true }); }
  };
  const onListMove = (e) => {
    if (state !== "open") return;
    const r = list.getBoundingClientRect();
    pointerY = e.clientY - r.top;
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press.moved = true;
    const i = rowAt(e);
    if (i >= 0 && enabled(i)) moveMarker(i);
  };
  const onDocMove = (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4) press.moved = true; };
  const onUp = (e) => {
    const p = press; press = null;
    if (state !== "open") return;
    const i = rowAt(e);
    // A press on the field, a drag to an option and a release picks it. A quick click just opens.
    if (p && !p.moved && performance.now() - p.at < 350) return;
    if (i >= 0 && enabled(i)) close({ pick: i, event: e });
  };
  const onListKey = (e) => {
    if (state !== "open") return;
    let i = active;
    switch (e.key) {
      case "ArrowDown": i = active < 0 ? first() : step(active, 1); break;
      case "ArrowUp": i = active < 0 ? lastIdx() : step(active, -1); break;
      case "Home": case "PageUp": i = first(); break;
      case "End": case "PageDown": i = lastIdx(); break;
      case "Enter": case " ": e.preventDefault(); if (enabled(active)) close({ pick: active, event: e }); return;
      case "Escape": e.preventDefault(); keyboard = true; close({ event: e }); return;
      case "Tab": close({ event: e }); return;
      default:
        if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
          // Type a few letters to jump to an option that starts with them.
          const now = performance.now();
          typed = now - typedAt > 600 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
          typedAt = now;
          const n = rows.length, start = typed.length === 1 ? active + 1 : active;
          for (let k = 0; k < n; k++) {
            const j = (start + k + n) % n;
            if (enabled(j) && rows[j].opt.textContent.trim().toLowerCase().startsWith(typed)) { i = j; break; }
          }
        } else return;
    }
    e.preventDefault();
    pointerY = null;
    keyboard = true;
    if (i !== active) moveMarker(i);
  };
  const onOutside = (e) => {
    if (panel.contains(e.target) || trigger.contains(e.target)) return;
    close({ event: e });
  };
  const onViewport = (e) => {
    if (state !== "open" || (e.type === "scroll" && (e.target === scroll || scroll.contains(e.target)))) return;
    close({ event: e });
  };
  const onLabel = (e) => { e.preventDefault(); trigger.focus(); };
  const onLoud = () => trigger.removeAttribute("data-quiet");
  // Soft fades at the top and bottom of a list that scrolls, so a cut-off row reads as "more here".
  const onScroll = () => {
    const more = scroll.scrollHeight - scroll.clientHeight;
    scroll.toggleAttribute("data-up", scroll.scrollTop > 2);
    scroll.toggleAttribute("data-down", scroll.scrollTop < more - 2);
  };
  const onNativeChange = (e) => { if (e.isTrusted) mark(); };

  trigger.addEventListener("pointerdown", onTriggerDown);
  trigger.addEventListener("keydown", onTriggerKey);
  trigger.addEventListener("keydown", onLoud);
  trigger.addEventListener("blur", onLoud);
  scroll.addEventListener("scroll", onScroll, { passive: true });
  trigger.addEventListener("click", (e) => { if (e.detail === 0 && state !== "open") open({ viaKeyboard: true }); });
  list.addEventListener("pointermove", onListMove);
  document.addEventListener("pointermove", onDocMove, { passive: true });
  document.addEventListener("pointerup", onUp, true);
  list.addEventListener("keydown", onListKey);
  label?.addEventListener("click", onLabel);
  select.addEventListener("change", onNativeChange);

  return {
    /** Opens the list. Pass { focus: false } to leave the keyboard focus where it is. */
    open: ({ focus = true } = {}) => open({ focus }),
    close: () => close(),
    /** Moves the marker to an option, by its position in the list. For demos and tests. */
    highlight(index) { if (state === "open" && enabled(index)) { pointerY = null; moveMarker(index); } },
    /** Picks an option by its position in the list, folding the list closed as a click would. */
    pick(index) { if (state === "open" && enabled(index)) close({ pick: index }); },
    /** Picks an option by its value without the list opening. Fires no change event. */
    set(value) { select.value = value; mark(); },
    /** Call after adding, removing or renaming options. */
    refresh,
    destroy() {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("pointermove", onDocMove);
      document.removeEventListener("pointerup", onUp, true);
      removeEventListener("resize", onViewport);
      removeEventListener("scroll", onViewport, true);
      label?.removeEventListener("click", onLabel);
      select.removeEventListener("change", onNativeChange);
      trigger.remove(); panel.remove();
      select.removeAttribute("tabindex"); select.removeAttribute("aria-hidden");
      root.removeAttribute("data-live"); root.removeAttribute("data-open"); root.removeAttribute("data-inline");
    },
  };
}

// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
  let x = 0, target = 0;
  const s = {
    k, z, v: 0,
    get value() { return x; },
    get target() { return target; },
    set(t) { target = t; },
    jump(t) { x = target = t; s.v = 0; },
    step(dt) {
      const c = 2 * s.z * Math.sqrt(s.k);
      s.v += (-s.k * (x - target) - c * s.v) * dt;
      x += s.v * dt;
      const size = Math.max(1, Math.abs(target));
      if (Math.abs(s.v) < 0.01 * size && Math.abs(x - target) < 0.02) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
