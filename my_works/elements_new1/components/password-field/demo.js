import { passwordField } from "./password-field.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

let effect = "liquid";
const look = { ...ASCII_DEFAULTS };
let shown = [];
function wire(stage) {
  shown.forEach((f) => f.destroy());
  shown = [...stage.querySelectorAll(".ui-pass")].map((el) => passwordField(el, { ascii: effect === "ascii" ? look : false }));
}

const EYE = `<button class="ui-pass__eye" type="button"><svg viewBox="0 0 20 20" aria-hidden="true">` +
  `<g class="ui-pass__shut"><path d="M2.5 9q7.5 6.5 15 0"/><path d="M5.2 12.4l-1.1 1.9M10 13.6v2.3M14.8 12.4l1.1 1.9"/></g>` +
  `<g class="ui-pass__open"><path d="M2 10q8-7.6 16 0-8 7.6-16 0z"/><circle class="ui-pass__pupil" cx="10" cy="10" r="2.5"/></g></svg></button>`;
let uid = 0;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function field(variant, { value = "", rules = true, style = "" } = {}) {
  const id = "pass-" + ++uid;
  return `<div class="ui-field ui-pass" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}>` +
    `<label class="ui-field__label" for="${id}">Password</label>` +
    `<div class="ui-field__box"><span class="ui-pass__level" aria-hidden="true"><i></i></span>` +
    `<input class="ui-field__input" id="${id}" type="password" autocomplete="new-password" required value="${value}" aria-describedby="${id}-rules ${id}-msg">` +
    `<span class="ui-pass__caps"></span>${EYE}</div>` +
    (rules ? `<ul class="ui-pass__rules" id="${id}-rules"></ul><p class="ui-field__msg" id="${id}-msg"></p>` : "") + `</div>`;
}

