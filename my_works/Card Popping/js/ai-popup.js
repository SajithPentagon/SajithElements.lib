/* Card popup: clicking a card in the 3D scene (js/ai-cards-3d.js) grows a white panel from the
   card's on-screen shape to the full screen, then animates in a big editorial layout:
   title split top-left / bottom-right, a huge faint word behind, a tilted dark card, text + button.
   API: window.AIDetail.open(index, rect, { getRect, onClosed, items?, label?, chip?, line? })
   items (optional): [{ a, b, mark, text, chip }] - defaults to the items in .ai-list (index.html)
   Default texts below (DEFAULT_LABEL / DEFAULT_CHIP / DEFAULT_LINE) are placeholders - change as needed. */
(() => {
  const AI_ITEMS = Array.from(document.querySelectorAll('.ai-list li')).map((li) => ({
    chip: (li.dataset.title || '').replace(/‑/g, '-'),        // the service name, plain white on the card (like the services popup)
    a: li.dataset.a || li.dataset.title || '', b: li.dataset.b || '', mark: li.dataset.mark || 'AI', text: li.dataset.text || '',
  }));
  let items = AI_ITEMS, NC = items.length;
  const DEFAULT_LABEL = 'Sample Section', DEFAULT_CHIP = 'AI', DEFAULT_LINE = 'SAMPLE CARD · LOREM IPSUM';
  let label = DEFAULT_LABEL, chip = DEFAULT_CHIP, line = DEFAULT_LINE;
  const pad = (n) => String(n).padStart(2, '0');

  const root = document.createElement('div');
  root.className = 'aid';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="aid-bg"></div>
    <canvas class="aid-field" aria-hidden="true"></canvas>
    <div class="aid-content">
      <div class="aid-top">
        <span class="aid-num"></span>
        <button type="button" class="aid-close" aria-label="Close">Close <span class="aid-x"><i class="bi bi-x-lg"></i></span></button>
      </div>
      <div class="aid-mark" aria-hidden="true"></div>
      <h2 class="aid-t aid-t1"><span></span></h2>
      <div class="aid-card-wrap" aria-hidden="true">
        <div class="aid-card">
          <div class="aid-card-brand"><img src="images/logo.svg" alt="" width="175" height="63"></div>
          <div class="aid-card-chip">AI</div>
          <div class="aid-card-line"></div>
          <div class="aid-card-sheen"></div>
        </div>
      </div>
      <h2 class="aid-t aid-t2"><span></span></h2>
      <div class="aid-foot">
        <p class="aid-desc"></p>
        <div class="aid-actions">
          <a href="#" class="aid-btn">Get started <i class="bi bi-arrow-up-right"></i></a>
          <div class="aid-nav">
            <button type="button" class="aid-prev" aria-label="Previous card"><i class="bi bi-arrow-left"></i></button>
            <button type="button" class="aid-next" aria-label="Next card"><i class="bi bi-arrow-right"></i></button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const bg = $('.aid-bg'), cardWrap = $('.aid-card-wrap'), card = $('.aid-card');
  let cur = -1, startI = -1, opts = null, busy = false, isOpen = false;

  function fill(i) {
    const it = items[i];
    $('.aid-num').textContent = label;
    $('.aid-mark').textContent = it.mark || '';
    $('.aid-t1 span').innerHTML = it.a || '';
    $('.aid-t2 span').innerHTML = it.b || '';
    $('.aid-desc').textContent = it.text || '';
    const ch = it.chip || chip;                                    // per-item chip text (services: the service name)
    $('.aid-card-chip').textContent = ch;
    $('.aid-card-chip').classList.toggle('is-word', ch.length > 3);
    $('.aid-card-line').textContent = line;
  }

  const clipOf = (r) => {
    const W = innerWidth, H = innerHeight;
    return `inset(${Math.max(0, r.top)}px ${Math.max(0, W - r.right)}px ${Math.max(0, H - r.bottom)}px ${Math.max(0, r.left)}px round ${r.radius || 18}px)`;
  };

  function open(i, rect, o) {
    if (busy || isOpen) return;
    opts = o || {};
    items = opts.items || AI_ITEMS; NC = items.length;
    if (!NC) return;
    label = opts.label || DEFAULT_LABEL; chip = opts.chip || DEFAULT_CHIP; line = opts.line || DEFAULT_LINE;
    busy = true; isOpen = true; cur = startI = i;
    fill(i);
    root.classList.remove('is-full', 'show');
    root.style.display = 'block';
    bg.style.transition = 'none';
    bg.style.clipPath = clipOf(rect);
    bg.getBoundingClientRect();                                   // commit the start shape
    bg.style.transition = '';
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('ai-detail-open');
    if (window.lenis) window.lenis.stop();
    requestAnimationFrame(() => {
      bg.style.clipPath = 'inset(0px 0px 0px 0px round 0px)';    // grow to full screen
      root.classList.add('is-full');
      startField();
      setTimeout(() => { root.classList.add('show'); busy = false; $('.aid-close').focus({ preventScroll: true }); }, 620);
    });
  }

  function close() {
    if (busy || !isOpen) return;
    busy = true;
    root.classList.remove('show');                                // content animates out
    setTimeout(() => {
      const r = opts.getRect ? opts.getRect(startI) : null;          // shrink back onto the card that was clicked
      root.classList.remove('is-full');
      bg.style.clipPath = r ? clipOf(r) : 'inset(50% 50% 50% 50% round 18px)';   // shrink back onto the card
      setTimeout(() => {
        root.style.display = 'none';
        root.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('ai-detail-open');
        if (window.lenis) window.lenis.start();
        if (opts.onClosed) opts.onClosed(startI);
        isOpen = false; busy = false;
      }, 640);
    }, 380);
  }

  // step to another card without leaving the white screen
  function step(dir) {
    if (busy || !isOpen) return;
    busy = true;
    root.classList.remove('show');
    setTimeout(() => {
      cur = (cur + dir + NC) % NC;
      fill(cur);
      if (opts.onChange) opts.onChange(cur);
      root.classList.add('show');
      busy = false;
    }, 420);
  }

  $('.aid-close').addEventListener('click', close);
  $('.aid-prev').addEventListener('click', () => step(-1));
  $('.aid-next').addEventListener('click', () => step(1));
  $('.aid-btn').addEventListener('click', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (!isOpen) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });

  // the dark card follows the mouse a little (3D tilt)
  root.addEventListener('pointermove', (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    card.style.setProperty('--rx', `${(-y * 10).toFixed(2)}deg`);
    card.style.setProperty('--ry', `${(x * 14).toFixed(2)}deg`);
  });

  /* ---------- particle field (in the spirit of antigravity.google's hero) ----------
     the whole screen is a loose grid of tiny faint dots; around the cursor a wide, wobbling ring of
     longer coloured dashes, all pointing outward, follows the mouse softly. The ring breathes like
     liquid, waves run outward through it and its colours slowly rotate round. */
  const fc = $('.aid-field'), fx = fc.getContext('2d');
  const reduceF = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let FW = 0, FH = 0, FDPR = 1, pts = [], act = 0, fRun = false;
  let pmx = -1, pmy = -1, smx = -1, smy = -1, lastMove = -1e9;
  function buildField() {
    FDPR = Math.min(devicePixelRatio || 1, 2);
    FW = innerWidth; FH = innerHeight;
    fc.width = FW * FDPR; fc.height = FH * FDPR;
    fc.style.width = FW + 'px'; fc.style.height = FH + 'px';
    const gap = FW < 768 ? 40 : 48;                                     // half as many particles (spacing × √2)
    pts = [];
    for (let y = gap / 2; y < FH + gap; y += gap) {
      for (let x = gap / 2; x < FW + gap; x += gap) {
        pts.push({
          bx: x + (Math.random() - 0.5) * gap * 0.8, by: y + (Math.random() - 0.5) * gap * 0.8,
          ox: 0, oy: 0, ph: Math.random() * 6.283, k: 0.75 + Math.random() * 0.5,
        });
      }
    }
    if (pmx < 0) { pmx = smx = FW / 2; pmy = smy = FH * 0.55; }
  }
  // brand palette round the ring (blue → purple → pink → amber → back to blue)
  const PAL = [[58, 92, 255], [138, 79, 208], [236, 72, 120], [255, 150, 60], [58, 92, 255]];
  function palAt(v) {                                                   // v in 0…1, wraps
    v = ((v % 1) + 1) % 1;
    const f = v * (PAL.length - 1), i = Math.floor(f), t = f - i, a = PAL[i], b = PAL[i + 1];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function fieldFrame(now) {
    if (!isOpen) { fRun = false; fx.clearRect(0, 0, fc.width, fc.height); return; }
    // hidden on open; shows only while the mouse is moving, fades away when it stops
    const moving = root.classList.contains('is-full') && now - lastMove < 140;
    act += ((moving ? 1 : 0) - act) * (moving ? 0.12 : 0.04);
    // the ring follows the mouse lazily: eases towards it and has a top speed, so fast moves leave it behind for a moment
    let fdx = (pmx - smx) * 0.054, fdy = (pmy - smy) * 0.054;
    const fsp = Math.hypot(fdx, fdy), FMAX = 9;
    if (fsp > FMAX) { fdx *= FMAX / fsp; fdy *= FMAX / fsp; }
    smx += fdx; smy += fdy;
    const t = now / 1000;
    fx.setTransform(FDPR, 0, 0, FDPR, 0, 0);
    fx.clearRect(0, 0, FW, FH);
    fx.lineCap = 'round';
    const R0 = Math.min(FW, FH) * 0.42, BAND = R0 * 0.36;              // ring radius and thickness
    for (const p of pts) {
      // liquid drift for every dot
      const fl1 = Math.sin(p.by * 0.011 + t * 0.9 + Math.sin(p.bx * 0.007 + t * 0.5) * 1.8);
      const fl2 = Math.cos(p.bx * 0.010 - t * 0.8 + Math.sin(p.by * 0.008 - t * 0.45) * 1.8);
      const dx = p.bx - smx, dy = p.by - smy;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d, ny = dy / d;
      const ang = Math.atan2(dy, dx);
      // wobbling ring radius (liquid edge)
      const R = R0 * (1 + 0.10 * Math.sin(3 * ang + t * 0.7) + 0.06 * Math.sin(5 * ang - t * 1.1) + 0.04 * Math.sin(2 * ang + t * 1.7));
      const q = (d - R) / BAND;
      const qi = q < 0 ? q / 2.4 : q;                                   // the band reaches much further INSIDE the ring
      const band = Math.exp(-qi * qi * 1.6);                            // 1 on the ring, fading inward (wide) and outward
      // waves running outward through the ring
      const wave = 0.5 + 0.5 * Math.sin(d * 0.045 - t * 3.2 + p.ph * 0.3);
      const push = band * (4 + 6 * wave);
      p.ox += (nx * push - p.ox) * 0.15; p.oy += (ny * push - p.oy) * 0.15;
      const x = p.bx + p.ox + fl1 * 3, y = p.by + p.oy + fl2 * 3;
      const b = band * act;
      if (b < 0.06) continue;                                           // only the ring shows - nothing around it
      const col = palAt(ang / 6.283 + t * 0.04 + 0.08 * Math.sin(t * 0.3));
      // size across the ring: grows ("zooms") towards the outer side, then the last few rows taper small
      const ss = (e0, e1, v) => { v = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return v * v * (3 - 2 * v); };
      const zoom = (0.45 + 1.05 * ss(-2.6, 0.55, q)) * (1 - 0.7 * ss(0.55, 1.35, q));
      const len = (2 + 7 * b * (0.55 + 0.45 * wave)) * p.k * 0.6 * zoom;   // short dashes
      const tw = 0.2 * Math.sin(t * 0.8 + p.ph);                        // a touch of swirl
      const ax = nx * Math.cos(tw) - ny * Math.sin(tw), ay = nx * Math.sin(tw) + ny * Math.cos(tw);
      fx.strokeStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${((0.25 + 0.75 * b) * 0.55).toFixed(3)})`;   // softer overall
      fx.lineWidth = (0.8 + 1.2 * b) * (0.7 + 0.45 * zoom) + 1;        // smaller dashes
      fx.beginPath();
      fx.moveTo(x - ax * len / 2, y - ay * len / 2);
      fx.lineTo(x + ax * len / 2, y + ay * len / 2);
      fx.stroke();
    }
    requestAnimationFrame(fieldFrame);
  }
  function startField() {
    if (reduceF || fRun) return;
    if (!pts.length || FW !== innerWidth || FH !== innerHeight) buildField();
    fRun = true; act = 0;
    requestAnimationFrame(fieldFrame);
  }
  root.addEventListener('pointermove', (e) => { pmx = e.clientX; pmy = e.clientY; lastMove = performance.now(); });
  addEventListener('resize', () => { if (isOpen) buildField(); });

  window.AIDetail = { open, close, get isOpen() { return isOpen; } };
})();
