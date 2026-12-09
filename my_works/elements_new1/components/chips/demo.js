import { mergingChips } from "./chips.js";

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const TICK = `<span class="ui-chip__tick" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2.5 7.5l3 3 6-7"/></svg></span>`;
const NAMES = ["Small", "Medium", "Large", "Extra large"];
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
let uid = 0;
const chips = (variant, { names = NAMES, on = [1, 2], legend = "Sizes in stock", off = [], attrs = "", hide = false } = {}) => {
  const name = "chips-" + ++uid;
  return `<fieldset class="ui-chips" data-demo data-variant="${variant}"${attrs}><legend${hide ? ' class="ui-sr"' : ""}>${clean(legend)}</legend>` +
    names.map((n, i) => `<label class="ui-chip"><input type="checkbox" name="${name}" value="${slug(n)}"${on.includes(i) ? " checked" : ""}${off.includes(i) ? " disabled" : ""}>${TICK}${clean(n)}</label>`).join("") + `</fieldset>`;
};
const list = (content) => (content.options ?? NAMES.join(", ")).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);

const asset = {
  id: "merging-chips",
  num: "12",
  category: "Forms",
  name: "Merging Chips",
  status: "In review",
  lead: "Pick any number of options. Chosen chips that sit next to each other join into one liquid shape, so a run of choices reads as a group at a glance.",
  summary: "Multi-select chips where chosen neighbours join into one shape.",
  words: "chips tags filter multi select checkbox pills options choose categories",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${chips(v)}</div>`).join(""),
  barNote: `<p class="count">Click chips to choose them. Choose two side by side and watch them join.<br>Un-choose one in the middle and the shape pinches apart.</p>`,

  setup({ stage }) {
    // Starts the chips with the current settings. Called again whenever a setting or the content changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      (this.stops || []).forEach((stop) => stop());
      this.stops = [...stage.querySelectorAll(".ui-chips")].map((el) => mergingChips(el, opts));
    };
    this.start();
  },
  tune: {
    name: "chips",
    plain: ["chips.css", "chips.js"],
    shared: ["liquid.js"],
    contentHelp: "Type your own options, separated by commas. Up to eight.",
    content: [
      { key: "legend", label: "Label above the chips", type: "text", def: "Sizes in stock", max: 40 },
      { key: "options", label: "Options", type: "text", def: NAMES.join(", "), max: 120 },
    ],
    options: [
      { key: "join", label: "Chosen neighbours join", toggle: true, def: true },
      { key: "speed", label: "Filling speed", min: 5, max: 24, step: 1, def: 12 },
      { key: "attract", label: "Swell towards the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
      { key: "gloss", label: "Sheen that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
    ],
    fill(content, { stage }) {
      (asset.stops || []).forEach((stop) => stop());
      asset.stops = [];
      stage.querySelectorAll(".demo").forEach((el) => {
        const old = el.querySelector(".ui-chips");
        old.outerHTML = chips(old.dataset.variant, { names: list(content), legend: content.legend ?? "Sizes in stock" });
      });
      asset.start();
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      const names = list(content), legend = clean(content.legend ?? "Sizes in stock");
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`);
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const tick = `<span class="ui-chip__tick" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2.5 7.5l3 3 6-7"/></svg></span>`;
      const html = `<fieldset class="ui-chips" ${attrs}>
  <legend>${legend}</legend>
${names.map((n) => `  <label class="ui-chip"><input type="checkbox" name="choice" value="${slug(n)}">${tick}${clean(n)}</label>`).join("\n")}
</fieldset>

<script type="module">
  import { mergingChips } from "./chips.js";

  // The liquid joining. Without this line the chips still work, each with its own colour.
  mergingChips(document.querySelector(".ui-chips"), {${obj.map((line) => `\n    ${line},`).join("")}
    onChange: (values) => console.log("Chosen:", values),
  });
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj.length && `liquid={{ ${obj.join(", ")} }}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Chips } from "@/components/ux/chips/Chips";

const options = [
${names.map((n) => `  { value: ${JSON.stringify(slug(n))}, label: ${JSON.stringify(n)} },`).join("\n")}
];