export default {
  id: "password-field",
  num: "04",
  category: "Forms",
  name: "Password Field",
  status: "Approved",
  lead: "A password field that lets you see what you typed and tells you the rules before you break them. The rules tick off as you go, and a liquid level rises inside the field as you get closer.",
  summary: "Show and hide, rules that tick off as you type, and a Caps Lock notice.",
  words: "password field show hide reveal eye rules strength requirements caps lock sign up login form forms",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v)}</div>`).join(""),
  barNote: `<p class="count">Type a password and watch the rules tick off.<br>Press the eye, and try Caps Lock.</p>`,

  controls: [STYLE_CONTROL],
  setup({ stage, view }) { this.fx = asciiControls(view, look); this.fx.show(false); wire(stage); },
  onControl(key, value, { stage }) {
    if (key === "effect") { effect = value; this.fx.show(value === "ascii"); wire(stage); }
  },
  copyTweak: (text) => effect !== "ascii" ? text : text.replace('passwordField(document.querySelector(".ui-pass"));', `passwordField(document.querySelector(".ui-pass"), { ascii: ${asciiArg(look)} });`),
  preview(el, play) {
    let live = [];
    const build = () => {
      live.forEach((f) => f.destroy());
      el.innerHTML = `<div style="display:grid;gap:12px;width:100%;max-width:270px">` +
        field("filled", { rules: false }) + field("bordered", { rules: false }) + `</div>`;
      live = [...el.querySelectorAll(".ui-pass")].map((f) => { f.setAttribute("data-block", ""); return passwordField(f); });
    };
    build();
    // Types a password, shows it, and finishes it, in one field and then the other. Then starts again.
    const text = "sunrise2026";
    const type = (which, n) => {
      const input = el.querySelectorAll("input")[which];
      if (n === 8) live[which].show(true);
      const length = n < 8 ? n : n - 1;
      if (n !== 8 && length <= text.length) { input.value = text.slice(0, length); input.dispatchEvent(new Event("input", { bubbles: true })); }
    };
    play((i) => {
      const n = i % 56;
      if (n === 0) build();
      else if (n <= 13) type(0, n);
      else if (n >= 20 && n <= 33) type(1, n - 19);
    }, 150);
  },
  states(grid) {
    const cols = [["Typing", "sunrise"], ["Shown", "sunrise2026"], ["All met", "sunrise2026"]];
    grid.style.setProperty("--cols", cols.length);
    grid.style.alignItems = "start";
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col" style="padding-top:34px">${cap(v)}</span>` +
        cols.map(([, value]) => field(v, { value, style: "width:232px" })).join("")).join("");
    grid.querySelectorAll(".ui-pass").forEach((el, i) => {
      const api = passwordField(el, { liquid: false });
      if (i % 3 === 1) api.show(true);
    });
  },

  notes: {
    problem: [
      "You can't see what you typed, so one slip means starting again or being locked out.",
      "The rules only appear after you break them, one at a time.",
      "The rules are a paragraph of small print that nobody reads.",
      "Pressing “show” moves the caret to the end or drops focus, so you lose your place.",
      "Caps Lock is on and nothing tells you.",
      "Pasting is blocked, which breaks password managers and pushes people to weaker passwords.",
    ],
    pattern: [
      "A show and hide button that keeps focus and the caret where they were. It hides again when the form is sent.",
      "The rules are listed from the start, and each one ticks off the moment it is met.",
      "Nothing is marked wrong while you type. Missing rules are only pointed out once you leave the field.",
      "A liquid level rises inside the field as rules are met, so progress is visible without reading.",
      "A notice appears in the field when Caps Lock is on.",
      "Pasting and password managers work as normal. Length counts more than odd characters.",
      "The eye opens when the password is shown and glances towards the caret, and a wave runs through the outline.",
    ],
    limits: [
      "Sign-in forms should not list rules. Pass an empty rule list and it becomes a plain show and hide field.",
      "One-time codes. Use a code input with one box per digit.",
      "Card numbers and PINs. Those need masking, not a show button.",
      "A second “confirm password” field. With a show button, people can check it themselves.",
      "Real strength scoring. These rules are simple checks, not a measure of how guessable a password is.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/password-field/usage.html.txt" },
    { tab: "CSS", name: "password-field.css", path: "components/password-field/password-field.css" },
    { tab: "JavaScript", name: "password-field.js", path: "components/password-field/password-field.js" },
    { tab: "React", name: "PasswordField.tsx", path: "components/password-field/PasswordField.tsx.txt" },
  ],
  codeNote: "It builds on the Smart Field, so it needs that asset's CSS and JavaScript as well, plus the shared tokens. No other dependencies. The code shown here is the exact code running the fields on this page.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "The look. Both use the same sizes, type and tokens."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for fully rounded ends, <code>rounded</code> for rounded corners."],
    ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px tall. The eye button is always at least 44px wide."],
    ["data-block", "off", "Fills the width of its container. Otherwise the field is 280px wide."],
    ["rules", "3 built-in rules", "A list of rules, each with a label, a fix and a test. Pass an empty list for sign-in."],
    ["labels", "English", "The words for the button, the Caps Lock notice and the screen-reader progress line."],
    ["autocomplete", "set on the input", "<code>new-password</code> when creating one, <code>current-password</code> when signing in, so password managers know what to do."],
    ["Smart Field options", "same defaults", "<code>liquid</code>, <code>ripple</code>, <code>attract</code> and <code>messages</code> all work here too."],
    ["--ui-accent", "black, white in dark", "The colour of the level, the ticks and the outline."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to the field, Tab to the eye button, Enter or Space to show and hide."],
    [1, "Reduced-motion version: the eye, ticks and level change without springing or drawing."],
    [1, "Phone width: full-width option, 44px eye button, 16px text so iPhones don't zoom."],
    [1, "Weight: about 4 KB of CSS and 6 KB of JavaScript before compression, on top of the Smart Field."],
    [0, "Password managers and browser autofill, which add their own buttons inside the field."],
    [0, "Screen reader pass with VoiceOver and NVDA: the button's label, the rules and the progress line."],
    [0, "Caps Lock on real keyboards. Browsers only report it when a key is pressed, so the notice appears on the first keystroke."],
    [0, "React wrapper. Typed and written, not yet run inside a React project."],
    [0, "Safari and Firefox, and on-screen keyboards on real phones."],
  ],
};
