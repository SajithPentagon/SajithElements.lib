/* At a glance section - standalone script
   1. weight wave on the numbers + liquid image blob    (from assets/js/custom.js)
   2. row reveal + count-up numbers                      (from assets/js/animations.js) */

// ---------------------------------------------------------------- At a glance: liquid blob reveals the full-colour image under the cursor
(function () {
  var sec = document.querySelector('[data-glance-spot]');
  var path = sec && sec.querySelector('[data-glance-blob]');
  if (!path) return;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  var N = 10, R = 190, TAU = Math.PI * 2;
  var rad = [], i;
  for (i = 0; i < N; i++) rad.push(R);
  var x = 0, y = 0, tx = 0, ty = 0, vx = 0, vy = 0, on = false, seen = false, raf = 0, last = 0, t0 = performance.now(), idle = 0;
  var hovering = false, back = 0;          // back: time the blob started flowing back to the pointer
  var auto = false, autoT0 = 0, autoU0 = 0, AUTO = 9000, inView = false, idleT = 0;   // autopilot: glides along the ribbon whenever the pointer is still or away
  // centre line of the ribbon in the photo: in from the left, through the twist, up and out to the right
  var RIBBON = [[-0.08, 0.6], [0.12, 0.56], [0.32, 0.5], [0.52, 0.52], [0.68, 0.45], [0.84, 0.36], [1.08, 0.26]];
  var IW = 2000, IH = 1091;
  function ribbonAt(u) {                                  // Catmull-Rom along RIBBON, mapped through background-size: cover
    var r = sec.getBoundingClientRect(), W = r.width, H = r.height;
    var sc = Math.max(W / IW, H / IH), ox = (W - IW * sc) / 2, oy = (H - IH * sc) / 2;
    var n = RIBBON.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
    var P = function (k) { return RIBBON[Math.max(0, Math.min(n, k))]; };
    var p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    var cr = function (a, b, c, d) { return 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t); };
    return [ox + cr(p0[0], p1[0], p2[0], p3[0]) * IW * sc, oy + cr(p0[1], p1[1], p2[1], p3[1]) * IH * sc];
  }

  function blobPath(cx, cy) {
    // points around the centre, joined with a closed Catmull-Rom spline (smooth, no corners)
    var pts = [];
    for (var k = 0; k < N; k++) { var a = k / N * TAU; pts.push([cx + Math.cos(a) * rad[k], cy + Math.sin(a) * rad[k]]); }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (k = 0; k < N; k++) {
      var p0 = pts[(k - 1 + N) % N], p1 = pts[k], p2 = pts[(k + 1) % N], p3 = pts[(k + 2) % N];
      d += 'C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' +
                 (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' +
                 p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + 'Z';
  }

  function frame(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    var t = (now - t0) / 1000;
    if (auto) {
      // back and forth along the ribbon, easing at each end
      var ph = ((now - autoT0) / AUTO + autoU0) % 2, u = ph < 1 ? ph : 2 - ph;
      var q = ribbonAt(0.5 - 0.5 * Math.cos(Math.PI * u)); tx = q[0]; ty = q[1];
    }
    var px = x, py = y;
    var rate = 4.5;                                    // lazy, floaty follow
    if (back) { var bt = (now - back) / 1400; if (bt >= 1) back = 0; else rate = 1.4 + 3.1 * bt * bt; }   // glide between pointer and autopilot, then normal follow
    var k = 1 - Math.exp(-dt * rate);                  // body follows the cursor softly
    x += (tx - x) * k; y += (ty - y) * k;
    var kv = 1 - Math.exp(-dt * 8);                    // smoothed velocity (px/s)
    vx += ((x - px) / dt - vx) * kv; vy += ((y - py) / dt - vy) * kv;
    var speed = Math.sqrt(vx * vx + vy * vy), dir = Math.atan2(vy, vx);
    var s = Math.min(0.55, speed / 1800);              // how much it stretches
    for (var n = 0; n < N; n++) {
      var a = n / N * TAU, c = Math.cos(a - dir);
      var wob = reduced ? 0 : Math.sin(t * 1.9 + n * 1.7) * 0.09 + Math.sin(t * 1.15 + n * 2.9) * 0.07;   // slow liquid wobble
      var target = R * (1 + wob) * (1 + s * c * c * 1.1) * (1 - s * (1 - c * c) * 0.45) * (1 + s * 0.35 * c); // stretch along motion, pinch sides, bulge forward
      rad[n] += (target - rad[n]) * (1 - Math.exp(-dt * 7));   // jelly spring per point
    }
    path.setAttribute('d', blobPath(x, y));
    idle = speed < 2 ? idle + dt : 0;
    raf = on || auto || speed > 2 ? requestAnimationFrame(frame) : 0;
    if (!raf) last = 0;
  }
  var lcx = -1, lcy = -1;
  function move(e) {
    hovering = true;
    var still = e.clientX === lcx && e.clientY === lcy; lcx = e.clientX; lcy = e.clientY;
    if (auto && still) return;               // browser's synthetic move after a scroll - the mouse did not actually move
    if (auto) { auto = false; back = performance.now(); }   // autopilot hands over: flow to the cursor
    var r = sec.getBoundingClientRect();
    tx = e.clientX - r.left; ty = e.clientY - r.top;
    if (!seen) { x = tx; y = ty; vx = vy = 0; seen = true; }
    if (!on) { on = true; sec.classList.add('is-spot-on'); }
    if (!raf) raf = requestAnimationFrame(frame);
    clearTimeout(idleT); idleT = setTimeout(startAuto, 1600);   // pointer resting -> keep animating on its own
  }
  function nearestU() {                     // ribbon point closest to the blob, so autopilot starts where it is
    var best = 0, bd = Infinity;
    for (var k = 0; k <= 40; k++) { var q = ribbonAt(k / 40), d = (q[0] - x) * (q[0] - x) + (q[1] - y) * (q[1] - y); if (d < bd) { bd = d; best = k / 40; } }
    return Math.acos(1 - 2 * best) / Math.PI;   // undo the cosine easing
  }
  function startAuto() {
    if (auto || reduced) return;
    if (!seen) { var q = ribbonAt(0); x = tx = q[0]; y = ty = q[1]; vx = vy = 0; seen = true; autoU0 = 0; }
    else { autoU0 = nearestU(); back = performance.now(); }
    auto = true; autoT0 = performance.now(); on = true; sec.classList.add('is-spot-on');
    if (!raf) raf = requestAnimationFrame(frame);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) {
      inView = es[0].isIntersecting;
      if (inView && !hovering) startAuto();   // starts the first time it comes near, then keeps going while you scroll
    }, { rootMargin: '50% 0px 50% 0px', threshold: 0 }).observe(sec);
  }
  // scrolling with the mouse resting on the section: the pointer is not really steering, so glide on
  window.addEventListener('scroll', function () { if (hovering && !auto) { clearTimeout(idleT); startAuto(); } }, { passive: true });
  if (!fine) return;
  sec.addEventListener('pointerenter', move);
  sec.addEventListener('pointermove', move);
  sec.addEventListener('pointerleave', function () {
    hovering = false; clearTimeout(idleT);
    startAuto();                            // mouse gone: the blob carries on by itself
  });
})();

