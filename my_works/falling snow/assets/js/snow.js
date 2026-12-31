/* Falling snow: a full-page canvas of drifting flakes that the mouse can blow around.
   Recreated from the background on https://musign.net/en. No libraries.

   const snow = mountSnow({ tone: 'dark' });   // 'dark' | 'light' | 'white' = the page behind it
   snow.setTone('light');                      // cross-fades
   snow.destroy();

   Options: tone, parent (default document.body), zIndex (33), density (1), speed (1), wind (1) */
(function () {
  'use strict';

  var TAU = Math.PI * 2;
  var SHAPES = 8;          // different flake outlines
  var LAYERS = 14;         // stacked outlines that fake a soft edge
  var WIND_RADIUS = 210;   // px around the cursor path that feels the wind
  var FADE = 0.42;         // seconds each way when the tone changes

  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Paint passes per tone: [rgb, alpha per layer, outer scale, inner scale]
  var FAR_ON_LIGHT = [['150,174,212', 0.05, 1, 0.1]];
  var PAINT = {
    dark: {
      near: [['238,242,248', 0.24, 1, 0.5]],
      mid: [['238,242,248', 0.24, 1, 0.6]],
      far: [['238,242,248', 0.13, 1, 0.15]]
    },
    light: {   // off-white pages: white flake with a blue-grey rim
      near: [['104,132,180', 0.085, 1, 0.5], ['255,255,255', 0.3, 0.76, 0.5]],
      mid: [['104,132,180', 0.085, 1, 0.5], ['255,255,255', 0.3, 0.76, 0.5]],
      far: FAR_ON_LIGHT
    },
    white: {   // pure white pages: tinted all through
      near: [['160,182,220', 0.1, 1, 0.4]],
      mid: [['160,182,220', 0.1, 1, 0.4]],
      far: FAR_ON_LIGHT
    }
  };

  /* ---------- sprites ---------- */

  function outline(i) {
    var n = 6 + i % 3, pts = [];
    for (var k = 0; k < n; k++) {
      var a = (k + rand(-0.28, 0.28)) / n * TAU, r = rand(0.72, 1);
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
  }

  function fillOutline(c, pts, s) {
    c.beginPath();
    for (var i = 0; i <= pts.length; i++) {
      var p = pts[i % pts.length], q = pts[(i + 1) % pts.length];
      var mx = (p[0] + q[0]) / 2 * s, my = (p[1] + q[1]) / 2 * s;
      if (i) c.quadraticCurveTo(p[0] * s, p[1] * s, mx, my);
      else c.moveTo(mx, my);
    }
    c.fill();
  }

  function sprite(size, pts, passes) {
    var cv = document.createElement('canvas');
    cv.width = cv.height = size;
    var c = cv.getContext('2d');
    c.translate(size / 2, size / 2);
    passes.forEach(function (p) {
      c.fillStyle = 'rgba(' + p[0] + ',' + p[1] + ')';
      for (var i = 0; i < LAYERS; i++) {
        fillOutline(c, pts, size / 2 * (p[2] + (p[3] - p[2]) * i / (LAYERS - 1)));
      }
    });
    return cv;
  }

  function buildSprites() {
    var set = { dark: [], light: [], white: [] };
    for (var i = 0; i < SHAPES; i++) {
      var pts = outline(i);
      for (var tone in set) {
        set[tone].push({
          near: sprite(tone === 'dark' ? 8 : 16, pts, PAINT[tone].near),
          mid: sprite(24, pts, PAINT[tone].mid),
          far: sprite(64, pts, PAINT[tone].far)
        });
      }
    }
    return set;
  }

  /* ---------- flakes ---------- */

  function makeFlake(w, h) {
    var roll = Math.random();
    var big = roll >= 0.93;                                    // 7% large and out of focus
    var d = roll < 0.7 ? rand(1.6, 4) : big ? rand(15, 36) : rand(4.5, 10);
    var fall = (30 + 130 * (1 - Math.exp(-d / 6.5))) * rand(0.86, 1.14);
    return {
      x: rand(0, w), y: rand(0, h), d: d,
      kind: big ? 'far' : d > 4 ? 'mid' : 'near',
      shape: Math.random() * SHAPES | 0,
      vy: fall, vx: fall * rand(0.28, 0.42),                   // bigger falls faster, all lean right
      sway: rand(3, 9), swayRate: rand(0.4, 1.1), phase: rand(0, TAU),
      wx: 0, wy: 0, windGain: rand(0.55, 1.2),                 // velocity picked up from the cursor
      vis: 1, visMin: Math.random() < 0.45 ? rand(0.4, 0.75) : 0,
      rot: rand(0, TAU), spin: rand(-1.1, 1.1), tumble: rand(0.7, 1.9),
      alpha: big ? rand(0.3, 0.52) : d < 2.2 ? rand(0.4, 0.75) : rand(0.62, 0.92)
    };
  }

  /* ---------- mount ---------- */

  function mountSnow(opt) {
    opt = opt || {};
    var density = opt.density == null ? 1 : opt.density;
    var speed = opt.speed == null ? 1 : opt.speed;
    var windPower = opt.wind == null ? 1 : opt.wind;
    var tone = PAINT[opt.tone] ? opt.tone : 'dark', nextTone = tone, toneFade = 1;

    var cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    cv.className = 'falling-snow';
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;display:block;z-index:' +
      (opt.zIndex == null ? 33 : opt.zIndex);

    var sprites = buildSprites(), flakes = [];
    var W = 0, H = 0, dpr = 1;
    var mouse = { x: 0, y: 0, px: 0, py: 0, on: false };
    var raf = 0, last = 0, time = 0, intro = 0;
    var still = matchMedia('(prefers-reduced-motion: reduce)');

    function resize() {
      var w = innerWidth, h = innerHeight, ratio = Math.min(1.5, devicePixelRatio || 1);
      // a shorter window at the same width is usually a phone's address bar: keep the canvas
      if (w === W && h <= H && ratio === dpr) return;
      W = w; H = h; dpr = ratio;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      var n = Math.round(Math.min(380, W * H / (W < 700 ? 4200 : 4600)) * density);
      while (flakes.length < n) flakes.push(makeFlake(W, H));
      flakes.length = n;
      if (still.matches) drawStill();
    }

    function onMove(e) {
      if (e.pointerType !== 'mouse') return;
      mouse.x = e.clientX; mouse.y = e.clientY;
      if (!mouse.on) { mouse.on = true; mouse.px = mouse.x; mouse.py = mouse.y; }
    }
    function onOut(e) { if (!e.relatedTarget) mouse.on = false; }

    // Push a flake along the cursor's path, and a little outwards from it
    function blow(f, g, dt) {
      var t = clamp(((f.x - g.x) * g.dx + (f.y - g.y) * g.dy) / (g.len * g.len), 0, 1);
      var ox = f.x - g.x - g.dx * t, oy = f.y - g.y - g.dy * t;
      var dist = Math.sqrt(ox * ox + oy * oy);
      if (dist >= WIND_RADIUS) return;
      var k = dist / WIND_RADIUS; k = 1 - k * k * k;
      var out = g.speed * 0.2 / (dist + 12), ease = (1 - Math.exp(-dt / 0.09)) * k;
      f.wx += ((g.vx + ox * out) * k * f.windGain * windPower - f.wx) * ease;
      f.wy += ((g.vy + oy * out) * k * f.windGain * windPower - f.wy) * ease;
    }

    function move(f, dt, gust) {
      var m = f.d + 12, calm = Math.exp(-dt / 0.42);
      f.wx *= calm; f.wy *= calm;
      if (gust) blow(f, gust, dt);

      var wind = Math.sqrt(f.wx * f.wx + f.wy * f.wy);
      if (wind > 60) f.vis = f.visMin + (f.vis - f.visMin) * Math.exp(-dt / 0.3 * Math.min(1, wind / 380));
      else f.vis += (1 - f.vis) * (1 - Math.exp(-dt / 1.3));

      f.x += (f.vx * speed + f.wx) * dt;
      f.y += (f.vy * speed + f.wy) * dt;
      f.rot += f.spin * dt;

      if (f.y > H + m) { f.y = -m; f.x = rand(-0.1, 1) * W; f.wx = f.wy = 0; f.vis = 1; }
      if (f.y < -m) f.y = -m;
      if (f.x > W + m) f.x -= W + m * 2;
      else if (f.x < -0.1 * W - m) f.x += 1.1 * W + m * 2;
    }

    function draw(f, alpha) {
      var pale = tone !== 'dark';
      if (f.vis < 0.03 || (pale && f.d < 2.8)) return;         // specks don't read on a pale page
      var size = pale && f.kind !== 'far' ? f.d * 1.55 : f.d;
      var x = f.x + Math.sin(time * f.swayRate + f.phase) * f.sway;
      var flip = f.d > 4 ? 0.72 + 0.28 * Math.cos(time * f.tumble + f.phase) : 1;
      var c = Math.cos(f.rot) * dpr, s = Math.sin(f.rot) * dpr;
      var a = c, b = s, cc = -s * flip, d = c * flip;

      // smear along the wind direction
      var wind = Math.sqrt(f.wx * f.wx + f.wy * f.wy);
      if (wind > 12) {
        var st = 1 + Math.min(2.6, wind / 130), long = Math.pow(st, 0.72), thin = long / st;
        var ux = f.wx / wind, uy = f.wy / wind;
        var xx = ux * ux * long + uy * uy * thin;
        var yy = uy * uy * long + ux * ux * thin;
        var xy = ux * uy * (long - thin);
        a = xx * c + xy * s; b = xy * c + yy * s;
        var tmp = xx * cc + xy * d;
        d = xy * cc + yy * d; cc = tmp;
      }
      ctx.setTransform(a, b, cc, d, x * dpr, f.y * dpr);
      ctx.globalAlpha = f.alpha * alpha * f.vis;
      ctx.drawImage(sprites[tone][f.shape][f.kind], -size / 2, -size / 2, size, size);
    }

    function clear() { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }

    function drawStill() {
      tone = nextTone; toneFade = 1; clear();
      flakes.forEach(function (f) { draw(f, 1); });
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = clamp((now - last) / 1000, 0, 0.05);
      last = now; time += dt;
      intro = Math.min(1, intro + dt / 1.4);

      // fade out, swap sprites, fade back in
      if (tone !== nextTone) { toneFade -= dt / (FADE / 2); if (toneFade <= 0) { toneFade = 0; tone = nextTone; } }
      else toneFade = Math.min(1, toneFade + dt / (FADE / 2));

      var gust = null, dx = mouse.x - mouse.px, dy = mouse.y - mouse.py, len = Math.sqrt(dx * dx + dy * dy);
      if (mouse.on && dt > 0 && len > 0.5 && len < 600) {
        var v = Math.min(900, len / dt);
        gust = { x: mouse.px, y: mouse.py, dx: dx, dy: dy, len: len, speed: v, vx: dx / len * v, vy: dy / len * v };
      }
      mouse.px = mouse.x; mouse.py = mouse.y;

      clear();
      for (var i = 0; i < flakes.length; i++) { move(flakes[i], dt, gust); draw(flakes[i], intro * toneFade); }
    }

    function start() {
      cancelAnimationFrame(raf);
      if (still.matches) drawStill();                          // reduced motion: one still frame
      else { last = performance.now(); raf = requestAnimationFrame(frame); }
    }

    (opt.parent || document.body).appendChild(cv);
    resize();
    start();
    addEventListener('resize', resize);
    addEventListener('pointermove', onMove, { passive: true, capture: true });
    document.addEventListener('pointerout', onOut, { passive: true });
    still.addEventListener('change', start);

    return {
      canvas: cv,
      setTone: function (t) { if (PAINT[t]) { nextTone = t; if (still.matches) drawStill(); } },
      destroy: function () {
        cancelAnimationFrame(raf);
        removeEventListener('resize', resize);
        removeEventListener('pointermove', onMove, true);
        document.removeEventListener('pointerout', onOut);
        still.removeEventListener('change', start);
        cv.remove();
      }
    };
  }

  window.mountSnow = mountSnow;
})();
