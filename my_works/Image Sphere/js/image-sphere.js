/* ==========================================================
   Process — pinned scroll scene, after Bottle Banner/vante.html + pillar.html.
   The section heading scrolls normally; then the stage pins and scrolling drives one progress value p (0 → 1):
     - the four process steps run right across the screen from both sides
       (01 and 03 travel left → right, 02 and 04 right → left);
     - a WebGL ribbon of our work (See Our Work: videos + photos, images/works/) sweeps through space along a
       3D curve: faded behind the text on its first pass, in front of it once it turns toward the camera;
     - as the last cards fly off, a globe of work tiles forms (as in pillar.html): the tiles fly in from across
       the screen into a ball that spins half a turn while it forms (the mouse steers it), then the camera dives inside.
   Card stills + the globe atlas are embedded (js/image-sphere-textures.js) so it also works when the page is opened as a file; over http the
   video cards play live. Uses the global THREE (r128).
   ========================================================== */
(() => {
  const T = window.THREE, TEX = window.PROCESS_TEX;
  const track = document.querySelector('.prb-track');
  if (!track || !T || !TEX) return;
  const stage = track.querySelector('.prb-stage');
  const canvasBack = stage.querySelector('.prb-gl-back'), canvasFront = stage.querySelector('.prb-gl-front');
  const bot = stage.querySelector('.prb-bot');
  const headEl = stage.querySelector('.prb-intro');

  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const out = (t) => 1 - (1 - t) ** 3;
  const span = (p, a, b) => clamp((p - a) / (b - a));

  // the scene is drawn twice: a back layer (behind the step text, faded by CSS) and a front layer.
  // The ribbon's first pass goes in the back layer, the rest of it and the globe in the front layer.
  let renderers;
  try {
    renderers = [canvasBack, canvasFront].map((cv) => new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }));
  } catch (e) { return; }
  renderers.forEach((r) => r.setClearColor(0, 0));
  const scene = new T.Scene();
  const FOV = 35, camera = new T.PerspectiveCamera(FOV, 1, 0.1, 100);
  let baseFov = FOV, lastFov = 0;

  /* ---------- ribbon path (same curve as vante) ---------- */
  let path, PATH_L = 1, SPLIT = 1e9;
  const SAMPLES = 1200, pathP = [], pathT = [];
  const PH0 = -1.5, PH1 = Math.PI * 2 + 1.35;
  function buildPath() {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const t = i / 160, ph = mix(PH0, PH1, t), cs = Math.cos(ph), u = 2 * t - 1;
      // a shallow arc close to the camera, then long runs far behind it
      const depth = cs > 0 ? 7.6 + 16.4 * cs ** 0.9 : 7.6 + 2.2 * cs;
      const edge = 0.84 + 0.5 * span(0.14 - t, 0, 0.14) + 0.8 * span(t, 0.84, 1);
      pts.push(new T.Vector3(edge * Math.sin(ph) * depth * 0.561, 0.5 * Math.sign(u) * Math.abs(u) ** 1.4 * depth * 0.63, -depth));
    }
    path = new T.CatmullRomCurve3(pts, false, 'centripetal');
    path.arcLengthDivisions = 1500;
    PATH_L = path.getLength();
    pathP.length = pathT.length = 0;
    for (let i = 0; i <= SAMPLES; i++) { const u = i / SAMPLES; pathP.push(path.getPointAt(u)); pathT.push(path.getTangentAt(u)); }
    // split point: after the far run, where the ribbon sweeps in close to the camera
    let far = 0;
    for (let i = 0; i <= SAMPLES / 2; i++) if (pathP[i].z < pathP[far].z) far = i;
    let k = far;
    while (k < SAMPLES && pathP[k].z < -9.5) k++;
    SPLIT = (k / SAMPLES) * PATH_L;
  }
  const at = (s, op, ot) => {
    const f = clamp(s / PATH_L) * SAMPLES, i = Math.min(SAMPLES - 1, Math.floor(f)), k = f - i;
    op.lerpVectors(pathP[i], pathP[i + 1], k); ot.lerpVectors(pathT[i], pathT[i + 1], k).normalize();
  };

  /* ---------- ribbon cards (our work) ---------- */
  const CARD_W = 2.1, CARD_H = 1.32, GAP = 0.03, STEP = CARD_W + GAP, NX = 28, NY = 3, CA = CARD_W / CARD_H;
  const vs = `attribute float aS;varying float vS;varying vec2 vUv;
  void main(){vUv=uv;vS=aS;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  const fs = `uniform sampler2D map;uniform vec2 cover;uniform float aspect,ready,radius,split,layer;varying vec2 vUv;varying float vS;
  void main(){
    if((layer<.5)!=(vS<split))discard;                     // back layer: before the split; front layer: after it
    vec2 q=(abs(vUv-.5)-.5)*vec2(aspect,1.)+radius;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
    float px=fwidth(d),a=1.-smoothstep(-px,px,d);
    if(a<.01)discard;
    vec2 uv=vUv;if(!gl_FrontFacing)uv.x=1.-uv.x;
    vec3 c=mix(vec3(.08,.07,.18),texture2D(map,(uv-.5)*cover+.5).rgb,ready);
    float edge=smoothstep(-.012-px,-.012,d);
    gl_FragColor=vec4(mix(c,vec3(1.),edge*.1),a);
  }`;
  const live = location.protocol.startsWith('http');            // local media in WebGL is blocked on file://
  const layerU = { value: 0 };                                   // shared by every material: which layer is drawing
  const cards = TEX.works.map((w, i) => {
    const geo = new T.PlaneGeometry(1, 1, NX, NY);
    geo.setAttribute('aS', new T.BufferAttribute(new Float32Array((NX + 1) * (NY + 1)), 1));
    const mat = new T.ShaderMaterial({
      vertexShader: vs, fragmentShader: fs, transparent: true, side: T.DoubleSide, extensions: { derivatives: true },
      uniforms: { map: { value: null }, cover: { value: new T.Vector2(1, 1) }, aspect: { value: CA }, ready: { value: 0 }, radius: { value: 0.018 },
        split: { value: 1e9 }, layer: layerU },
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.visible = false;
    scene.add(mesh);
    const c = { i, title: w.name, geo, mat, mesh, v: null, active: false };
    const fit = (vw, vh) => { const va = vw / vh; mat.uniforms.cover.value.set(va > CA ? CA / va : 1, va > CA ? 1 : va / CA); mat.uniforms.ready.value = 1; };
    const img = new Image();
    img.onload = () => {
      if (mat.uniforms.map.value && mat.uniforms.map.value.isVideoTexture) return;
      const tex = new T.Texture(img); tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
      mat.uniforms.map.value = tex; fit(img.naturalWidth, img.naturalHeight);
    };
    img.src = w.still;
    if (live && /\.(webm|mp4)$/i.test(w.src)) {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: w.src });
      v.setAttribute('playsinline', '');
      v.addEventListener('loadeddata', () => {
        const tex = new T.VideoTexture(v); tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
        mat.uniforms.map.value = tex; fit(v.videoWidth, v.videoHeight);
      });
      c.v = v;
    }
    return c;
  });
  const N = cards.length;

  /* ---------- globe of work tiles (as in pillar.html), 8 rows ---------- */
  const TAU = Math.PI * 2, SROWS = 8, SR = 3, SZ = 11.5;
  const LAT0 = -1.25, LAT1 = 1.25, LAT_STEP = (LAT1 - LAT0) / SROWS;
  const TGAP = 0.07;                                              // the same gap between globe tiles everywhere (world units)
  // each tile fills its own patch of the sphere (a band of latitude × a slice of longitude), less an even gap all
  // round, so the pictures squeeze to fit and the gaps are identical on every row. In the tile's frame (+z out,
  // +x east, +y north) a vertex maps to (lon, lat) on the ball; the longitude gap is worked out at each vertex's own
  // latitude, so even the top and bottom edges keep the same gap. bend 0 = flat (while the tile flies in)
  const tvs = `uniform vec2 size;uniform float bend,R,lat0,lonStep,gap;varying vec2 vUv;
  void main(){
    vUv=uv;
    vec3 fl=vec3(position.xy*size,0.);
    float lat=lat0+position.y*(${LAT_STEP.toFixed(6)}-gap/R);
    float lon=position.x*(lonStep-gap/(R*cos(lat)));
    vec3 P=R*vec3(cos(lat)*sin(lon),sin(lat),cos(lat)*cos(lon));
    vec3 d=P-R*vec3(0.,sin(lat0),cos(lat0));
    vec3 sph=vec3(d.x,dot(d,vec3(0.,cos(lat0),-sin(lat0))),dot(d,vec3(0.,sin(lat0),cos(lat0))));
    gl_Position=projectionMatrix*modelViewMatrix*vec4(mix(fl,sph,bend),1.);
  }`;
  const tfs = `uniform sampler2D map;uniform vec4 cell;uniform float aspect,ready,radius,alpha,layer;varying vec2 vUv;
  void main(){
    if(layer<.5)discard;                                    // the globe is drawn in the front layer only
    vec2 q=(abs(vUv-.5)-.5)*vec2(aspect,1.)+radius;
    float d=length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
    float px=fwidth(d),a=1.-smoothstep(-px,px,d);
    if(a<.01)discard;
    vec2 uv=vUv;if(!gl_FrontFacing)uv.x=1.-uv.x;
    vec3 c=mix(vec3(.08,.07,.18),texture2D(map,cell.xy+uv*cell.zw).rgb,ready);   // its cell of the case atlas
    float edge=smoothstep(-.012-px,-.012,d);
    gl_FragColor=vec4(mix(c,vec3(1.),edge*.1),a*alpha);
  }`;
  // the globe shows the case studies (pentame.com/cases, images/cases/), packed into one atlas texture
  const G = TEX.globe;
  const atlasU = { value: null }, atlasReady = { value: 0 };
  if (G) {
    const img = new Image();
    img.onload = () => {
      const tex = new T.Texture(img);
      tex.minFilter = T.LinearFilter; tex.generateMipmaps = false; tex.anisotropy = 4; tex.needsUpdate = true;
      atlasU.value = tex; atlasReady.value = 1;
    };
    img.src = G.atlas;
  }
  const cellOf = (k) => {                                       // uv rectangle of case k in the atlas (inset a hair)
    if (!G) return new T.Vector4(0, 0, 1, 1);
    const c = k % G.cols, r = Math.floor(k / G.cols), ix = 0.5 / (G.cols * 256), iy = 0.5 / (G.rows * 161);
    return new T.Vector4(c / G.cols + ix, 1 - (r + 1) / G.rows + iy, 1 / G.cols - 2 * ix, 1 / G.rows - 2 * iy);
  };
  const tileGeo = new T.PlaneGeometry(1, 1, 16, 10);              // subdivided so it can curve
  const tiles = [], dummy = new T.Object3D();
  for (let r = 0; r < SROWS; r++) {
    const lat = LAT0 + (r + 0.5) * LAT_STEP;
    // tiles per row: keeps them close to the card shape on every row
    const n = Math.max(4, Math.round(TAU * Math.cos(lat) / (LAT_STEP * CA)));
    const lonStep = TAU / n;
    const fw = SR * Math.cos(lat) * lonStep - TGAP, fh = SR * LAT_STEP - TGAP;   // its size flat (while flying in)
    for (let j = 0; j < n; j++) {
      const lon = (j + (r % 2) * 0.5) / n * TAU, k = tiles.length % (G ? G.count : 1);
      const mat = new T.ShaderMaterial({
        vertexShader: tvs, fragmentShader: tfs, transparent: true, depthWrite: false, side: T.DoubleSide, extensions: { derivatives: true },
        uniforms: { map: atlasU, cell: { value: cellOf(k) }, ready: atlasReady, aspect: { value: fw / fh }, radius: { value: 0.03 }, alpha: { value: 1 }, layer: layerU,
          size: { value: new T.Vector2(fw, fh) }, bend: { value: 0 }, R: { value: SR },
          lat0: { value: lat }, lonStep: { value: lonStep }, gap: { value: TGAP } },
      });
      const mesh = new T.Mesh(tileGeo, mat);
      mesh.frustumCulled = false; mesh.visible = false;
      scene.add(mesh);
      const lp = new T.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
      dummy.position.copy(lp); dummy.lookAt(lp.clone().multiplyScalar(2));      // +z faces outward
      const i = tiles.length, seed = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);
      tiles.push({ mesh, mat, lp, q: dummy.quaternion.clone(), k, seed, fw, fh });
    }
  }

  /* ---------- layout ---------- */
  let W = 1, H = 1, asp = 1;
  function resize() {
    W = stage.clientWidth || innerWidth; H = stage.clientHeight || innerHeight; asp = W / H;
    renderers.forEach((r) => { r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(W, H, false); });
    camera.aspect = asp; camera.fov = baseFov = asp < 16 / 9 ? Math.atan(0.561 / asp) * 360 / Math.PI : FOV;
    lastFov = 0; camera.updateProjectionMatrix();
    measureSteps();
    render();
  }

  /* ---------- the four step lines ---------- */
  // each runs fully across the screen within its window of p; dir +1 = left → right, −1 = right → left
  const STEPS = [
    { el: stage.querySelector('.prb-s1'), a: 0.06, b: 0.2, dir: 1 },
    { el: stage.querySelector('.prb-s2'), a: 0.17, b: 0.31, dir: -1 },
    { el: stage.querySelector('.prb-s3'), a: 0.28, b: 0.42, dir: 1 },
    { el: stage.querySelector('.prb-s4'), a: 0.39, b: 0.53, dir: -1 },
  ].filter((s) => s.el);
  function measureSteps() { STEPS.forEach((s) => { s.w = s.el.getBoundingClientRect().width; }); }

  /* ---------- scroll ---------- */
  let target = 0, p = 0;
  const readScroll = () => {
    const r = track.getBoundingClientRect();
    target = clamp(-r.top / Math.max(1, r.height - innerHeight));
  };

  /* ---------- mouse steers the globe: x turns it, y tilts it (smoothed) ---------- */
  let mx = 0, my = 0, smx = 0, smy = 0;
  // phones: the globe only turns sideways (no up / down tilt from a drag), and once inside it spins slowly by itself
  const phoneMQ = matchMedia('(max-width: 767px)');
  let autoA = 0, autoLast = performance.now();
  stage.addEventListener('pointermove', (e) => {
    if (phoneMQ.matches) return;                                     // touch: no steering tilt, the drag does it
    const b = stage.getBoundingClientRect();
    mx = (e.clientX - b.left) / b.width * 2 - 1; my = (e.clientY - b.top) / b.height * 2 - 1;
  });
  stage.addEventListener('pointerleave', () => { mx = my = 0; });

  /* ---------- drag the globe around (with a little momentum after letting go) ---------- */
  // the drag is kept as its own rotation, turned about the screen's axes (vertical axis for sideways drags,
  // horizontal axis for up/down drags), so it spins a full 360 degrees any way and always follows the hand
  let globeOn = false, dragging = false, lx = 0, ly = 0, velYaw = 0, velPitch = 0;
  const qD = new T.Quaternion(), qStep = new T.Quaternion(), AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0);
  // after a while with no dragging, the drag rotation eases away completely: the globe goes back to its normal
  // (scroll-driven) angle, vertically and horizontally
  const LEVEL_AFTER = 1500, qHome = new T.Quaternion();
  let lastDrag = 0, zoomNow = 0;
  const spin = (yaw, pitch) => {
    if (yaw) { qStep.setFromAxisAngle(AY, yaw); qD.premultiply(qStep); }
    if (pitch) { qStep.setFromAxisAngle(AX, pitch); qD.premultiply(qStep); }
  };
  stage.addEventListener('pointerdown', (e) => {
    if (!globeOn || e.button !== 0) return;
    dragging = true; lx = e.clientX; ly = e.clientY; velYaw = velPitch = 0; lastDrag = performance.now();
    stage.classList.add('is-dragging');
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    // no preventDefault here: it would stop the mouse events the site's custom cursor follows
  });
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lx, dy = e.clientY - ly;
    lx = e.clientX; ly = e.clientY;
    // outside, the globe turns the way it is dragged; inside it (looking at the far wall) both directions flip
    const dir = zoomNow > 0.5 ? -1 : 1;
    velYaw = dir * dx * 0.006; velPitch = phoneMQ.matches ? 0 : dir * dy * 0.004;   // phones: sideways only
    spin(velYaw, velPitch);
    lastDrag = performance.now();
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    try { stage.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  /* ---------- pose ---------- */
  const op = new T.Vector3(), ot = new T.Vector3(), up = new T.Vector3(), Y = new T.Vector3(0, 1, 0), vp = new T.Vector3();
  function poseRibbon(c, head) {
    const pos = c.geo.attributes.position, sAttr = c.geo.attributes.aS, centre = head - c.i * STEP;
    for (let iy = 0; iy <= NY; iy++) for (let ix = 0; ix <= NX; ix++) {
      const k = iy * (NX + 1) + ix, lu = ix / NX - 0.5, lv = 0.5 - iy / NY;
      at(centre + lu * CARD_W, op, ot);
      sAttr.setX(k, centre + lu * CARD_W);
      up.copy(Y).addScaledVector(ot, -Y.dot(ot)).normalize();      // keep the sheet upright
      vp.copy(op).addScaledVector(up, lv * CARD_H);
      pos.setXYZ(k, vp.x, vp.y, vp.z);
    }
    pos.needsUpdate = true; sAttr.needsUpdate = true;
  }

  // timeline: steps + ribbon in the first half, then the globe forms as the last cards fly off
  const RIB_A = 0.06, RIB_B = 0.48, SPH0 = 0.44;
  const qG = new T.Quaternion(), eul = new T.Euler(), sp = new T.Vector3(), nrm = new T.Vector3(), ctr = new T.Vector3();
  const tq = new T.Quaternion(), qI = new T.Quaternion();
  function render() {
    const pp = p, p2 = span(pp, SPH0, 1);
    // steps: off one side → off the other side, eased a little at both ends
    // steps, one at a time: slide in from its side to the centre, hold, then glide away to the back and to the
    // other side (shrinking, blurring and fading)
    for (const s of STEPS) {
      const t = span(pp, s.a, s.b);
      if (t <= 0 || t >= 1) { s.el.style.visibility = 'hidden'; continue; }
      const inT = out(span(t, 0, 0.34)), outT = ease(span(t, 0.6, 1));
      const reach = W / 2 + s.w / 2 + 40;
      const x = s.dir * (mix(-reach, 0, inT) + outT * W * 0.3);
      const sc = 1 - 0.5 * outT;
      s.el.style.visibility = 'visible';
      s.el.style.transform = `translate3d(${x.toFixed(1)}px,0,0) translate(-50%,-50%) scale(${sc.toFixed(4)})`;
      s.el.style.opacity = (1 - span(t, 0.7, 1)).toFixed(3);
      s.el.style.filter = outT > 0.001 ? `blur(${(outT * 12).toFixed(2)}px)` : '';
    }
    // heading: holds for a moment, then goes back into the distance - shrinking, blurring and fading
    if (headEl) {
      const k = ease(span(pp, 0.015, 0.11));
      headEl.style.transform = `translate(-50%,-50%) scale(${(1 - 0.5 * k).toFixed(4)})`;
      headEl.style.opacity = (1 - span(pp, 0.04, 0.11)).toFixed(3);
      headEl.style.filter = k > 0.001 && k < 0.999 ? `blur(${(k * 14).toFixed(2)}px)` : (k >= 0.999 ? 'blur(14px)' : '');
      headEl.style.visibility = pp > 0.115 ? 'hidden' : '';
    }
    if (bot) bot.style.opacity = 1 - span(pp, 0.6, 0.7);
    // ribbon: cards fly along the path and leave off the far end
    const pr = span(pp, RIB_A, RIB_B), head = mix(0, PATH_L + N * STEP, pr);
    for (const c of cards) {
      const s = head - c.i * STEP, end = PATH_L - CARD_W;
      c.mesh.visible = s > CARD_W && s < end;
      if (c.mesh.visible) poseRibbon(c, head);
      c.active = c.mesh.visible;
      c.mat.uniforms.split.value = SPLIT;
    }
    // globe, all on scroll: the tiles fly in from across the screen (close to the viewer) and build the ball,
    // it turns half a turn, then the camera dives deep inside
    const zoom = ease(span(p2, 0.56, 0.9));
    // spins from the moment it starts forming: exactly half a turn in total, then it goes inside
    const rot = Math.PI * mix(span(p2, 0, 0.56), ease(span(p2, 0, 0.56)), 0.5);
    const tilt = 0.3 * (1 - zoom);
    ctr.set(0, 0, mix(-SZ, 0, zoom));
    smx += (mx - smx) * 0.06; smy += (my - smy) * 0.06;
    // dragging: momentum after release, easing off
    globeOn = p2 > 0.05;
    zoomNow = zoom;                                                     // from when it forms, outside and inside
    stage.classList.toggle('can-drag', globeOn);
    if (!dragging) {
      spin(velYaw, velPitch);
      velYaw *= 0.94; velPitch *= 0.9;
      if (Math.abs(velYaw) < 1e-5) velYaw = 0;
      if (Math.abs(velPitch) < 1e-5) velPitch = 0;
      if (!velYaw && !velPitch && performance.now() - lastDrag > LEVEL_AFTER && Math.abs(qD.w) < 0.99999) {
        qD.slerp(qHome, 0.05);
      }
    }
    // phones, inside the globe: a slow continuous turn (eases in with the dive, pauses while dragging)
    const nowA = performance.now(), dtA = Math.min(0.05, (nowA - autoLast) / 1000); autoLast = nowA;
    if (phoneMQ.matches && !dragging) autoA += dtA * 0.25 * span(zoom, 0.5, 1);
    eul.set(tilt + smy * 0.45, rot + smx * 1.1 + autoA, 0);
    qG.setFromEuler(eul).premultiply(qD);                                    // scroll spin + mouse, then the drag
    for (const t of tiles) {
      // gather: each tile travels from its spot across the screen into its place on the ball (staggered)
      const mt = span(p2, t.seed * 0.16, 0.2 + t.seed * 0.16);
      if (mt <= 0) { t.mesh.visible = false; continue; }
      const g = out(mt);
      nrm.copy(t.lp).applyQuaternion(qG);
      sp.copy(nrm).multiplyScalar(SR).add(ctr);                               // its place on the ball
      // start: spread wide across the view, near the camera, facing the viewer
      const sx = t.lp.x * (4.2 + t.seed * 2.4) * Math.max(1, asp * 0.8), sy = t.lp.y * (2.6 + t.seed * 1.2), sz = -2.8 - t.seed * 2.6;
      t.mesh.position.set(mix(sx, sp.x, g), mix(sy, sp.y, g), mix(sz, sp.z, g));
      tq.copy(qG).multiply(t.q);
      t.mesh.quaternion.copy(qI).slerp(tq, g);
      const sc = mix(1.25, 1, g);
      t.mat.uniforms.size.value.set(t.fw * sc, t.fh * sc);
      t.mat.uniforms.bend.value = g;                                          // curves onto the ball as it lands
      // on the ball: the back shows faintly; inside: only the far wall remains. In flight: fully visible
      const facing = -nrm.dot(sp.normalize());
      const near = 1 - span(zoom, 0, 0.45), far = mix(0.22, 1, span(zoom, 0.2, 0.8));
      const onBall = mix(far, near, clamp((facing + 0.12) / 0.24));
      const a = mix(1, onBall, g) * span(mt, 0, 0.18) * (t.mesh.position.z < -0.25 ? 1 : 0);
      t.mat.uniforms.alpha.value = a;
      t.mesh.visible = a > 0.005;
    }
    // widen the lens as we go inside, for an immersive wall of work
    const fov = mix(baseFov, Math.max(baseFov, 78), zoom);
    if (fov !== lastFov) { camera.fov = lastFov = fov; camera.updateProjectionMatrix(); }
    renderers.forEach((r, layer) => { layerU.value = layer; r.render(scene, camera); });
  }

  /* ---------- loop: runs only while the section is on screen ---------- */
  let running = false, onScreen = false;
  function loop() {
    if (!onScreen) { running = false; cards.forEach((c) => c.v && !c.v.paused && c.v.pause()); return; }
    readScroll();
    p += (target - p) * 0.12;
    if (Math.abs(target - p) < 0.00005) p = target;
    for (const c of cards) {
      if (!c.v) continue;
      if (c.active && c.v.paused) c.v.play().catch(() => {});
      else if (!c.active && !c.v.paused) c.v.pause();
    }
    render();
    requestAnimationFrame(loop);
  }
  new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;      // the latest entry (several can arrive at once)
    if (onScreen && !running) { running = true; readScroll(); p = target; requestAnimationFrame(loop); }
  }, { rootMargin: '200px 0px' }).observe(track);

  buildPath();
  addEventListener('resize', resize);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureSteps(); render(); });
  resize();
})();
