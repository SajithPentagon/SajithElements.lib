/* Rio hero - standalone script
   Part 1: heading intro + pinned scroll (pills grow between the words)  - from assets/js/animations.js
   Part 2: 3D photo wheel (intro stack -> ring, drag, mouse tilt)      - from assets/js/hero-slider.js */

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

  // ---------------------------------------------------------------- hero intro
  var heroLines = document.querySelectorAll('[data-hero-line]');
  if (heroLines.length) {
    // On the homepage the photo ring plays its intro first (stacked → spread out);
    // the header and banner text follow once it is done ('rio:ring-ready').
    var tl = gsap.timeline({ paused: root.classList.contains('intro-hold'), delay: 0.15 });
    tl.to(heroLines, { transform: 'translateY(0%)', duration: 1.3, ease: EASE, stagger: 0.12 })
      .to('[data-hero-in]', { opacity: 1, y: 0, transform: 'none', duration: 1, ease: EASE, stagger: 0.1 }, '-=0.9');
    if (tl.paused()) {
      var go = function () { root.classList.remove('intro-hold'); tl.play(); };
      document.addEventListener('rio:ring-ready', go, { once: true });
      setTimeout(go, 5500);   // safety net
    }
  }

  // ---------------------------------------------------------------- hero: pinned, circles grow between words
  // The hero stays fixed while the user scrolls; each circle opens (width 0 → letter
  // height) pushing the words apart. When the last one is full size the pin releases.
  var heroEl = document.querySelector('[data-hero]');
  var dots = heroEl ? heroEl.querySelectorAll('[data-hero-dot]') : [];
  if (ST && dots.length) {
    var hdr = document.querySelector('[data-header]');
    var hdrTheme = hdr ? hdr.getAttribute('data-header-theme') : null;
    var dome = heroEl.querySelector('[data-hero-dome]');
    var domeVid = dome && dome.querySelector('video');
    var grow = gsap.timeline({
      defaults: { duration: 1.4 },
      scrollTrigger: {
        trigger: heroEl,
        start: 'top top',
        end: '+=' + (dots.length * 70 + (dome ? 110 : 0)) + '%',
        pin: true,
        scrub: 1.4,            // eases the timeline toward the scroll position (no jitter)
        invalidateOnRefresh: true,
        onUpdate: function (self) {
          if (!dome || grow.labels.domeFull == null) return;
          var t = self.progress * grow.duration();
          // the video inside the dome: make sure it is loaded and playing as the dome rises
          if (domeVid && t > grow.labels.domeUp - 0.6) {
            if (!domeVid.getAttribute('src')) domeVid.src = domeVid.getAttribute(innerWidth < 768 ? 'data-src-sm' : 'data-src-lg');
            if (domeVid.paused) { domeVid.muted = true; var pp = domeVid.play(); if (pp && pp.catch) pp.catch(function () {}); }
          }
          // white header once the dome fills the top of the screen
          if (hdr) hdr.setAttribute('data-header-theme', t > grow.labels.domeFull - 0.35 ? 'dark' : hdrTheme);
        },
      },
    });
    Array.prototype.forEach.call(dots, function (d, i) {
      var isEnd = d.classList.contains('hero-dot--end');
      var box = d.querySelector('.hero-dot__img');
      var media = box.querySelector('img, video');
      var at = i * 0.6;        // generous overlap so the three openings flow into each other
      grow
        // the slot opens, gently pushing the words apart
        .to(d, { width: '1.55em', marginRight: isEnd ? 0 : '0.22em', marginLeft: isEnd ? '0.2em' : 0, ease: 'sine.inOut' }, at)
        // the pill fades/scales in from 60% (no overshoot)
        .to(box, { opacity: 1, scale: 1, ease: 'sine.out', duration: 1.2 }, at + 0.15)
        // the photo/video inside settles from a soft zoom
        .fromTo(media, { scale: 1.35 }, { scale: 1, ease: 'sine.out', duration: 1.6 }, at + 0.1);
    });
    grow.to({}, { duration: 0.5 }); // short hold with every pill open

    // Dome: a very big circle (with the banner video playing inside it) waits just below the
    // buttons; once the pills have opened it rises with the scroll until it fills the screen.
    // It is a full-hero layer clipped by clip-path: circle(R at 50% cy).
    if (dome) {
      var heroTitle = heroEl.querySelector('.home-hero__title');
      var ctas = heroEl.querySelector('.home-hero__ctas');
      var radius = function () { return Math.max(innerWidth * 2.36, 1600) / 2; };
      var startCy = function () {   // circle top sits 36px below the buttons
        var h = heroEl.getBoundingClientRect(), c = ctas.getBoundingClientRect();
        var cy = (gsap.getProperty(ctas, 'y') || 0);
        return c.bottom - cy - h.top + 36 + radius();
      };
      var clip = function (cy) { return 'circle(' + Math.round(radius()) + 'px at 50% ' + Math.round(cy) + 'px)'; };
      var placeDome = function () { gsap.set(dome, { clipPath: clip(startCy()) }); };
      placeDome();
      window.addEventListener('load', placeDome);

      grow.addLabel('domeUp')
        .fromTo(heroEl.querySelectorAll('.home-hero__copy .lead, .home-hero__ctas, .home-hero__controls'),
          { opacity: 1 }, { opacity: 0, ease: 'none', duration: 0.5, immediateRender: false }, 'domeUp')
        .fromTo(dome,
          { clipPath: function () { return clip(startCy()); } },
          { clipPath: function () { return clip(heroEl.offsetHeight / 2); }, ease: 'power2.inOut', duration: 2, immediateRender: false }, 'domeUp')
        .fromTo(heroTitle, { color: '#101010' }, { color: '#ffffff', ease: 'none', duration: 0.35, immediateRender: false }, 'domeUp+=0.45')
        .fromTo(heroTitle.querySelectorAll('em'), { color: '#2A367D' }, { color: '#b9c4ff', ease: 'none', duration: 0.35, immediateRender: false }, 'domeUp+=0.45')
        .fromTo(heroEl.querySelector('.home-hero__copy .eyebrow'), { color: '#2A367D' }, { color: 'rgba(255,255,255,.8)', ease: 'none', duration: 0.35, immediateRender: false }, 'domeUp+=0.45')
        .addLabel('domeFull')
        .to({}, { duration: 0.6 }); // hold on the full-screen video, then the page scrolls on
    }
  }
})();


