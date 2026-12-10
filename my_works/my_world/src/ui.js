// DOM user interface: section navigator + info panel, live production stats, playback controls,
// camera modes, environment (season, time of day, wind, weather), roof/wall toggles, quality switch, fullscreen, keyboard shortcuts, scroll journey.
import { SECTIONS } from "./layout.js";

const $ = (id) => document.getElementById(id);

export function createUI({ sim, director, factory, setQuality, canvas, seasons }) {
  // ---- section navigator
  const nav = $("sections");
  nav.innerHTML = "";
  const buttons = {};
  for (const s of SECTIONS) {
    const b = document.createElement("button");
    b.innerHTML = `<span class="tag${s.hot ? " hot" : ""}">${s.id}</span><span class="name">${s.name}</span>`;
    b.title = `${s.id} · ${s.name}`;
    b.addEventListener("click", () => { setModeButtons(null); director.focus(s.key); });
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

  // ---- keyboard
  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, select, textarea")) return;
    if (e.code === "Space") { e.preventDefault(); sim.paused = !sim.paused; syncPlay(); }
    else if (e.key === "f" || e.key === "F") toggleFullscreen();
    else if (e.key === "o" || e.key === "O" || e.key === "Escape") setMode("overview");
    else if (e.key === "t" || e.key === "T") setMode("tour");
    else if (e.key === "b" || e.key === "B") setMode("follow");
    else if (e.key === "s" || e.key === "S") { const order = ["spring", "summer", "autumn", "winter"]; seasons.set(order[(order.indexOf(seasons.name) + 1) % 4]); }
    else if (/^[1-8]$/.test(e.key)) { setModeButtons(null); director.focus(SECTIONS[+e.key - 1].key); }
  });

  // ---- stats
  const el = { formed: $("st-formed"), packed: $("st-packed"), cartons: $("st-cartons"), pallets: $("st-pallets"), trucks: $("st-trucks"), rate: $("st-rate") };
  const fmt = (n) => n.toLocaleString("en-US");
  let acc = 1;
  return {
    setMode,
    setQualityValue(v) { quality.value = v; },
    update(dt) {
      acc += dt;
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
