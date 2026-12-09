/**
 * Search Command Menu: one search box to find a page or run an action, opened with ⌘K or Ctrl K.
 *
 * It is a real <dialog> full of normal links and buttons, so without any script it still opens from
 * its button (in browsers that support commandfor) and every item still works.
 * The script adds:
 *   - Typing filters the list as you go and marks the words that matched. Groups with nothing left
 *     disappear, and the panel grows and shrinks smoothly with the results.
 *   - A liquid marker follows the arrow keys or the pointer. Its leading edge moves first and the
 *     trailing edge catches up.
 *   - The panel rises in from the page and sinks back when it closes.
 * Keyboard: ⌘K or Ctrl K opens it; arrows, Home and End move; Enter picks; Esc clears the search,
 * then closes. People who ask for reduced motion get a plain fade and a marker that jumps.
 *
 * @param {HTMLElement} el  The <dialog class="ui-cmd">, or a <div class="ui-cmd"> to show it in place.
 * @param {{
 *   shortcut?: string | false, maxHeight?: number, attract?: number,
 *   onSelect?: (item: HTMLElement, value: string) => void | false,
 * }} [options]
 *   shortcut   The letter that opens it with ⌘ or Ctrl. Default "k". false for none.
 *   maxHeight  Tallest the list gets before it scrolls, in pixels. Default 360.
 *   attract    How far the marker reaches towards the pointer, 0 to 1. Default 0.2.
 *   onSelect   Called when an item is picked. Return false to keep the menu open.
 * @returns {{ open: () => void, close: () => void, search: (text: string) => void, refresh: () => void, destroy: () => void }}
 */
