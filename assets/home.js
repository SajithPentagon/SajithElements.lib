// The home page: everything index.html shows once the password is right. index.html holds only the password form and the
// styles; it loads assets/pages.js (the list of elements) and this file after that, never before.

document.body.insertAdjacentHTML('beforeend', `
  <!-- background "P": decorative, behind everything -->
  <div class="bg-p" aria-hidden="true">
    <svg viewBox="0 0 1000 1000" fill="none">
      <defs>
        <path id="bgPShape" fill-rule="evenodd"
          d="M190 940V60H560A320 320 0 0 1 560 700H370V940Z M370 230H540A150 150 0 0 1 540 530H370Z" />
        <clipPath id="bgPClip">
          <use href="#bgPShape" clip-rule="evenodd" />
        </clipPath>
        <pattern id="bgPLines" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
          <rect width="22" height="1.6" fill="rgba(127, 152, 255, .30)" />
        </pattern>
        <linearGradient id="bgPEdge" x1="190" y1="60" x2="880" y2="940" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#7ef0c1" />
          <stop offset=".5" stop-color="#7f98ff" />
          <stop offset="1" stop-color="#3a5cff" />
        </linearGradient>
        <filter id="bgPGlow" x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      <g clip-path="url(#bgPClip)">
        <g class="lines"><rect x="-200" y="-200" width="1400" height="1400" fill="url(#bgPLines)" /></g>
      </g>
      <use class="ring" href="#bgPShape" stroke="rgba(127, 152, 255, .22)" stroke-width="1.5" />
      <use class="ring" href="#bgPShape" stroke="rgba(127, 152, 255, .10)" stroke-width="1" transform="translate(14 14)" />
      <use class="edge" href="#bgPShape" stroke="url(#bgPEdge)" stroke-width="2.5" stroke-linecap="round" filter="url(#bgPGlow)" opacity=".75" />
      <use class="edge edge--2" href="#bgPShape" stroke="url(#bgPEdge)" stroke-width="2.5" stroke-linecap="round" filter="url(#bgPGlow)" opacity=".55" />
    </svg>
  </div>

  <header class="nav">
    <a class="brand" href="#top" aria-label="Sajith'sElements.lib home">
      <svg viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="26" y2="26">
            <stop offset="0" stop-color="#7f98ff" />
            <stop offset="1" stop-color="#3a5cff" />
          </linearGradient>
        </defs>
        <path d="M13 3 3 8.3 13 13.6l10-5.3L13 3Z" fill="url(#lg)" />
        <path d="m3 12.6 10 5.3 10-5.3" stroke="#7f98ff" stroke-width="1.7" stroke-linejoin="round" opacity=".75" />
        <path d="m3 16.9 10 5.3 10-5.3" stroke="#7f98ff" stroke-width="1.7" stroke-linejoin="round" opacity=".45" />
      </svg>
      <span>Sajith'sElements<em>.lib</em></span>
    </a>
    <nav class="pill-group" aria-label="Sections">
      <a href="#library">Library</a>
      <a class="hide-md" href="#library" data-jump="3d">3D &amp; WebGL</a>
      <a class="hide-md" href="#library" data-jump="cursor">Cursors</a>
      <a class="hide-md" href="#library" data-jump="landing">Landing</a>
    </nav>
    <div class="pill-group hide-md"><span class="count" id="navCount">— elements · offline</span></div>
  </header>

  <main id="top">
    <section class="hero" id="hero">
      <div class="hero__inner" id="heroInner">
        <div class="hero__text">
          <h1>Interactive web elements, <span>made to move</span></h1>
          <div class="hero__ctas">
            <a class="cta" href="#library">Browse the library <i aria-hidden="true">✦</i></a>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="library">
      <div class="section__head">
        <div>
          <span class="badge">Open in a new tab · copy the prompt</span>
          <h2>Elements <span>library</span></h2>
        </div>
        <div class="filters" role="group" aria-label="Filter elements">
          <button type="button" data-filter="all" aria-pressed="true">All <span class="num"
              id="allCount"></span></button>
          <button type="button" data-filter="3d" aria-pressed="false">3D &amp; WebGL</button>
          <button type="button" data-filter="scroll" aria-pressed="false">Scroll</button>
          <button type="button" data-filter="cursor" aria-pressed="false">Cursor</button>
          <button type="button" data-filter="landing" aria-pressed="false">Landing</button>
        </div>
      </div>
      <div class="grid" id="grid"></div>
      <p class="empty" id="empty" hidden>Nothing in this group yet.</p>
    </section>
  </main>

  <div class="statue-dock" id="statueDock" aria-hidden="true"><canvas></canvas></div>

  <footer>
    <span><b>Sajith'sElements<em>.lib</em></b> · every element lives in its own folder: move the folder and it still
      works.</span>
    <span id="footCount"></span>
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
`);

