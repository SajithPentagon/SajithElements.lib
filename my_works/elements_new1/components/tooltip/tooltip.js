/**
 * Tooltip: a short label for a button or icon, shown when you point at it or reach it with the keyboard.
 *
 * Give any element data-tip="Its label" (and data-tip-key="⌘B" for a shortcut), inside a container.
 * With the CSS alone a plain label appears on hover. The script replaces it with one shared tooltip:
 *   - It grows out of the element you point at, from the side nearest to it, and sharpens into focus.
 *   - Move to a neighbour while it is showing and it does not blink: it glides across to the new
 *     element, and its width and words change on the way.
 *   - It stays inside the window, and flips below when there is no room above.
 * Keyboard: it shows straight away on keyboard focus; Esc hides it. On touch screens it stays out of the way.
 * People who ask for reduced motion get a plain fade, and it jumps instead of gliding.
 *
 * @param {HTMLElement} container  Holds the elements with data-tip. Use document.body for the whole page.
 * @param {{ delay?: number, glide?: boolean, place?: "top" | "bottom", gap?: number }} [options]
 *   delay  How long to point before it shows, in milliseconds. Default 450.
 *   glide  Glide between neighbours instead of hiding and showing again. Default true.
 *   place  "top" (default) or "bottom". An element's own data-tip-place wins.
 *   gap    Space between the element and the tooltip, in pixels. Default 8.
 * @returns {{ show: (el: HTMLElement) => void, hide: () => void, refresh: () => void, destroy: () => void }}
 */