// ---------------------------------------------------------------- At a glance: numbers breathe - font weight rolls through the digits like a wave
(function () {
  var els = Array.prototype.slice.call(document.querySelectorAll('[data-weight-wave]'));
  if (!els.length) return;
  window.RIO = window.RIO || {};

  // one <span> per character; reuses spans while the count-up runs so nothing flickers
  function setWaveText(el, str) {
    str = String(str);
    var spans = el.querySelectorAll('.ww');
    if (spans.length === str.length) { for (var i = 0; i < str.length; i++) if (spans[i].textContent !== str[i]) spans[i].textContent = str[i]; return; }
    el.textContent = '';
    for (var k = 0; k < str.length; k++) { var s = document.createElement('span'); s.className = 'ww'; s.setAttribute('aria-hidden', 'true'); s.textContent = str[k]; el.appendChild(s); }
  }
  window.RIO.setWaveText = setWaveText;
  els.forEach(function (el) { setWaveText(el, el.textContent.trim()); });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var MIN = 200, MAX = 800, SPEED = 2.6, STEP = 0.55, ROW = 1.4;   // sweep speed, spacing per digit / per row
  var W = 1.6, PAUSE = 1.5;                                           // pulse half-width; rest (s) between sweeps
  var LAST = (els.length - 1) * ROW + 4 * STEP;                     // position of the furthest digit
  var SWEEP = (LAST + 2 * W) / SPEED;                               // seconds for one pass
  var raf = 0, inView = false, t0 = performance.now();
  // colour follows the weight: thin = ink, bold = dark royal blue, blended as a moving gradient
  var C0 = [22, 24, 32], C1 = [27, 47, 158];
  function mix(p) { return 'rgb(' + Math.round(C0[0] + (C1[0] - C0[0]) * p) + ',' + Math.round(C0[1] + (C1[1] - C0[1]) * p) + ',' + Math.round(C0[2] + (C1[2] - C0[2]) * p) + ')'; }
  function frame(now) {
    var t = (now - t0) / 1000;
    var tc = t % (SWEEP + PAUSE);                                   // one pass, then a 3 s rest (all thin)
    var pos = -W + tc * SPEED;
    els.forEach(function (el, r) {
      var spans = el.querySelectorAll('.ww'), stops = [];
      for (var i = 0; i < spans.length; i++) {
        var x = r * ROW + i * STEP - pos;                          // distance from the travelling bold pulse
        var p = Math.abs(x) < W ? 0.5 + 0.5 * Math.cos(Math.PI * x / W) : 0;
        var w = Math.round(MIN + (MAX - MIN) * p);
        spans[i].style.fontVariationSettings = '"wght" ' + w;
        spans[i].style.fontWeight = w;
        stops.push(mix(p) + ' ' + Math.round(spans[i].offsetLeft + spans[i].offsetWidth / 2) + 'px');
      }
      if (stops.length > 1) el.style.backgroundImage = 'linear-gradient(90deg, ' + stops.join(', ') + ')';
      else if (stops.length) el.style.backgroundImage = 'linear-gradient(' + stops[0].split(' ')[0] + ',' + stops[0].split(' ')[0] + ')';
    });
    raf = inView && !document.hidden ? requestAnimationFrame(frame) : 0;
  }
  function sync() { if (inView && !document.hidden && !raf) raf = requestAnimationFrame(frame); }
  var box = els[0].closest('section') || els[0];
  new IntersectionObserver(function (es) { inView = es[0].isIntersecting; sync(); }).observe(box);
  document.addEventListener('visibilitychange', sync);
})();