/* ---------------------------------------------------------------------
   3D photo ring over the banner video (inside the hero dome).
   Cards orbit on a tilted ellipse: front cards are larger, lower and sharp,
   back cards smaller, higher, faded and blurred. Scrolling spins it faster.
   --------------------------------------------------------------------- */
(function () {
  'use strict';
  var ring = document.querySelector('[data-dome-ring]');
  if (!ring) return;
  var cards = Array.prototype.slice.call(ring.querySelectorAll('.dome-ring__card'));
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var N = cards.length, TAU = Math.PI * 2;

  var spread = document.documentElement.classList.contains('intro-hold') && !reduced ? 0 : 1;   // 0 = stacked in the centre, 1 = on the ring
  var base = 0, vel = 0, flex = 0, lastY = window.scrollY, lastT = 0, running = false, raf = 0;
  // mouse: cards near the cursor tilt towards it, lift and get pushed aside a little
  var mouse = { x: 0, y: 0, tx: 0, ty: 0, on: false, nx: 0, ny: 0, tnx: 0, tny: 0, seen: false };
  var zero = function () { return 0; };
  var hover = cards.map(zero);                    // smoothed 0..1 "near the cursor" per card
  var tX = cards.map(zero), tY = cards.map(zero); // smoothed per-card tilt (deg)
  var maxHover = 0;
  var RADIUS = 340;
  if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    var host = ring.closest('[data-hero]') || ring;
    host.addEventListener('pointermove', function (e) {
      var r = ring.getBoundingClientRect();
      mouse.tx = e.clientX - r.left; mouse.ty = e.clientY - r.top;
      if (!mouse.seen) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.seen = true; }
      // -1..1 across the banner: the whole ring tilts to that side
      mouse.tnx = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1));
      mouse.tny = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
      mouse.on = true;
    });
    host.addEventListener('pointerleave', function () { mouse.on = false; mouse.tnx = 0; mouse.tny = 0; });
  }

  // drag / swipe the ring: the spin follows the pointer, then coasts on with momentum
  var drag = { on: false, moved: false, id: null, x: 0, y: 0, lastX: 0, lastT: 0, v: 0 };
  (function () {
    var host = ring.closest('[data-hero]') || ring;
    host.style.touchAction = 'pan-y';
    host.classList.add('is-ring-draggable');
    var skip = function (t) { return t.closest && t.closest('a, button, input, textarea, select, .site-header'); };
    host.addEventListener('dragstart', function (e) { if (!skip(e.target)) e.preventDefault(); });
    host.addEventListener('pointerdown', function (e) {
      if (spread < 1 || (e.pointerType === 'mouse' && e.button !== 0) || skip(e.target)) return;
      drag.on = true; drag.moved = false; drag.id = e.pointerId;
      drag.x = drag.lastX = e.clientX; drag.y = e.clientY; drag.lastT = performance.now(); drag.v = 0;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag.on || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.on = false; return; }   // vertical: let the page scroll
        if (Math.abs(dx) < 6) return;
        drag.moved = true; host.classList.add('is-ring-dragging');
      }
      var now = performance.now(), step = (e.clientX - drag.lastX) * (TAU / Math.max(600, ring.clientWidth * 1.4));
      base += step;
      drag.v = step / Math.max(8, now - drag.lastT) * 16;   // radians per frame, for the throw
      drag.lastX = e.clientX; drag.lastT = now;
      vel = 0;
      if (!running) render();
    });
    var end = function (e) {
      if (!drag.on || (e && e.pointerId !== drag.id)) return;
      drag.on = false; host.classList.remove('is-ring-dragging');
      if (drag.moved) vel = Math.max(-0.12, Math.min(0.12, performance.now() - drag.lastT < 80 ? drag.v : 0));   // fling
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    host.addEventListener('click', function (e) { if (drag.moved) { e.preventDefault(); e.stopPropagation(); drag.moved = false; } }, true);
  })();

  function render() {
    var w = ring.clientWidth, h = ring.clientHeight;
    // ease the pointer so nothing jumps
    mouse.x += (mouse.tx - mouse.x) * 0.24; mouse.y += (mouse.ty - mouse.y) * 0.24;
    mouse.nx += (mouse.tnx - mouse.nx) * 0.11; mouse.ny += (mouse.tny - mouse.ny) * 0.11;
    maxHover = 0;
    var small = w < 768;
    var rx = Math.min(w * 0.46, 720), ry = h * (small ? 0.25 : 0.3);
    var cy = h * (small ? 0.1 : -0.03); // ring sits just under the banner buttons (lower on phones, where the copy fills more of the screen)
    for (var i = 0; i < N; i++) {
      var a = base + i * TAU / N;
      var sin = Math.sin(a), cos = Math.cos(a);
      var depth = (cos + 1) / 2;                 // 0 = back, 1 = front
      var x = sin * rx, y = cy + cos * ry * (cos < 0 ? 0.4 : 1);   // back half rises much less
      var sc = 0.42 + depth * 0.63;
      var c = cards[i];

      // mouse influence: front cards near the cursor turn to face it and lift
      var inf = 0, dx = 0, dy = 0;
      if (mouse.on) {
        dx = mouse.x - (w / 2 + x); dy = mouse.y - (h / 2 + y);
        var d = Math.sqrt(dx * dx + dy * dy);
        inf = Math.max(0, 1 - d / RADIUS); inf = inf * inf * (3 - 2 * inf) * Math.pow(depth, 1.5); // smoothstep
      }
      hover[i] += (inf - hover[i]) * 0.15;
      var hv = hover[i];
      if (hv > maxHover) maxHover = hv;
      // tilt toward the cursor (clamped), eased per card like a soft spring
      var nX = Math.max(-1, Math.min(1, dx / 180)), nY = Math.max(-1, Math.min(1, dy / 220));
      tY[i] += (nX * 22 * hv - tY[i]) * 0.18;
      tX[i] += (-nY * 18 * hv - tX[i]) * 0.18;
      // whole ring leans to the side the mouse is on (stronger for nearer cards)
      var side = 0.35 + depth * 0.65;
      var mx = mouse.nx * 26 * side, my = mouse.ny * 12 * side - hv * 18;   // parallax + lift

      // base tilt: lean with the ring + tipped back a little, plus springy flex and mouse tilt
      var rotY = Math.atan2(sin, cos) * 180 / Math.PI * 0.12 + flex * (0.6 + depth * 0.4) + tY[i] + mouse.nx * 10 * side;
      var rotX = 6 - cos * 4 + tX[i] - mouse.ny * 6 * side;
      var rotZ = flex * -0.12 * cos + sin * -3 + mouse.nx * -2 * side;
      var op = 0.1 + Math.pow(depth, 2.2) * 0.9;   // back .1, sides faint, front 1
      var bl = depth < 0.8 ? Math.pow((0.8 - depth) / 0.8, 1.3) * 10 : 0;
      var scl = sc * (1 + hv * 0.12), px = x + mx, py = y + my;
      if (spread < 1) {
        // intro: from one exact stack in the centre (only the top photo shows, large) out to the ring
        var e = spread, k = 1 - e;
        px = px * e; py = py * e;
        rotX *= e; rotY *= e; rotZ *= e;
        scl = scl * e + k * 1.1;
        op = op * e + k; bl *= e;
      }
      c.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) perspective(1000px) rotateX(' + rotX.toFixed(2) + 'deg) rotateY(' + rotY.toFixed(2) + 'deg) rotateZ(' + rotZ.toFixed(2) + 'deg) scale(' + scl.toFixed(3) + ')';
      c.style.opacity = op.toFixed(3);
      // no shadow while stacked; it fades in as the cards spread out
      c.style.boxShadow = spread < 1 ? '0 26px 50px -22px rgba(16, 22, 60, ' + (0.45 * Math.max(0, spread * 1.6 - 0.6)).toFixed(3) + ')'
        : (hv > 0.02 ? '0 ' + (26 + hv * 24).toFixed(0) + 'px ' + (50 + hv * 30).toFixed(0) + 'px -22px rgba(16, 22, 60, ' + (0.45 + hv * 0.2).toFixed(3) + ')' : '');
      c.style.filter = bl > 0.05 ? 'blur(' + bl.toFixed(1) + 'px)' : 'none';
      c.style.zIndex = String(spread < 1 ? Math.round((1 - spread) * (200 + i) + spread * depth * 100) : Math.round(depth * 100 + hv * 20));
    }
  }
  function tick(t) {
    var dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0.016;
    lastT = t;
    var y = window.scrollY, dy = y - lastY; lastY = y;
    vel += dy * 0.00015;                           // scrolling pushes the ring round
    vel *= 0.92;
    base += 0.03 * dt * (1 - Math.min(1, maxHover) * 0.9) + vel;   // very slow drift; nearly stops under the cursor
    // cards flex with the spin speed and spring back when it settles
    var target = Math.max(-28, Math.min(28, vel * 9000));
    flex += (target - flex) * 0.08;
    render();
    raf = running ? requestAnimationFrame(tick) : 0;
  }
  function start() { if (!running) { running = true; lastT = 0; lastY = window.scrollY; raf = requestAnimationFrame(tick); } }
  function stop() { running = false; }

  render();
  window.addEventListener('resize', render);
  if (spread >= 1) document.documentElement.classList.add('ring-spread');
  if (reduced) return;

  // intro: hold the stack a moment once the photos are in, then spread out to the ring
  if (spread < 1) {
    var begun = false, t0 = performance.now();
    var begin = function () {
      if (begun) return;
      var wait = 250 - (performance.now() - t0);
      if (wait > 0) { setTimeout(begin, wait); return; }
      begun = true;
      // fade the stack in (CSS) - after the hidden state has been painted, so it never pops
      requestAnimationFrame(function () { requestAnimationFrame(function () { document.documentElement.classList.add('ring-in'); }); });
      setTimeout(function () {
        document.documentElement.classList.add('ring-spread');   // banner gradient grows with the spread
        var t0 = performance.now(), DUR = 1900;
        (function step(now) {
          var p = Math.min(1, (now - t0) / DUR);
          spread = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;   // easeInOutCubic
          if (!running) render();
          if (p < 1) requestAnimationFrame(step);
          else document.dispatchEvent(new CustomEvent('rio:ring-ready'));
        })(t0);
        // the header and text start a touch before the cards settle
        setTimeout(function () { document.dispatchEvent(new CustomEvent('rio:ring-ready')); }, DUR - 500);
      }, 1500);
    };
    var imgs = cards.map(function (c) { return c.querySelector('img'); });
    var left = imgs.length;
    imgs.forEach(function (im) {
      if (im.complete) { if (--left === 0) begin(); }
      else { im.addEventListener('load', function () { if (--left === 0) begin(); }); im.addEventListener('error', function () { if (--left === 0) begin(); }); }
    });
    setTimeout(begin, 1800);   // don't wait forever for slow photos
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { en[0].isIntersecting && !document.hidden ? start() : stop(); }).observe(ring.closest('[data-hero]') || ring);
  } else start();
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (window.scrollY < (ring.closest('[data-hero]') || ring).offsetHeight * 3) start(); });
})();
