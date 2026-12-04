/* Butterfly cursor: a decorative overlay that follows the pointer.
   Vanilla JS, no libraries. The native cursor is never hidden or replaced.

   Use:
     const fx = ButterflyCursor.auto();             // whole window
     const fx = ButterflyCursor.auto(someElement);  // only over that element
     fx.destroy();                                  // remove it and all listeners

   auto() mounts only when the device has a fine, hovering pointer and the
   visitor has not asked for reduced motion. It re-checks when either changes. */
(() => {
  "use strict";

  /* ---- Settings (edit here) ---- */
  const DEFAULTS = {
    wingspan: 16,          // px, tip to tip at the reference size
    flapHz: 6,             // wing beats per second
    follow: 0.02,          // share of the gap closed per 60fps frame
    wander: 13,            // px, slow drift around the pointer
    colorFrom: "#FF8FD0",
    colorTo: "#5B9BF6",
    gradientAngle: 360,    // CSS-style degrees; 360 runs bottom to top
    refWidth: 1006,        // the size the look was tuned at; the effect
    refHeight: 765,        // scales from this to its real container
    // Perching: when the mouse stops, it lands on the arrow and rests.
    settleMs: 350,         // how long the mouse must be still before it lands
    perchOffset: { x: 0, y: -0.75 }, // from the pointer tip, in half-wingspans: body rests on the tip
    perchAngle: 25,        // degrees while sitting (positive leans right, negative leans left)
    restGap: [1.2, 2.4],   // s, random pause between slow wing beats
    restFlapMs: 1000,      // one slow open-close while perched
    burst: [3, 4],         // how many butterflies a click releases (min, max)
  };
  const INTERACTIVE = "a, button, input";
  const MAX_DPR = 2;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function create(container, options) {
    const o = Object.assign({}, DEFAULTS, options);
    const isPage = !container || container === document.body || container === document.documentElement;

    const canvas = document.createElement("canvas");
    canvas.className = "butterfly-cursor";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed", left: "0px", top: "0px",
      pointerEvents: "none", zIndex: "2147483646", display: "block",
    });
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");

    /* ---- Size: follow the container, backing store at devicePixelRatio (max 2) ---- */
    let rect = { left: 0, top: 0, width: 1, height: 1 };
    let dpr = 1, scale = 1;
    function measure() {
      if (isPage) {
        rect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
      } else {
        const r = container.getBoundingClientRect();
        rect = { left: r.left, top: r.top, width: r.width, height: r.height };
      }
      const nextDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const bw = Math.max(1, Math.round(rect.width * nextDpr));
      const bh = Math.max(1, Math.round(rect.height * nextDpr));
      if (canvas.width !== bw || canvas.height !== bh || dpr !== nextDpr) {
        dpr = nextDpr;
        canvas.width = bw;
        canvas.height = bh;
      }
      canvas.style.width = rect.width + "px";
      canvas.style.height = rect.height + "px";
      canvas.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
      // Scale size-dependent values (wingspan, wander) from the reference frame.
      scale = clamp(Math.min(rect.width / o.refWidth, rect.height / o.refHeight), 0.75, 1.6);
      wake();
    }

    /* ---- Pointer: listeners only record; the rAF loop does the work ---- */
    const ptr = { x: 0, y: 0, clientX: 0, clientY: 0, seen: false, inside: false, target: null, movedAt: 0 };
    function onMove(e) {
      if (e.pointerType === "touch") return;
      if (e.type === "pointermove") ptr.movedAt = performance.now();
      ptr.clientX = e.clientX;
      ptr.clientY = e.clientY;
      ptr.target = e.target;
      ptr.inside = true;
      wake();
    }
    function onDown(e) {
      if (e.pointerType === "touch") return;
      onMove(e);
      if (e.button === 0) burstPending = true;
    }
    function onLeave(e) {
      if (!e.relatedTarget) { ptr.inside = false; wake(); }
    }
    function onBlur() { ptr.inside = false; wake(); }

    /* ---- Motion state ---- */
    const pos = { x: 0, y: 0 };
    let t = 0, phase = 0, bank = 0, roll = 0, alpha = 0, wanderAmt = o.wander, hoverMix = 0;
    let landMix = 0, perchMix = 0, restClock = 0, restGap = o.restGap[0], spread = 1;
    const swarm = [];          // butterflies released by a click
    let burstPending = false;

    function spawnBurst(x, y) {
      const n = o.burst[0] + Math.floor(Math.random() * (o.burst[1] - o.burst[0] + 1));
      const half = (o.wingspan * scale) / 2;
      for (let i = 0; i < n; i++) {
        // Fan out around "up", each with a little randomness.
        const h = -Math.PI / 2 + (i - (n - 1) / 2) * 0.8 + (Math.random() - 0.5) * 0.4;
        swarm.push({
          x: x + Math.cos(h) * 4, y: y + Math.sin(h) * 4,
          h, speed: 40 + Math.random() * 30,
          s: half * (0.75 + Math.random() * 0.35),
          phase: Math.random() * Math.PI * 2, hz: o.flapHz * (1.1 + Math.random() * 0.4),
          wob: 2 + Math.random() * 2, seed: Math.random() * 10,
          bank: 0, age: 0, life: 1.8 + Math.random() * 0.7,
        });
      }
      if (swarm.length > 24) swarm.splice(0, swarm.length - 24);
    }

    function updateSwarm(dt) {
      for (let i = swarm.length - 1; i >= 0; i--) {
        const p = swarm[i];
        p.age += dt;
        if (p.age >= p.life) { swarm.splice(i, 1); continue; }
        p.h += Math.sin(p.age * p.wob + p.seed) * dt * 2.2;            // fluttery, curving path
        p.speed = Math.min(320, p.speed + 260 * dt) ;                   // speed up as it leaves
        const vx = Math.cos(p.h) * p.speed * scale;
        const vy = Math.sin(p.h) * p.speed * scale - 20 * scale;        // slight lift
        p.x += vx * dt;
        p.y += vy * dt;
        p.bank += (clamp(vx * 0.0016, -0.7, 0.7) - p.bank) * (1 - Math.exp(-dt * 7));
        p.phase += Math.PI * 2 * p.hz * dt;
      }
    }
    let raf = 0, last = 0;

    function wake() {
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      t += dt;

      // Pointer relative to the effect surface.
      ptr.x = ptr.clientX - rect.left;
      ptr.y = ptr.clientY - rect.top;
      const within = ptr.inside && ptr.x >= 0 && ptr.y >= 0 && ptr.x <= rect.width && ptr.y <= rect.height;

      // Hover reaction: over a link, button or input it settles closer and flaps faster.
      const hovering = !!(within && ptr.target && ptr.target.closest && ptr.target.closest(INTERACTIVE));
      hoverMix += ((hovering ? 1 : 0) - hoverMix) * (1 - Math.exp(-dt * 6));

      // Landing: once the mouse has been still a moment, head for a spot on the arrow.
      const landing = within && now - ptr.movedAt > o.settleMs;
      landMix += ((landing ? 1 : 0) - landMix) * (1 - Math.exp(-dt * (landing ? 3 : 10)));

      // Slow wander so it never sits exactly on the pointer while flying.
      const wanderTarget = landing ? 0 : o.wander * scale * (1 - 0.6 * hoverMix);
      wanderAmt += (wanderTarget - wanderAmt) * (1 - Math.exp(-dt * (landing ? 3 : 6)));
      const wx = Math.sin(t * 0.61) * 0.6 + Math.sin(t * 0.27 + 1.3) * 0.4;
      const wy = Math.sin(t * 0.47 + 0.7) * 0.6 + Math.sin(t * 0.19 + 2.1) * 0.4;
      const half = (o.wingspan * scale) / 2;
      // Perch spot rotated with the perch angle, so the tilted body still ends on the tip.
      const pa = (o.perchAngle * Math.PI) / 180;
      const ox = o.perchOffset.x * half, oy = o.perchOffset.y * half;
      const perchX = ox * Math.cos(pa) - oy * Math.sin(pa);
      const perchY = ox * Math.sin(pa) + oy * Math.cos(pa);
      const tx = ptr.x + wx * wanderAmt + perchX * landMix;
      const ty = ptr.y + wy * wanderAmt + perchY * landMix;

      if (within && !ptr.seen) { pos.x = tx; pos.y = ty; ptr.seen = true; }

      // Follow: 0.02 of the gap per 60fps frame, made frame-rate independent.
      const k = 1 - Math.pow(1 - o.follow, dt * 60);
      const px = pos.x, py = pos.y;
      pos.x += (tx - pos.x) * k;
      pos.y += (ty - pos.y) * k;
      const vx = dt > 0 ? (pos.x - px) / dt : 0;

      // Bank into the turn: tilt toward horizontal travel, and foreshorten the inside wing.
      const bankTarget = clamp(vx * 0.0016, -0.7, 0.7);
      const prevBank = bank;
      bank += (bankTarget - bank) * (1 - Math.exp(-dt * 7));
      const rollTarget = clamp((bank - prevBank) / Math.max(dt, 1e-3) * 0.25 + bank * 0.5, -0.45, 0.45);
      roll += (rollTarget - roll) * (1 - Math.exp(-dt * 8));

      // Perched once it has landed close enough; takes off quickly when the mouse moves.
      const dist = Math.hypot(tx - pos.x, ty - pos.y);
      const perchTarget = landing && dist < 1.5 ? 1 : 0;
      perchMix += (perchTarget - perchMix) * (1 - Math.exp(-dt * (perchTarget ? 4 : 14)));

      // Flying: flap on a sine at the flap frequency.
      phase += Math.PI * 2 * o.flapHz * (1 + 0.35 * hoverMix) * dt;
      const flySpread = 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(phase));

      // Perched: wings rest open, then one slow open-close after a random pause.
      let restSpread = 0.9;
      if (perchTarget) {
        restClock += dt;
        const flapDur = o.restFlapMs / 1000;
        if (restClock > restGap) {
          const u = (restClock - restGap) / flapDur;
          if (u >= 1) {
            restClock = 0;
            restGap = o.restGap[0] + Math.random() * (o.restGap[1] - o.restGap[0]);
          } else {
            restSpread = 0.9 - 0.7 * (0.5 - 0.5 * Math.cos(Math.PI * 2 * u));
          }
        }
      } else {
        restClock = 0;
      }
      spread = flySpread + (restSpread - flySpread) * perchMix;

      // Fade in while the pointer is over the surface, out when it leaves.
      const alphaTarget = within && ptr.seen ? 1 : 0;
      alpha += (alphaTarget - alpha) * (1 - Math.exp(-dt * 10));

      // Click: release a few butterflies from the pointer.
      if (burstPending) {
        burstPending = false;
        if (within) spawnBurst(ptr.x, ptr.y);
      }
      updateSwarm(dt);

      draw();

      // Keep one loop running while anything is visible; sleep once it has all gone.
      if (alphaTarget > 0 || alpha > 0.01 || swarm.length) raf = requestAnimationFrame(frame);
      else { alpha = 0; draw(); }
    }

    /* ---- Drawing ---- */
    function gradientFor(half) {
      const a = (o.gradientAngle * Math.PI) / 180;      // CSS angle: 0/360 = toward top
      const dx = Math.sin(a) * half, dy = -Math.cos(a) * half;
      const g = ctx.createLinearGradient(-dx, -dy, dx, dy);
      g.addColorStop(0, o.colorFrom);
      g.addColorStop(1, o.colorTo);
      return g;
    }

    function wingPath(s) {
      ctx.beginPath();
      // Forewing
      ctx.moveTo(0.04 * s, -0.04 * s);
      ctx.bezierCurveTo(0.22 * s, -0.95 * s, 0.95 * s, -1.02 * s, 1.0 * s, -0.55 * s);
      ctx.bezierCurveTo(1.02 * s, -0.2 * s, 0.55 * s, -0.04 * s, 0.04 * s, 0.03 * s);
      ctx.closePath();
      // Hindwing
      ctx.moveTo(0.04 * s, 0.02 * s);
      ctx.bezierCurveTo(0.58 * s, -0.02 * s, 0.86 * s, 0.32 * s, 0.7 * s, 0.62 * s);
      ctx.bezierCurveTo(0.56 * s, 0.92 * s, 0.16 * s, 0.82 * s, 0.04 * s, 0.26 * s);
      ctx.closePath();
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      // Click burst butterflies
      for (const p of swarm) {
        const k = p.age / 0.28;
        const pop = k >= 1 ? 1 : 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // ease-out-back
        const a = Math.min(1, (p.life - p.age) / 0.6, p.age / 0.08);
        const sp = 0.18 + 0.82 * (0.5 + 0.5 * Math.sin(p.phase));
        drawButterfly(p.x, p.y, p.bank, p.s * Math.max(0.01, pop), sp, p.bank * 0.5, Math.max(0, a));
      }

      if (alpha <= 0.01) return;
      const s = (o.wingspan * scale) / 2;               // half span
      const bob = Math.cos(phase) * 0.06 * s * (1 - perchMix);
      const angle = bank * (1 - perchMix) + ((o.perchAngle * Math.PI) / 180) * perchMix;
      drawButterfly(pos.x, pos.y + bob, angle, s, spread, roll, alpha);
    }

    function drawButterfly(x, y, angle, s, sp, rl, a) {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(x, y);
      ctx.rotate(angle);

      const fill = gradientFor(s);
      for (const side of [-1, 1]) {
        ctx.save();
        // Wing seen from above: the sine closes it toward the body; the inside wing is shorter.
        ctx.scale(side * sp * (1 - side * rl * 0.4), 1);
        wingPath(s);
        ctx.fillStyle = fill;
        ctx.globalAlpha = a * 0.95;
        ctx.fill();
        ctx.restore();
      }

      // Body, head and antennae
      ctx.fillStyle = "#f6f0ff";
      ctx.beginPath();
      ctx.ellipse(0, 0.08 * s, 0.07 * s, 0.42 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -0.36 * s, 0.08 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(246,240,255,.85)";
      ctx.lineWidth = Math.max(0.6, 0.06 * s);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-0.03 * s, -0.4 * s);
      ctx.quadraticCurveTo(-0.08 * s, -0.7 * s, -0.24 * s, -0.78 * s);
      ctx.moveTo(0.03 * s, -0.4 * s);
      ctx.quadraticCurveTo(0.08 * s, -0.7 * s, 0.24 * s, -0.78 * s);
      ctx.stroke();

      ctx.restore();
    }

    /* ---- Listeners ---- */
    const ro = !isPage && "ResizeObserver" in window ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(container);
    window.addEventListener("resize", measure);
    if (!isPage) window.addEventListener("scroll", measure, { passive: true, capture: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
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
        window.removeEventListener("pointerdown", onDown);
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
    let inst = null;
    let disabled = false;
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

  window.ButterflyCursor = { auto, create, defaults: DEFAULTS };
})();