export function Picker() {
  const [chosen, setChosen] = useState<string[]>([]);

  return <Chips label="${legend}" name="choice" options={options} value={chosen} onChange={setChosen} ${props.join(" ")} />;
}`;
      return { html, react };
    },
  },
  preview(el, play) {
    el.innerHTML = `<div style="display:grid;gap:14px;justify-items:center">` +
      chips("filled", { names: ["Mon", "Tue", "Wed", "Thu", "Fri"], on: [1], legend: "Days", hide: true, attrs: ' data-size="sm"' }) +
      chips("bordered", { names: ["Mon", "Tue", "Wed", "Thu", "Fri"], on: [3], legend: "Days", hide: true, attrs: ' data-size="sm"' }) + `</div>`;
    const sets = [...el.querySelectorAll(".ui-chips")];
    sets.forEach((s) => mergingChips(s));
    // Chooses neighbours so they join, then un-chooses one in the middle so the shape pinches apart.
    const script = [[0, 2], [1, 2], [0, 3], [1, 1], [0, 2], [1, 2], [0, 3], [0, 0], [1, 1], [0, 0]];
    play((i) => {
      const [which, index] = script[i % script.length];
      const input = sets[which].querySelectorAll("input")[index];
      input.checked = !input.checked;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, 900);
  },
  states(grid) {
    const cols = [["None chosen", { on: [] }], ["Two apart", { on: [0, 2] }], ["Two joined", { on: [0, 1] }], ["One unavailable", { on: [1], off: [2] }]];
    const names = ["One", "Two", "Three"];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
        cols.map(([, o]) => chips(v, { ...o, names, legend: "Pick", hide: true, attrs: ' data-size="sm"' })).join("")).join("");
    const start = new ResizeObserver(() => {
      if (!grid.offsetHeight) return;
      start.disconnect();
      grid.querySelectorAll(".ui-chips").forEach((el) => mergingChips(el));
    });
    start.observe(grid);
  },

  notes: {
    problem: [
      "Chosen and not chosen differ only by colour, so some people cannot tell them apart.",
      "With several chips chosen, it is hard to see at a glance which ones, or how many.",
      "Chips are small and packed tightly, so on a phone people hit the neighbour.",
      "They are built from divs, so the keyboard, screen readers and forms cannot use them.",
    ],
    pattern: [
      "Each chip is a real checkbox: it works in forms, with Tab and Space, and without the script.",
      "A tick draws itself in when a chip is chosen, so the state never depends on colour alone.",
      "Chips are at least 44px tall to tap, however small they look.",
      "Chosen chips that sit side by side join into one liquid shape, so a run of choices reads as one group. Un-choose one in the middle and the shape pinches apart.",
      "A chosen chip fills from its middle outwards, and swells slightly towards the cursor.",
    ],
    limits: [
      "Picking exactly one option. Use a segmented control or radio buttons.",
      "More than about a dozen options. Use a list with search.",
      "On/off settings that apply at once. Use switches.",
      "Options with long names. Chips are for one or two words.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/chips/example.html" },
    { tab: "CSS", name: "chips.css", path: "components/chips/chips.css" },
    { tab: "JavaScript", name: "chips.js", path: "components/chips/chips.js" },
    { tab: "React", name: "Chips.tsx", path: "components/chips/Chips.tsx" },
  ],
  codeNote: "No dependencies. The chips work with the CSS alone; the script adds the liquid filling and joining. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "Tinted chips that fill solid, or outlined chips that join into one outline."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
    ["data-size", "<code>md</code>", "Height: 36px, 44px or 52px. The small size still takes a 44px tap."],
    ["join", "on", "Chosen neighbours join into one shape."],
    ["speed", "<code>12</code>", "How quickly chips fill and join. Higher is faster."],
    ["attract", "<code>3</code>", "How far a chosen chip swells towards the cursor, in pixels."],
    ["onChange", "none", "Called with the list of chosen values."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to each chip, Space to choose. Visible focus ring."],
    [1, "Reduced-motion version: shapes appear joined, with no movement."],
    [1, "Phone width: chips wrap onto new rows, and only chips on the same row join."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Safari. The joined-liquid effect uses an SVG filter that is only tested in Chrome here."],
    [0, "Real phones, and a screen reader pass."],
    [0, "Right-to-left languages."],
  ],
};
export default asset;
