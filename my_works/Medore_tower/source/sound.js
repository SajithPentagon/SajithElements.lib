// Sound of the road, made in the browser (no audio files): tyre noise, the engines of the nearest cars, and the flat-six of the racing car.
// Browsers keep a page silent until the first click, tap or key; the sound starts with it.  Button at the top right or the M key switches it.
import { CONFIG } from './config.js';
const C = CONFIG.sound, VOICES = 6, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ON = '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/></svg>', OFF = '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
// gear changes of the racing car: upper end of every gear in km/h
const GEARS = [0, 62, 98, 134, 162, 190, 235];
export function engine(kmh) { let g = 1; while (g < GEARS.length - 1 && kmh > GEARS[g]) g++; const lo = GEARS[g - 1] * .74, u = clamp((kmh - lo) / (GEARS[g] - lo)); return { gear: g, rpm: 2600 + 6100 * u }; }
// all sound sources on one audio context; update() moves them
export function graph(ctx, out) {
  const now = () => ctx.currentTime, gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; }, filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }, pan = to => { const p = ctx.createStereoPanner(); p.connect(to); return p; };
  const len = ctx.sampleRate * 3, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let s = 7; for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
  const noise = (to, at = 0) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; n.connect(to); n.start(0, at); return n; }, set = (p, v, t = .06) => p.setTargetAtTime(v, now(), t);
  // orders of the crankshaft cycle; a six-cylinder four-stroke fires on the 6th
  const wave = a => { const n = 40, re = new Float32Array(n), im = new Float32Array(n); for (const [k, v] of Object.entries(a)) { const p = +k * 1.7; re[k] = v * Math.cos(p); im[k] = v * Math.sin(p); } return ctx.createPeriodicWave(re, im); };
  const RACE = wave({ 1: .05, 2: .08, 3: .42, 4: .10, 5: .14, 6: 1, 7: .16, 8: .1, 9: .5, 10: .1, 12: .72, 15: .34, 18: .46, 21: .18, 24: .3, 30: .2, 36: .12 }), ROAD = wave({ 1: .2, 2: 1, 3: .25, 4: .7, 5: .15, 6: .4, 8: .28, 10: .15, 12: .1 });
  // far traffic: a low, even rush
  const bed = gain(0, out); noise(filt('lowpass', 420, .4, bed)); const hiss = gain(0, out); noise(filt('bandpass', 1150, .5, hiss), 1);
  const cars = Array.from({ length: VOICES }, (_, i) => { const p = pan(out), g = gain(0, p), e = filt('lowpass', 520, .7, gain(.5, g)), o = ctx.createOscillator(); o.setPeriodicWave(ROAD); o.frequency.value = 40; o.connect(e); o.start(); const tyre = filt('bandpass', 900, .6, gain(.95, g)); noise(tyre, i * .4); return { p, g, o, tyre, base: 30 + i * 3.1, m: null }; });
  // racing car: two slightly detuned engines through a soft clipper, plus intake noise
  const rp = pan(out), rg = gain(0, rp), tone = filt('lowpass', 5200, .6, rg), body = filt('peaking', 620, .9, tone); body.gain.value = 5; const clip = ctx.createWaveShaper(), cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; cv[i] = Math.tanh(x * 2.6 + .25) - Math.tanh(.25); } clip.curve = cv; clip.oversample = '2x'; clip.connect(filt('highpass', 90, .5, body));
  const drive = gain(.55, clip), os = [0, 7].map(c => { const o = ctx.createOscillator(); o.setPeriodicWave(RACE); o.detune.value = c; o.frequency.value = 50; o.connect(drive); o.start(); return o; }), ig = gain(0, body), intake = filt('bandpass', 1800, .8, ig); noise(intake, 2);
  let gear = 0, cut = 0, pick = 0;
  return { cars, get gear() { return gear; }, update(dt, cam, movers, hero, vHero, isIn) { const cp = cam.position, e = cam.matrixWorld.elements, rx = e[0], rz = e[2], far = isIn ? .10 : 1;
    // the nearest moving cars get a voice; a voice keeps its car while that car stays near
    if ((pick -= dt) < 0) { pick = .12; const l = []; for (const m of movers) { if (m.hero || !(m.v > 0) || m.x === undefined) continue; const q = (m.x - cp.x) ** 2 + (m.z - cp.z) ** 2 + cp.y * cp.y; if (q < 12000) l.push([q, m]); } l.sort((a, b) => a[0] - b[0]); const want = l.slice(0, VOICES).map(a => a[1]); for (const c of cars) if (c.m && !want.includes(c.m)) c.m = null; for (const m of want) if (!cars.some(c => c.m === m)) { const c = cars.find(c => !c.m); if (c) { c.m = m; c.r = 0; } }
      let sum = 0; for (const [q] of l) sum += 1 / (1 + q / 900); set(bed.gain, clamp(sum * .035, 0, .30) * far * C.traffic, .4); set(hiss.gain, clamp(sum * .010, 0, .07) * (isIn ? 0 : 1) * C.traffic, .4); }
    const hear = (c, x, z) => { const dx = x - cp.x, dz = z - cp.z, r = Math.hypot(dx, dz, cp.y - .6), v = c.r && dt > 0 ? clamp((r - c.r) / dt, -70, 70) : 0; c.r = r; c.v = (c.v || 0) + (v - (c.v || 0)) * Math.min(1, dt * 8); return { r, side: clamp((dx * rx + dz * rz) / Math.max(4, r), -1, 1) * .8, dop: 343 / (343 + c.v) }; };
    for (const c of cars) { if (!c.m) { set(c.g.gain, 0, .15); continue; } const h = hear(c, c.m.x, c.m.z); set(c.p.pan, h.side); set(c.g.gain, .34 / (1 + (h.r / 9) ** 2) * far * C.traffic); set(c.o.frequency, c.base * h.dop); set(c.tyre.frequency, 900 * h.dop); }
    if (!hero || hero.x === undefined) { set(rg.gain, 0); return; } const v = vHero || hero.v || 0, h = hear(hero.snd ||= {}, hero.x, hero.z), k = engine(v * 3.6); if (gear && k.gear > gear) cut = .11; gear = k.gear; cut = Math.max(0, cut - dt); const f = k.rpm / 120 * h.dop, race = vHero ? 1 : .35;
    for (const o of os) set(o.frequency, f, .035); set(rp.pan, h.side); set(drive.gain, cut ? .16 : .55, .015); set(tone.frequency, cut ? 1500 : 2600 + k.rpm * .42, .03); set(ig.gain, cut ? 0 : .10 * k.rpm / 8700, .03); set(intake.frequency, 900 + k.rpm * .2); set(rg.gain, .62 / (1 + (h.r / 15) ** 2) * race * far * C.race, .08); } }; }
export function createSound(btn) { let ctx = null, g = null, master = null, on = C.on;
  const show = () => { btn.innerHTML = on ? ON : OFF; btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on'); btn.title = on ? 'Sound on' : 'Sound off'; };
  const start = () => { if (!on) return; if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ctx = new A(); } catch { return; } const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.connect(ctx.destination); master = ctx.createGain(); master.gain.value = 0; master.connect(lim); g = graph(ctx, master); } if (ctx.state !== 'running' && !document.hidden) ctx.resume(); master.gain.setTargetAtTime(C.volume, ctx.currentTime, .3); };
  const toggle = () => { on = !on; show(); if (on) start(); else if (ctx) { master.gain.setTargetAtTime(0, ctx.currentTime, .06); setTimeout(() => { if (!on) ctx.suspend(); }, 400); } };
  show(); btn.onclick = e => { e.stopPropagation(); toggle(); }; const first = e => { if (!btn.contains(e.target)) start(); }; for (const n of ['pointerup', 'keydown', 'touchend']) addEventListener(n, first, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  return { toggle, get on() { return on; }, get state() { return ctx ? ctx.state : 'waiting'; }, graph, engine, update(...a) { if (ctx && on && ctx.state === 'running') g.update(...a); } }; }
