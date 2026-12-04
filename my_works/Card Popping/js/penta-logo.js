/* ==========================================================
   Shared 3D logo mark ("g") for the card scene — geometry + glossy material only (no renderer).
   Exposes window.PentaLogo = { geo, mat, size }, used by js/ai-cards-3d.js (logo on every card + finale "g").
   Extracted from the original js/logo3d.js.
   ========================================================== */
(function () {
  if (typeof THREE === 'undefined' || !THREE.SVGLoader || !THREE.BufferGeometryUtils) return;
  // The three cyan paths of the logo mark (copied from images/logo.svg)
  const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="90 0 40 64">
    <path d="M117.1,3.7c-5.8,3.6-9.4,11.1-9.7,16.1c-0.2,2.7,0,5.9,2.2,7.8c2.1,1.7,5.9,2.9,8.5,1.7v0.3c-2.8,4.2-9,3.6-11.6,1.5c-2.8-2.4-3.1-6.2-2.8-9.7C104.2,15.2,109.9,8.2,117.1,3.7"/>
    <path d="M114.3,32.4c5.3-3.2,8.5-10.1,8.8-14.6c0.2-2.5,0-5.3-2-7c-1.9-1.5-5.4-2.6-7.7-1.5V8.9c2.5-3.8,8.2-3.2,10.6-1.3c2.5,2.2,2.8,5.7,2.5,8.8C126,22,120.8,28.3,114.3,32.4"/>
    <path d="M94.9,45.9c0,0,35.1-39.3,23.6,17.1C120.9,47.2,120.9,22.6,94.9,45.9z"/>
  </svg>`;


  /* ---------- Geometry from the SVG paths ---------- */
  const data = new THREE.SVGLoader().parse(SVG);
  const EX = { depth: 2.6, bevelThickness: 1.5 };               // overall thickness reference

  /* Every stroke of the mark → a soft, fully rounded tapered tube (no flat "paper cut" faces).
     Each SVG outline is split at its two tips into two edge curves, both resampled by arc
     length; the tube runs along their mid-line with an elliptical cross-section that
     follows the stroke's real width and narrows to rounded tips. */
  function resample(pts, n) {
    const L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = L[L.length - 1], out = [];
    let j = 1;
    for (let s = 0; s <= n; s++) {
      const target = (s / n) * total;
      while (j < pts.length - 1 && L[j] < target) j++;
      const seg = (L[j] - L[j - 1]) || 1, t = Math.min(1, Math.max(0, (target - L[j - 1]) / seg));
      out.push(new THREE.Vector2().lerpVectors(pts[j - 1], pts[j], t));
    }
    return out;
  }
  function strokeGeometry(shape) {
    let P = shape.getPoints(80);
    if (P.length > 1 && P[0].distanceTo(P[P.length - 1]) < 1e-3) P.pop();
    // tips: the path start, and the outline point farthest from it
    let far = 0, fd = 0;
    P.forEach((p, i) => { const d = p.distanceTo(P[0]); if (d > fd) { fd = d; far = i; } });
    const sideA = P.slice(0, far + 1);
    const sideB = P.slice(far).concat([P[0]]).reverse();
    const M = 240, K = 56;
    const A = resample(sideA, M), B = resample(sideB, M);
    const zMid = EX.depth / 2, zMax = EX.depth / 2 + EX.bevelThickness;
    const C = [], W = [];
    for (let i = 0; i <= M; i++) {
      C.push(new THREE.Vector2().addVectors(A[i], B[i]).multiplyScalar(0.5));
      W.push(A[i].distanceTo(B[i]) / 2);
    }
    const wMax = Math.max(...W);
    // half-span vectors, then a few smoothing passes so tight bends fan out evenly (no creases)
    let H = A.map((a, i) => new THREE.Vector2().subVectors(a, B[i]).multiplyScalar(0.5));
    let Cs = C;
    for (let pass = 0; pass < 12; pass++) {
      const sm = (arr) => arr.map((v, i) => (i === 0 || i === M) ? v.clone()
        : new THREE.Vector2().addScaledVector(arr[i - 1], 0.25).addScaledVector(v, 0.5).addScaledVector(arr[i + 1], 0.25));
      H = sm(H); Cs = sm(Cs);
    }
    const pos = [], idx = [];
    for (let i = 0; i <= M; i++) {
      // cross-section spans the real stroke: from edge B to edge A (no flips on tight curves)
      const hx = H[i].x, hy = H[i].y;
      const tip = Math.sin(Math.PI * (i / M));                   // 0 at the tips → round, closed ends
      const sw = 1.08 * (0.35 + 0.65 * Math.pow(tip, 0.35));
      const d = zMax * Math.pow(Math.min(1, W[i] / (wMax * 0.6)), 0.5) * Math.pow(tip, 0.45);
      for (let k = 0; k < K; k++) {
        const th = (k / K) * Math.PI * 2, c = Math.cos(th) * sw;
        pos.push(Cs[i].x + hx * c, Cs[i].y + hy * c, zMid + d * Math.sin(th));
      }
    }
    for (let i = 0; i < M; i++) {
      for (let k = 0; k < K; k++) {
        const a = i * K + k, b = i * K + (k + 1) % K, c = a + K, e = b + K;
        idx.push(a, c, b, b, c, e);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  /* Bottom swoosh: one continuous spine curve (average of the two SVG edge curves),
     a smoothed width profile measured from the real outline, and round cross-sections
     → it bends as a single smooth curve instead of folding like cut paper. */
  function swooshGeometry(shape) {
    const V2 = THREE.Vector2;
    const spine = new THREE.CubicBezierCurve(new V2(94.9, 45.9), new V2(107.9, 34.25), new V2(125.45, 26.9), new V2(118.5, 63.0));
    const M = 260, K = 56;
    const C = spine.getSpacedPoints(M);
    // crescent width profile: thickest at the bend (~62% along), tapering smoothly to both tips
    const wPeak = 2.16, skew = Math.log(0.5) / Math.log(0.62);
    // extra taper over the last 40% → the bottom end narrows to a sharp needle point like the left tip
    const W = C.map((_, i) => wPeak * Math.pow(Math.sin(Math.PI * Math.pow(i / M, skew)), 0.85)
      * Math.pow(Math.min(1, (1 - i / M) / 0.4), 0.6));
    const wMax = wPeak;
    const zMid = EX.depth / 2, zMax = EX.depth / 2 + EX.bevelThickness;
    const pos = [], idx = [];
    for (let i = 0; i <= M; i++) {
      const u = i / M;
      const tan = spine.getTangentAt(u);
      const nx = -tan.y, ny = tan.x;
      const w = Math.max(W[i], 0.02);
      const d = zMax * 0.85 * Math.pow(Math.min(1, w / wMax), 0.6);
      for (let k = 0; k < K; k++) {
        const th = (k / K) * Math.PI * 2;
        pos.push(C[i].x + nx * w * Math.cos(th), C[i].y + ny * w * Math.cos(th), zMid + d * Math.sin(th));
      }
    }
    for (let i = 0; i < M; i++) for (let k = 0; k < K; k++) {
      const a = i * K + k, b = i * K + (k + 1) % K, c = a + K, e = b + K;
      idx.push(a, c, b, b, c, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const parts = [];
  data.paths.forEach((p, pi) => THREE.SVGLoader.createShapes(p).forEach((s) =>
    parts.push(pi === 2 ? swooshGeometry(s) : strokeGeometry(s))));
  let geo = THREE.BufferGeometryUtils.mergeBufferGeometries(parts);
  geo.center();
  geo.scale(1, -1, 1);            // SVG y-down → 3D y-up (normals stay correct; drawn double-sided)
  geo.computeBoundingBox();
  const size = new THREE.Vector3();
  geo.boundingBox.getSize(size);

  /* ---------- Glossy violet material ---------- */
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uH: { value: size.y / 2 } },
    vertexShader: `
      varying vec3 vNormalV; varying vec3 vViewPos; varying vec3 vObjN; varying float vY;
      void main(){
        vObjN = normal; vY = position.y;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uTime; uniform float uH;
      varying vec3 vNormalV; varying vec3 vViewPos; varying vec3 vObjN; varying float vY;
      // procedural studio environment (soft boxes + aurora tints) for mirror-like reflections
      vec3 studio(vec3 r){
        vec3 c = mix(vec3(0.02, 0.03, 0.08), vec3(0.08, 0.06, 0.2), smoothstep(-0.6, 0.6, r.y));
        // big soft box, top-left
        float box = smoothstep(0.55, 0.9, dot(r, normalize(vec3(-0.5, 0.75, 0.45))));
        c += vec3(0.95, 0.98, 1.0) * box * 1.2;
        // tall lilac strip light, right
        float strip = smoothstep(0.18, 0.0, abs(r.x - 0.72)) * smoothstep(-0.5, 0.2, r.y) * step(0.0, r.z + 0.4);
        c += vec3(0.85, 0.55, 1.0) * strip * 0.9;
        // violet floor bounce
        c += vec3(0.45, 0.2, 0.8) * smoothstep(-0.2, -0.85, r.y) * 0.55;
        // thin horizon line
        c += vec3(0.6, 0.8, 1.0) * exp(-pow(r.y * 14.0, 2.0)) * 0.35;
        return c;
      }
      void main(){
        vec3 N = normalize(vNormalV);
        vec3 V = normalize(-vViewPos);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fres = pow(1.0 - ndv, 3.0);

        // body: brand gradient #00AEFF (bottom) → #A733FF (top), shaded by lighting
        vec3 L = normalize(vec3(-0.4, 0.8, 0.6));
        float diff = 0.25 + 0.9 * pow(max(dot(N, L), 0.0), 1.1);
        float gy = smoothstep(0.0, 1.0, clamp(vY / uH * 0.5 + 0.5, 0.0, 1.0));
        vec3 lit  = mix(vec3(0.0, 0.682, 1.0), vec3(0.655, 0.2, 1.0), gy);     // #00AEFF → #A733FF
        vec3 dark = lit * vec3(0.28, 0.3, 0.42);
        vec3 body = mix(dark, lit, clamp(diff, 0.0, 1.0));
        body = mix(body, mix(vec3(0.6, 0.9, 1.0), vec3(0.85, 0.65, 1.0), gy), fres * 0.45);   // soft glow toward the edges

        // clearcoat gloss
        vec3 R = reflect(-V, N);
        float softbox = smoothstep(0.4, 0.98, R.y) * 0.3;
        float streak  = exp(-pow((R.y - 0.6) * 12.0, 2.0)) * 0.4;
        float hot     = pow(max(dot(N, normalize(L + V)), 0.0), 200.0) * 1.1;
        vec3 L2 = normalize(vec3(0.7, -0.3, 0.6));
        float rimLight = pow(max(dot(N, normalize(L2 + V)), 0.0), 30.0) * 0.35;

        // subtle iridescent edge (same family as the hero glass)
        float film = (1.0 - ndv) * 1.6 + uTime * 0.03 + vObjN.y * 0.3;
        vec3 irid = mix(0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + film)), vec3(0.7, 0.95, 1.0), 0.45);

        // reflections: schlick fresnel blend of the studio environment
        float F = 0.06 + 0.94 * pow(1.0 - ndv, 5.0);
        vec3 env = studio(R);
        vec3 refl = env * (0.35 + 0.85 * F);

        vec3 col = body * (1.0 - 0.3 * F)
                 + refl
                 + vec3(0.85, 0.97, 1.0) * (softbox + streak + rimLight) * 0.7
                 + vec3(1.0) * hot
                 + irid * fres * 0.4;
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide
  });

  window.PentaLogo = { geo, mat, size };
})();