export function tooltips(container, options = {}) {
  const { delay = 450, glide = true, place = "top", gap = 8 } = options;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const uid = "ui-tip-" + Math.random().toString(36).slice(2, 8);

  // ---------- the one tooltip ----------
  const tip = document.createElement("div");
  tip.className = "ui-tip";
  tip.id = uid;
  tip.setAttribute("role", "tooltip");
  tip.innerHTML = '<span class="ui-tip__skin"></span><span class="ui-tip__arrow"></span><span class="ui-tip__body"></span>';
  const body = tip.querySelector(".ui-tip__body"), arrow = tip.querySelector(".ui-tip__arrow"), skin = tip.querySelector(".ui-tip__skin");
  const top = typeof tip.showPopover === "function";
  if (top) tip.setAttribute("popover", "manual");
  // The tooltip takes its look (variant, size, theme) from the container.
  for (const a of LOOK) if (container.hasAttribute(a)) tip.setAttribute(a, container.getAttribute(a));
  (top ? document.body : container).append(tip);
  // A copy, out of sight, to measure the size of the next label before it is shown.
  const probe = document.createElement("div");
  probe.className = "ui-tip";
  probe.setAttribute("aria-hidden", "true");
  for (const a of LOOK) if (container.hasAttribute(a)) probe.setAttribute(a, container.getAttribute(a));
  probe.innerHTML = '<span class="ui-tip__body"></span>';
  probe.style.cssText += ";position:fixed;inset:0 auto auto -9999px;visibility:hidden;pointer-events:none;opacity:0";
  container.append(probe);
  container.setAttribute("data-live", "");
  // If the container's look changes later, the tooltip follows.
  const copyLook = () => [tip, probe].forEach((t) => LOOK.slice(0, 4).forEach((a) => (container.hasAttribute(a) ? t.setAttribute(a, container.getAttribute(a)) : t.removeAttribute(a))));
  const mo = new MutationObserver(copyLook);
  mo.observe(container, { attributes: true, attributeFilter: LOOK.slice(0, 4) });

  const content = (el) => {
    const text = el.dataset.tip, key = el.dataset.tipKey;
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    return `<span class="ui-tip__text">${esc(text)}</span>` + (key ? `<kbd class="ui-tip__key">${esc(key)}</kbd>` : "");
  };
  function refresh() {
    container.querySelectorAll("[data-tip]").forEach((el) => {
      // An icon button with no words of its own takes the tooltip as its name.
      if (!el.textContent.trim() && !el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby")) el.setAttribute("aria-label", el.dataset.tip);
    });
  }

  // ---------- springs ----------
  const X = spring(420, 0.86), Y = spring(420, 0.86), W = spring(500, 0.9), H = spring(500, 0.9), S = spring(520, 0.78), A = spring(500, 0.9);
  const all = [X, Y, W, H, S, A];
  let frame = 0, last = 0, side = "top", target = null;
  function draw() {
    const w = Math.max(0, W.value), h = Math.max(0, H.value), s = Math.max(0, S.value);
    tip.style.width = w + "px";
    tip.style.height = h + "px";
    tip.style.translate = `${X.value - w / 2}px ${Y.value}px`;
    arrow.style.left = A.value + "px";
    tip.style.transformOrigin = `${A.value}px ${side === "top" ? "100%" : "0%"}`;
    tip.style.scale = calm.matches ? "1" : String(0.72 + 0.28 * Math.min(1.08, s));
    tip.style.opacity = String(Math.min(1, s));
    tip.style.filter = calm.matches || s > 0.9 ? "" : `blur(${(1 - s) * 3}px)`;
  }
  function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const still = all.map((sp) => sp.step(dt)).every(Boolean);
    draw();
    if (still && S.value === 0) { if (top && tip.matches(":popover-open")) tip.hidePopover(); tip.removeAttribute("data-open"); }
    frame = still ? 0 : requestAnimationFrame(tick);
  }
  const run = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  // Where the tooltip goes for an element: above it, or below if there is no room.
  function aimAt(el, jump) {
    probe.querySelector(".ui-tip__body").innerHTML = content(el);
    const w = probe.offsetWidth, h = probe.offsetHeight;
    const r = el.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const want = el.dataset.tipPlace || place;
    side = want === "bottom" ? (r.bottom + gap + h + 8 > innerHeight ? "top" : "bottom") : (r.top - gap - h - 8 < 0 ? "bottom" : "top");
    tip.dataset.side = side;
    const cx = r.left + r.width / 2;
    const x = Math.min(Math.max(cx, 8 + w / 2), vw - 8 - w / 2);
    const y = side === "top" ? r.top - gap - h : r.bottom + gap;
    const ax = Math.min(Math.max(cx - (x - w / 2), 12), w - 12);
    const pairs = [[X, x], [Y, y], [W, w], [H, h], [A, ax]];
    if (jump || calm.matches || !glide) pairs.forEach(([sp, v]) => sp.jump(v));
    else pairs.forEach(([sp, v]) => sp.set(v));
  }

  // ---------- show and hide ----------
  let showTimer = 0, hideTimer = 0, warmUntil = 0;
  // The tooltip sits at the top of the page, so it takes the light or dark theme of where it points.
  function matchTheme(el) {
    if (container.hasAttribute("data-theme")) return;
    const near = el.closest("[data-theme], .dark, .light");
    const theme = !near ? "" : near.dataset.theme || (near.classList.contains("dark") ? "dark" : "light");
    [tip, probe].forEach((t) => (theme ? t.setAttribute("data-theme", theme) : t.removeAttribute("data-theme")));
  }
  function show(el) {
    clearTimeout(showTimer); clearTimeout(hideTimer);
    if (!el?.dataset.tip) return;
    matchTheme(el);
    const was = target, visible = S.target > 0;
    if (was && was !== el) was.removeAttribute("aria-describedby");
    target = el;
    el.setAttribute("aria-describedby", uid);
    if (visible && was !== el) {
      // Already showing: glide across and change the words on the way.
      body.innerHTML = content(el);
      body.removeAttribute("data-swap"); void body.offsetWidth; body.setAttribute("data-swap", "");
      aimAt(el, false);
    } else if (!visible) {
      body.innerHTML = content(el);
      aimAt(el, true);
      S.jump(Math.max(0, S.value));
      if (top && !tip.matches(":popover-open")) tip.showPopover();
      tip.setAttribute("data-open", "");
      S.set(1);
    }
    draw(); run();
  }
  function hide(now) {
    clearTimeout(showTimer); clearTimeout(hideTimer);
    const go = () => {
      if (!target) return;
      target.removeAttribute("aria-describedby");
      target = null;
      S.set(0); run();
      warmUntil = performance.now() + 450;
    };
    now ? go() : (hideTimer = setTimeout(go, 90));
  }
  // Pointing at an element: wait a moment the first time, but not when moving between neighbours.
  function point(el) {
    clearTimeout(hideTimer);
    if (el === target && S.target > 0) return;
    const warm = S.target > 0 || performance.now() < warmUntil;
    clearTimeout(showTimer);
    if (warm) show(el);
    else showTimer = setTimeout(() => show(el), delay);
  }

  // ---------- events ----------
  const find = (e) => { const el = e.target.closest?.("[data-tip]"); return el && container.contains(el) ? el : null; };
  const onOver = (e) => {
    if (e.pointerType === "touch") return;
    const el = find(e);
    if (el) point(el);
    else if (target || showTimer) hide();
  };
  const onLeave = () => { clearTimeout(showTimer); showTimer = 0; hide(); };
  const onFocus = (e) => { const el = find(e); if (el && el.matches(":focus-visible")) show(el); };
  const onBlur = (e) => { if (find(e) === target) hide(true); };
  const onKey = (e) => { if (e.key === "Escape" && target) hide(true); };
  const onDown = (e) => { if (find(e)) { clearTimeout(showTimer); hide(true); } };
  const onScroll = () => { if (target) hide(true); };
  container.addEventListener("pointerover", onOver);
  container.addEventListener("pointerleave", onLeave);
  container.addEventListener("focusin", onFocus);
  container.addEventListener("focusout", onBlur);
  container.addEventListener("pointerdown", onDown);
  addEventListener("keydown", onKey);
  addEventListener("scroll", onScroll, true);
  refresh();

  return {
    show(el) { show(el); },
    hide() { hide(true); },
    refresh,
    destroy() {
      cancelAnimationFrame(frame); clearTimeout(showTimer); clearTimeout(hideTimer);
      container.removeEventListener("pointerover", onOver);
      container.removeEventListener("pointerleave", onLeave);
      container.removeEventListener("focusin", onFocus);
      container.removeEventListener("focusout", onBlur);
      container.removeEventListener("pointerdown", onDown);
      removeEventListener("keydown", onKey);
      removeEventListener("scroll", onScroll, true);
      target?.removeAttribute("aria-describedby");
      mo.disconnect(); tip.remove(); probe.remove();
      container.removeAttribute("data-live");
    },
  };
}

// The tooltip takes these from its container, so it matches wherever it is drawn.
const LOOK = ["data-variant", "data-size", "data-shape", "data-theme", "style"];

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
      if (Math.abs(s.v) < 0.02 && Math.abs(x - target) < 0.002) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