// ---- the library
(() => {
  const PAGES = window.SAJ_PAGES || [];
  const grid = document.getElementById('grid');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const copyIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>';

  grid.innerHTML = PAGES.map((p, i) => `
<article class="card" data-tags="${esc(p.tags.join(' '))}">
  <div class="thumb" data-src="${esc(p.href)}">
    <img src="assets/thumbs/${esc(p.slug)}.webp" alt="Screenshot of ${esc(p.title)}" loading="lazy">
    ${p.isNew ? '<span class="tag">New</span>' : ''}
    <a class="open" href="${esc(p.href)}" target="_blank" rel="noopener" aria-label="Open ${esc(p.title)} in a new tab">Open in new tab ↗</a>
    <button type="button" class="copy copy--thumb" data-i="${i}" aria-label="Copy the prompt for ${esc(p.title)}">${copyIcon}<span>Copy prompt</span></button>
    <span class="wait" aria-hidden="true"></span>
  </div>
  <div class="meta">
    <div class="meta__text">
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.desc)}</p>
      <button type="button" class="copy copy--meta" data-i="${i}" aria-label="Copy the prompt for ${esc(p.title)}">${copyIcon}<span>Copy prompt</span></button>
    </div>
    <div class="meta__side">
      <small>${esc(p.category)}</small>
    </div>
  </div>
</article>`).join('');

  const n = PAGES.length;
  document.getElementById('navCount').textContent = `${n} elements · offline`;
  document.getElementById('footCount').textContent = `${n} elements`;
  document.getElementById('allCount').textContent = n;

  /* ---- copy prompt ---- */
  const toast = document.getElementById('toast');
  let toastTimer;
  const say = msg => { toast.textContent = msg; toast.classList.add('is-on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2200); };

  // Shift + P shows / hides the Copy prompt buttons; the choice is remembered in this browser
  const PROMPTS_KEY = 'saj-show-prompts';
  try { if (localStorage.getItem(PROMPTS_KEY) === '1') document.body.classList.add('show-prompts'); } catch (_) {}
  addEventListener('keydown', e => {
    if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.code !== 'KeyP') return;
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    const on = document.body.classList.toggle('show-prompts');
    try { localStorage.setItem(PROMPTS_KEY, on ? '1' : '0'); } catch (_) {}
    say(on ? 'Copy prompt buttons shown (Shift + P to hide)' : 'Copy prompt buttons hidden (Shift + P to show)');
  });
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) { }
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) { }
    ta.remove(); return ok;
  }
  grid.addEventListener('click', async e => {
    const b = e.target.closest('.copy'); if (!b) return;
    const p = PAGES[+b.dataset.i];
    const ok = await copyText(p.prompt);
    const label = b.querySelector('span');
    b.classList.toggle('is-done', ok);
    label.textContent = ok ? 'Copied ✓' : 'Copy failed';
    say(ok ? `Prompt for “${p.title}” copied` : 'Could not copy. Your browser blocked the clipboard.');
    setTimeout(() => { b.classList.remove('is-done'); label.textContent = 'Copy prompt'; }, 1800);
  });

  /* ---- filters ---- */
  const buttons = [...document.querySelectorAll('.filters button')];
  const empty = document.getElementById('empty');
  function filter(tag) {
    buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.filter === tag)));
    let shown = 0;
    grid.querySelectorAll('.card').forEach(c => {
      const on = tag === 'all' || c.dataset.tags.split(' ').includes(tag);
      c.hidden = !on; shown += on;
    });
    empty.hidden = shown > 0;
  }
  buttons.forEach(b => b.addEventListener('click', () => filter(b.dataset.filter)));
  document.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', () => filter(a.dataset.jump)));

  /* ---- live preview on hover ----
     Cards show a light screenshot. Hovering a card loads that page live inside it straight away
     (an iframe scaled from 1440×900). HOVER_DELAY adds a wait in ms if you ever want one (a bar fills
     along the bottom while waiting). Only ONE live page exists at a time and it is removed when you
     leave, so the index never runs several heavy WebGL pages at once. Pages marked "preview": false
     in pages.json and touch screens keep the screenshot only. */
  const HOVER_DELAY = 0;
  const AUTOSCROLL_DELAY = 1200;   // ms the preview stays at the top (intro plays) before it starts scrolling
  document.documentElement.style.setProperty('--wait', HOVER_DELAY + 'ms');
  const thumbs = [...grid.querySelectorAll('.thumb')];
  const ro = new ResizeObserver(es => { for (const e of es) e.target.style.setProperty('--s', e.contentRect.width / 1440); });
  thumbs.forEach(t => ro.observe(t));

  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let live = null, intent = 0;
  function stopLive() {
    clearTimeout(intent);
    if (!live) return;
    live.classList.remove('is-live', 'is-loading');
    live.querySelector('iframe')?.remove();
    live = null;
  }
  function startLive(t) {
    if (live === t) return;
    stopLive();
    live = t;
    t.classList.add('is-loading');
    const f = document.createElement('iframe');
    f.title = 'Live preview (scroll and interact inside; use the Open button to open it)';
    f.tabIndex = -1;                                // keyboard users open pages with the button
    f.addEventListener('load', () => setTimeout(() => {
      if (live !== t) return;
      t.classList.remove('is-loading'); t.classList.add('is-live');
      // pages scroll themselves slowly (script added by build-pages.py); a wheel, click or key inside stops it
      const mode = PAGES[thumbs.indexOf(t)]?.autoscroll;   // see build-pages.py: false | "wheel" | (default) scroll
      if (mode !== false) f.contentWindow?.postMessage({ saj: 'autoscroll', on: true, delay: AUTOSCROLL_DELAY, mode }, '*');
    }, 600));
    f.src = t.dataset.src;
    t.prepend(f);
  }
  if (canHover && !reduce) {
    thumbs.forEach((t, i) => {
      if (PAGES[i].preview === false) { t.classList.add('no-live'); return; }
      t.classList.add('has-live');
      t.addEventListener('pointerenter', () => {
        clearTimeout(intent);
        if (live === t) return;
        if (!HOVER_DELAY) { startLive(t); return; }
        void t.offsetWidth;                       // restart the bar from empty
        t.classList.add('is-waiting');
        intent = setTimeout(() => { t.classList.remove('is-waiting'); startLive(t); }, HOVER_DELAY);
      });
      t.addEventListener('pointerleave', () => {
        clearTimeout(intent);
        t.classList.remove('is-waiting');
        if (live === t) stopLive();
      });
    });
    // leaving the tab or scrolling the card away also stops it
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopLive(); });
    const away = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting && e.target === live) stopLive(); }));
    thumbs.forEach(t => away.observe(t));
  }
})();

