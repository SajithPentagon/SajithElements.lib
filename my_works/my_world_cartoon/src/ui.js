// DOM user interface: section navigator + info panel, live production stats, playback controls,
// camera modes, environment (season, time of day, wind, weather), roof/wall toggles, quality switch, fullscreen, keyboard shortcuts, scroll journey.
import { SECTIONS, BUILDING, OFFICE, FOREST, ISLAND, POND } from "./layout.js";

import { coast } from "./coast.js";
const $ = (id) => document.getElementById(id);

export function createUI({ tour, enter = () => false, sim, director, factory, setQuality, canvas, seasons, airport, office, views }) {
  // ---- section navigator
  const nav = $("sections");
  nav.innerHTML = "";
  const buttons = {};
  for (const s of SECTIONS) {
    const b = document.createElement("button");
    b.innerHTML = `<span class="tag${s.hot ? " hot" : ""}">${s.id}</span><span class="name">${s.name}</span>`;
    b.title = `${s.id} · ${s.name}`;
    b.addEventListener("click", () => { place = "factory"; setModeButtons(null); director.focus(s.key); });
    nav.appendChild(b);
    buttons[s.key] = b;
  }

  // ---- info panel
  const info = $("info");
  const showSection = (sec) => {
    for (const [k, b] of Object.entries(buttons)) b.classList.toggle("active", !!sec && k === sec.key);
    if (!sec) { if (director.mode !== "follow") info.hidden = true; return; }
    info.hidden = false;
    $("info-tag").textContent = sec.id;
    $("info-tag").style.background = sec.hot ? "var(--hot)" : "";
    $("info-eyebrow").textContent = sec.hot ? "Hot end · production section" : "Production section";
    $("info-title").textContent = sec.name;
    $("info-text").textContent = sec.text;
    $("info-specs").innerHTML = sec.specs.map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("");
  };
  const showFollow = (text) => {
    info.hidden = false;
    $("info-tag").textContent = "◎";
    $("info-tag").style.background = "var(--ok)";
    $("info-eyebrow").textContent = "Camera · follow mode";
    $("info-title").textContent = "Following one product";
    $("info-text").textContent = text;
    $("info-specs").innerHTML = `<li>Camera<b>Moves on its own</b></li><li>Tip<b>Drag to look; it resumes in 3 s</b></li>`;
  };
  director.onSection = showSection;
  director.onFollow = showFollow;

  // ---- camera modes
  const modes = $("modes");
  const setModeButtons = (mode) => {
    for (const b of modes.querySelectorAll("button")) b.classList.toggle("active", b.dataset.mode === mode);
    $("journey").hidden = mode !== "scroll";
  };
  const setMode = (mode, opts) => {
    if (enter("factory", () => { place = "factory"; viewKey = "factory"; renderViews("factory"); setMode(mode, opts); })) return;   // these are views of the plant
    setModeButtons(mode);
    director.setMode(mode, opts);
  };
  modes.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-mode]");
    if (b) setMode(b.dataset.mode);
  });
  // grabbing the view during the cinematic tour hands control back to the user
  director.controls.addEventListener("start", () => {
    if (director.mode === "tour") { director.kill(); director.mode = "free"; setModeButtons(null); }
  });

  // ---- locations bar: the airport and its parts, or the glass factory
  const places = $("places");
  const showAirport = () => {
    info.hidden = false;
    $("info-tag").textContent = "✈";
    $("info-tag").style.background = "var(--ok)";
    $("info-eyebrow").textContent = "Lumen Airport · live";
    $("info-title").textContent = airport.status.text;
    $("info-text").textContent = "Runway 27 is in use: aircraft land from the east and take off to the west, over the forest behind the plant. One movement at a time has the runway and taxiways, so nothing meets. Drag, scroll and pan to look around.";
    $("info-specs").innerHTML = [["Runway", "27 / 09 · 325 m"], ["Stands", "2 bridges · 2 jet · 1 remote"], ["Hangars", "3"], ["Helipads", "3"]].map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("");
  };
  const showOffice = () => {
    info.hidden = false;
    $("info-tag").textContent = "▦";
    $("info-tag").style.background = "var(--ok)";
    $("info-eyebrow").textContent = `My office · ${OFFICE.floor + 1}th floor`;
    $("info-title").textContent = "Open-plan office floor";
    $("info-text").textContent = "The floor of the office seating plan, in 3D. Each ring is a desk: green is free, red is taken. Click a desk to see its number and who sits there. Drag, scroll and pan to look around.";
    const st = office.stats;
    $("info-specs").innerHTML = [["Desks", st.seats], ["Free", st.free], ["Taken", st.booked], ["Meeting rooms", "Hiroshima · Kawasaki · Tokyo · Osaka"]].map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("");
  };
  const showForest = () => {
    info.hidden = false;
    $("info-tag").textContent = "≋";
    $("info-tag").style.background = "var(--ok)";
    $("info-eyebrow").textContent = "Waterfall forest";
    $("info-title").textContent = "The falls behind the runway";
    $("info-text").textContent = "A spring fills the pond on the hilltop until it runs over. The stream drops over two cliffs into the lake and goes on west through the forest. Except in winter, the fire helicopter fills its bucket here.";
    $("info-specs").innerHTML = [["Upper fall", `${FOREST.falls.upper.drop} m`], ["Main fall", `${FOREST.falls.main.drop} m`], ["Pool", `${POND.rx * 2} × ${POND.rz * 2} m`]].map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("");
  };
  const showIsland = () => {
    info.hidden = false;
    $("info-tag").textContent = "◉";
    $("info-tag").style.background = "var(--ok)";
    $("info-eyebrow").textContent = "The island";
    $("info-title").textContent = "One island, sea all round";
    $("info-text").textContent = "The lake, the airport, the office and the glass factory share one wooded island. The river runs into the sea in the west, and each road ends at a stone landing with steps down to the water. Double-click anywhere to go there.";
    $("info-specs").innerHTML = [["Across", "about 780 m"], ["Coast", "about 2.7 km"], ["Landings", "3"]].map(([k, v]) => `<li>${k}<b>${v}</b></li>`).join("");
  };
  /** Which location a place or view belongs to. */
  const group = (p) => (ISLAND.places[p] ? "island" : p === "factory" || p === "office" ? p : FOREST.places[p] ? "forest" : "airport");
  let place = null;
  const goOffice = ({ instant = false } = {}) => {
    const { tower, office: inside } = OFFICE.views;
    setModeButtons(null);
    director.kill();
    director.mode = "airport";
    director.highlight.hide();
    director.onSection(null);
    showOffice();
    if (instant) {
      office.open(true, { instant: true });
      director.camera.position.set(...inside.pos); director.controls.target.set(...inside.target); director.guard?.jump();
      return;
    }
    // to the tower first, then lift the storeys above the office away and look in
    const far = !office.at(director.controls.target);
    const reveal = () => { office.open(true); director.flyTo(inside.pos, inside.target, 3.0); };
    if (far || !office.isOpen) director.flyTo(tower.pos, tower.target, far ? 3.8 : 1.8, () => setTimeout(() => { if (place === "office" && viewKey === "office") reveal(); }, 500));
    else reveal();
  };
  const goSite = (name, { instant = false, bare = false } = {}) => {      // bare: whatever is loaded, it will come
    if (!bare && enter(group(name), () => goSite(name))) return;      // not loaded yet: a loading screen first, then there
    if (group(name) === "airport" && (place === null || group(place) !== "airport")) airport.opening();
    place = name;
    viewKey = name;
    renderViews(group(name));
    if (name !== "office") office.open(false);
    if (name === "office") return goOffice({ instant });
    if (name === "factory") {
      setMode("overview");
      if (instant) director.tween?.progress(1);
      return;
    }
    const v = ISLAND.places[name] || FOREST.places[name] || views.places[name] || views.places.airport;
    setModeButtons(null);
    director.kill();
    director.mode = "airport";
    director.highlight.hide();
    director.onSection(null);
    (group(name) === "forest" ? showForest : group(name) === "island" ? showIsland : showAirport)();
    if (instant) { director.camera.position.set(...v.pos); director.controls.target.set(...v.target); director.guard?.jump(); }
    else director.flyTo(v.pos, v.target, director.camera.position.distanceTo(director.controls.target) > 300 || director.controls.target.x < 95 ? 3.6 : 2.2);
  };
  /** Opening: over the middle of the island, while it loads; then the camera draws back until all of it is seen, and the Virtual Tour counts down. */
  const intro = () => {
    goSite("island", { instant: true, bare: true });
    director.camera.position.set(...ISLAND.opening.pos); director.controls.target.set(...ISLAND.opening.target); director.guard?.jump();
  };
  const opening = () => { const v = ISLAND.places.island; intro(); director.flyTo(v.pos, v.target, 4.5, () => { left = COUNT; }); };
  places.addEventListener("click", (e) => { const b = e.target.closest("button[data-place]"); if (b) goSite(b.dataset.place); });

  // ---- side menu: seasons, weather, time of day and the playback controls
  const menuBtn = $("menu-btn");
  const phone = matchMedia("(max-width: 900px), (max-height: 520px)");
  const setMenu = (open) => {
    document.body.classList.toggle("menu-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.title = open ? "Close the menu" : "Seasons, weather and controls";
    menuBtn.setAttribute("aria-label", menuBtn.title);
  };
  setMenu(false);
  menuBtn.addEventListener("click", () => setMenu(!document.body.classList.contains("menu-open")));
  // on phones a tap anywhere outside closes it
  document.addEventListener("pointerdown", (e) => {
    if (phone.matches && document.body.classList.contains("menu-open") && !e.target.closest?.("#env, #menu-btn")) setMenu(false);
  });

  // ---- views row: under the places, the views of the place picked
  const viewsNav = $("views");
  const VIEWS = {
    island: [["island", "Overview"], ["shore", "Landing"], ["cape", "River mouth"]],
    forest: [["forest", "Overview"], ["falls", "Falls"], ["aerial", "Aerial"], ["river", "River"], ["source", "Source pond"]],
    office: [["office", "Office floor"], ["tower", "Tower"], ["lobby", "Lobby"]],
    airport: [["airport", "Overview"], ["terminal", "Terminal"], ["hall", "Terminal hall"], ["runway", "Runway"], ["hangars", "Hangars"], ["helipads", "Helipads"]],
    factory: [["factory", "Overview"], ...SECTIONS.map((s) => [`sec:${s.key}`, s.name])],
  };
  let viewGroup = null, viewKey = null;
  const markViews = () => { for (const b of viewsNav.children) b.classList.toggle("active", b.dataset.view === viewKey); };
  const renderViews = (g) => {
    if (g !== viewGroup) {
      viewGroup = g;
      viewsNav.innerHTML = VIEWS[g].map(([k, n]) => `<button data-view="${k}">${n}</button>`).join("");
    }
    markViews();
  };
  viewsNav.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-view]");
    if (!b) return;
    const k = b.dataset.view;
    if (k === "tower" || k === "lobby") {
      const to = OFFICE.views[k];
      place = "office"; viewKey = k;
      setModeButtons(null); director.kill(); director.mode = "airport"; director.highlight.hide();
      office.open(false);
      director.flyTo(to.pos, to.target, 2.4);
    } else if (k.startsWith("sec:")) {
      place = "factory"; viewKey = k;
      setModeButtons(null);
      director.focus(k.slice(4));
    } else goSite(k);
    markViews();
  });
  modes.addEventListener("click", () => { place = "factory"; });
  /** A spot was double-clicked, `dist` metres off. A machine of the line seen from further away: its own view (true). Otherwise the camera just goes closer. */
  const onSpot = (p, dist) => {
    const B = BUILDING, m = 0.6;
    setModeButtons(null);
    for (const c of document.querySelectorAll(".seat-card")) c.hidden = true;             // it belongs to the view that is left
    if (dist > 22 && p.x > B.x0 + m && p.x < B.x1 - m && p.z > B.z0 + m && p.z < B.z1 - m && p.y < 9) {
      const off = (s) => Math.hypot(s.target[0] - p.x, s.target[2] - p.z), s = SECTIONS.reduce((a, b) => (off(b) < off(a) ? b : a));
      place = "factory"; viewKey = `sec:${s.key}`;
      markViews();
      director.focus(s.key);
      return true;
    }
    if (director.mode !== "airport") director.onSection(null);
    viewKey = null;
    markViews();
    return false;
  };
  canvas.addEventListener("wheel", (e) => {
    if (director.wheel(e.deltaY)) e.preventDefault();
  }, { passive: false });
  let touchY = null;
  canvas.addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
  canvas.addEventListener("touchmove", (e) => {
    if (touchY === null) return;
    const y = e.touches[0].clientY;
    if (director.wheel((touchY - y) * 3)) e.preventDefault();
    touchY = y;
  }, { passive: false });

  // ---- playback
  const play = $("btn-play");
  const ICON_PLAY = `<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z"/></svg>`;
  const ICON_PAUSE = `<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>`;
  const syncPlay = () => { play.innerHTML = sim.paused ? ICON_PLAY : ICON_PAUSE; };
  syncPlay();
  play.addEventListener("click", () => { sim.paused = !sim.paused; syncPlay(); });
  const speed = $("speed"), speedOut = $("speed-out");
  const syncSpeed = () => {
    sim.speed = parseFloat(speed.value);
    speedOut.textContent = `${sim.speed}×`;
    speed.style.setProperty("--p", `${((sim.speed - speed.min) / (speed.max - speed.min)) * 100}%`);
  };
  speed.addEventListener("input", syncSpeed);
  syncSpeed();

  // ---- toggles
  const roof = $("tg-roof"), walls = $("tg-walls");
  const syncToggles = () => { factory.roof.visible = roof.checked; factory.walls.visible = walls.checked; };
  roof.addEventListener("change", syncToggles);
  walls.addEventListener("change", syncToggles);
  syncToggles();
  const quality = $("quality");
  quality.addEventListener("change", () => setQuality(quality.value));
  $("btn-fs").addEventListener("click", toggleFullscreen);
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }

  // ---- seasons
  const seasonNav = $("seasons");
  const syncSeason = (n) => { for (const b of seasonNav.querySelectorAll("button")) { const on = b.dataset.season === n; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); } };
  seasonNav.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) seasons.set(b.dataset.season); });
  syncSeason(seasons.name);

  // ---- environment panel: time of day, wind, sunshine
  // ---- collapsible panels: details show on hover (mouse) or tap (touch); a tap outside closes them
  const canHover = matchMedia("(hover: hover)").matches;
  const hovs = [...document.querySelectorAll(".hov")];
  const more = $("env-more");
  const setOpen = (h, open) => {
    h.classList.toggle("open", open);
    if (h.id === "env") more.setAttribute("aria-expanded", open);
  };
  for (const h of hovs) {
    h.addEventListener("click", (e) => {
      if (e.target.closest("[data-pin]")) setOpen(h, !h.classList.contains("open"));
      else if (!canHover && !h.classList.contains("open")) setOpen(h, true);
    });
  }
  document.addEventListener("pointerdown", (e) => {
    for (const h of hovs) if (h.classList.contains("open") && !h.contains(e.target)) setOpen(h, false);
  });
  const tod = $("tod"), todOut = $("tod-out"), lapse = $("btn-timelapse");
  const fmtHour = (h) => `${String(Math.floor(h) % 24).padStart(2, "0")}:${String(Math.floor((h % 1) * 60 + 1e-6)).padStart(2, "0")}`;
  const syncHour = (h) => { tod.value = h; todOut.textContent = fmtHour(h); };
  tod.addEventListener("input", () => { seasons.setTimelapse(0); seasons.setHour(+tod.value); });
  lapse.addEventListener("click", () => seasons.setTimelapse(seasons.timelapse ? 0 : 1.2));
  const wind = $("wind"), windOut = $("wind-out");
  const windName = (w) => (w < 0.08 ? "Calm" : w < 0.35 ? "Breeze" : w < 0.65 ? "Windy" : "Storm");
  const syncWind = (w) => { wind.value = w; windOut.textContent = windName(w); wind.style.setProperty("--p", `${w * 100}%`); };
  wind.addEventListener("input", () => seasons.setWind(+wind.value));
  const weather = $("weather"), rainLabel = $("rain-label");
  const syncWeather = (w) => { for (const b of weather.querySelectorAll("button")) { const on = b.dataset.weather === w; b.classList.toggle("active", on); b.setAttribute("aria-pressed", on); } };
  weather.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) seasons.setWeather(b.dataset.weather); });
  const syncRainLabel = (season) => { rainLabel.textContent = season === "winter" ? "Snow" : "Rain"; };   // winter rain falls as snow
  seasons.onChange((what, v) => {
    if (what === "season") { syncSeason(v); syncRainLabel(v); }
    else if (what === "hour") syncHour(v);
    else if (what === "wind") syncWind(v);
    else if (what === "weather") syncWeather(v);
    else if (what === "timelapse") lapse.setAttribute("aria-pressed", v);
  });
  syncHour(seasons.hour); syncWind(seasons.wind); syncWeather(seasons.weather); syncRainLabel(seasons.name);

  // ---- Virtual Tour: its button over the bar while the island is picked, its captions and section steps while it runs
  const COUNT = 5, countEl = $("tour-count");
  let left = 0;                                                               // seconds until it starts by itself; 0: it does not
  let tick = 0;
  const countdown = () => {
    const now = performance.now(), dt = Math.min(1, (now - tick) / 1000);       // real seconds, also where frames are slow
    tick = now;
    if (!left) return;
    if (tour.active || group(place) !== "island" || director.mode !== "airport" || document.body.classList.contains("drone-mode")) left = 0;      // something else was picked
    else if (!document.body.classList.contains("menu-open")) {
      left = Math.max(0, left - dt);
      if (!left) startTour();
    }
    countEl.hidden = !left;
    if (left) { countEl.textContent = Math.ceil(left); countEl.style.setProperty("--left", (left / COUNT).toFixed(3)); }
  };
  director.controls.addEventListener("start", () => { if (left) left = COUNT; });      // still looking round: it counts anew
  const tourBtn = $("tour-btn"), hud = $("tour-hud"), steps = $("tour-steps"), cap = $("tour-cap"), pauseBtn = $("tour-pause");
  steps.innerHTML = tour.CHAPTERS.map((c, i) => `<button data-step="${i}" title="${c.name}"><span data-short="${c.short ?? c.name}">${c.name}</span><i><u></u></i></button>`).join("");
  const fills = [...steps.querySelectorAll("u")];
  const startTour = (from = 0) => {
    if (enter("island", () => startTour(from))) return;                         // everything it flies over has to be there
    setModeButtons(null);
    document.querySelectorAll(".seat-card").forEach((c) => { c.hidden = true; });
    tour.start(from);
  };
  const syncTour = () => { pauseBtn.innerHTML = tour.paused ? ICON_PLAY : ICON_PAUSE; pauseBtn.setAttribute("aria-label", tour.paused ? "Go on with the tour" : "Pause the tour"); };
  const pauseTour = () => { tour.pause(); syncTour(); };
  tour.ui = {
    start() { hud.hidden = false; hud.classList.remove("held"); document.body.classList.add("touring"); syncTour(); },
    stop() {
      hud.hidden = true; document.body.classList.remove("touring");
      siteAcc = 1;                                                              // the bar shows at once where it ended
    },
    /** The view is in the user's hands (true) or the tour's again. */
    held(on) { hud.classList.toggle("held", on); },
    chapter(i) {
      $("tour-name").textContent = tour.CHAPTERS[i].name;
      [...steps.children].forEach((b, k) => { b.classList.toggle("active", k === i); fills[k].style.transform = `scaleX(${k < i ? 1 : 0})`; });
      steps.children[i].setAttribute("aria-current", "step");
      for (const b of steps.children) if (b !== steps.children[i]) b.removeAttribute("aria-current");
    },
    text(s) {
      $("tour-text").textContent = s;
      cap.classList.remove("in"); void cap.offsetWidth; cap.classList.add("in");
    },
    progress(i, k) { fills[i].style.transform = `scaleX(${k.toFixed(3)})`; },
  };
  tourBtn.addEventListener("click", () => startTour());
  pauseBtn.addEventListener("click", pauseTour);
  $("tour-end").addEventListener("click", () => tour.stop());
  steps.addEventListener("click", (e) => { const b = e.target.closest("button[data-step]"); if (b) startTour(+b.dataset.step); });

  // ---- keyboard
  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, select, textarea")) return;
    if (tour.active && (e.code === "Space" || e.key === "Escape")) { e.preventDefault(); if (e.code === "Space") pauseTour(); else tour.stop(); }
    else if (e.key === "v" || e.key === "V") startTour();
    else if (e.code === "Space") { e.preventDefault(); sim.paused = !sim.paused; syncPlay(); }
    else if (e.key === "f" || e.key === "F") toggleFullscreen();
    else if (e.key === "o" || e.key === "O" || e.key === "Escape") setMode("overview");
    else if (e.key === "a" || e.key === "A") goSite("airport");
    else if (e.key === "l" || e.key === "L") goSite("forest");
    else if (e.key === "i" || e.key === "I") goSite("island");
    else if (e.key === "g" || e.key === "G") goSite("factory");
    else if (e.key === "m" || e.key === "M") goSite("office");
    else if (e.key === "t" || e.key === "T") setMode("tour");
    else if (e.key === "b" || e.key === "B") setMode("follow");
    else if (e.key === "s" || e.key === "S") { const order = ["spring", "summer", "autumn", "winter"]; seasons.set(order[(order.indexOf(seasons.name) + 1) % 4]); }
    else if (/^[1-8]$/.test(e.key)) { place = "factory"; setModeButtons(null); director.focus(SECTIONS[+e.key - 1].key); }
  });

  // ---- stats
  const el = { formed: $("st-formed"), packed: $("st-packed"), cartons: $("st-cartons"), pallets: $("st-pallets"), trucks: $("st-trucks"), rate: $("st-rate") };
  const fmt = (n) => n.toLocaleString("en-US");
  let acc = 1, siteAcc = 1;
  return {
    setMode,
    goSite,
    onSpot,
    intro,
    opening,
    startTour,
    setQualityValue(v) { quality.value = v; },
    update(dt) {
      acc += dt;
      siteAcc += dt;
      countdown();
      if (siteAcc > 0.3 && !tour.active) {
        siteAcc = 0;
        // highlight the place being looked at: the one picked, until the view wanders off to the other site
        const t = director.controls.target, site = coast(t.x, t.z) < 24 || t.distanceTo(director.camera.position) > 520 ? "island" : office.at(t) ? "office" : Math.hypot(t.x - POND.x, t.z - POND.z) < 125 ? "forest" : t.x > 95 ? "airport" : "factory";
        const flying = director.tween?.isActive?.();   // a flight between places passes over others: judge where it lands
        if (!flying && group(place) !== site) {
          place = site;
          viewKey = null;
          if (site !== "office") office.open(false);
          if (director.mode === "airport") (site === "office" ? showOffice : site === "forest" ? showForest : site === "island" ? showIsland : site === "airport" ? showAirport : () => {})();
        }
        for (const b of places.querySelectorAll("button")) b.classList.toggle("active", b.dataset.place === group(place));
        renderViews(group(place));
        tourBtn.hidden = group(place) !== "island";
        // the bottle line's stats, sections and bottle camera modes only belong to the factory
        document.body.classList.toggle("at-airport", place !== "factory");
        if (director.mode === "airport" && group(place) === "airport") $("info-title").textContent = airport.status.text;
      }
      if (director.mode === "scroll") {
        $("journey-fill").style.width = `${(director.journey.u * 100).toFixed(1)}%`;
        const sec = director._jsec;
        $("journey-label").textContent = sec ? `${sec.id} · ${sec.name}` : director.journey.u > 0.5 ? "Back to the overview" : "Scroll to travel through the plant";
      }
      if (acc < 0.25) return;
      acc = 0;
      const s = sim.stats;
      el.formed.textContent = fmt(s.formed);
      el.packed.textContent = fmt(s.packed);
      el.cartons.textContent = fmt(s.cartons);
      el.pallets.textContent = fmt(s.pallets);
      el.trucks.textContent = fmt(s.trucks);
      el.rate.textContent = sim.paused ? "0" : fmt(Math.round(sim.rate() * 1));
    },
  };
}
