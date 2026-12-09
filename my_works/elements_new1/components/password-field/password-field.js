import { smartField } from "../smart-field/smart-field.js";

const COMMON = ["password", "password1", "password123", "passw0rd", "1234567890", "12345678910", "qwertyuiop",
  "qwerty1234", "qwerty12345", "iloveyou12", "letmein123", "welcome123", "admin12345", "abc1234567", "1q2w3e4r5t"];

/** The default rules. Length first: long passwords matter more than odd characters. */
export const defaultRules = [
  { label: "10 or more characters", fix: "Use at least 10 characters.", test: (v) => v.length >= 10 },
  { label: "A letter and a number", fix: "Add a letter and a number.", test: (v) => /[A-Za-z]/.test(v) && /\d/.test(v) },
  { label: "Not a common password", fix: "That one is too common.", test: (v) => v.length > 0 && !COMMON.includes(v.toLowerCase()) },
];

const TICK = `<svg viewBox="0 0 10 10" aria-hidden="true"><path pathLength="1" d="M2 5.3l2 2 4-4.4"/></svg>`;

/**
 * Password field: see what you typed, and know the rules before you break them.
 *
 *   - A show and hide button that keeps your place in the text.
 *   - The rules are listed up front and tick off the moment each is met.
 *   - A liquid level rises inside the field as rules are met.
 *   - A notice when Caps Lock is on.
 *   - Pasting and password managers work as normal.
 *   - It hides the password again when the form is sent.
 * Problems are only pointed out after leaving the field, the same as the Smart Field.
 *
 * @param {HTMLElement} field  The .ui-field.ui-pass element.
 * @param {{
 *   rules?: { label: string, fix: string, test: (value: string) => boolean }[],
 *   labels?: { show?: string, hide?: string, caps?: string, progress?: (met: number, total: number) => string },
 * } & Parameters<typeof smartField>[1]} [options]
 *   rules   Your own rules. Pass an empty list for a sign-in field, which should not show rules.
 *   labels  The words for the button, the Caps Lock notice and the screen-reader progress line.
 *   Any Smart Field option (liquid, ripple, attract, messages) also works here.
 * @returns {{ check: () => Promise<boolean>, show: (visible: boolean) => void, destroy: () => void }}
 */
export function passwordField(field, options = {}) {
  const { rules = defaultRules, labels = {}, ...rest } = options;
  const words = {
    show: "Show password",
    hide: "Hide password",
    caps: "Caps Lock on",
    progress: (met, total) => `${met} of ${total} password rules met`,
    ...labels,
  };
  const input = field.querySelector("input");
  const eye = field.querySelector(".ui-pass__eye");
  const list = field.querySelector(".ui-pass__rules");
  const caps = field.querySelector(".ui-pass__caps");

  // Build the list from the rules, so the words and the checks live in one place.
  if (list) {
    list.innerHTML = rules.map((rule) => `<li><span class="ui-pass__dot">${TICK}</span>${rule.label}</li>`).join("");
    list.hidden = !rules.length;
  }
  if (caps) { caps.textContent = words.caps; caps.setAttribute("role", "status"); }
  const items = list ? [...list.children] : [];

  // One quiet line for screen readers, updated after a pause so it does not talk over typing.
  const spoken = document.createElement("span");
  spoken.className = "ui-sr";
  spoken.setAttribute("role", "status");
  field.append(spoken);
  let speakTimer;

  const smart = smartField(field, {
    ...rest,
    validate: (value) => rules.find((rule) => !rule.test(value))?.fix,
  });

  function update() {
    const value = input.value;
    let met = 0;
    rules.forEach((rule, i) => {
      const ok = rule.test(value);
      if (ok) met++;
      items[i]?.toggleAttribute("data-met", ok);
    });
    field.style.setProperty("--ui-pass-level", rules.length && value ? met / rules.length : 0);
    clearTimeout(speakTimer);
    if (rules.length && value) speakTimer = setTimeout(() => { spoken.textContent = words.progress(met, rules.length); }, 700);
    look();
  }

  // The open eye glances towards the caret: left for the start of the text, right for the end.
  function look() {
    const length = input.value.length || 1;
    const at = (input.selectionEnd ?? length) / length;
    eye?.style.setProperty("--ui-pass-look", ((at - 0.5) * -3).toFixed(2) + "px");
  }

  function show(visible) {
    const start = input.selectionStart, end = input.selectionEnd, focused = document.activeElement === input;
    input.type = visible ? "text" : "password";
    eye.setAttribute("aria-pressed", String(visible));
    eye.setAttribute("aria-label", visible ? words.hide : words.show);
    // Changing the type can lose the caret; put it back where it was.
    if (focused && start != null) requestAnimationFrame(() => input.setSelectionRange(start, end));
    // A wave runs through the outline from the button's side.
    smart.wave(field.querySelector(".ui-field__box").getBoundingClientRect().width - 30, visible ? 90 : -70, 40);
  }

  const onEye = () => show(input.type === "password");
  const onKey = (event) => {
    if (event.getModifierState) field.toggleAttribute("data-caps", event.getModifierState("CapsLock"));
  };
  const onBlur = () => field.removeAttribute("data-caps");
  const onSubmit = () => { if (input.type === "text") show(false); };

  eye.addEventListener("click", onEye);
  input.addEventListener("input", update);
  input.addEventListener("keydown", onKey);
  input.addEventListener("keyup", onKey);
  input.addEventListener("keyup", look);
  input.addEventListener("click", look);
  input.addEventListener("blur", onBlur);
  input.form?.addEventListener("submit", onSubmit);
  eye.setAttribute("aria-pressed", "false");
  eye.setAttribute("aria-label", words.show);
  update();

  return {
    check: smart.check,
    show,
    destroy() {
      clearTimeout(speakTimer);
      smart.destroy();
      spoken.remove();
      eye.removeEventListener("click", onEye);
      input.removeEventListener("input", update);
      input.removeEventListener("keydown", onKey);
      input.removeEventListener("keyup", onKey);
      input.removeEventListener("keyup", look);
      input.removeEventListener("click", look);
      input.removeEventListener("blur", onBlur);
      input.form?.removeEventListener("submit", onSubmit);
    },
  };
}
