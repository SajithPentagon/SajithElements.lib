import { liquidRange } from "./range.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

let effect = "liquid";              // which style the page shows: ascii or liquid
const look = { ...ASCII_DEFAULTS };   // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);

const cap = (s) => s[0].toUpperCase() + s.slice(1);
let uid = 0;
const range = (variant, { label = "Monthly budget", min = 0, max = 500, step = 10, value = 200, off = false, style = "" } = {}) => {
  const id = "range-" + ++uid;
  return `<div class="ui-range" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}>` +
    `<div class="ui-range__top"><label class="ui-range__label" for="${id}">${label}</label><output class="ui-range__value" for="${id}"></output></div>` +
    `<div class="ui-range__box"><input class="ui-range__input" id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"${off ? " disabled" : ""}></div></div>`;
};
const money = (unit) => (value) => unit + value;
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");

const asset = {
  id: "range-slider",
  num: "09",
  category: "Forms",
  name: "Range Slider",
  status: "In review",
  lead: "Pick a number by dragging. The value rises out of the thumb in a bubble, joined to it like a drop of liquid, so your finger never hides the number you are choosing.",
  summary: "Pick a number by dragging, with the value always in view above your finger.",
  words: "range slider number value drag budget price amount volume input",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${range(v)}</div>`).join(""),
  barNote: `<p class="count">Drag the thumb, or click it and use the arrow keys.<br>Drag quickly and watch the bubble trail behind.</p>`,

  controls: [STYLE_CONTROL],
  onControl(key, value, { sync }) {
    if (key !== "effect") return;
    effect = value; this.fx.show(value === "ascii"); this.start(); sync();
  },
  setup({ stage, view, sync }) {
    this.fx = asciiControls(view, look, sync); this.fx.show(false);
    this.unit = "$";
    // Starts the sliders with the current settings. Called again whenever a setting changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      (this.live || []).forEach((r) => r.destroy());
      this.live = [...stage.querySelectorAll(".ui-range")].map((el) => liquidRange(el, { ...opts, format: money(this.unit), ascii: fxArg() }));
    };
    this.start();
  },
  tune: {
    name: "range",
    plain: ["range.css", "range.js"],
    shared: ["liquid.js", "ascii-surface.js"],
    content: [
      { key: "label", label: "Label", type: "text", def: "Monthly budget", max: 40 },
      { key: "unit", label: "Sign before the number", type: "text", def: "$", max: 4 },
      { key: "min", label: "Lowest value", type: "text", def: "0", max: 8 },
      { key: "max", label: "Highest value", type: "text", def: "500", max: 8 },
    ],
    options: [
      { key: "rise", label: "How high the bubble rises", min: 22, max: 40, step: 1, def: 30, unit: "px" },
      { key: "trail", label: "Bubble trail (lower is longer)", min: 40, max: 400, step: 10, def: 180 },
      { key: "attract", label: "Thumb swells near the cursor", toggle: true, def: true },
      { key: "gloss", label: "Sheen that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
    ],
    fill(content, { stage }) {
      const min = Number(content.min ?? 0) || 0, max = Number(content.max ?? 500) || 100;
      asset.unit = content.unit ?? "$";
      stage.querySelectorAll(".ui-range").forEach((el) => {
        el.querySelector(".ui-range__label").textContent = content.label ?? "Monthly budget";
        const input = el.querySelector("input");
        input.min = min; input.max = Math.max(min + 1, max); input.step = Math.max(1, Math.round((max - min) / 50));
        input.value = Math.round((min + (max - min) * 0.4) / input.step) * input.step;
      });
      asset.start();
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      if (effect === "ascii") opts = { ...opts, ascii: asciiArg(look) };
      const label = clean(content.label ?? "Monthly budget"), unit = content.unit ?? "$";
      const min = Number(content.min ?? 0) || 0, max = Math.max(min + 1, Number(content.max ?? 500) || 100);
      const step = Math.max(1, Math.round((max - min) / 50)), value = Math.round((min + (max - min) * 0.4) / step) * step;
      const format = unit ? `(value) => ${JSON.stringify(unit)} + value` : "";
      const obj = [format && `format: ${format}`, ...Object.entries(opts).map(([k, v]) => `${k}: ${v}`)].filter(Boolean);
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape && shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<div class="ui-range" ${attrs}>
  <div class="ui-range__top">
    <label class="ui-range__label" for="amount">${label}</label>
    <output class="ui-range__value" for="amount"></output>
  </div>
  <div class="ui-range__box">
    <input class="ui-range__input" id="amount" type="range" min="${min}" max="${max}" step="${step}" value="${value}">
  </div>
</div>

<script type="module">
  import { liquidRange } from "./range.js";

  liquidRange(document.querySelector(".ui-range"), {${obj.map((line) => `\n    ${line},`).join("")}
    onChange: (value) => console.log(value),
  });
</script>`;
      const motion = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const props = [`min={${min}}`, `max={${max}}`, `step={${step}}`, format && `format={${format}}`, `variant="${variant}"`, size !== "md" && `size="${size}"`, motion && `options={{ ${motion} }}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Range } from "@/components/ux/range/Range";

export function AmountPicker() {
  const [amount, setAmount] = useState(${value});

  return (
    <Range
      label="${label}"
      value={amount}
      onChange={setAmount}
      ${props.join("\n      ")}
    />
  );
}`;
      return { html, react };
    },
  },
  preview(el, play) {
    el.innerHTML = `<div style="display:grid;gap:10px;width:100%;max-width:260px">${range("filled", { label: "Budget", style: "width:100%" })}${range("bordered", { label: "Team size", min: 1, max: 50, step: 1, value: 12, style: "width:100%" })}</div>`;
    const [a, b] = [...el.querySelectorAll(".ui-range")];
    liquidRange(a, { format: money("$") });
    liquidRange(b);
    // Slides each one to a new value in turn, with the bubble up, as if someone were dragging it.
    const moves = [[a, 380], [b, 34], [a, 120], [b, 8]];
    const glide = (root, to) => {
      const input = root.querySelector("input"), from = +input.value, start = performance.now();
      input.dispatchEvent(new Event("pointerdown"));
      const step = (now) => {
        const t = Math.min(1, (now - start) / 900), e = t * t * (3 - 2 * t);
        input.value = from + (to - from) * e;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        if (t < 1) requestAnimationFrame(step); else setTimeout(() => input.dispatchEvent(new Event("pointerup")), 350);
      };
      requestAnimationFrame(step);
    };
    play((i) => glide(...moves[i % moves.length]), 1700);
  },
  states(grid) {
    const cols = [["Low", { value: 50 }], ["High", { value: 420 }], ["Unavailable", { value: 200, off: true }]];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
        cols.map(([, o]) => range(v, { ...o, label: "Budget", style: "width:200px" })).join("")).join("");
    const start = new ResizeObserver(() => {
      if (!grid.offsetHeight) return;
      start.disconnect();
      grid.querySelectorAll(".ui-range").forEach((el) => liquidRange(el, { format: money("$") }));
    });
    start.observe(grid);
  },

  notes: {
    problem: [
      "Your finger covers the thumb, so you cannot see the number you are choosing.",
      "The thumb is tiny and hard to grab on a phone.",
      "Dragging it also scrolls the page.",
      "The current value is not shown anywhere, or only after you let go.",
      "It is built from divs, so the keyboard and screen readers cannot use it.",
    ],
    pattern: [
      "The value rises above the thumb in a bubble while you drag, so a finger never hides it. It also stays in the corner at all times.",
      "The grab area is 44px tall however thin the track looks.",
      "Only sideways drags are taken. The page still scrolls up and down.",
      "It is a real range input: arrow keys, Page Up and Down, Home and End all work, and screen readers hear the formatted value.",
      "The bubble is liquid: it buds out of the thumb, stays joined by a neck, trails a little behind as you drag, and sinks back when you let go. The thumb swells as the cursor comes near.",
    ],
    limits: [
      "Exact numbers, such as a quantity of 3. Use a stepper or a number field.",
      "A very wide range, such as 0 to 100,000. Small moves jump too far. Use a field.",
      "Fewer than five choices. Use a segmented control.",
      "A value people already know and want to type, such as their age.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/range/example.html" },
    { tab: "CSS", name: "range.css", path: "components/range/range.css" },
    { tab: "JavaScript", name: "range.js", path: "components/range/range.js" },
    { tab: "React", name: "Range.tsx", path: "components/range/Range.tsx" },
  ],
  codeNote: "No dependencies. Without the script it is the browser's own slider; the script draws the track, thumb and bubble. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid fill and thumb, or an outlined track and thumb with a thin line for the fill."],
    ["data-size", "<code>md</code>", "Thumb size: 20px, 24px or 28px. The grab area is always 44px tall."],
    ["data-block", "off", "Fills the width of its container. Otherwise it is 320px wide."],
    ["min, max, step", "<code>0</code>, <code>100</code>, <code>1</code>", "Set on the input, as with any range input."],
    ["format", "the number", "Turns the number into the text shown, for example adding a currency sign."],
    ["rise", "<code>30</code>", "How high the bubble rises above the thumb, in pixels."],
    ["trail", "<code>180</code>", "How closely the bubble follows the thumb. Lower trails further behind."],
    ["attract", "on", "The thumb swells as the cursor comes near."],
    ["onChange", "none", "Called with the new value as the person moves it."],
    ["set()", "", "Set the value from your own code."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to it, arrow keys, Home and End. Visible focus ring on the thumb."],
    [1, "Reduced-motion version: the bubble appears and moves at once."],
    [1, "Phone width: 44px grab area, and the page still scrolls up and down."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Real phones. Dragging with a finger is not tested on a device here."],
    [0, "Safari. The joined-liquid effect uses an SVG filter that is only tested in Chrome here."],
    [0, "Screen reader pass with VoiceOver and TalkBack."],
    [0, "Right-to-left languages."],
  ],
};
export default asset;