(function () {
  'use strict';
  var root = document.documentElement;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!window.gsap || reduced) { root.classList.remove('has-motion'); return; }

  var gsap = window.gsap;
  if (window.ScrollTrigger) gsap.registerPlugin(window.ScrollTrigger);
  var ST = window.ScrollTrigger;
  // phones: the address bar hides / shows while scrolling and changes the viewport height;
  // re-measuring the pinned sections then makes the page jump (white flash at the top) - ignore those
  if (ST) ST.config({ ignoreMobileResize: true });
  var isTouch = matchMedia('(pointer: coarse)').matches;
  var EASE = 'expo.out';

  // ---------------------------------------------------------------- rows reveal (blur → focus)
  if (ST) {
    ST.batch('[data-reveal-item]', {
      start: 'top 92%', once: true,
      onEnter: function (batch) { gsap.to(batch, { opacity: 1, y: 0, transform: 'none', filter: 'blur(0px)', duration: 1, ease: EASE, stagger: 0.08 }); },
    });
  }

  // ---------------------------------------------------------------- count-up numbers
  document.querySelectorAll('[data-count]').forEach(function (el) {
    var end = parseInt(el.getAttribute('data-count'), 10);
    if (!end) return;
    var start = end > 1900 && end < 2100 ? 1950 : 0; // years count from 1950
    var obj = { v: start };
    gsap.to(obj, { v: end, duration: 1.8, ease: 'power3.out', snap: { v: 1 },
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      onUpdate: function () { var v = String(Math.round(obj.v)); if (window.RIO && RIO.setWaveText && el.hasAttribute('data-weight-wave')) RIO.setWaveText(el, v); else el.textContent = v; } });
  });


  window.addEventListener('load', function () { if (ST) ST.refresh(); });
})();
