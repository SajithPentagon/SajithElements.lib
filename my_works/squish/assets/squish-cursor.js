/* Velocity Squish cursor: a decorative dot that follows the pointer and
   stretches along its direction of travel. Vanilla JS, no libraries.
   The native cursor is never hidden or replaced.

   Use:
     const fx = SquishCursor.auto();             // whole window
     const fx = SquishCursor.auto(someElement);  // only over that element
     fx.destroy();                               // remove it and all listeners

   auto() mounts only when the device has a fine, hovering pointer and the
   visitor has not asked for reduced motion. It re-checks when either changes. */
(() => {
  "use strict";

  /* ---- Settings (edit here) ---- */
  const DEFAULTS = {
    size: 23,              // px diameter at the reference size
    follow: 0.12,          // share of the gap closed per 60fps frame
    deform: 0.96,          // 0 = no squish, 1 = strongest
    blend: true,           // difference blend: inverts what is underneath
    color: "#FFFFFF",
    hoverScale: 1.6,       // grows over links, buttons and inputs
    refWidth: 1006,        // the size the look was tuned at; the dot
    refHeight: 765,        // scales from this to its real container
  };
  const INTERACTIVE = "a, button, input";
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function create(container, options) {
    const o = Object.assign({}, DEFAULTS, options);
    const isPage = !container || container === document.body || container === document.documentElement;

    const dot = document.createElement("div");
    dot.className = "squish-cursor";
    dot.setAttribute("aria-hidden", "true");
    Object.assign(dot.style, {
      position: "fixed", left: "0px", top: "0px",
      borderRadius: "50%", background: o.color,
      pointerEvents: "none", zIndex: "2147483646",
      mixBlendMode: o.blend ? "difference" : "normal",
      opacity: "0", willChange: "transform, opacity",
    });
    document.body.appendChild(dot);

    /* ---- Size: scale from the reference frame to the real container ---- */
    let rect = { left: 0, top: 0, width: 1, height: 1 };
    let size = o.size;
    function measure() {
      if (isPage) rect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      else {
        const r = container.getBoundingClientRect();
        rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      const scale = clamp(Math.min(rect.width / o.refWidth, rect.height / o.refHeight), 0.75, 1.6);
      size = o.size * scale;
      dot.style.width = dot.style.height = size + "px";
      dot.style.marginLeft = dot.style.marginTop = -size / 2 + "px";
      wake();
    }

    /* ---- Pointer: listeners only record; the rAF loop does the work ---- */
    const ptr = { x: 0, y: 0, inside: false, seen: false, target: null };
    function onMove(e) {
      if (e.pointerType === "touch") return;
      ptr.x = e.clientX;
      ptr.y = e.clientY;
      ptr.target = e.target;
      ptr.inside = true;
      wake();
    }
    function onLeave(e) { if (!e.relatedTarget) { ptr.inside = false; wake(); } }
    function onBlur() { ptr.inside = false; wake(); }

    /* ---- Motion state ---- */
    const pos = { x: 0, y: 0 };
    let angle = 0, stretch = 0, hoverMix = 0, alpha = 0;
    let raf = 0, last = 0;

    function wake() {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, Math.max(1e-3, (now - last) / 1000));
      last = now;

      const within = ptr.inside &&
        ptr.x >= rect.left && ptr.y >= rect.top &&
        ptr.x <= rect.left + rect.width && ptr.y <= rect.top + rect.height;
      if (within && !ptr.seen) { pos.x = ptr.x; pos.y = ptr.y; ptr.seen = true; }

      // Follow: 0.12 of the gap per 60fps frame, made frame-rate independent.
      const k = 1 - Math.pow(1 - o.follow, dt * 60);
      const dx = (ptr.x - pos.x) * k;
      const dy = (ptr.y - pos.y) * k;
      pos.x += dx;
      pos.y += dy;

      // Direction of travel from atan2 of the delta; speed in px per 60fps frame.
      const speed = Math.hypot(dx, dy) / (dt * 60);
      if (speed > 0.3) {
        const target = Math.atan2(dy, dx);
        // Turn the short way round so it never spins through 180°.
        let d = target - angle;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        angle += d * (1 - Math.exp(-dt * 30));
      }
      // Speed drives the squish: 0 at rest, approaching 1 when moving fast.
      const amount = 1 - Math.exp(-speed / 22);
      stretch += (amount - stretch) * (1 - Math.exp(-dt * 20));
      const sx = 1 + stretch * o.deform * 0.7;
      const sy = 1 - stretch * o.deform * 0.45;

      // Hover reaction over links, buttons and inputs.
      const hovering = !!(within && ptr.target && ptr.target.closest && ptr.target.closest(INTERACTIVE));
      hoverMix += ((hovering ? 1 : 0) - hoverMix) * (1 - Math.exp(-dt * 12));
      const grow = 1 + (o.hoverScale - 1) * hoverMix;

      // Fade in over the surface, out when the pointer leaves.
      const alphaTarget = within && ptr.seen ? 1 : 0;
      alpha += (alphaTarget - alpha) * (1 - Math.exp(-dt * 12));

      dot.style.opacity = alpha.toFixed(3);
      dot.style.transform =
        `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${angle}rad) scale(${sx * grow}, ${sy * grow})`;

      // One loop while moving or fading; sleep once settled.
      const settled = Math.abs(ptr.x - pos.x) < 0.05 && Math.abs(ptr.y - pos.y) < 0.05 &&
        stretch < 0.002 && Math.abs(hoverMix - (hovering ? 1 : 0)) < 0.002 &&
        Math.abs(alpha - alphaTarget) < 0.002;
      if (!settled) raf = requestAnimationFrame(frame);
    }

    /* ---- Listeners ---- */
    const ro = !isPage && "ResizeObserver" in window ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(container);
    window.addEventListener("resize", measure);
    if (!isPage) window.addEventListener("scroll", measure, { passive: true, capture: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.addEventListener("pointerout", onLeave);
    window.addEventListener("blur", onBlur);
    measure();

    return {
      element: dot,
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        if (ro) ro.disconnect();
        window.removeEventListener("resize", measure);
        if (!isPage) window.removeEventListener("scroll", measure, { capture: true });
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerdown", onMove);
        document.removeEventListener("pointerout", onLeave);
        window.removeEventListener("blur", onBlur);
        dot.remove();
      },
    };
  }

  /* Mount only for fine, hovering pointers without reduced motion; re-check on change. */
  function auto(container, options) {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inst = null, disabled = false;
    const listen = (mq, fn, on) => {
      if (mq.addEventListener) mq[on ? "addEventListener" : "removeEventListener"]("change", fn);
      else mq[on ? "addListener" : "removeListener"](fn);
    };
    const api = {
      get active() { return !!inst; },
      get reason() {
        if (disabled) return "off";
        if (reduce.matches) return "reduced-motion";
        if (!fine.matches) return "coarse-pointer";
        return "on";
      },
      onchange: null,
      setEnabled(on) { disabled = !on; check(); },
      destroy() {
        listen(fine, check, false);
        listen(reduce, check, false);
        if (inst) inst.destroy();
        inst = null;
      },
    };
    function check() {
      const ok = !disabled && fine.matches && !reduce.matches;
      if (ok && !inst) inst = create(container, options);
      else if (!ok && inst) { inst.destroy(); inst = null; }
      if (typeof api.onchange === "function") api.onchange(api);
    }
    listen(fine, check, true);
    listen(reduce, check, true);
    check();
    return api;
  }

  window.SquishCursor = { auto, create, defaults: DEFAULTS };
})();
