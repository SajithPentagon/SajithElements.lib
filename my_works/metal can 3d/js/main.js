/* =========================================================
   3D Beer Can — scroll-driven Three.js scene
   Section 1 (hero)  : can on the right, spinning
   Section 2 (story) : can travels to the left, keeps spinning
   Section 3 (lineup): can joins 3 more cans in a row of 4
   Section 4 (tray)  : a wooden 9-cell tray rises, the 4 cans move into it
   ========================================================= */
(function () {
  'use strict';

  // ---------- Flavors: edit these to change the 4 cans ----------
  const BRAND = 'luppa';
  const FLAVORS = [
    { name: 'Lager Rossa', sub: 'RED LAGER · MALTY & CRISP',     base: '#d8261c', stripe: '#f6e6d2', text: '#f6e6d2', abv: '5.2% vol' },
    { name: 'Pils Dorata', sub: 'GOLDEN PILSNER · FLORAL HOPS',  base: '#f0ad17', stripe: '#fff3d6', text: '#2b1a04', abv: '4.8% vol' },
    { name: 'IPA Verde',   sub: 'INDIA PALE ALE · CITRUS PINE',  base: '#2c9a58', stripe: '#f1edd6', text: '#f1edd6', abv: '6.5% vol' },
    { name: 'Stout Notte', sub: 'DRY STOUT · COCOA & COFFEE',    base: '#1c1e3e', stripe: '#e8d6b0', text: '#e8d6b0', abv: '5.8% vol' },
  ];

  // Spin per can: dir 1 = turns right, -1 = turns left; speed in radians/second (slow)
  const SPIN = [
    { dir: 1,  speed: 0.35 },
    { dir: -1, speed: 0.22 },
    { dir: 1,  speed: 0.28 },
    { dir: -1, speed: 0.4 },
  ];

  // Background colour per section (hero, story, lineup, tray)
  const BG = ['#0b1a4a', '#0d1f58', '#081238', '#0a1646'];

  // ---------- Helpers ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mixColor = (c1, c2, t) => {
    const a = hexToRgb(c1), b = hexToRgb(c2);
    return `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(',')})`;
  };
  // Deterministic random so every can gets the same droplet pattern per seed
  const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // ---------- Renderer / scene / camera ----------
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 14);

  // ---------- Studio environment (for metal reflections) ----------
  function makeEnvironment() {
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(
      new THREE.BoxGeometry(30, 30, 30),
      new THREE.MeshBasicMaterial({ color: 0x2a2d35, side: THREE.BackSide })
    ));
    const softbox = (w, h, pos, intensity, tint = 0xffffff) => {
      const c = new THREE.Color(tint).multiplyScalar(intensity);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
      m.position.set(...pos);
      m.lookAt(0, 0, 0);
      env.add(m);
    };
    softbox(5, 16, [-9, 1, 5], 7);            // big key strip, left
    softbox(3, 16, [9, 0, -1], 5);            // rim strip, right
    softbox(14, 4, [0, 11, 0], 3);            // top light
    softbox(3, 12, [3, 0, 10], 2.5);          // front fill
    softbox(10, 3, [0, -10, 2], 0.8, 0x99aaff);// cool bounce from below
    const pmrem = new THREE.PMREMGenerator(renderer);
    const tex = pmrem.fromScene(env, 0.035).texture;
    pmrem.dispose();
    return tex;
  }
  scene.environment = makeEnvironment();

  // ---------- Lights ----------
  scene.add(new THREE.AmbientLight(0xffffff, 0.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.1);
  key.position.set(-4, 5, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.03;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbfd0ff, 1.4);
  rim.position.set(5, 2, -6);
  scene.add(rim);

  // ---------- Label texture (drawn with canvas 2D) ----------
  // The body is 2π wide (radius 1) and 2.9 tall → keep the same aspect ratio
  const LW = 2048, LH = Math.round(2048 * 2.9 / (Math.PI * 2));

  function drawLabel(f, seed) {
    const c = document.createElement('canvas');
    c.width = LW; c.height = LH;
    const g = c.getContext('2d');
    const cx = LW / 2; // front of the can

    // Base colour with a subtle vertical tone
    const grad = g.createLinearGradient(0, 0, 0, LH);
    grad.addColorStop(0, f.base);
    grad.addColorStop(1, mixColor(f.base, '#000000', 0.12));
    g.fillStyle = grad;
    g.fillRect(0, 0, LW, LH);

    // Awning stripes with scalloped edge (like the sample)
    const top = 40, band = 150, n = 26, sw = LW / n;
    g.fillStyle = f.stripe;
    g.fillRect(0, top - 16, LW, 8);
    for (let i = 0; i < n; i += 2) {
      const x = i * sw;
      g.fillRect(x, top, sw, band);
      g.beginPath();
      g.arc(x + sw / 2, top + band, sw / 2, 0, Math.PI);
      g.fill();
    }

    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = f.text;

    // Brand wordmark
    g.font = '800 250px Poppins, "Arial Black", sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '-6px';
    g.fillText(BRAND, cx, 520);

    // Flavor name
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.font = '400 112px "DM Serif Display", Georgia, serif';
    g.fillText(f.name, cx, 660);

    // Subtitle
    g.font = '600 36px Poppins, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '8px';
    g.fillText(f.sub, cx, 730);

    // Bottom line
    g.font = '600 44px Poppins, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '2px';
    g.fillText('330 ml', cx - 420, 880);
    g.fillText(f.abv, cx + 420, 880);

    // Vertical side text
    g.save();
    g.translate(cx - 640, 560);
    g.rotate(-Math.PI / 2);
    g.font = '600 38px Poppins, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '10px';
    g.fillText('BIRRA ARTIGIANALE', 0, 0);
    g.restore();

    // Round badge on the right side
    const bx = cx + 640, by = 520;
    g.fillStyle = f.stripe;
    g.beginPath(); g.arc(bx, by, 120, 0, Math.PI * 2); g.fill();
    g.strokeStyle = f.base; g.lineWidth = 4;
    g.beginPath(); g.arc(bx, by, 100, 0, Math.PI * 2); g.stroke();
    g.fillStyle = f.base;
    g.font = '800 34px Poppins, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '4px';
    g.fillText('BREWED', bx, by - 6);
    g.font = '600 26px Poppins, sans-serif';
    g.fillText('IN ITALIA', bx, by + 34);

    // Back of the can: ingredients + barcode (around the seam)
    g.fillStyle = f.text;
    g.textAlign = 'left';
    g.font = '400 26px Poppins, sans-serif';
    if ('letterSpacing' in g) g.letterSpacing = '1px';
    ['INGREDIENTS: water, barley malt,', 'hops, yeast. Keep cold.', 'Recycle me — I come back.']
      .forEach((l, i) => g.fillText(l, LW - 470, 420 + i * 40));
    g.fillStyle = '#ffffff';
    g.fillRect(70, 360, 220, 140);
    g.fillStyle = '#111';
    const r0 = rng(seed + 7);
    for (let x = 85; x < 275;) { const w = 2 + Math.floor(r0() * 5); g.fillRect(x, 375, w, 95); x += w + 2 + Math.floor(r0() * 4); }

    // Condensation droplets
    const r = rng(seed);
    for (let i = 0; i < 1600; i++) {
      const x = r() * LW, y = 200 + r() * (LH - 200);
      const rad = 1.5 + Math.pow(r(), 3) * 11;
      const dg = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 0, x, y, rad);
      dg.addColorStop(0, 'rgba(255,255,255,0.55)');
      dg.addColorStop(0.5, 'rgba(255,255,255,0.12)');
      dg.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = dg;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  // Bump map so droplets catch the light
  function drawBump(seed) {
    const c = document.createElement('canvas');
    c.width = LW / 2; c.height = Math.round(LH / 2);
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
    const r = rng(seed);
    for (let i = 0; i < 1600; i++) {
      const x = r() * LW / 2, y = (200 + r() * (LH - 200)) / 2;
      const rad = (1.5 + Math.pow(r(), 3) * 11) / 2;
      const dg = g.createRadialGradient(x, y, 0, x, y, rad);
      dg.addColorStop(0, '#fff'); dg.addColorStop(1, '#000');
      g.fillStyle = dg;
      g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    }
    return new THREE.CanvasTexture(c);
  }

  // ---------- Can geometry (shared) ----------
  const metal = new THREE.MeshStandardMaterial({
    color: 0x8a9099, metalness: 1, roughness: 0.25, envMapIntensity: 1.0,
  });
  // Dark steel for the lid + rim
  const lidMetal = new THREE.MeshStandardMaterial({
    color: 0x4a4f57, metalness: 1, roughness: 0.3,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x6b7079, metalness: 1, roughness: 0.35,
  });

  const SEG = 96;
  const bodyGeo = new THREE.CylinderGeometry(1, 1, 2.9, SEG, 1, true, Math.PI, Math.PI * 2);

  // Lathe profiles go bottom → top so normals face outward
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), SEG);

  // Printed sides: the colour wraps over the curved shoulder and the lower curve
  const neckGeo = lathe([
    [1.0, 1.44], [1.0, 1.5], [0.985, 1.58], [0.95, 1.66], [0.9, 1.74], [0.865, 1.8], [0.86, 1.88],
  ]);
  const baseSideGeo = lathe([
    [0.92, -1.78], [0.975, -1.64], [1.0, -1.52], [1.0, -1.44],
  ]);

  // Bare steel: only the rim + lid on top and the standing ring underneath
  const topGeo = lathe([
    [0.86, 1.88], [0.875, 1.915], [0.875, 1.95], [0.86, 1.975], [0.84, 1.975],
    [0.825, 1.955], [0.82, 1.9], [0.8, 1.87], [0.6, 1.865], [0, 1.865],
  ]);
  const bottomGeo = lathe([
    [0.001, -1.66], [0.4, -1.7], [0.62, -1.78], [0.72, -1.885], [0.78, -1.9],
    [0.84, -1.87], [0.92, -1.78],
  ]);

  // Pull tab: rounded plate with a finger hole
  function makeTabGeo() {
    const s = new THREE.Shape();
    const w = 0.17, l = 0.56, r = 0.17;
    s.moveTo(-w, 0);
    s.lineTo(-w, l - r);
    s.absarc(0, l - r, w, Math.PI, 0, true);
    s.lineTo(w, 0);
    s.absarc(0, 0, w, 0, Math.PI, true);
    const hole = new THREE.Path();
    hole.absellipse(0, l - 0.2, 0.1, 0.075, 0, Math.PI * 2, false);
    s.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 24 });
    geo.rotateX(-Math.PI / 2);
    return geo;
  }
  const tabGeo = makeTabGeo();
  const rivetGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.03, 24);
  // Tear-panel score line on the lid
  const scoreGeo = new THREE.TorusGeometry(0.2, 0.012, 8, 40);

  function makeCan(f, i) {
    const outer = new THREE.Group();  // position / tilt / scale
    const spin = new THREE.Group();   // rotation around the can's own axis
    outer.add(spin);

    const labelMat = new THREE.MeshPhysicalMaterial({
      map: drawLabel(f, 1234 + i * 99),
      bumpMap: drawBump(1234 + i * 99),
      bumpScale: 0.012,
      metalness: 0.55,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1,
    });

    // Same paint as the label, so the colour covers the whole side of the can
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(f.base).convertSRGBToLinear(),
      metalness: 0.55,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });

    const body = new THREE.Mesh(bodyGeo, labelMat);
    const neck = new THREE.Mesh(neckGeo, paintMat);
    // The label fades 12% darker at the bottom, so match that here
    const basePaint = paintMat.clone();
    basePaint.color = new THREE.Color(mixColor(f.base, '#000000', 0.12)).convertSRGBToLinear();
    const baseSide = new THREE.Mesh(baseSideGeo, basePaint);
    const top = new THREE.Mesh(topGeo, lidMetal);
    const bottom = new THREE.Mesh(bottomGeo, lidMetal);
    const tab = new THREE.Mesh(tabGeo, darkMetal);
    tab.position.set(0, 1.885, 0.08);
    const rivet = new THREE.Mesh(rivetGeo, darkMetal);
    rivet.position.set(0, 1.875, 0.08);
    const score = new THREE.Mesh(scoreGeo, darkMetal);
    score.rotation.x = Math.PI / 2;
    score.scale.set(1, 1.25, 1);
    score.position.set(0, 1.868, 0.5);

    [body, neck, baseSide, top, bottom, tab, rivet, score].forEach((m) => {
      m.userData.canIndex = i; m.castShadow = true; m.receiveShadow = true; spin.add(m);
    });
    // Center the can vertically (it spans ‑1.9 … 1.975)
    spin.position.y = -0.04;

    outer.userData = { spin, spinAngle: i * 1.3, hover: 0, flavor: f };
    scene.add(outer);
    return outer;
  }


  // =========================================================
  //  Wooden beer tray: 3 x 3 cells with finger-jointed corners
  //  Built in "can units" (a can is 2 wide, ~3.9 tall)
  // =========================================================
  const TRAY = {
    cols: 3, rows: 3,
    cell: 2.3,      // inner size of one cell (can is 2.0 wide)
    divider: 0.1,   // thickness of the inner dividers
    wall: 0.2,      // thickness of the outer walls
    height: 1.7,    // wall height
    floor: 0.12,    // base thickness
    fingers: 5,     // finger joints per corner
  };
  // Which cells the 4 cans sit in: [column, row] - row 0 = back, row 2 = front
  const CAN_CELLS = [[0, 2], [1, 1], [2, 0], [2, 2]];

  const TRAY_INNER = TRAY.cols * TRAY.cell + (TRAY.cols - 1) * TRAY.divider;
  const TRAY_OUTER = TRAY_INNER + TRAY.wall * 2;
  const CELL_STEP = TRAY.cell + TRAY.divider;
  const CAN_SIT_Y = TRAY.floor + 1.94; // can centre when standing on the floor

  function cellCenter(c, r) {
    return new THREE.Vector3((c - (TRAY.cols - 1) / 2) * CELL_STEP, CAN_SIT_Y, (r - (TRAY.rows - 1) / 2) * CELL_STEP);
  }

  // Dark walnut-style wood grain
  function woodTexture(seed, w = 1024, h = 256) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const r = rng(seed);
    g.fillStyle = '#7a4a26';
    g.fillRect(0, 0, w, h);
    // soft colour bands
    for (let i = 0; i < 14; i++) {
      g.fillStyle = `rgba(${95 + r() * 30},${55 + r() * 20},${25 + r() * 15},${0.15 + r() * 0.2})`;
      g.fillRect(0, r() * h, w, 6 + r() * 30);
    }
    // wavy grain lines
    for (let i = 0; i < 70; i++) {
      const y0 = r() * h, amp = 2 + r() * 6, freq = 0.002 + r() * 0.006, ph = r() * 10;
      g.strokeStyle = `rgba(45,22,8,${0.12 + r() * 0.3})`;
      g.lineWidth = 0.6 + r() * 1.6;
      g.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const y = y0 + Math.sin(x * freq + ph) * amp + Math.sin(x * freq * 3.1 + ph) * amp * 0.3;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }

  // End grain (tree rings) for the visible finger-joint ends
  function endGrainTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#8f5d34';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(50,25,10,0.5)';
    for (let i = 1; i < 14; i++) {
      g.lineWidth = 1 + (i % 3 === 0 ? 1.5 : 0);
      g.beginPath();
      g.arc(-30, 150, i * 14, 0, Math.PI * 2);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
  }

  const woodMats = [1, 2, 3].map((k) => new THREE.MeshStandardMaterial({
    map: woodTexture(500 + k * 31), roughness: 0.78, metalness: 0, envMapIntensity: 0.6,
  }));
  const endGrainMat = new THREE.MeshStandardMaterial({
    map: endGrainTexture(), roughness: 0.85, metalness: 0, envMapIntensity: 0.5,
  });

  function makeTray() {
    const tray = new THREE.Group();
    const { wall, height, floor, divider } = TRAY;
    const half = TRAY_OUTER / 2;
    const add = (w, h, d, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      tray.add(m);
      return m;
    };

    // Floor
    add(TRAY_OUTER - 0.02, floor, TRAY_OUTER - 0.02, 0, floor / 2, 0, woodMats[0]);

    // Outer walls (front/back run full width, the sides sit between them)
    add(TRAY_OUTER, height, wall, 0, height / 2, half - wall / 2, woodMats[1]);
    add(TRAY_OUTER, height, wall, 0, height / 2, -half + wall / 2, woodMats[1]);
    add(wall, height, TRAY_INNER, half - wall / 2, height / 2, 0, woodMats[2]);
    add(wall, height, TRAY_INNER, -half + wall / 2, height / 2, 0, woodMats[2]);

    // Inner dividers (slightly lower than the walls, like the sample)
    const dh = height - 0.12;
    const dy = floor + (dh - floor) / 2;
    for (let k = 1; k < TRAY.cols; k++) {
      const x = (k - TRAY.cols / 2) * CELL_STEP;
      add(divider, dh - floor, TRAY_INNER, x, dy, 0, woodMats[0]);
    }
    for (let k = 1; k < TRAY.rows; k++) {
      const z = (k - TRAY.rows / 2) * CELL_STEP;
      add(TRAY_INNER, dh - floor - 0.01, divider, 0, dy, z, woodMats[0]);
    }

    // Finger joints: end-grain patches alternating on the front/back and side faces
    const fh = height / TRAY.fingers;
    const eps = 0.004;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let f = 0; f < TRAY.fingers; f++) {
          const y = fh * (f + 0.5);
          const pane = new THREE.Mesh(new THREE.PlaneGeometry(wall, fh * 0.96), endGrainMat);
          if (f % 2 === 0) {
            // side wall's finger shows on the front/back face
            pane.position.set(sx * (half - wall / 2), y, sz * (half + eps));
            pane.rotation.y = sz > 0 ? 0 : Math.PI;
          } else {
            // front wall's finger shows on the side face
            pane.position.set(sx * (half + eps), y, sz * (half - wall / 2));
            pane.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
          }
          pane.receiveShadow = true;
          tray.add(pane);
        }
      }
    }
    // End grain on top of the walls at the corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(wall, wall), endGrainMat);
        p.rotation.x = -Math.PI / 2;
        p.position.set(sx * (half - wall / 2), height + eps, sz * (half - wall / 2));
        tray.add(p);
      }
    }

    tray.visible = false;
    scene.add(tray);
    return tray;
  }

  // ---------- Scroll / layout state ----------
  let cans = [];
  let tray = null;
  let viewW = 1, viewH = 1, isMobile = false;
  let scrollTarget = 0, scrollCur = 0, lastScroll = 0;
  const mouse = new THREE.Vector2(0, 0), mouseSmooth = new THREE.Vector2(0, 0);
  const pointer = new THREE.Vector2(-10, -10);
  const raycaster = new THREE.Raycaster();
  let hovered = -1;

  function measure() {
    const dist = camera.position.z;
    viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    viewW = viewH * camera.aspect;
    isMobile = camera.aspect < 0.8;
  }

  // Where each can sits in the "4 cans" row section
  function lineupSlots() {
    if (isMobile) {
      const s = Math.min(0.55, viewW * 0.16);
      const dx = viewW * 0.24;
      return [
        { x: -dx, y: viewH * 0.08, s }, { x: dx, y: viewH * 0.08, s },
        { x: -dx, y: -viewH * 0.27, s }, { x: dx, y: -viewH * 0.27, s },
      ];
    }
    const spacing = Math.min(viewW * 0.2, 3.1);
    const s = Math.min(0.78, spacing * 0.29);
    return [0, 1, 2, 3].map((i) => ({ x: (i - 1.5) * spacing, y: -viewH * 0.04, s }));
  }

  // Where the tray sits in the last section (rx = tip toward camera, ry = turn)
  function trayLayout() {
    if (isMobile) {
      const sc = Math.min(0.42, (viewW * 0.82) / (TRAY_OUTER * 1.3));
      return { x: 0, y: -viewH * 0.2, s: sc, rx: 0.55, ry: -0.6 };
    }
    const sc = Math.min(0.6, (viewW * 0.42) / TRAY_OUTER);
    return { x: 0, y: -viewH * 0.27, s: sc, rx: 0.5, ry: -0.55 };
  }

  // Hero can keyframes for section 1 and 2
  function heroKeys() {
    if (isMobile) {
      return {
        A: { x: 0, y: -viewH * 0.2, s: 0.85, tz: -0.15, tx: 0.05 },
        B: { x: 0, y: -viewH * 0.22, s: 0.85, tz: 0.12, tx: 0.6 },
      };
    }
    // tx = tilt toward the camera; B tilts the top forward so the lid shows
    return {
      A: { x: viewW * 0.2, y: 0, s: 1.12, tz: -0.18, tx: 0.05 },
      B: { x: -viewW * 0.2, y: -viewH * 0.06, s: 1.1, tz: 0.15, tx: 0.6 },
    };
  }

  // ---------- Flavor labels (shown above a hovered can) ----------
  const labelsRoot = document.getElementById('can-labels');
  const labelEls = FLAVORS.map((f) => {
    const el = document.createElement('div');
    el.className = 'can-label';
    el.innerHTML = `<b>${f.name}</b><small>${f.abv}</small>`;
    labelsRoot.appendChild(el);
    return el;
  });

  // ---------- Events ----------
  function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    measure();
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', () => { scrollTarget = window.scrollY / window.innerHeight; }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    pointer.copy(mouse);
  });
  window.addEventListener('pointerleave', () => pointer.set(-10, -10));

  // ---------- Animation loop ----------
  const clock = new THREE.Clock();
  let intro = 0;
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const qFree = new THREE.Quaternion(), eFree = new THREE.Euler(), qWob = new THREE.Quaternion();

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    intro = Math.min(1, intro + dt * 0.8);

    // Smooth scroll value: 0 = hero, 1 = story, 2 = lineup
    scrollCur += (scrollTarget - scrollCur) * Math.min(1, dt * 6);
    const velocity = (scrollCur - lastScroll) / Math.max(dt, 1e-4);
    lastScroll = scrollCur;

    const a = ease(clamp(scrollCur, 0, 1));       // hero → story
    const bRaw = clamp(scrollCur - 1, 0, 1);      // story → lineup
    const b = ease(bRaw);
    const cRaw = clamp(scrollCur - 2, 0, 1);      // lineup → tray

    // Background colour follows the scroll
    document.body.style.background = scrollCur < 1
      ? mixColor(BG[0], BG[1], clamp(scrollCur, 0, 1))
      : scrollCur < 2 ? mixColor(BG[1], BG[2], bRaw) : mixColor(BG[2], BG[3], cRaw);

    // Mouse parallax
    mouseSmooth.lerp(mouse, Math.min(1, dt * 3));

    // Hover detection: when the cans are resting in the row or in the tray
    const inRow = bRaw > 0.9 && cRaw < 0.05, inTrayRest = cRaw > 0.9;
    hovered = -1;
    if (inRow || inTrayRest) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(cans, true)[0];
      if (hit) hovered = hit.object.userData.canIndex;
    }
    document.body.style.cursor = hovered >= 0 ? 'pointer' : '';

    const { A, B } = heroKeys();
    const slots = lineupSlots();

    // ---- Tray: rises from below in the last section ----
    const T = trayLayout();
    const pT = ease(clamp(cRaw / 0.5, 0, 1));
    tray.visible = cRaw > 0.001;
    tray.position.set(T.x, mix(T.y - viewH * 1.1, T.y, pT), 0);
    tray.scale.setScalar(T.s);
    tray.rotation.set(T.rx + mouseSmooth.y * 0.08, T.ry + mouseSmooth.x * 0.15, 0);
    tray.updateMatrixWorld(true);

    cans.forEach((can, i) => {
      const d = can.userData;
      const slot = slots[i];
      const cfg = SPIN[i];

      // Hover: lifts the can (in the row) or pulls it out of its cell (in the tray)
      d.hover += ((hovered === i ? 1 : 0) - d.hover) * Math.min(1, dt * 8);

      // How far this can has travelled into the tray (0 = in the row, 1 = in its cell)
      const k = ease(clamp((cRaw - 0.15 - i * 0.1) / 0.45, 0, 1));

      // Each can has its own direction and slow speed (see SPIN).
      // The spin fades out as the can goes into the tray, so it stands still there.
      const spinSpeed = cfg.speed * (1 + d.hover * 1.5) + Math.min(Math.abs(velocity), 1) * 0.15;
      d.spinAngle += dt * spinSpeed * cfg.dir * (1 - k);

      // ---- Free pose: sections 1-3 (hero → story → row of 4) ----
      let x, y, s, tz, tx = 0.05, extraSpin = 0, visible = true;
      if (i === 0) {
        x = mix(mix(A.x, B.x, a), slot.x, b);
        y = mix(mix(A.y, B.y, a), slot.y, b);
        s = mix(mix(A.s, B.s, a), slot.s, b) * ease(intro);
        tz = mix(mix(A.tz, B.tz, a), 0, b);
        tx = mix(mix(A.tx, B.tx, a), 0.05, b);
        extraSpin = clamp(scrollCur, 0, 2) * Math.PI; // half a turn per section
      } else {
        // The other 3 rise up from below, staggered
        const p = ease(clamp((bRaw - 0.1 - (i - 1) * 0.12) / 0.6, 0, 1));
        x = slot.x;
        y = mix(slot.y - viewH * 0.95, slot.y, p);
        s = slot.s;
        tz = mix(0.5 * (i % 2 ? 1 : -1), 0, p);
        extraSpin = (1 - p) * Math.PI * cfg.dir;
        visible = p > 0.001;
      }
      const bob = Math.sin(time * 1.4 + i * 1.7) * 0.06;
      y += bob + d.hover * 0.3;
      qFree.setFromEuler(eFree.set(mouseSmooth.y * 0.12 + tx, 0, tz - mouseSmooth.x * 0.08));

      // ---- Tray pose: section 4, cans hop into their cells one after another ----
      const [col, row] = CAN_CELLS[i];

      // Landing → start a real-time bounce (independent of scroll speed)
      if (k >= 0.995 && !d.landed) { d.landed = true; d.landTime = time; }
      if (k < 0.9) d.landed = false;
      let bounceY = 0, wobX = 0, wobZ = 0;
      if (d.landed) {
        const t = time - d.landTime;
        const decay = Math.exp(-t * 6.5);
        bounceY = Math.abs(Math.sin(t * 11)) * 0.35 * decay;      // shrinking hops
        wobX = Math.sin(t * 17 + i) * 0.05 * decay;               // rim rattles as it settles
        wobZ = Math.cos(t * 15 + i * 2) * 0.05 * decay;
      }

      const cellWorld = tray.localToWorld(
        cellCenter(col, row).add(tmp2.set(0, d.hover * 1.4 + bounceY, 0))
      );
      const hop = Math.sin(k * Math.PI) * 1.6; // arc on the way in, falling at the end

      can.visible = visible || k > 0;
      can.position.set(mix(x, cellWorld.x, k), mix(y, cellWorld.y, k) + hop, mix(0, cellWorld.z, k));
      can.scale.setScalar(mix(s, T.s, k) * (1 + d.hover * 0.06 * (1 - k)));
      can.quaternion.copy(qFree).slerp(tray.quaternion, k);
      if (wobX || wobZ) can.quaternion.multiply(qWob.setFromEuler(eFree.set(wobX, 0, wobZ)));

      // Turn the label to face the viewer while dropping in, then stay still
      const free = d.spinAngle + extraSpin;
      if (k === 0) d.restAngle = null;
      else if (d.restAngle == null) {
        const front = -T.ry; // angle where the label faces the camera inside the tray
        d.restAngle = front + Math.PI * 2 * Math.round((free - front) / (Math.PI * 2));
      }
      d.spin.rotation.y = k > 0 ? mix(free, d.restAngle, k) : free;

      // ---- Flavor label: under each can in the row, above a hovered can in the tray ----
      const el = labelEls[i];
      if (cRaw < 0.5) {
        tmp.set(x, y - bob - d.hover * 0.3 - 2.15 * s, 0).project(camera);
        el.style.transform = 'translate(-50%, 0)';
        el.style.opacity = clamp((bRaw - 0.75) / 0.25, 0, 1) * clamp(1 - cRaw * 5, 0, 1);
        el.classList.remove('tag');
      } else {
        can.updateMatrixWorld(true);
        can.localToWorld(tmp.set(0, 2.3, 0)).project(camera);
        el.style.transform = 'translate(-50%, calc(-100% - 10px))';
        el.style.opacity = inTrayRest ? d.hover : 0;
        el.classList.add('tag');
      }
      el.style.left = ((tmp.x + 1) / 2) * window.innerWidth + 'px';
      el.style.top = ((1 - tmp.y) / 2) * window.innerHeight + 'px';
    });

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }

  // ---------- Start (wait for web fonts so the label text is right) ----------
  function start() {
    measure();
    cans = FLAVORS.map(makeCan);
    tray = makeTray();
    scrollTarget = scrollCur = lastScroll = window.scrollY / window.innerHeight;
    tick();
  }

  const fontsReady = document.fonts
    ? Promise.all([
        document.fonts.load('800 250px Poppins'),
        document.fonts.load('600 40px Poppins'),
        document.fonts.load('400 112px "DM Serif Display"'),
      ]).catch(() => {})
    : Promise.resolve();
  // Don't wait forever if offline
  Promise.race([fontsReady, new Promise((r) => setTimeout(r, 2500))]).then(start);
})();