// ---- corner statue: three.js (local copy) + the model embedded in assets/statue.js, both loaded after the page.
// It stays in the bottom-left corner of the screen and turns as the page scrolls; drag it to spin it.
(() => {
  const dock = document.getElementById('statueDock');
  if (!dock) return;
  const load = src => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = fail; document.body.appendChild(s); });
  const start = () => load('assets/vendor/three.min.js').then(() => load('assets/statue.js')).then(init).catch(err => { console.warn('Corner statue could not load:', err); dock.remove(); });
  if (document.readyState === 'complete') setTimeout(start, 50); else addEventListener('load', () => setTimeout(start, 50));

  function init() {
    const T = window.THREE, D = window.SAJ_STATUE;
    if (!T || !D) return dock.remove();
    const canvas = dock.querySelector('canvas');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 1, 0.01, 50);

    // decode an embedded mesh: positions (uint16, bbox-quantized), uvs (uint16), normals (int16), indices
    function decode(D) {
      const bin = atob(D.bin), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const raw = bytes.buffer;
      const nv = D.nv; let o = 0;
      const qp = new Uint16Array(raw, o, nv * 3); o += nv * 6;
      const quv = new Uint16Array(raw, o, nv * 2); o += nv * 4;
      const qn = new Int16Array(raw, o, nv * 3); o += nv * 6; o += (4 - o % 4) % 4;
      const idx = D.idx32 ? new Uint32Array(raw, o, D.ni) : new Uint16Array(raw, o, D.ni);
      const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), nor = new Float32Array(nv * 3);
      for (let i = 0; i < nv * 3; i++) {
        const k = i % 3;
        pos[i] = D.min[k] + qp[i] / 65535 * (D.max[k] - D.min[k]);
        nor[i] = qn[i] / 32767;
      }
      for (let i = 0; i < nv * 2; i++) uv[i] = quv[i] / 65535;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(nor, 3));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setIndex(new T.BufferAttribute(idx, 1));
      return g;
    }
    const geo = decode(D);
    window.SAJ_STATUE = null;   // free the embedded text
    geo.computeBoundingBox();
    const centre = geo.boundingBox.getCenter(new T.Vector3());
    geo.translate(-centre.x, -centre.y, -centre.z);   // the HD mesh gets the same shift, so the swap doesn't jump
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new T.Vector3());

    const img = new Image();
    const tex = new T.Texture(img);
    tex.colorSpace = T.SRGBColorSpace; tex.flipY = false;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, side: T.DoubleSide });
    const statue = new T.Mesh(geo, mat);
    statue.scale.setScalar(1.5 / Math.max(size.y, size.x * 1.2));
    const pivot = new T.Group(); pivot.add(statue); scene.add(pivot);

    scene.add(new T.HemisphereLight(0xe6ecff, 0x0a1747, 1.3));
    const key = new T.DirectionalLight(0xffffff, 2.2); key.position.set(-2, 3, 3); scene.add(key);
    const rim = new T.DirectionalLight(0x5b7bff, 2.6); rim.position.set(3, 1, -2.5); scene.add(rim);
    const fill = new T.DirectionalLight(0x9fb4ff, 0.6); fill.position.set(2, -1, 3); scene.add(fill);

    // the canvas is VIEW_H world units tall; the plinth stands on its bottom edge
    const VIEW_H = 1.6;
    const halfH = size.y * statue.scale.y / 2;
    const baseY = -VIEW_H / 2 + halfH;
    function layout() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.position.set(0, 0, VIEW_H / (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))));
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);   // draw right away: resizing clears the canvas, so it would blink while growing
      kick();
    }

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const START_YAW = -2.2;                // resting angle: face looking forward-left, carved city side showing
    const SCROLL_TURN = 0.004;             // rad turned per px the page scrolls
    const DRAG_TURN = 0.012;               // rad per px dragged
    let rot = START_YAW, last = performance.now(), raf = 0;
    let dragYaw = 0, dragPitch = 0, yawVel = 0, dragging = false, px = 0, py = 0, lastDragT = 0;
    let downX = 0, downY = 0, spin = 0, spinStart = -1;
    const AUTO_TURN = 0.35;                // rad per second it keeps turning by itself (paused while dragged)
    let autoYaw = 0;
    const SPIN_TIME = 3;                   // seconds for the one full turn after a click
    function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    layout(); addEventListener('resize', layout);
    new ResizeObserver(layout).observe(dock);
    addEventListener('scroll', kick, { passive: true });

    // drag to rotate (left/right spins, up/down tilts), with a little momentum on release
    dock.addEventListener('pointerdown', e => {
      dragging = true; px = downX = e.clientX; py = downY = e.clientY; yawVel = 0; lastDragT = performance.now();
      dock.setPointerCapture(e.pointerId); dock.classList.add('dragging'); kick();
    });
    dock.addEventListener('pointermove', e => {
      if (!dragging) return;
      const now = performance.now(), dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY;
      dragYaw += dx * DRAG_TURN;
      dragPitch = Math.max(-0.5, Math.min(0.5, dragPitch + dy * DRAG_TURN * 0.6));
      yawVel = dx * DRAG_TURN / Math.max(8, now - lastDragT) * 1000; lastDragT = now;
    });
    const endDrag = () => { dragging = false; dock.classList.remove('dragging'); if (performance.now() - lastDragT > 80) yawVel = 0; };
    // a click (not a drag): grow to 600px tall and turn once by itself; click again to shrink back
    dock.addEventListener('pointerup', e => {
      endDrag();
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const grow = !dock.classList.contains('big');
      dock.classList.toggle('big', grow);
      clearTimeout(shrinkTimer); clearTimeout(grownTimer); grown = false;
      if (grow) grownTimer = setTimeout(onGrown, reduce ? 0 : SPIN_TIME * 1000);
      if (grow && !reduce) { spinStart = performance.now(); kick(); }
      if (grow) setTimeout(loadHD, reduce ? 0 : SPIN_TIME * 1000 + 100);   // after the animation, so loading never stutters it
    });
    // zoom out: only once it has finished growing, and only after 2 seconds with the mouse off it
    // (coming back over it cancels the countdown). The click itself never starts the countdown.
    const SHRINK_AFTER = 2000;
    let shrinkTimer = 0, grownTimer = 0, grown = false, mouseX = -1, mouseY = -1;
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouseX = e.clientX; mouseY = e.clientY; } }, { passive: true });
    const mouseOver = () => { const r = dock.getBoundingClientRect(); return mouseX >= r.left && mouseX <= r.right && mouseY >= r.top && mouseY <= r.bottom; };
    function countdown() {
      clearTimeout(shrinkTimer);
      shrinkTimer = setTimeout(() => {
        if (grown && !dragging && !mouseOver()) { dock.classList.remove('big'); grown = false; }
      }, SHRINK_AFTER);
    }
    function onGrown() { grown = true; if (!mouseOver()) countdown(); }
    dock.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && grown) countdown(); });
    dock.addEventListener('pointerenter', () => clearTimeout(shrinkTimer));

    // the corner copy is a light version; the first time it grows, the detailed version (more triangles,
    // 4096px texture: assets/statue-hd.js) loads and replaces it
    let hdState = 0;
    function loadHD() {
      if (hdState) return; hdState = 1;
      load('assets/statue-hd.js').then(() => {
        const H = window.SAJ_STATUE; window.SAJ_STATUE = null;
        if (!H) return;
        const hdImg = new Image();
        hdImg.onload = () => {
          const g = decode(H);
          g.translate(-centre.x, -centre.y, -centre.z);
          const hdTex = new T.Texture(hdImg);
          hdTex.colorSpace = T.SRGBColorSpace; hdTex.flipY = false; hdTex.anisotropy = tex.anisotropy;
          hdTex.needsUpdate = true;
          statue.geometry.dispose(); tex.dispose();
          statue.geometry = g; mat.map = hdTex; mat.needsUpdate = true;
          hdState = 2; kick();
        };
        hdImg.src = H.tex;
      }).catch(err => console.warn('HD statue could not load:', err));
    }
    dock.addEventListener('pointercancel', endDrag);

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const ease = k => 1 - Math.exp(-dt * k);
      if (!dragging) {
        dragYaw += yawVel * dt; yawVel *= Math.exp(-dt * 3);
        dragPitch += (0 - dragPitch) * ease(1.5);
      }
      const target = START_YAW + (reduce ? 0 : scrollY * SCROLL_TURN);
      rot += (target - rot) * ease(7);
      if (!dragging && !reduce) autoYaw = (autoYaw + AUTO_TURN * dt) % (Math.PI * 2);
      if (spinStart >= 0) {
        const t = Math.min(1, (now - spinStart) / 1000 / SPIN_TIME);
        spin = Math.PI * 2 * (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);   // ease in-out
        if (t >= 1) { spin = 0; spinStart = -1; }   // a full turn ends where it started
      }
      pivot.position.set(0, baseY, 0);
      pivot.rotation.set(dragPitch, rot + dragYaw + spin + autoYaw, 0);
      renderer.render(scene, camera);
      const moving = Math.abs(target - rot) > 0.0005 || dragging || Math.abs(yawVel) > 0.001 || Math.abs(dragPitch) > 0.001 || spinStart >= 0 || !reduce;   // auto-rotation keeps it going (the browser pauses it in background tabs)
      if (moving) raf = requestAnimationFrame(frame);
    }
    img.onload = () => { tex.needsUpdate = true; dock.classList.add('ready'); kick(); };
    img.src = D.tex;
  }
})();
