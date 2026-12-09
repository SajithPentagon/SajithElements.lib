/**
 * OTP Code Input: the boxes for a one-time code, for sign-in and checkout.
 *
 * It starts from one real <input>, so autofill from a text message, pasting and password managers
 * all work, and it submits with a form before any script runs.
 * The script draws one box per character over it:
 *   - A liquid ring shows where the next character goes. It slides from box to box: its leading
 *     edge moves first and the trailing edge catches up, so it stretches as it travels.
 *   - Each character drops into its box. When the last one lands, the ring stretches round the
 *     whole code for a moment, so it is clear the code is complete.
 *   - Paste a whole code anywhere and it fills every box at once. Spaces and dashes are ignored.
 *   - error() shakes the boxes and clears them; success() fills them in, one after another.
 * Keyboard: type, Backspace, and paste. People who ask for reduced motion get no stretch and no shake.
 *
 * @param {HTMLInputElement} input  The <input> inside a <div class="ui-otp">.
 * @param {{
 *   length?: number, chars?: "digits" | "letters", group?: number, stretch?: number,
 *   onChange?: (code: string) => void, onComplete?: (code: string) => void,
 * }} [options]
 *   length      How many characters. Default: the input's maxlength, or 6.
 *   chars       "digits" (default) or "letters" (letters and digits, shown in capitals).
 *   group       Put a small gap after this many boxes, as in 123 456. 0 for none. Default 0.
 *   stretch     How much the ring stretches as it moves, 0 to 1.5. Default 1.
 *   onChange    Called with the code after every change.
 *   onComplete  Called once every box is filled.
 * @returns {{ set: (code: string) => void, clear: () => void, focus: () => void,
 *   error: (o?: { clear?: boolean }) => void, success: () => void, reset: () => void, destroy: () => void }}
 */
