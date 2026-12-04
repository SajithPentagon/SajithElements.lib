/* =====================================================================
   Route globe — shared by index.html and agency.html.

   EDIT ROUTES HERE. This is the only place you need to change; both pages
   read from this list. OFFICE is where every arc starts. Each ROUTES entry
   is one destination. lat/lon are in decimal degrees (north and east positive).
   ===================================================================== */
const OFFICE = { name: "Dubai", country: "United Arab Emirates", lat: 25.2048, lon: 55.2708 };

const ROUTES = [
  { name: "London",       country: "United Kingdom", lat: 51.5072,  lon: -0.1276 },
  { name: "Mumbai",       country: "India",          lat: 19.0760,  lon: 72.8777 },
  { name: "New York",     country: "United States",  lat: 40.7128,  lon: -74.0060 },
  { name: "Tokyo",        country: "Japan",          lat: 35.6762,  lon: 139.6503 },
  { name: "Singapore",    country: "Singapore",      lat: 1.3521,   lon: 103.8198 },
  { name: "Sydney",       country: "Australia",      lat: -33.8688, lon: 151.2093 },
  { name: "Johannesburg", country: "South Africa",   lat: -26.2041, lon: 28.0473 },
  { name: "Nairobi",      country: "Kenya",          lat: -1.2921,  lon: 36.8219 },
  { name: "São Paulo",    country: "Brazil",         lat: -23.5505, lon: -46.6333 },
  { name: "Los Angeles",  country: "United States",  lat: 34.0522,  lon: -118.2437 },
];

/* Where the globe faces on load and after Reset. Follows OFFICE.
   HOME_TILT tips the globe so the office sits just below centre, which lets
   the raised arcs show their curve (0 = dead centre). */
const HOME_TILT = 18;
const HOME_VIEW = { lon: OFFICE.lon, lat: OFFICE.lat + HOME_TILT };

/* Opening rotation on the globe's own axis: how far (degrees) and how long (ms). */
const INTRO = { spin: 150, ms: 2400 };

/* Route line style: width, dash length and gap (px), and how fast dashes flow (px/second). */
const LINE_WIDTH = 1;
const DASH = [120, 50];
const DASH_SPEED = 90;

/* Slow spin on the globe's axis after the intro (degrees/second).
   It pauses while someone drags or uses the keys, and resumes after resumeAfterMs. */
const AUTO_ROTATE = { speed: 6, resumeAfterMs: 3000 };

/* Land shapes for the dotted continents (Natural Earth, via world-atlas). */
const LAND_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json";
/* ===================================================================== */

