import { cursorLight } from "../liquid.js";

/**
 * Hold-to-Confirm Button.
 *
 * For actions that cannot be undone, such as Delete. Instead of a pop-up asking
 * "Are you sure?", the person presses and holds:
 *   - The button fills like a glass while it is held, and acts only when it is full.
 *   - Let go early and the liquid drains back. A quick tap shows "Keep holding".
 *   - Keyboard: hold Space or Enter. It fills the same way.
 *   - Screen readers and switch devices cannot hold, so an activation without a
 *     hold asks for a second press instead: "Press again to confirm".
 *
 * The liquid has a surface: its leading edge is a wave that sloshes as it rises,
 * leans towards the cursor, and settles when it stops. No bounce.
 * People who ask for reduced motion get a straight edge.
 *
 * @param {HTMLButtonElement} button  The .ui-hold element.
 * @param {() => unknown | Promise<unknown>} onConfirm  Runs once, when the button is full.
 * @param {{ duration?: number, drain?: number, wave?: number, rest?: number, gloss?: number }} [options]
 *   duration  How long to hold, in milliseconds. Default 1200.
 *   drain     How fast it empties when let go. Higher is faster. Default 5.
 *   wave      How big the wave on the liquid's edge is, in pixels. 0 for a straight edge. Default 7.
 *   rest      How long the finished wording shows before the button resets. Default 1800.
 * @returns {() => void} Call it to remove the behaviour.
 */
