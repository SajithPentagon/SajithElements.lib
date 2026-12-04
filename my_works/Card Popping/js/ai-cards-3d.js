/* ==========================================================
   3D card scene — Three.js (sticky, scroll-driven). Needs: vendor/three/*, js/penta-logo.js, window.onPageLoad
     · sky dome: deep purple → glowing pink horizon, soft halo behind the ring
     · water: per-pixel ripples (outward from the front card + click ripples + faint waves)
     · glowing thin ring standing behind, its lower part under the water
     · 4 glass cards — one per item in .ai-list (title + text on the glass, the 3D "g", an "AI" chip)
       on a slow carousel in the water. The section is sticky (.ai-stage): scrolling brings each card
       to the front; the matching item in the top-left list lights up.
   Interaction: camera parallax + front card leans toward the pointer; hover a card → it lifts;
   click a list item → scrolls to that card; click a card → opens the popup (js/ai-popup.js);
   click the water → a ripple there.
   Card content comes from the data-* attributes of the .ai-list items in index.html.
   ========================================================== */
(function () {
  const section = document.querySelector('.ai-scene');
  if (!section || typeof THREE === 'undefined') return;
  const stage = section.closest('.ai-stage') || section;
  const canvas = section.querySelector('.ai-canvas');
  const items = Array.from(section.querySelectorAll('.ai-list li'));
  const SERVICES = items.map((li) => ({ title: li.dataset.title || li.textContent.replace(/^\/\s*/, ''), text: li.dataset.text || '' }));
  const NC = SERVICES.length || 1;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let running = false, visible = false, last = 0, time = 0;         // loop state (declared first: kick() may run early)
  let introT = -1;                                                  // cards rise: -1 = not started
  let active = -1, carousel = -1;   /* -1 = empty water: no card until the user scrolls */                                     // carousel: smoothed position (in cards)

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const DPR = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1000);
  const CAM = new THREE.Vector3(0, 3.2, 26), LOOK = new THREE.Vector3(0, 3.7, 0);

  const RING = { r: 8.4, y: 5.0, z: -5 };
  const CARD = { w: 5.2, h: 8.2, d: 0.22, y: 4.0 };
  const ORBIT = 7.5;                                                // carousel radius (front card at z = 0)

  const uniforms = {
    uTime: { value: 0 },
    uRipAmp: { value: 0.5 },
    uZap: { value: 0 },            // 0…1: electric arcs on the ring while it is hovered
    uZapA: { value: 0 },           // angle on the ring where the pointer is
    uZapAll: { value: 0 },         // 0…1: arcs spread all round the ring (while a card pops up)
    uClicks: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) },   // x, z, start, amp
    uCards: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, -99, 0)) },    // per card: x, z, y (centre), strength
  };

  const SKY = `
    vec3 sky(vec3 d){
      float y = d.y;
      // gradient of both colours: dark blue overhead, blue → purple towards the horizon,
      // and a sideways drift (bluer on the left, more purple on the right)
      float sx = clamp(d.x * 1.6 + 0.5, 0.0, 1.0);
      vec3 top = vec3(0.01, 0.02, 0.08);
      vec3 mid = mix(vec3(0.04, 0.10, 0.30), vec3(0.16, 0.07, 0.36), sx);
      vec3 hor = mix(vec3(0.30, 0.36, 0.78), vec3(0.58, 0.30, 0.74), sx);
      vec3 c = mix(hor, mid, smoothstep(0.0, 0.1, y));
      c = mix(c, top, smoothstep(0.1, 0.55, y));
      float a = max(dot(normalize(d), normalize(vec3(0.0, 0.06, -1.0))), 0.0);
      c += vec3(0.42, 0.3, 0.95) * pow(a, 30.0) * 0.5 + vec3(0.85, 0.8, 1.0) * pow(a, 300.0) * 0.3;
      c += mix(vec3(0.55, 0.75, 1.0), vec3(0.9, 0.65, 1.0), sx) * exp(-pow(y * 70.0, 2.0)) * 0.18;
      return c;
    }`;

  /* ---------- sky dome ---------- */
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vD; ${SKY} void main(){ gl_FragColor = vec4(sky(normalize(vD)), 1.0); }`
  })));

  /* ---------- water ---------- */
  const f2 = (v) => v.toFixed(2);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(800, 800, 1, 1), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime, uRipAmp, uZap; uniform vec4 uClicks[4]; uniform vec4 uCards[4];
      varying vec3 vW;
      ${SKY}
      float height(vec2 p){
        float h = 0.0;
        float r = length(p - vec2(0.0, 0.2));                        // rings from the front card's base
        h += sin(r * 4.2 - uTime * 2.4) * exp(-r * 0.11) * smoothstep(0.4, 2.2, r) * 0.09 * uRipAmp;
        for (int i = 0; i < 4; i++) {
          float age = uTime - uClicks[i].z;
          float d = length(p - uClicks[i].xy);
          float f = d - age * 5.5;
          h += sin(f * 3.2) * exp(-f * f * 0.25) * exp(-age * 0.55) * uClicks[i].w * 0.16 * step(0.0, age);
        }
        h += sin(p.x * 0.5 + uTime * 0.5) * 0.02 + sin(p.y * 0.9 - uTime * 0.7 + p.x * 0.3) * 0.012
           + sin((p.x - p.y) * 2.0 + uTime * 1.1) * 0.003;
        return h;
      }
      void main(){
        vec2 p = vW.xz;
        float e = 0.06;
        float hx = (height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0))) / (2.0 * e);
        float hz = (height(p + vec2(0.0, e)) - height(p - vec2(0.0, e))) / (2.0 * e);
        vec3 N = normalize(vec3(-hx, 1.0, -hz));
        vec3 V = normalize(cameraPosition - vW);
        vec3 R = reflect(-V, N);
        R.y = abs(R.y);
        vec3 refl = sky(R);
        // ring
        if (R.z < 0.0) {
          float t = (${f2(RING.z)} - vW.z) / R.z;
          if (t > 0.0) {
            vec3 q = vW + R * t;
            float d = abs(length(q.xy - vec2(0.0, ${f2(RING.y)})) - ${f2(RING.r)});
            refl += (1.0 + uZap * 1.4) * mix(vec3(0.3, 0.6, 1.0), vec3(0.85, 0.5, 1.0), clamp((q.y - ${f2(RING.y - RING.r)}) / ${f2(RING.r * 2)}, 0.0, 1.0)) * (exp(-d * d * 10.0) * 0.9 + exp(-d * 1.8) * 0.08);
          }
        }
        // cards (each as a flat slab facing the camera)
        for (int i = 0; i < 4; i++) {
          vec4 c = uCards[i];
          if (c.w <= 0.0 || abs(R.z) < 0.001) continue;
          float plane = (c.z - vW.z) / R.z;
          if (plane <= 0.0) continue;
          vec3 q = vW + R * plane;
          float bottom = c.y - ${f2(CARD.h / 2)};
          float k = step(abs(q.x - c.x), ${f2(CARD.w / 2)}) * step(bottom, q.y) * step(q.y, bottom + ${f2(CARD.h)}) * c.w;
          vec3 cardCol = mix(vec3(0.6, 0.58, 0.64), vec3(0.88, 0.87, 0.9), smoothstep(${f2(CARD.w / 2)}, -1.0, q.x - c.x) * 0.6);
          refl = mix(refl, cardCol, k * 0.85);
        }
        float F = 0.03 + 0.97 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 col = mix(vec3(0.005, 0.015, 0.05), refl, clamp(F * 1.15, 0.0, 1.0));
        float dist = length(vW.xz - cameraPosition.xz);
        col = mix(col, mix(vec3(0.14, 0.22, 0.5), vec3(0.34, 0.2, 0.52), clamp(vW.x / 300.0 + 0.5, 0.0, 1.0)), smoothstep(60.0, 260.0, dist) * 0.85);
        gl_FragColor = vec4(col, 1.0);
      }`
  }));
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  /* ---------- glowing ring ---------- */
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RING.r, 0.035, 10, 240), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `varying float vY; void main(){ vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uZap; varying float vY;
      void main(){ vec3 c = mix(vec3(0.15, 0.45, 1.0), vec3(0.85, 0.5, 1.0), smoothstep(0.0, 13.0, vY));   // blue at the water → purple at the top
        float fl = 0.75 + 0.25 * sin(uTime * 61.0) * sin(uTime * 23.0);                                    // electric flicker
        c = mix(c, vec3(0.85, 0.92, 1.0), uZap * 0.2);
        gl_FragColor = vec4(c * (1.05 + 0.15 * sin(uTime * 1.3)) * (1.0 + uZap * 0.45 * fl), 1.0); }`
  }));
  ring.position.set(0, RING.y, RING.z);
  scene.add(ring);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(RING.r, 0.45, 10, 160), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vP; void main(){ float f = pow(abs(dot(normalize(vN), normalize(-vP))), 3.0);
      gl_FragColor = vec4(vec3(0.45, 0.42, 1.0), f * 0.22); }`
  }));
  halo.position.copy(ring.position);
  scene.add(halo);

  /* ---------- lightning on the ring (hover) ---------- */
  // a flat quad over the ring; the shader draws jagged, flickering arcs that hug the circle,
  // brightest where the pointer is, with sparks racing away from it both ways round
  const ZS = RING.r * 2 + 3;
  const zap = new THREE.Mesh(new THREE.PlaneGeometry(ZS, ZS), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uZap, uZapA, uZapAll; varying vec2 vP;
      const float TAU = 6.2831853;
      float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      float tri(float x){ return abs(fract(x) - 0.5) * 2.0 - 0.5; }
      // jagged offset from the ring, periodic round the circle; jumps to a new shape ~14x a second
      float bolt(float u, float seed){
        float s = floor(uTime * 14.0) + seed * 17.0;
        return tri(u * 9.0  + hash(s))       * 0.30
             + tri(u * 23.0 + hash(s + 1.3)) * 0.16
             + tri(u * 57.0 + hash(s + 2.7)) * 0.07;
      }
      float angDist(float a, float b){ float d = abs(a - b); return min(d, TAU - d); }
      void main(){
        if (uZap < 0.01) discard;
        float r = length(vP), a = mod(atan(vP.y, vP.x), TAU), u = a / TAU;
        float e = 0.0;
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float d = r - ${f2(RING.r)} - bolt(u, fk) * (0.6 + 0.4 * fk);
          e += (exp(-d * d * 900.0) * 1.3 + exp(-abs(d) * 9.0) * 0.12) * (1.0 - fk * 0.25);
        }
        // strongest at the pointer, sparks running away from it both ways round the ring
        float t = fract(uTime * 0.7);
        float h1 = mod(uZapA + t * 3.14159, TAU), h2 = mod(uZapA - t * 3.14159, TAU);
        float m = 0.22 + exp(-pow(angDist(a, uZapA), 2.0) * 1.2)
                + 0.9 * exp(-pow(angDist(a, h1), 2.0) * 18.0) * (1.0 - t)
                + 0.9 * exp(-pow(angDist(a, h2), 2.0) * 18.0) * (1.0 - t);
        m = mix(m, 1.1, uZapAll);                                     // card popping: the whole circle crackles
        float fl = 0.7 + 0.3 * hash(floor(uTime * 30.0));
        vec3 col = mix(vec3(0.45, 0.7, 1.0), vec3(0.85, 0.55, 1.0), smoothstep(-0.6, 0.8, sin(a)));   // blue below → purple above
        col = mix(col, vec3(1.0), clamp(e - 0.9, 0.0, 1.0));                                       // white-hot core
        float alpha = e * m * fl * uZap;
        gl_FragColor = vec4(col * alpha, alpha);
      }`
  }));
  zap.position.copy(ring.position);
  zap.renderOrder = 2;
  scene.add(zap);

  /* ---------- cards ---------- */
  const cardGeo = (() => {
    const w = CARD.w, h = CARD.h, r = 0.42, s = new THREE.Shape();
    s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: CARD.d, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -CARD.d / 2);
    return g;
  })();
  const cardVS = `varying vec3 vO; varying vec3 vN; varying vec3 vP; varying vec3 vON;
    void main(){ vO = position; vON = normal; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`;
  const cardFS = `uniform vec2 uSize; uniform float uTime, uHover, uFocus, uHue; varying vec3 vO; varying vec3 vN; varying vec3 vP; varying vec3 vON;
    void main(){
      vec2 q = vO.xy / uSize + 0.5;
      vec3 N = normalize(vN), V = normalize(-vP);
      float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
      vec3 col = mix(vec3(0.86, 0.85, 0.88), vec3(0.98, 0.97, 0.99), q.y * 0.6 + (1.0 - q.x) * 0.25);   // light frosted, neutral (no blue tint)
      vec3 beamC = mix(vec3(0.55, 0.42, 1.0), vec3(0.35, 0.6, 1.0), uHue);
      if (vON.z > 0.5) {
        float band = exp(-pow((q.x - q.y * 0.55 - 0.28 - sin(uTime * 0.35 + uHue * 3.0) * 0.06) * 4.5, 2.0)) * smoothstep(0.95, 0.05, q.y);
        col = mix(col, vec3(1.0), band * (0.35 + uHover * 0.15));   // soft white sheen
              } else if (abs(vON.z) < 0.5) {
        col = mix(col, vec3(0.8, 0.79, 0.83), 0.4);
      }
      col = mix(col, vec3(1.0), pow(1.0 - ndv, 3.0) * 0.35);
      vec3 L = normalize(vec3(-0.4, 0.7, 0.6));
      col += vec3(1.0) * pow(max(dot(reflect(-L, N), V), 0.0), 60.0) * 0.5;
      col = mix(vec3(0.09, 0.08, 0.28), col, 0.35 + 0.65 * uFocus);   // original look: cards further back sink a little into the night
      gl_FragColor = vec4(col, 1.0);
    }`;
  const mkTex = (wpx, hpx) => {
    const c = document.createElement('canvas'); c.width = wpx; c.height = hpx;
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    return { c, g: c.getContext('2d'), t };
  };
  const chipTex = (() => {
    // "AI" badge: polished, reflective steel (light tones only, no border) with black text
    const { c, g, t } = mkTex(256, 200);
    const rr = 30, ins = 8;
    const path = () => { g.beginPath(); if (g.roundRect) g.roundRect(ins, ins, c.width - ins * 2, c.height - ins * 2, rr); else g.rect(ins, ins, c.width - ins * 2, c.height - ins * 2); };
    // mirror-like steel: bright silver with sharp light streaks (diagonal reflections)
    const steel = g.createLinearGradient(0, 0, c.width * 0.6, c.height);
    [[0, '#ffffff'], [0.18, '#dfe4ea'], [0.3, '#f9fbfd'], [0.36, '#ffffff'], [0.5, '#cfd6de'],
     [0.66, '#eef2f6'], [0.74, '#ffffff'], [0.88, '#d6dce3'], [1, '#e9edf2']]
      .forEach(([o, col]) => steel.addColorStop(o, col));
    g.save();
    g.shadowColor = 'rgba(70, 80, 110, .35)'; g.shadowBlur = 6; g.shadowOffsetY = 2;   // soft edge so it stands off the white card
    g.fillStyle = steel; path(); g.fill();
    g.restore();
    g.save(); path(); g.clip();
    const sheen = g.createLinearGradient(0, ins, 0, c.height * 0.55);  // glossy top reflection
    sheen.addColorStop(0, 'rgba(255,255,255,.75)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sheen; g.fillRect(0, 0, c.width, c.height * 0.55);
    g.restore();
    g.fillStyle = '#000'; g.font = '700 84px "Inter", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('AI', c.width / 2, c.height / 2 + 4);
    return t;
  })();
  // "open" arrow on each card: the site's up-right arrow (brand gradient) floating a little in front of the
  // card's bottom-right corner
  const BTN = { r: 0.42, x: CARD.w / 2 - 0.55, y: -CARD.h / 2 + 0.6, z: CARD.d / 2 + 0.4 };
  const arrowTex = (() => {
    const { g, t } = mkTex(128, 128), cx = 64, cy = 64, a = 40;
    const grd = g.createLinearGradient(cx - a, cy + a, cx + a, cy - a);
    grd.addColorStop(0, '#00aeff'); grd.addColorStop(1, '#a733ff');
    g.strokeStyle = grd; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - a, cy + a); g.lineTo(cx + a, cy - a); g.stroke();
    g.beginPath(); g.moveTo(cx - a + 4, cy - a); g.lineTo(cx + a, cy - a); g.lineTo(cx + a, cy + a - 4); g.stroke();
    return t;
  })();
  const arrowGeo = new THREE.PlaneGeometry(0.43, 0.43);
  // word-wrap helper for the card face
  function wrap(g, text, maxW) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    words.forEach((w) => { const tst = line ? line + ' ' + w : w; if (g.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; });
    if (line) lines.push(line);
    return lines;
  }
  function drawFace(f, i) {
    const { c, g } = f, W2 = c.width, H2 = c.height, pad = 46;
    g.clearRect(0, 0, W2, H2);
    g.fillStyle = 'rgba(18,36,96,.55)';
    g.font = '500 26px "Inter", sans-serif';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'right';                                          // under the chip (the 3D g sits top-left)
    // (no 01 / 04 numbering on the card)
    g.textAlign = 'left';
    // title + description from the bottom up
    g.font = '400 25px "Inter", sans-serif';
    const dl = wrap(g, SERVICES[i].text, W2 - pad * 2);
    g.font = '600 50px "Inter", sans-serif';
    const tl = wrap(g, SERVICES[i].title.replace(/‑/g, '-'), W2 - pad * 2);
    let y = H2 - 110 - dl.length * 36;
    g.font = '400 25px "Inter", sans-serif'; g.fillStyle = 'rgba(16,32,84,.78)';
    dl.forEach((ln, k) => g.fillText(ln, pad, y + 36 + k * 36));
    g.font = '600 50px "Inter", sans-serif'; g.fillStyle = '#0a1a3f';
    tl.slice().reverse().forEach((ln, k) => g.fillText(ln, pad, y - 14 - k * 56));
    f.t.needsUpdate = true;
  }

  const cards = SERVICES.map((sv, i) => {
    const pivot = new THREE.Group();
    scene.add(pivot);
    const grp = new THREE.Group();
    pivot.add(grp);
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uSize: { value: new THREE.Vector2(CARD.w, CARD.h) }, uHover: { value: 0 }, uFocus: { value: 1 }, uHue: { value: i / Math.max(1, NC - 1) } }, uniforms),
      vertexShader: cardVS, fragmentShader: cardFS
    });
    const mesh = new THREE.Mesh(cardGeo, mat);
    mesh.userData.index = i;
    grp.add(mesh);
    const chip = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.64), new THREE.MeshBasicMaterial({ map: chipTex, transparent: true }));
    chip.position.set(CARD.w / 2 - 0.95, CARD.h / 2 - 1.05, CARD.d / 2 + 0.05);
    grp.add(chip);
    const face = mkTex(600, 946);
    drawFace(face, i);
    const faceMat = new THREE.MeshBasicMaterial({ map: face.t, transparent: true, depthWrite: false });
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(CARD.w, CARD.h), faceMat);
    facePlane.position.z = CARD.d / 2 + 0.045;
    grp.add(facePlane);
    const arrow = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ map: arrowTex, transparent: true, depthWrite: false }));
    arrow.position.set(BTN.x, BTN.y, BTN.z);
    grp.add(arrow);
    return { pivot, grp, mesh, mat, chip, face, faceMat, arrow, hover: 0, logo: null, cf: 1, contentOff: false };
  });
  // the Pentagon 3D "g" on each card face (shared geometry + glossy material from js/penta-logo.js)
  function addLogos() {
    const L = window.PentaLogo;
    if (!L) return;
    cards.forEach((c) => {
      if (c.logo) return;
      const m = new THREE.Mesh(L.geo, L.mat);
      m.scale.setScalar((CARD.h * 0.17) / L.size.y);
      m.position.set(-CARD.w / 2 + 1.05, CARD.h / 2 - 1.75, CARD.d / 2 + 0.1);
      c.grp.add(m);
      c.logo = m;
    });
  }
  /* ---------- finale: the big "g" pops out of the water once all the cards have sunk ---------- */
  const HERO = { y: 5.2, z: -1.5, h: 8.8 };
  let heroG = null;
  const SPN = 160;
  const spDir = new Float32Array(SPN * 3), spPh = new Float32Array(SPN);
  for (let i = 0; i < SPN; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    spDir[i * 3] = r * Math.cos(a); spDir[i * 3 + 1] = u * 1.25; spDir[i * 3 + 2] = r * Math.sin(a) * 0.6;
    spPh[i] = Math.random();
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spDir, 3));
  spGeo.setAttribute('aPh', new THREE.BufferAttribute(spPh, 1));
  const spU = { uTime: uniforms.uTime, uSp: { value: 0 }, uBurst: { value: -99 }, uWind: { value: new THREE.Vector2(1, 0) }, uC: { value: new THREE.Vector3(0, HERO.y, HERO.z) }, uPx: { value: renderer.getPixelRatio() } };
  const sparkles = new THREE.Points(spGeo, new THREE.ShaderMaterial({
    uniforms: spU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uSp, uPx, uBurst; uniform vec2 uWind; uniform vec3 uC; attribute float aPh; varying float vA; varying float vPh;
      float h(float n){ return fract(sin(n * 91.73) * 4375.85); }
      void main(){
        // each spark is thrown out of the g as it pops (a short fountain), then lives on its own:
        // gravity pulls it down, the wind pushes it sideways (with gusts), air drag slows it,
        // and it twinkles until it fades out or touches the water
        float delay = aPh * 0.9;
        float life = 3.0 + h(aPh + 1.0) * 3.5;
        float age = uTime - uBurst - delay;
        float lt = age / life;
        vec3 v0 = position * (2.0 + h(aPh + 2.0) * 3.2) + vec3(0.0, 2.2 + h(aPh + 3.0) * 2.0, 0.0);   // outward + upward kick
        float drag = 0.55;
        float a = max(age, 0.0);
        float k = (1.0 - exp(-drag * a)) / drag;                         // distance travelled under drag
        float fall = 0.35 + h(aPh + 4.0) * 0.5;                          // some sparks are lighter and float longer
        vec3 g = vec3(0.0, -2.6 * fall, 0.0);
        // the wind blows towards the mouse pointer (uWind = direction from the g to the pointer), with gusts
        float gust = 1.6 + 0.7 * sin(uTime * 0.7 + aPh * 6.0) + 0.4 * sin(uTime * 2.3 + aPh * 17.0);
        vec3 wind = vec3(uWind * gust, 0.0) + vec3(0.0, 0.25 * sin(uTime * 1.3 + aPh * 9.0), 0.3 * sin(uTime * 0.9 + aPh * 5.0));
        vec3 p = uC + position * 2.2 + v0 * k + (g + wind) * (a - k) / drag;
        // a little flutter, like embers
        p.x += sin(a * 3.0 + aPh * 30.0) * 0.15 * a;
        p.y += cos(a * 2.6 + aPh * 21.0) * 0.08 * a;
        float wet = smoothstep(0.0, 0.6, p.y);                            // gone when it reaches the water
        p.y = max(p.y, 0.05);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float tw = 0.5 + 0.5 * sin(uTime * (8.0 + aPh * 14.0) + aPh * 40.0);   // twinkle
        float alive = step(0.0, age) * smoothstep(0.0, 0.08, lt) * (1.0 - smoothstep(0.6, 1.0, lt));
        vA = uSp * alive * wet * (0.35 + 0.65 * tw);
        vPh = aPh;
        gl_PointSize = (16.0 + 22.0 * tw) * (1.0 - 0.4 * clamp(lt, 0.0, 1.0)) * uPx * (12.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying float vPh;
      void main(){
        vec2 q = gl_PointCoord - 0.5;
        float core = exp(-dot(q, q) * 90.0);
        float rays = exp(-abs(q.x) * 60.0) * exp(-abs(q.y) * 7.0) + exp(-abs(q.y) * 60.0) * exp(-abs(q.x) * 7.0);   // 4-point star
        float a = (core * 1.6 + rays * 1.0 + exp(-dot(q, q) * 22.0) * 0.35) * vA * 1.5;   // bright core, star rays, soft glow
        if (a < 0.003) discard;
        vec3 col = mix(vec3(0.55, 0.75, 1.0), vec3(0.88, 0.62, 1.0), vPh);
        col = mix(col, vec3(1.0), min(1.0, core * 1.2));
        gl_FragColor = vec4(col * a, a);
      }`
  }));
  sparkles.frustumCulled = false;
  sparkles.visible = false;
  scene.add(sparkles);
  function addHero() {
    const L = window.PentaLogo;
    if (!L || heroG) return;
    heroG = new THREE.Mesh(L.geo, L.mat);
    heroG.scale.setScalar(HERO.h / L.size.y);
    heroG.position.set(0, -20, HERO.z);
    heroG.visible = false;
    scene.add(heroG);
  }

  addLogos(); addHero();
  window.onPageLoad(() => { addLogos(); addHero(); });
  // redraw the card text once the site fonts are ready
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => cards.forEach((c, i) => drawFace(c.face, i)));
  const meshes = cards.map((c) => c.mesh);

  /* ---------- layout ---------- */
  let W = 0, H = 0;
  function layout() {
    W = section.clientWidth; H = section.clientHeight;
    if (!W || !H) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.position.z = CAM.z * Math.max(1, 1.25 / camera.aspect);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', layout);
  layout();

  /* ---------- scroll → which service is in front ---------- */
  const aiPhone = matchMedia('(max-width: 767px)');
  const aiTail = () => aiPhone.matches ? 2 : 3;                    // steps after the cards (phones: no finale hold)
  function scrollProgress() {
    const r = stage.getBoundingClientRect();
    const run = stage.offsetHeight - innerHeight;
    return run > 0 ? Math.min(1, Math.max(0, -r.top / run)) : 0;
  }
  function setActive(i) {
    if (i === active) return;
    active = i;
    items.forEach((li, k) => li.classList.toggle('on', k === i));
    rippleAt(0, 0.4, 0.8);
  }
  items.forEach((li, k) => li.classList.toggle('on', k === 0));
  function goTo(i) {                                                // scroll the page to service i
    const run = stage.offsetHeight - innerHeight;
    const y = stage.getBoundingClientRect().top + scrollY + run * Math.min(1, (i + 1.5) / (NC + aiTail()));
    if (window.lenis) window.lenis.scrollTo(y, { duration: 1.1 });
    else scrollTo({ top: y, behavior: 'smooth' });
  }
  items.forEach((li, k) => li.addEventListener('click', () => goTo(k)));

  /* ---------- pointer ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const windT = new THREE.Vector2(1, 0);
  let mx = 0, my = 0, tx = 0, ty = 0, overIdx = -1, overRing = false, clickIdx = 0, downX = 0, downY = 0;
  function cast(e) {
    const r = section.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1;
    ray.setFromCamera(ndc, camera);
    // only cards actually on screen (this three.js version's raycaster also hits hidden ones)
    const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const h = ray.intersectObjects(meshes, false).find((q) => shown(q.object));
    overIdx = h ? h.object.userData.index : -1;
    section.classList.toggle('on-card', overIdx >= 0);
    // wind for the sparkles: from the g towards the point under the mouse (on the g's plane)
    if (Math.abs(ray.ray.direction.z) > 1e-4) {
      const t = (HERO.z - ray.ray.origin.z) / ray.ray.direction.z;
      if (t > 0) {
        const wx = ray.ray.origin.x + ray.ray.direction.x * t, wy = ray.ray.origin.y + ray.ray.direction.y * t - HERO.y;
        const l = Math.hypot(wx, wy) || 1;
        windT.set(wx / l, wy / l);
      }
    }
    // is the pointer on the glowing circle? (ray → the ring's plane, then distance to the circle)
    overRing = false;
    if (overIdx < 0 && Math.abs(ray.ray.direction.z) > 1e-4) {
      const t = (RING.z - ray.ray.origin.z) / ray.ray.direction.z;
      if (t > 0) {
        const qx = ray.ray.origin.x + ray.ray.direction.x * t, qy = ray.ray.origin.y + ray.ray.direction.y * t - RING.y;
        if (qy + RING.y > 0 && Math.abs(Math.hypot(qx, qy) - RING.r) < 0.85) {
          overRing = true;
          uniforms.uZapA.value = (Math.atan2(qy, qx) + Math.PI * 2) % (Math.PI * 2);
        }
      }
    }
  }
  function rippleAt(x, z, amp) { uniforms.uClicks.value[clickIdx].set(x, z, time, amp); clickIdx = (clickIdx + 1) % 4; }
  section.addEventListener('pointermove', (e) => { cast(e); kick(); });
  section.addEventListener('pointerleave', () => { mx = my = 0; overIdx = -1; overRing = false; section.classList.remove('on-card'); });
  section.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  section.addEventListener('pointerup', (e) => {
    if (e.target.closest('a, button, li') || Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
    cast(e);
    if (overIdx >= 0) openDetail(overIdx);
    else if (ray.ray.intersectPlane(plane, hit)) rippleAt(hit.x, hit.z, 1);
  });

  /* ---------- card → full-screen white detail (js/ai-popup.js) ---------- */
  const _v = new THREE.Vector3();
  // the card's outline on screen (bounding box of its 4 projected corners)
  function cardRect(i) {
    const c = cards[i], sr = canvas.getBoundingClientRect();
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
      _v.set(sx * CARD.w / 2, sy * CARD.h / 2, CARD.d / 2);
      c.grp.localToWorld(_v).project(camera);
      const x = sr.left + (_v.x + 1) / 2 * sr.width, y = sr.top + (1 - _v.y) / 2 * sr.height;
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y);
    });
    return { left: l, top: t, right: r, bottom: b, radius: Math.max(8, (r - l) * 0.06) };
  }
  let detailOpen = false;
  function openDetail(i) {
    if (!window.AIDetail || detailOpen) return;
    detailOpen = true;
    const c = cards[i];
    c.contentOff = true;                                             // its text / chip / logo fade away first
    rippleAt(c.pivot.position.x, c.pivot.position.z + 0.3, 1.2);
    setTimeout(() => {
      window.AIDetail.open(i, cardRect(i), {
        getRect: (k) => cardRect(k),
        onClosed: () => { cards.forEach((cc) => { cc.contentOff = false; }); detailOpen = false; kick(); },
      });
    }, 300);
  }

  /* ---------- visibility + loop ---------- */
  new IntersectionObserver((es) => es.forEach((e) => {
    visible = e.isIntersecting;
    if (e.isIntersecting && e.intersectionRatio > 0.4 && introT < 0) { introT = 0; rippleAt(0, 0.3, 1.3); }
    if (visible) kick();
  }), { threshold: [0, 0.4] }).observe(section);

  function kick() { if (!running && visible) { running = true; last = 0; requestAnimationFrame(tick); } }
  function tick(now) {
    if (!visible) { running = false; return; }
    requestAnimationFrame(tick);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    time += dt;
    uniforms.uTime.value = time;
    if (window.PentaLogo) window.PentaLogo.mat.uniforms.uTime.value = time;
    if (!cards[0].logo) addLogos();
    if (!heroG) addHero();

    const k = 1 - Math.pow(0.03, dt);
    tx += (mx - tx) * k; ty += (my - ty) * k;
    // lightning: snaps on fast, fades out a little slower
    // a card is popping up out of the water → lightning all round the circle
    let popping = false;
    const cc = Math.min(carousel, NC - 1);                            // card stack position (the last step is the finale)
    for (let i = 0; i < NC; i++) { const d = cc - i; if (d > -0.98 && d < -0.03) popping = true; }
    popping = popping && !reduce;
    const zt = (overRing || popping) && !reduce ? 1 : 0;
    uniforms.uZap.value += (zt - uniforms.uZap.value) * (1 - Math.pow(zt ? 0.0005 : 0.02, dt));
    uniforms.uZapAll.value += ((popping ? 1 : 0) - uniforms.uZapAll.value) * (1 - Math.pow(popping ? 0.0005 : 0.05, dt));

    // scroll decides the service in front; the carousel glides there
    // steps: empty water, the 4 cards, then the finale (cards sink, the big g pops up)
    // steps: empty, cards 1-4, one extra step still on card 4, then the finale (held for 2 steps)
    const step = Math.floor(scrollProgress() * (NC + aiTail())) - 1;   // finale (g + sparkles): held 1 step; phones: no hold, the page scrolls straight on
    setActive(step < NC ? step : step === NC ? NC - 1 : NC);
    carousel += (active - carousel) * (1 - Math.pow(reduce ? 0.0001 : 0.08, dt));

    // rise out of the water when first seen (staggered)
    if (introT >= 0 && introT < 1) introT = Math.min(1, introT + dt / (reduce ? 0.01 : 2.2));

    let frontHover = 0;
    const easeBack = (u) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };   // pop with a small overshoot
    // each card has its own natural pose: where it stands in front, and where it drifts to when pushed back
    // back poses all match the look of card 3's (upright, gentle turn + lean); only WHERE they sit varies
    // (left / right, height, depth) — fyaw / froll: pose in front; byaw / broll: change when pushed back
    const POSE = [
      { fx: 0.0,  fyaw: -0.32, froll: 0.06,  bx: -1.9, by: 1.2, bz: -1.0, byaw: 0.10, broll: -0.03 },
      { fx: 0.45, fyaw: -0.18, froll: -0.04, bx: 1.6,  by: 1.4, bz: -1.0, byaw: 0.06, broll: 0.01 },
      { fx: -0.3, fyaw: -0.40, froll: 0.08,  bx: -1.5, by: 1.6, bz: -1.2, byaw: 0.18, broll: -0.05 },
      { fx: 0.25, fyaw: -0.26, froll: -0.06, bx: 1.7,  by: 1.3, bz: -0.9, byaw: 0.12, broll: 0.03 },
    ];
    // finale: 0 → 1 as the scroll moves past the last card; cards sink one after another, then the g rises
    const fin = Math.min(1, Math.max(0, carousel - (NC - 1)));
    const ss = (v) => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
    cards.forEach((c, i) => {
      const P = POSE[i % POSE.length];
      // d = how far the scroll is past this card: < -1 still under water, -1…0 popping up, ≥ 0 standing
      // (0 = in front; 1, 2, 3 = stepped back behind the newer cards)
      const d = cc - i;
      // first arrival: cards also rise in a staggered intro
      const st = introT < 0 ? (reduce ? 1 : 0) : Math.min(1, Math.max(0, introT * 1.6));
      let up;
      if (d <= -1) up = 0;
      else if (d < 0) up = easeBack(Math.min(1, d + 1));
      else up = 1;
      up *= i === 0 ? (1 - Math.pow(1 - st, 3)) : 1;
      up *= 1 - ss((fin - (NC - 1 - i) * 0.07) / 0.45);               // finale: sink back under, front card first
      if (c.wasUp && up <= 0.02) rippleAt(c.pivot.position.x, c.pivot.position.z + 0.3, 1.1);       // gulp as it goes under
      if (c.wasUp === false && up > 0.02) rippleAt(c.pivot.position.x, c.pivot.position.z + 0.3, 1.4);   // splash as it breaks the surface
      c.wasUp = up > 0.02;
      const back = Math.max(0, d);                                   // depth in the stack
      const b1 = Math.min(1, back), bMore = Math.max(0, back - 1);
      const x = P.fx * (1 - b1) + P.bx * b1 + Math.sign(P.bx) * bMore * 1.3;
      const z = -back * 3.2 + P.bz * b1 + Math.min(1, Math.max(0, -d)) * 1.2;   // pops up just in front, then settles
      const rising = d < 0 && d > -1 ? Math.min(1, d + 1) : 1;        // 0 → 1 while breaking through the surface
      const front = Math.max(0, 1 - back);
      c.hover += (((overIdx === i) ? 1 : 0) - c.hover) * (1 - Math.pow(0.01, dt));
      if (i === active) frontHover = c.hover;
      const bob = reduce ? 0 : Math.sin(time * 0.9 + i * 1.7) * 0.14;
      const y = CARD.y + bob + P.by * b1 + bMore * 0.6 + c.hover * (0.3 + 0.3 * front) - (1 - up) * (CARD.h + 1.5);
      c.pivot.position.set(x, 0, z);
      c.grp.position.y = y;
      // water resistance while rising: it comes up turned and leaning, then rights itself
      const wob = reduce ? 0 : (1 - rising);
      const sway = reduce ? 0 : Math.sin(time * 0.4 + i * 2.1) * 0.05;
      const yaw = P.fyaw * (1 - b1) + (P.fyaw + P.byaw) * b1 + sway + front * tx * 0.3 + wob * 0.7 * (i % 2 ? -1 : 1);
      const roll = P.froll * (1 - b1) + (P.froll + P.broll) * b1 + Math.sin(rising * Math.PI) * 0.12 * (i % 2 ? 1 : -1) - tx * 0.03 * front;
      const pitch = 0.04 + ty * 0.08 * front + wob * 0.25 + Math.sin(time * 0.6 + i) * 0.015;
      c.grp.rotation.set(pitch, yaw, roll);
      const focus = Math.max(0.25, 1 - back * 0.28);
      c.mat.uniforms.uFocus.value = focus;
      c.mat.uniforms.uHover.value = c.hover;
      c.cf += ((c.contentOff ? 0 : 1) - c.cf) * (1 - Math.pow(c.contentOff ? 0.0001 : 0.01, dt));
      c.faceMat.opacity = Math.max(0, 1 - back * 0.55) * c.cf;
      c.chip.material.opacity = focus * c.cf;
      c.arrow.material.opacity = Math.max(0, 1 - back * 0.55) * c.cf;
      c.arrow.visible = c.cf > 0.02;
      c.arrow.position.z = BTN.z + Math.sin(time * 1.6 + i) * 0.06 + c.hover * 0.15;   // floats just off the card, comes forward on hover
      if (c.logo) c.logo.visible = c.cf > 0.35;
      c.grp.visible = up > 0.001;
      uniforms.uCards.value[i].set(x, z, y, up > 0.02 ? Math.min(1, up) * focus : 0);
    });
    // the big g: rises out of the water with one full turn, sparkles swirl round it while it pops, then fade
    const gp = Math.min(1, Math.max(0, (fin - 0.42) / 0.5));
    if (heroG) {
      const gUp = gp > 0 ? easeBack(gp) : 0;
      heroG.visible = gp > 0.001;
      if (heroG.wasUp === false && gp > 0.02) { rippleAt(0, HERO.z + 0.3, 1.6); spU.uBurst.value = time; spU.uC.value.y = HERO.y - 1.5; }   // sparks burst out
      heroG.wasUp = gp > 0.02;
      const bobG = reduce ? 0 : Math.sin(time * 0.9) * 0.15;
      heroG.position.set(0, HERO.y + bobG - (1 - gUp) * (HERO.h + 2.5), HERO.z);
      const spin = reduce ? 0 : -Math.PI * 2 * (1 - (1 - Math.pow(1 - gp, 3)));
      heroG.rotation.set(0.05 + ty * 0.06, spin + Math.sin(time * 0.5) * 0.35 + tx * 0.35, 0);
    }
    // sparks live on their own clock once burst; they only cut out if the g goes back under
    const sp = reduce ? 0 : (gp > 0.01 ? 1 : 0);
    spU.uSp.value += (sp - spU.uSp.value) * (1 - Math.pow(0.02, dt));
    spU.uWind.value.lerp(windT, 1 - Math.pow(0.15, dt));             // wind turns smoothly towards the pointer
    sparkles.visible = spU.uSp.value > 0.002 && time - spU.uBurst.value < 8;

    uniforms.uRipAmp.value = 0.5 + frontHover * 0.8 + (introT >= 0 && introT < 1 ? 1.2 * (1 - introT) : 0);

    camera.position.x = tx * 2.2;
    camera.position.y = CAM.y - ty * 0.9;
    camera.lookAt(LOOK);
    if (document.querySelector('.aid.show')) return;               // white detail fully covers the scene: skip the GPU work
    renderer.render(scene, camera);
    if (window.aiLensDraw) window.aiLensDraw(canvas);              // cursor lens over the title (js/lens.js) copies this frame
  }
})();