window.RouteGlobe = (() => {
  const D2R = Math.PI / 180;
  const EARTH_KM = 6371;

  /* Colours. Pages can override any of these with mount(canvas, { theme: {...} }). */
  const DEFAULT_THEME = {
    atmosphere: "94,231,255", atmosphereAlpha: 0.22,
    seaLight: "#16264a", seaDark: "#080f22",
    land: "160,190,235",
    office: "255,212,121", officeCore: "#fff3d6", officeLabel: "#ffe4a8",
    dest: "94,231,255", destCore: "#d9f9ff", destLabel: "#c9f5ff",
    arcFrom: "#ffd479", arcTo: "#5ee7ff", hiddenArc: "rgba(94,231,255,0.12)",
    font: "system-ui, sans-serif",
  };

  /* ---------- geometry ---------- */
  const toVec = (lat, lon) => {
    const p = lat * D2R, l = lon * D2R;
    return [Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l)];
  };
  const angleBetween = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0]*b[0] + a[1]*b[1] + a[2]*b[2])));
  function slerp(a, b, w, t) {
    const s = Math.sin(w);
    if (s < 1e-6) return a.slice();
    const k1 = Math.sin((1 - t) * w) / s, k2 = Math.sin(t * w) / s;
    return [a[0]*k1 + b[0]*k2, a[1]*k1 + b[1]*k2, a[2]*k1 + b[2]*k2];
  }
  const clampLat = v => Math.max(-85, Math.min(85, v));
  const wrapLon = v => ((v + 540) % 360) - 180;

  /* Shared route data (also used to build city lists) */
  const office = { ...OFFICE, v: toVec(OFFICE.lat, OFFICE.lon) };
  const routeData = ROUTES.map(d => {
    const v = toVec(d.lat, d.lon);
    const w = angleBetween(office.v, v);
    return { ...d, v, w, km: Math.round(w * EARTH_KM), lift: Math.min(0.2, 0.05 + w * 0.1) };
  });

  /* ---------- dotted continents: built once, shared by every globe on the page ---------- */
  let landPromise = null;
  function loadLand() {
    if (landPromise) return landPromise;
    landPromise = (async () => {
      if (!window.d3 || !window.topojson) throw new Error("libraries missing");
      const topo = window.LAND_TOPO || await (await fetch(LAND_URL)).json();
      const land = topojson.feature(topo, topo.objects.land);
      // Split into single polygons with bounding boxes so each dot only tests shapes it could be inside.
      const polys = [];
      land.features.forEach(f => {
        const g = f.geometry;
        (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach(coords => {
          const poly = { type: "Polygon", coordinates: coords };
          const [[x0, y0], [x1, y1]] = d3.geoBounds(poly);
          polys.push({ poly, x0, y0, x1, y1, wraps: x0 > x1 });
        });
      });
      const step = 1.5, out = [];
      for (let lat = -84; lat <= 84; lat += step) {
        const lonStep = step / Math.max(0.15, Math.cos(lat * D2R));
        for (let lon = -180; lon < 180; lon += lonStep) {
          for (const p of polys) {
            if (lat < p.y0 || lat > p.y1) continue;
            if (!p.wraps && (lon < p.x0 || lon > p.x1)) continue;
            if (p.wraps && lon < p.x0 && lon > p.x1) continue;
            if (d3.geoContains(p.poly, [lon, lat])) { out.push(toVec(lat, lon)); break; }
          }
        }
      }
      return out;
    })();
    return landPromise;
  }

  /* ---------- one interactive globe on a canvas ----------
     options: { theme, note, resetBtn, motionBtn }  (all optional) */
  function mount(canvas, options = {}) {
    const T = { ...DEFAULT_THEME, ...(options.theme || {}) };
    const ctx = canvas.getContext("2d");
    const note = options.note || null;
    const say = msg => { if (note && msg) note.textContent = msg; };
    const reduceMQ = window.matchMedia("(prefers-reduced-motion: reduce)");

    const view = { lon: HOME_VIEW.lon, lat: HOME_VIEW.lat };
    const routes = routeData.map(r => ({ ...r, progress: reduceMQ.matches ? 1 : 0 }));
    let dots = [];
    let size = 0, dpr = 1, R = 0, cx = 0, cy = 0, frame = 0, tween = 0;

    canvas.setAttribute("aria-label", `Globe with routes from ${office.name} to ${routes.map(r => r.name).join(", ")}.`);

    function project(v, alt = 0) {
      const vl = view.lon * D2R, c = view.lat * D2R, r = 1 + alt;
      const x = v[0] * Math.cos(vl) - v[2] * Math.sin(vl);
      const z1 = v[0] * Math.sin(vl) + v[2] * Math.cos(vl);
      const y = v[1] * Math.cos(c) - z1 * Math.sin(c);
      const z = v[1] * Math.sin(c) + z1 * Math.cos(c);
      const visible = z > 0 || (x*x + y*y) * r * r > 1;   // raised points peek past the edge
      return { x: cx + R * r * x, y: cy - R * r * y, z, visible };
    }

    /* ---------- drawing ---------- */
    function resize() {
      // clientWidth ignores CSS transforms, so entrance animations don't shrink the drawing
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = Math.max(1, Math.round(canvas.clientWidth || canvas.getBoundingClientRect().width));
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      R = size * 0.38;
      cx = cy = size / 2;
      render();
    }

    function render() {
      frame = 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const atm = ctx.createRadialGradient(cx, cy, R * 0.95, cx, cy, R * 1.25);
      atm.addColorStop(0, `rgba(${T.atmosphere},${T.atmosphereAlpha})`);
      atm.addColorStop(1, `rgba(${T.atmosphere},0)`);
      ctx.fillStyle = atm;
      ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, Math.PI * 2); ctx.fill();

      const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, T.seaLight);
      sea.addColorStop(1, T.seaDark);
      ctx.fillStyle = sea;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

      const ds = Math.max(1.2, R / 170);
      for (let i = 0; i < dots.length; i++) {
        const p = project(dots[i]);
        if (p.z <= 0) continue;
        ctx.fillStyle = `rgba(${T.land},${0.18 + 0.62 * p.z})`;
        ctx.fillRect(p.x - ds / 2, p.y - ds / 2, ds, ds);
      }

      routes.forEach(drawArc);
      routes.forEach(r => drawMarker(r, false));
      drawMarker(office, true);
    }

    function drawArc(r) {
      if (r.progress <= 0) return;
      const N = 72, pts = [];
      for (let i = 0; i <= N; i++) {
        const t = (i / N) * r.progress;
        pts.push(project(slerp(office.v, r.v, r.w, t), r.lift * Math.sin(Math.PI * t)));
      }
      const a = project(office.v), b = project(r.v);
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      grad.addColorStop(0, T.arcFrom);
      grad.addColorStop(1, T.arcTo);

      const runs = [];
      let cur = null;
      pts.forEach(p => {
        if (!cur || cur.visible !== p.visible) {
          if (cur) cur.pts.push(p);
          cur = { visible: p.visible, pts: [p] };
          runs.push(cur);
        } else cur.pts.push(p);
      });

      ctx.lineCap = "round"; ctx.lineJoin = "round";
      runs.forEach(run => {
        ctx.beginPath();
        run.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        if (!run.visible) {
          ctx.strokeStyle = T.hiddenArc; ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
          return;
        }
        ctx.strokeStyle = grad; ctx.lineWidth = LINE_WIDTH;
        ctx.globalAlpha = 0.18; ctx.stroke();               // faint solid track
        ctx.setLineDash(DASH); ctx.lineDashOffset = dashOffset;
        ctx.globalAlpha = 1; ctx.stroke();                  // flowing dashes
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      });

      const head = pts[N];
      if (r.progress < 1 && head.visible) {
        ctx.fillStyle = T.destCore;
        ctx.beginPath(); ctx.arc(head.x, head.y, 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    function drawMarker(c, isOffice) {
      const p = project(c.v);
      if (p.z <= 0) return;
      const color = isOffice ? T.office : T.dest;
      const halo = isOffice ? 16 : 9, core = isOffice ? 5 : 3.2;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
      g.addColorStop(0, `rgba(${color},${isOffice ? 0.75 : 0.5})`);
      g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, halo, 0, Math.PI * 2); ctx.fill();
      if (isOffice) {
        ctx.strokeStyle = `rgba(${color},0.9)`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(p.x, p.y, core + 3.5, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = isOffice ? T.officeCore : T.destCore;
      ctx.beginPath(); ctx.arc(p.x, p.y, core, 0, Math.PI * 2); ctx.fill();

      ctx.font = `${isOffice ? 600 : 500} ${Math.max(11, R / 22)}px ${T.font}`;
      ctx.fillStyle = isOffice ? T.officeLabel : T.destLabel;
      ctx.globalAlpha = Math.min(1, 0.3 + p.z);
      ctx.shadowColor = "rgba(0,0,0,0.8)"; ctx.shadowBlur = 4;
      ctx.fillText(c.name, p.x + core + 6, p.y - core - 2);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    const requestRender = () => { if (!frame) frame = requestAnimationFrame(render); };

    /* ---------- arcs draw out once after the intro ---------- */
    const DRAW_MS = 1400, STAGGER_MS = 300;
    function playArcs() {
      if (reduceMQ.matches) { routes.forEach(r => (r.progress = 1)); requestRender(); return; }
      routes.forEach(r => (r.progress = 0));
      const start = performance.now(), ease = t => 1 - Math.pow(1 - t, 3);
      const step = now => {
        let done = true;
        routes.forEach((r, i) => {
          const t = Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / DRAW_MS));
          r.progress = ease(t);
          if (t < 1) done = false;
        });
        render();
        if (!done) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }

    /* ---------- continuous motion: flowing dashes + slow spin ---------- */
    let dashOffset = 0, flowing = false, lastTick = 0;
    let motionPaused = false, tweening = false, idleUntil = 0, drag = null;
    const markInteraction = () => (idleUntil = performance.now() + AUTO_ROTATE.resumeAfterMs);

    function flow(now) {
      if (reduceMQ.matches) { flowing = false; dashOffset = 0; requestRender(); return; }
      const dt = lastTick ? Math.min(0.1, (now - lastTick) / 1000) : 0;
      lastTick = now;
      if (!motionPaused) {
        dashOffset -= dt * DASH_SPEED;
        if (!drag && !tweening && now > idleUntil) view.lon = wrapLon(view.lon - AUTO_ROTATE.speed * dt);
      }
      requestRender();
      requestAnimationFrame(flow);
    }
    function startFlow() {
      if (!flowing && !reduceMQ.matches) { flowing = true; lastTick = 0; requestAnimationFrame(flow); }
    }

    const motionBtn = options.motionBtn;
    if (motionBtn) {
      motionBtn.addEventListener("click", () => {
        motionPaused = !motionPaused;
        motionBtn.textContent = motionPaused ? "Play motion" : "Pause motion";
        motionBtn.setAttribute("aria-pressed", String(motionPaused));
      });
      const sync = () => (motionBtn.hidden = reduceMQ.matches);
      sync();
      reduceMQ.addEventListener("change", sync);
    }
    reduceMQ.addEventListener("change", () => (reduceMQ.matches ? requestRender() : startFlow()));

    /* ---------- view changes ---------- */
    let tweenEnd = null;
    function stopTween() {
      cancelAnimationFrame(tween);
      tweening = false;
      const f = tweenEnd; tweenEnd = null;
      if (f) f();
    }
    function goTo(target, message, dur = 550, onDone) {
      stopTween();
      markInteraction();
      const to = { lon: wrapLon(target.lon), lat: clampLat(target.lat) };
      say(message);
      if (reduceMQ.matches) {
        view.lon = to.lon; view.lat = to.lat;
        requestRender();
        if (onDone) onDone();
        return;
      }
      const from = { lon: view.lon, lat: view.lat };
      const dLon = wrapLon(to.lon - from.lon), dLat = to.lat - from.lat;
      const start = performance.now();
      const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      tweenEnd = onDone || null;
      tweening = true;
      const step = now => {
        const t = Math.min(1, (now - start) / dur), e = ease(t);
        view.lon = wrapLon(from.lon + dLon * e);
        view.lat = from.lat + dLat * e;
        render();
        if (t < 1) tween = requestAnimationFrame(step);
        else { tweening = false; const f = tweenEnd; tweenEnd = null; if (f) f(); }
      };
      tween = requestAnimationFrame(step);
    }
    const reset = () => goTo(HOME_VIEW, "View reset.");
    if (options.resetBtn) options.resetBtn.addEventListener("click", reset);

    /* ---------- pointer drag ---------- */
    canvas.addEventListener("pointerdown", e => {
      stopTween();
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", e => {
      if (!drag) return;
      markInteraction();
      const k = 57.3 / R;
      view.lon = wrapLon(view.lon - (e.clientX - drag.x) * k);
      view.lat = clampLat(view.lat + (e.clientY - drag.y) * k);
      drag = { x: e.clientX, y: e.clientY };
      requestRender();
    });
    const endDrag = () => { drag = null; markInteraction(); canvas.classList.remove("dragging"); };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    /* ---------- keyboard ---------- */
    canvas.addEventListener("keydown", e => {
      const s = e.shiftKey ? 45 : 15;
      switch (e.key) {
        case "ArrowLeft":  goTo({ lon: view.lon - s, lat: view.lat }); break;
        case "ArrowRight": goTo({ lon: view.lon + s, lat: view.lat }); break;
        case "ArrowUp":    goTo({ lon: view.lon, lat: view.lat + s }); break;
        case "ArrowDown":  goTo({ lon: view.lon, lat: view.lat - s }); break;
        case "Home": case "r": case "R": reset(); break;
        default: return;
      }
      e.preventDefault();
    });

    /* ---------- start ---------- */
    window.addEventListener("resize", resize);
    if (!reduceMQ.matches) view.lon = wrapLon(HOME_VIEW.lon + INTRO.spin);
    resize();
    loadLand().then(d => { dots = d; requestRender(); })
      .catch(() => say("Continent outlines couldn't load. Routes still work."));
    goTo(HOME_VIEW, null, INTRO.ms, () => { playArcs(); startFlow(); });

    return { goTo, reset, resize };
  }

  return { office, routes: routeData, mount };
})();