export function otpInput(input, options = {}) {
  const root = input.closest(".ui-otp") || input.parentElement;
  const length = Math.max(1, Math.min(12, options.length || +input.maxLength > 0 && +input.maxLength || 6));
  const letters = options.chars === "letters";
  const group = options.group || 0;
  const stretch = options.stretch ?? 1;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- build ----------
  // Room for spaces and dashes in a pasted code; the script trims it to the right length.
  input.maxLength = length * 2 + 8;
  input.autocomplete = input.autocomplete || "one-time-code";
  if (!letters) { input.inputMode = "numeric"; if (!input.pattern) input.pattern = "[0-9]*"; }
  input.spellcheck = false;
  const field = document.createElement("div");
  field.className = "ui-otp__field";
  const boxes = document.createElement("div");
  boxes.className = "ui-otp__boxes";
  boxes.setAttribute("aria-hidden", "true");
  const cells = [];
  for (let i = 0; i < length; i++) {
    if (group && i && i % group === 0) boxes.insertAdjacentHTML("beforeend", '<span class="ui-otp__gap"></span>');
    const cell = document.createElement("span");
    cell.className = "ui-otp__box";
    cell.style.setProperty("--i", i);
    cell.innerHTML = '<span class="ui-otp__char"></span>';
    boxes.append(cell);
    cells.push(cell);
  }
  const ring = document.createElement("span");
  ring.className = "ui-otp__ring";
  boxes.append(ring);
  input.before(field);
  field.append(boxes, input);
  root.setAttribute("data-live", "");

  // ---------- the ring: two springs, one per edge ----------
  const L = spring(420, 0.9), R = spring(420, 0.9);
  let at = -1, frame = 0, last = 0, places = [];
  function measure() {
    places = cells.map((c) => [c.offsetLeft, c.offsetLeft + c.offsetWidth]);
    ring.style.height = cells[0].offsetHeight + "px";
  }
  function aim(from, to, jump) {
    if (!places.length) measure();
    const [l, r] = [places[from][0], places[to][1]];
    if (jump || calm.matches || !stretch) { L.jump(l); R.jump(r); draw(); return; }
    // The edge in front moves first; the one behind follows more slowly.
    const right = l > L.value + 0.5 || r > R.value + 0.5;
    const lead = 700, tail = 700 / (1 + 1.4 * stretch);
    L.k = right ? tail : lead; R.k = right ? lead : tail;
    L.set(l); R.set(r); run();
  }
  function draw() { ring.style.transform = `translateX(${L.value}px)`; ring.style.width = Math.max(4, R.value - L.value) + "px"; }
  function tick(now) {
    const dt = Math.min(0.032, (now - last) / 1000); last = now;
    const a = L.step(dt), b = R.step(dt);
    draw();
    frame = a && b ? 0 : requestAnimationFrame(tick);
  }
  const run = () => { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  // ---------- characters ----------
  let value = "", done = false, wrapTimer = 0;
  const clean = (text) => {
    let t = String(text || "");
    t = letters ? t.toUpperCase().replace(/[^A-Z0-9]/g, "") : t.replace(/\D/g, "");
    return t.slice(0, length);
  };
  function render(next, quiet) {
    const before = value;
    value = next;
    if (input.value !== value) input.value = value;
    cells.forEach((cell, i) => {
      const ch = value[i] || "";
      const span = cell.firstChild;
      if (span.textContent !== ch) {
        span.textContent = ch;
        if (ch && !quiet) { cell.removeAttribute("data-new"); void cell.offsetWidth; cell.setAttribute("data-new", ""); }
      }
      cell.toggleAttribute("data-filled", !!ch);
    });
    root.toggleAttribute("data-full", value.length === length);
    if (value !== before) {
      if (root.dataset.state === "error") root.removeAttribute("data-state");
      options.onChange?.(value);
    }
    place(quiet);
    const full = value.length === length;
    if (full && !done) {
      done = true;
      // The ring wraps the whole code for a moment, then settles on the last box.
      clearTimeout(wrapTimer);
      aim(0, length - 1, quiet);
      wrapTimer = setTimeout(() => { if (value.length === length && root.dataset.state !== "ok") aim(length - 1, length - 1); }, 650);
      options.onComplete?.(value);
    }
    if (!full) done = false;
  }
  function place(jump) {
    const i = Math.min(value.length, length - 1);
    cells.forEach((c, n) => c.toggleAttribute("data-active", n === i));
    root.toggleAttribute("data-waiting", value.length < length);
    if (i !== at || jump) { at = i; aim(i, i, jump); }
    else if (!done) aim(i, i);
  }
  // Typing, pasting and autofill all arrive here. The caret always sits at the end.
  const onInput = () => render(clean(input.value));
  // A pasted code replaces what was there, wherever the caret was.
  const onPaste = (e) => {
    const text = e.clipboardData?.getData("text");
    if (!text) return;
    e.preventDefault();
    done = false;
    render(clean(text));
  };
  const toEnd = () => { const n = input.value.length; if (input.selectionStart !== n || input.selectionEnd !== n) input.setSelectionRange(n, n); };
  const onFocus = () => { root.setAttribute("data-focus", ""); toEnd(); place(); };
  const onBlur = () => root.removeAttribute("data-focus");
  const onKey = (e) => {
    // Left and right arrows would move an invisible caret, so they are ignored.
    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") { e.preventDefault(); toEnd(); }
  };
  const onSelect = () => { if (document.activeElement === input) toEnd(); };
  input.addEventListener("input", onInput);
  input.addEventListener("paste", onPaste);
  input.addEventListener("focus", onFocus);
  input.addEventListener("blur", onBlur);
  input.addEventListener("keydown", onKey);
  input.addEventListener("select", onSelect);
  input.addEventListener("pointerup", onSelect);
  document.addEventListener("selectionchange", onSelect);
  const ro = new ResizeObserver(() => { measure(); const i = Math.min(value.length, length - 1); aim(i, i, true); });
  ro.observe(boxes);

  measure();
  render(clean(input.value), true);
  if (document.activeElement === input) onFocus();

  let stateTimer = 0;
  return {
    set(code) { done = false; render(clean(code), true); },
    clear() { done = false; root.removeAttribute("data-state"); render(""); },
    focus() { input.focus(); },
    // Shakes the boxes, then clears them so the code can be typed again.
    error({ clear = true } = {}) {
      clearTimeout(stateTimer);
      root.removeAttribute("data-state"); void root.offsetWidth;
      root.dataset.state = "error";
      if (clear) stateTimer = setTimeout(() => { done = false; render(""); root.dataset.state = "error"; input.focus(); }, calm.matches ? 0 : 420);
    },
    // Fills the boxes in, one after another.
    success() { clearTimeout(stateTimer); clearTimeout(wrapTimer); root.dataset.state = "ok"; input.blur(); },
    reset() { clearTimeout(stateTimer); root.removeAttribute("data-state"); },
    destroy() {
      cancelAnimationFrame(frame); clearTimeout(stateTimer); clearTimeout(wrapTimer); ro.disconnect();
      input.removeEventListener("input", onInput);
      input.removeEventListener("paste", onPaste);
      input.maxLength = length;
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
      input.removeEventListener("keydown", onKey);
      input.removeEventListener("select", onSelect);
      input.removeEventListener("pointerup", onSelect);
      document.removeEventListener("selectionchange", onSelect);
      field.before(input); field.remove();
      ["data-live", "data-focus", "data-full", "data-waiting", "data-state"].forEach((a) => root.removeAttribute(a));
    },
  };
}

// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
  let x = 0, target = 0;
  const s = {
    k, z, v: 0,
    get value() { return x; },
    set(t) { target = t; },
    jump(t) { x = target = t; s.v = 0; },
    step(dt) {
      const c = 2 * s.z * Math.sqrt(s.k);
      s.v += (-s.k * (x - target) - c * s.v) * dt;
      x += s.v * dt;
      if (Math.abs(s.v) < 1 && Math.abs(x - target) < 0.05) { x = target; s.v = 0; return true; }
      return false;
    },
  };
  return s;
}