export function commandMenu(el, options = {}) {
  const { shortcut = "k", maxHeight = 360, attract = 0.2, onSelect } = options;
  const modal = el.tagName === "DIALOG";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const uid = "ui-cmd-" + Math.random().toString(36).slice(2, 8);
  const input = el.querySelector(".ui-cmd__input");
  const list = el.querySelector(".ui-cmd__list");
  const empty = el.querySelector(".ui-cmd__empty");

  // ---------- build ----------
  const rows = document.createElement("div");
  rows.className = "ui-cmd__rows";
  rows.append(...list.childNodes);
  const marker = document.createElement("span");
  marker.className = "ui-cmd__marker";
  marker.setAttribute("aria-hidden", "true");
  rows.prepend(marker);
  list.append(rows);
  list.id = list.id || uid + "-list";
  list.setAttribute("role", "listbox");
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-autocomplete", "list");
  input.autocomplete = "off";
  input.spellcheck = false;
  el.setAttribute("data-live", "");

  let items = [];
  function refresh() {
    items = [...rows.querySelectorAll(".ui-cmd__item")];
    items.forEach((item, i) => {
      item.id = item.id || `${uid}-${i}`;
      item.setAttribute("role", "option");
      item.tabIndex = -1;
      const label = item.querySelector(".ui-cmd__label") || item;
      if (!item.dataset.text) item.dataset.text = label.textContent.trim();
    });
    rows.querySelectorAll(".ui-cmd__group").forEach((g, i) => {
      g.setAttribute("role", "group");
      const h = g.querySelector(".ui-cmd__heading");
      if (h) { h.id = h.id || `${uid}-g${i}`; g.setAttribute("aria-labelledby", h.id); }
    });
    filter(input.value, true);
  }

  // ---------- springs: the list height and the marker's edges ----------
  const H = spring(380, 0.92), MT = spring(560, 0.9), MB = spring(560, 0.9), MO = spring(500, 1);
  let frame = 0, last = 0;
  function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const still = [H, MT, MB, MO].map((s) => s.step(dt)).every(Boolean);
    draw();
    frame = still ? 0 : requestAnimationFrame(tick);
  }
  const run = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function draw() {
    list.style.height = Math.max(0, H.value) + "px";
    const t = Math.min(MT.value, MB.value), b = Math.max(MT.value, MB.value);
    marker.style.transform = `translateY(${t}px)`;
    marker.style.height = Math.max(0, b - t) + "px";
    marker.style.opacity = Math.max(0, Math.min(1, MO.value));
  }
  const jump = (s, v) => s.jump(v);
  function fit(instant) {
    const h = shown().length ? Math.min(rows.scrollHeight, maxHeight) : 0;
    if (instant || calm.matches) { jump(H, h); draw(); } else { H.set(h); run(); }
  }

  // ---------- filtering ----------
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const shown = () => items.filter((i) => !i.hidden);
  function mark(item, words) {
    const label = item.querySelector(".ui-cmd__label");
    if (!label) return;
    const text = item.dataset.text;
    if (!words.length) { if (label.querySelector("mark")) label.textContent = text; return; }
    const lower = text.toLowerCase(), spans = [];
    words.forEach((w) => { const at = lower.indexOf(w); if (at >= 0) spans.push([at, at + w.length]); });
    spans.sort((a, b) => a[0] - b[0]);
    let html = "", from = 0;
    for (const [a, b] of spans) { if (a < from) continue; html += esc(text.slice(from, a)) + "<mark>" + esc(text.slice(a, b)) + "</mark>"; from = b; }
    label.innerHTML = html + esc(text.slice(from));
  }
  function filter(text, instant) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    items.forEach((item) => {
      const hay = (item.dataset.text + " " + (item.dataset.words || "")).toLowerCase();
      item.hidden = !words.every((w) => hay.includes(w));
      mark(item, item.hidden ? [] : words);
    });
    rows.querySelectorAll(".ui-cmd__group").forEach((g) => { g.hidden = !g.querySelector(".ui-cmd__item:not([hidden])"); });
    const none = !shown().length;
    if (empty) {
      empty.hidden = !none;
      const q = empty.querySelector(".ui-cmd__query");
      if (q) q.textContent = text.trim();
    }
    el.toggleAttribute("data-empty", none);
    list.scrollTop = 0;
    fit(instant);
    activate(shown()[0] || null, instant || !words.length);
  }

  // ---------- the active item and the marker ----------
  let active = null;
  function activate(item, instant, reach = 0) {
    if (active && active !== item) active.removeAttribute("aria-selected");
    active = item;
    if (!item) { input.removeAttribute("aria-activedescendant"); MO.set(0); run(); return; }
    item.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", item.id);
    const top = item.offsetTop, bottom = top + item.offsetHeight;
    // Keep it in view inside the list.
    if (top < list.scrollTop) list.scrollTop = top - 4;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 4;
    const fresh = MO.value < 0.05;
    if (instant || fresh || calm.matches) { jump(MT, top); jump(MB, bottom); jump(MO, 1); draw(); return; }
    // The edge in front moves first.
    const down = top > MT.value;
    MT.k = down ? 260 : 620; MB.k = down ? 620 : 260;
    MT.set(top - (reach < 0 ? -reach : 0)); MB.set(bottom + (reach > 0 ? reach : 0)); MO.set(1);
    run();
  }
  function move(by) {
    const list2 = shown();
    if (!list2.length) return;
    const i = list2.indexOf(active);
    activate(list2[(i + by + list2.length) % list2.length]);
  }

  // ---------- picking ----------
  function pick(item) {
    if (!item) return;
    item.click();
  }
  const onItemClick = (e) => {
    const item = e.target.closest(".ui-cmd__item");
    if (!item || !rows.contains(item)) return;
    const keep = onSelect?.(item, item.dataset.value || item.dataset.text) === false;
    if (!keep && modal) close();
  };

  // ---------- open and close ----------
  let closing = 0;
  function open() {
    if (!modal || el.open) return input.focus();
    clearTimeout(closing);
    el.removeAttribute("data-closing");
    input.value = "";
    filter("", true);
    el.showModal();
    input.focus();
  }
  function close() {
    if (!modal || !el.open || el.hasAttribute("data-closing")) return;
    if (calm.matches) return el.close();
    el.setAttribute("data-closing", "");
    closing = setTimeout(() => { el.removeAttribute("data-closing"); el.close(); }, 170);
  }

  // ---------- events ----------
  const onInput = () => filter(input.value);
  const onKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Home" && e.ctrlKey) { e.preventDefault(); activate(shown()[0]); }
    else if (e.key === "End" && e.ctrlKey) { e.preventDefault(); activate(shown().at(-1)); }
    else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); pick(active); }
    else if (e.key === "Escape" && input.value) { e.preventDefault(); e.stopPropagation(); input.value = ""; filter(""); }
  };
  let lastPoint = null;
  const onPointer = (e) => {
    // Only a real pointer movement moves the marker, not the list scrolling under a still pointer.
    if (lastPoint && lastPoint[0] === e.clientX && lastPoint[1] === e.clientY) return;
    lastPoint = [e.clientX, e.clientY];
    const item = e.target.closest(".ui-cmd__item");
    if (!item || item.hidden) return;
    if (item !== active) activate(item);
    else if (attract && !calm.matches) {
      // A little reach towards the pointer, above or below the item.
      const r = item.getBoundingClientRect(), off = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const reach = off * attract * 6;
      MT.set(item.offsetTop + Math.min(0, reach)); MB.set(item.offsetTop + item.offsetHeight + Math.max(0, reach)); run();
    }
  };
  const onLeave = () => { if (active) activate(active); };
  const onCancel = (e) => { e.preventDefault(); close(); };
  const onBackdrop = (e) => { if (e.target === el) close(); };
  const onShortcut = (e) => {
    if (!modal || !shortcut || e.key.toLowerCase() !== shortcut || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    e.preventDefault();
    el.open ? close() : open();
  };
  // Buttons that open it: data-cmd-open="id", or commandfor="id" (which also works without the script).
  const onTrigger = (e) => {
    const t = e.target.closest?.(`[data-cmd-open="${el.id}"], [commandfor="${el.id}"]`);
    if (!t || !el.id) return;
    e.preventDefault();
    open();
  };
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKey);
  rows.addEventListener("pointermove", onPointer);
  rows.addEventListener("pointerleave", onLeave);
  rows.addEventListener("click", onItemClick);
  if (modal) {
    el.addEventListener("cancel", onCancel);
    el.addEventListener("click", onBackdrop);
    addEventListener("keydown", onShortcut);
    document.addEventListener("click", onTrigger, true);
  }
  const ro = new ResizeObserver(() => { fit(true); if (active) activate(active, true); });
  ro.observe(rows);
  refresh();

  return {
    open, close, refresh,
    search(text) { input.value = text; filter(text); },
    destroy() {
      cancelAnimationFrame(frame); clearTimeout(closing); ro.disconnect();
      input.removeEventListener("input", onInput);
      input.removeEventListener("keydown", onKey);
      rows.removeEventListener("pointermove", onPointer);
      rows.removeEventListener("pointerleave", onLeave);
      rows.removeEventListener("click", onItemClick);
      el.removeEventListener("cancel", onCancel);
      el.removeEventListener("click", onBackdrop);
      removeEventListener("keydown", onShortcut);
      document.removeEventListener("click", onTrigger, true);
      items.forEach((i) => { i.hidden = false; mark(i, []); i.removeAttribute("aria-selected"); });
      rows.querySelectorAll(".ui-cmd__group").forEach((g) => { g.hidden = false; });
      if (empty) empty.hidden = true;
      marker.remove();
      list.append(...rows.childNodes); rows.remove();
      list.style.height = "";
      el.removeAttribute("data-live"); el.removeAttribute("data-empty");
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
      if (Math.abs(s.v) < 0.5 && Math.abs(x - target) < 0.05) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