export function holdConfirm(button, onConfirm, options = {}) {
  const { duration = 1200, drain = 5, wave = 7, rest = 1800, gloss = 0.35 } = options;
  const unlight = cursorLight(button, { gloss, size: 80, reach: 30 });
  const still = () =>
    matchMedia("(prefers-reduced-motion: reduce)").matches || !!button.closest('[data-motion="reduce"]');

  // The liquid: a copy of the wording in the opposite colours, hidden from screen readers.
  const liquid = document.createElement("span");
  liquid.className = "ui-hold__liquid";
  liquid.setAttribute("aria-hidden", "true");
  liquid.innerHTML = [...button.querySelectorAll(":scope > .ui-hold__face")].map((face) => face.outerHTML).join("");
  button.append(liquid);
  // What screen readers hear as things change.
  const say = document.createElement("span");
  say.className = "ui-sr";
  say.setAttribute("aria-live", "polite");
  button.append(say);

  let p = 0, speed = 0;                 // how full, and how fast that is changing
  let slosh = 0, sloshV = 0;            // the wave's lean, as a spring
  let pointerY = 0.5, phase = 0;
  let holding = false, since = 0, done = false, frame = 0, last = 0, timer = 0, byKey = false;

  const state = (name) => { button.dataset.state = name; };
  state("idle");

  function draw() {
    const w = button.offsetWidth, h = button.offsetHeight;
    const x = p * w;
    const size = still() || p <= 0.001 || p >= 0.999 ? 0 : wave * Math.min(1, p * 6, (1 - p) * 6 + 0.25);
    if (!size) { liquid.style.clipPath = `inset(0 ${(w - x).toFixed(1)}px 0 0)`; return; }
    // The right-hand edge of the liquid, drawn as a wave from top to bottom.
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      // The middle runs ahead in a rounded dome, like the front of liquid moving through a tube.
      const dome = Math.max(1.5, size * 0.75 + Math.max(-size * 0.45, Math.min(size * 0.6, slosh)));
      const bulge = Math.sqrt(Math.sin(t * Math.PI)) * dome;
      const ripple = Math.sin(t * Math.PI * 2 + phase) * size * 0.35 * Math.min(1, Math.abs(speed) * 1.4 + 0.25);
      const lean = Math.max(0, Math.cos((t - pointerY) * Math.PI)) * size * 0.25;      // reaches towards the cursor
      pts.push(`${(x + bulge + ripple + lean).toFixed(1)}px ${(t * h).toFixed(1)}px`);
    }
    liquid.style.clipPath = `polygon(0px 0px,${pts.join(",")},0px ${h}px)`;
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
    last = now;
    const before = p;
    if (done) p = Math.max(0, p - dt * drain * 0.6 * Math.max(0.15, p));
    else if (holding) p = Math.min(1, p + (dt * 1000) / duration);
    else p = Math.max(0, p - dt * drain * Math.max(0.12, p));          // drains quickly at first, then eases out
    speed = (p - before) / dt;
    // The wave leans back when the liquid speeds up and forward when it stops, like water in a glass.
    sloshV += ((-speed * 3 - slosh) * 90 - sloshV * 14) * dt;
    slosh += sloshV * dt;
    phase += dt * 7;
    button.style.setProperty("--ui-hold-p", p.toFixed(4));
    draw();

    if (holding && p >= 1 && !done) return finish();
    if (holding || p > 0.0005 || Math.abs(slosh) > 0.05) run();
    else { p = 0; slosh = sloshV = 0; draw(); }
  }
  function run() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  function finish() {
    holding = false;
    done = true;
    p = 1;
    draw();
    state("done");
    say.textContent = button.querySelector('[data-face="done"]')?.textContent.trim() || "Done";
    Promise.resolve().then(onConfirm).catch(() => {});
    clearTimeout(timer);
    timer = setTimeout(() => { state("idle"); say.textContent = ""; run(); setTimeout(() => { done = false; }, 600); }, rest);
  }

  function start() {
    if (button.disabled || done || holding) return;
    clearTimeout(timer);
    holding = true;
    since = performance.now();
    state("holding");
    run();
  }
  function stop() {
    if (!holding) return;
    holding = false;
    // A quick tap: say what to do instead.
    if (performance.now() - since < 350 && p < 0.35) {
      state("hint");
      clearTimeout(timer);
      timer = setTimeout(() => state("idle"), 1400);
    } else state("idle");
    run();
  }

  function onDown(event) {
    if (event.button) return;
    button.setPointerCapture(event.pointerId);
    start();
  }
  function onMove(event) {
    const box = button.getBoundingClientRect();
    pointerY = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
  }
  function onKeyDown(event) {
    if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
    event.preventDefault();
    byKey = true;
    start();
  }
  function onKeyUp(event) {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    stop();
    setTimeout(() => { byKey = false; }, 0);
  }
  // A click that did not come from a held pointer or key is an assistive device pressing the
  // button. It cannot hold, so it gets two presses instead.
  let armed = false, handled = 0;
  function onClick(event) {
    if (performance.now() - handled < 400 || byKey || done) return;
    if (event.detail !== 0) return;                 // real pointer clicks are handled by the hold
    if (armed) { armed = false; p = 1; return finish(); }
    armed = true;
    state("again");
    say.textContent = button.querySelector('[data-face="again"]')?.textContent.trim() || "Press again to confirm";
    clearTimeout(timer);
    timer = setTimeout(() => { armed = false; state("idle"); say.textContent = ""; }, 5000);
  }
  const onUp = () => { handled = performance.now(); stop(); };
  const noMenu = (event) => event.preventDefault();   // a long press on a phone must not open the menu

  button.addEventListener("pointerdown", onDown);
  button.addEventListener("pointermove", onMove);
  button.addEventListener("pointerup", onUp);
  button.addEventListener("pointercancel", onUp);
  button.addEventListener("keydown", onKeyDown);
  button.addEventListener("keyup", onKeyUp);
  button.addEventListener("blur", stop);
  button.addEventListener("click", onClick);
  button.addEventListener("contextmenu", noMenu);

  return () => {
    unlight();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    button.removeEventListener("pointerdown", onDown);
    button.removeEventListener("pointermove", onMove);
    button.removeEventListener("pointerup", onUp);
    button.removeEventListener("pointercancel", onUp);
    button.removeEventListener("keydown", onKeyDown);
    button.removeEventListener("keyup", onKeyUp);
    button.removeEventListener("blur", stop);
    button.removeEventListener("click", onClick);
    button.removeEventListener("contextmenu", noMenu);
    liquid.remove();
    say.remove();
    button.style.removeProperty("--ui-hold-p");
    state("idle");
  };
}
