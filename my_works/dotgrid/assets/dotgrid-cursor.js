/* Dot Grid Warp cursor: a field of dots that dimples away from the pointer,
   like fabric under a finger. Vanilla JS, no libraries.
   The native cursor is never hidden or replaced.

   Use:
     const fx = DotGridCursor.auto();             // whole window
     const fx = DotGridCursor.auto(someElement);  // only over that element
     fx.destroy();                                // remove it and all listeners

   auto() mounts only when the device has a fine, hovering pointer and the
   visitor has not asked for reduced motion. It re-checks when either changes. */
(() => {
  "use strict";

  /* ---- Settings (edit here) ---- */
  const DEFAULTS = {
    gap: 26,               // px between dots at the reference size
    reach: 150,            // px radius the pointer affects
    push: 26,              // px a dot right next to the pointer is pushed
    dotSize: 1,            // px dot radius at rest
    swell: 2.6,            // how much bigger a fleeing dot gets (x its size)
    color: "#FFFFFF",
    restAlpha: 0.22,       // dots at rest are faint so page content stays readable
    ease: 10,              // how quickly dots follow / spring back (higher = snappier)
    hoverReach: 1.25,      // over links, buttons and inputs the dimple widens
    hoverPush: 1.35,       // and deepens
    refWidth: 1006,        // the size the look was tuned at; gap, reach,
    refHeight: 765,        // push and dot size scale to the real container
  };
  const INTERACTIVE = "a, button, input";
  const MAX_DPR = 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function create(container, options) {
    const o = Object.assign({}, DEFAULTS, options);
    const isPage = !container || container === document.body || container === document.documentElement;

    const canvas = document.createElement("canvas");
    canvas.className = "dotgrid-cursor";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed", left: "0px", top: "0px",
      pointerEvents: "none", zIndex: "2147483646", display: "block",
    });
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    /* ---- Grid: rebuilt whenever the container size changes ---- */
    let rect = { left: 0, top: 0, width: 1, height: 1 };
    let dpr = 1, scale = 1;
    let count = 0, homeX, homeY, offX, offY, amt;   // per-dot typed arrays
    let gap = o.gap, reach = o.reach, push = o.push, size = o.dotSize;

    function measure() {
      if (isPage) rect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      else {
        const r = container.getBoundingClientRect();
        rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const bw = Math.max(1, Math.round(rect.width * nextDpr));
      const bh = Math.max(1, Math.round(rect.height * nextDpr));
      const sized = canvas.width !== bw || canvas.height !== bh || dpr !== nextDpr;
      if (sized) { dpr = nextDpr; canvas.width = bw; canvas.height = bh; }
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
      canvas.style.transform = `translate(${rect.left}px, ${rect.top}px)`;

      const nextScale = clamp(Math.min(rect.width / o.refWidth, rect.height / o.refHeight), 0.75, 1.6);
      if (sized || nextScale !== scale || !count) {
        scale = nextScale;
        gap = o.gap * scale; reach = o.reach * scale; push = o.push * scale; size = o.dotSize * scale;
        buildGrid();
      }
      wake();
    }

    function buildGrid() {
      const cols = Math.floor(rect.width / gap) + 1;
      const rows = Math.floor(rect.height / gap) + 1;
      const x0 = (rect.width - (cols - 1) * gap) / 2;   // centre the grid in the box
      const y0 = (rect.height - (rows - 1) * gap) / 2;
      count = cols * rows;
      homeX = new Float32Array(count); homeY = new Float32Array(count);
      offX = new Float32Array(count); offY = new Float32Array(count);
      amt = new Float32Array(count);
      let i = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++, i++) { homeX[i] = x0 + c * gap; homeY[i] = y0 + r * gap; }
      }
    }

    /* ---- Pointer: listeners only record; the rAF loop does the work ---- */
    const ptr = { clientX: -1e5, clientY: -1e5, inside: false, target: null };
    function onMove(e) {
      if (e.pointerType === "touch") return;
      ptr.clientX = e.clientX;
      ptr.clientY = e.clientY;
      ptr.target = e.target;
      ptr.inside = true;
      wake();
    }
    function onLeave(e) { if (!e.relatedTarget) { ptr.inside = false; wake(); } }
    function onBlur() { ptr.inside = false; wake(); }

    /* ---- Loop ---- */
    let raf = 0, last = 0, hoverMix = 0, strength = 0;
    function wake() {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, Math.max(1e-3, (now - last) / 1000));
      last = now;

      const px = ptr.clientX - rect.left;
      const py = ptr.clientY - rect.top;
      const within = ptr.inside && px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;

      // Hover reaction: wider, deeper dimple over links, buttons and inputs.
      const hovering = !!(within && ptr.target && ptr.target.closest && ptr.target.closest(INTERACTIVE));
      hoverMix += ((hovering ? 1 : 0) - hoverMix) * (1 - Math.exp(-dt * 10));
      // The whole dimple fades in when the pointer arrives and out when it leaves.
      strength += ((within ? 1 : 0) - strength) * (1 - Math.exp(-dt * 8));

      const R = reach * (1 + (o.hoverReach - 1) * hoverMix);
      const P = push * (1 + (o.hoverPush - 1) * hoverMix) * strength;
      const R2 = R * R;
      const k = 1 - Math.exp(-dt * o.ease);
      let moving = Math.abs(hoverMix - (hovering ? 1 : 0)) > 0.002 || Math.abs(strength - (within ? 1 : 0)) > 0.002;

      for (let i = 0; i < count; i++) {
        // Push away along the pointer-to-dot vector, strongest close to the pointer.
        const dx = homeX[i] - px, dy = homeY[i] - py;
        const d2 = dx * dx + dy * dy;
        let tx = 0, ty = 0, ta = 0;
        if (d2 < R2 && P > 0.01) {
          const d = Math.sqrt(d2) || 1e-3;
          const f = 1 - d / R;
          const fall = f * f * (3 - 2 * f);           // smoothstep: soft fabric-like edge
          tx = (dx / d) * P * fall;
          ty = (dy / d) * P * fall;
          ta = fall * strength;
        }
        offX[i] += (tx - offX[i]) * k;
        offY[i] += (ty - offY[i]) * k;
        amt[i] += (ta - amt[i]) * k;
        if (!moving && (Math.abs(tx - offX[i]) > 0.02 || Math.abs(ty - offY[i]) > 0.02 || Math.abs(ta - amt[i]) > 0.002)) moving = true;
      }

      draw();
      if (moving) raf = requestAnimationFrame(frame);
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = o.color;

      // Resting dots in one batch (fast), displaced ones individually with swell + brightness.
      ctx.globalAlpha = o.restAlpha;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        if (amt[i] > 0.01) continue;
        const x = homeX[i] + offX[i], y = homeY[i] + offY[i];
        ctx.moveTo(x + size, y);
        ctx.arc(x, y, size, 0, Math.PI * 2);
      }
      ctx.fill();

      for (let i = 0; i < count; i++) {
        const a = amt[i];
        if (a <= 0.01) continue;
        ctx.globalAlpha = o.restAlpha + (1 - o.restAlpha) * a;
        ctx.beginPath();
        ctx.arc(homeX[i] + offX[i], homeY[i] + offY[i], size * (1 + (o.swell - 1) * a), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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
      canvas,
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
        canvas.remove();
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

  window.DotGridCursor = { auto, create, defaults: DEFAULTS };
})();
