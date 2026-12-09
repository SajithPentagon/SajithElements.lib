import { fluidSegmented } from "./segmented.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

// Starts the liquid marker on every control inside root, with the current settings.
let settings = {};
let effect = "liquid";              // which style the page shows: ascii or liquid
const look = { ...ASCII_DEFAULTS };   // the live ASCII settings; the controls read it every frame
const stops = new Map();
function fluid(root) {
  (stops.get(root) || []).forEach((stop) => stop());
  stops.set(root, [...root.querySelectorAll(".ui-seg")].map((el) => fluidSegmented(el, root.matches(".stage") ? { ...settings, ascii: effect === "ascii" ? look : false } : {})));
}
const NAMES = ["List", "Board", "Calendar", "Timeline", "Table"];
let count = 3;   // how many options the page shows, and so how many the copied code has
let uid = 0;

function seg(variant, count, { picked = 0, disabled = -1, label = "View", names = NAMES } = {}) {
  const name = "seg-" + ++uid;
  return `<div class="ui-seg" data-demo data-variant="${variant}" role="radiogroup" aria-label="${label}">` +
    names.slice(0, count).map((n, i) =>
      `<label><input type="radio" name="${name}" value="${n.toLowerCase()}"${i === picked ? " checked" : ""}${i === disabled ? " disabled" : ""}><span>${n}</span></label>`
    ).join("") + "</div>";
}

function demos(count) {
  return ["filled", "bordered"].map((v) =>
    `<div class="demo"><span class="tag">${v[0].toUpperCase() + v.slice(1)}</span>${seg(v, count, { picked: 1 })}</div>`
  ).join("");
}

export default {
  id: "segmented-control",
  num: "02",
  category: "Actions",
  name: "Segmented Control",
  status: "Approved",
  lead: "A small set of choices where one is always picked. The pick is obvious at a glance, every option is the same size, and it works from the keyboard without any JavaScript.",
  summary: "Makes the current choice obvious and keeps every option the same size.",
  words: "segmented control toggle switch view options radio tabs choice picker filter actions",
  demo: demos(3),
  barNote: `<p class="count">Showing <b data-out>Board</b><br>Move the cursor near it, click, drag, or use the arrow keys.</p>`,
  controls: [STYLE_CONTROL, { key: "count", label: "Options", options: [["2", "2"], ["3", "3", true], ["4", "4"], ["5", "5"]] }],

  tune: {
    name: "segmented",
    plain: ["segmented.css", "segmented.js"],
    shared: ["liquid.js", "ascii-surface.js"],
    options: [
      { key: "lead", label: "Marker speed", min: 80, max: 400, step: 10, def: 230 },
      { key: "follow", label: "Back edge speed (lower trails more)", min: 60, max: 260, step: 5, def: 150 },
      { key: "stretch", label: "Stretch while moving", min: 0, max: 0.6, step: 0.02, def: 0.28 },
      { key: "attract", label: "Pull towards the cursor", min: 0, max: 1, step: 0.05, def: 0.25 },
      { key: "gloss", label: "Light that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "bud", label: "Drop under the option you point at", toggle: true, def: true },
      { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
    ],
    rebuild(opts, { stage }) { settings = { ...opts }; fluid(stage); },
    code({ variant, size, shape, opts }) {
      opts = effect === "ascii" ? { ...opts, ascii: asciiArg(look) } : opts;
      const has = Object.keys(opts).length;
      const obj = "{ " + Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ") + " }";
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const items = NAMES.slice(0, count).map((n, i) => `  <label><input type="radio" name="view" value="${n.toLowerCase()}"${i ? "" : " checked"}><span>${n}</span></label>`).join("\n");
      const html = `<div class="ui-seg" ${attrs} role="radiogroup" aria-label="View">
${items}
</div>

<script type="module">
  import { fluidSegmented } from "./segmented.js";

  const control = document.querySelector(".ui-seg");

  // The liquid marker and drag to pick. Without this line it still works, with a simpler marker.
  fluidSegmented(control${has ? ", " + obj : ""});

  control.addEventListener("change", (event) => {
    console.log(event.target.value); // "list", "board" or "calendar"
  });
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, has && `fluid={${obj}}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Segmented } from "@/components/ux/segmented/Segmented";

export function ViewPicker() {
  const [view, setView] = useState<"list" | "board" | "calendar">("list");

  return (
    <Segmented
      label="View"
      name="view"
      value={view}
      onChange={setView}
      ${props.join("\n      ")}
      options={[
        { value: "list", label: "List" },
        { value: "board", label: "Board" },
        { value: "calendar", label: "Calendar" },
      ]}
    />
  );
}`;
      return { html, react };
    },
  },

  setup({ stage, view, sync }) {
    this.fx = asciiControls(view, look, sync);
    this.fx.show(false);
    fluid(stage);
    stage.addEventListener("change", (e) => {
      const label = e.target.closest("label");
      if (label) view.querySelector("[data-out]").textContent = label.textContent;
    });
  },
  onControl(key, value, { stage, view, sync }) {
    if (key === "effect") { effect = value; this.fx.show(value === "ascii"); fluid(stage); return sync(); }
    if (key !== "count") return;
    count = +value;
    stage.querySelector(".stage-in").innerHTML = demos(count);
    fluid(stage);
    view.querySelector("[data-out]").textContent = NAMES[1];
    sync(); // re-apply size and width to the new controls
  },
  preview(el, play) {
    const names = ["Day", "Week", "Month"];   // short labels, so the small card preview never wraps
    el.innerHTML = seg("filled", 3, { picked: 0, names }) + seg("bordered", 3, { picked: 1, names });
    fluid(el);
    // Picks the next option in each control in turn, so the liquid marker is seen flowing.
    const controls = [...el.querySelectorAll(".ui-seg")];
    play((i) => {
      const radios = [...controls[i % 2].querySelectorAll("input")];
      const next = radios[(radios.findIndex((r) => r.checked) + 1) % radios.length];
      next.checked = true;
      next.dispatchEvent(new Event("change", { bubbles: true }));
    }, 1500);
  },
  states(grid) {
    const cols = ["Two options", "Three options", "One unavailable"];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map((c) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) =>
        `<span class="col">${v[0].toUpperCase() + v.slice(1)}</span>` +
        seg(v, 2) + seg(v, 3, { picked: 1 }) + seg(v, 3, { picked: 0, disabled: 2 })
      ).join("");
  },

  notes: {
    problem: [
      "The chosen option looks almost the same as the others, so people can't tell what is on.",
      "Options are different widths, and the control jumps when the labels change.",
      "The options are tiny and packed together, so taps land on the wrong one.",
      "It is built from plain boxes, so arrow keys do nothing and screen readers don't say which one is picked.",
      "The moving marker stretches or lags, and it ignores the reduced-motion setting.",
    ],
    pattern: [
      "A solid or outlined marker sits behind the chosen option, so the pick never depends on colour alone.",
      "Every option is the same width, set by the longest label.",
      "Each option is at least 44px tall to tap, and long labels wrap instead of being cut off.",
      "Real radio buttons underneath: Tab enters, arrow keys move, and it submits with a form.",
      "The marker flows like thick liquid: the front glides to the new pick and the rest pours after it, with a full head and a thinner tail, then eases to rest with no bounce.",
      "It can be dragged: it flows behind the finger and lands on the nearest option.",
      "The letters change colour exactly where the marker's edge crosses them.",
      "It is drawn to the cursor: as the pointer comes near, the marker reaches out towards it, then lets go as the pointer leaves.",
      "It sinks slightly when pressed.",
      "With reduced motion it jumps straight to the new place.",
    ],
    limits: [
      "More than five options, or long labels. Use a dropdown instead.",
      "Five options on a phone. Keep to three or four there, with short labels.",
      "Switching between pages or large sections. Use tabs.",
      "A single on or off setting. Use a switch.",
      "Picking several things at once. Use checkboxes or chips.",
      "Choices that need explaining. Use a radio list with a line of help under each.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/segmented/example.html" },
    { tab: "CSS", name: "segmented.css", path: "components/segmented/segmented.css" },
    { tab: "JavaScript", name: "segmented.js", path: "components/segmented/segmented.js" },
    { tab: "React", name: "Segmented.tsx", path: "components/segmented/Segmented.tsx" },
  ],
  codeNote: "No dependencies. It works with the CSS alone; the script is optional and adds the liquid marker and drag. The code shown here is the exact code running the controls on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "The look. Both use the same sizes, type and tokens."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for fully rounded ends, <code>rounded</code> for rounded corners. Works on the control or on any parent."],
    ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px. The small size still takes a 44px tap."],
    ["data-block", "off", "Fills the width of its container, for phone layouts."],
    ["Options", "2 to 5", "One <code>label</code> per option. The control counts them itself."],
    ["checked", "first option", "Put <code>checked</code> on the option that starts selected."],
    ["disabled", "off", "Put <code>disabled</code> on an option that can't be picked right now."],
    ["segmented.js", "optional", "Turns the marker liquid and adds drag to pick. Without it the marker still slides and settles."],
    ["lead", "<code>230</code>", "How quickly the front glides to the new pick."],
    ["follow", "<code>150</code>", "How quickly the back edge follows. Lower leaves a longer trail."],
    ["stretch", "<code>0.28</code>", "The most the marker may lengthen while it travels, as a share of one option. Its height and corners never change."],
    ["attract", "<code>0.25</code>", "How far the marker reaches towards the cursor, in options. <code>0</code> turns it off."],
    ["--ui-accent", "black, white in dark", "The colour of the marker. Set <code>--ui-on-accent</code> with it for the Filled label."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to enter, arrow keys to move, built on real radio buttons."],
    [1, "Reduced-motion version: the marker jumps, with no flowing or stretching. Drag still works."],
    [1, "Phone width: full-width option, 44px tap area at every size, labels wrap."],
    [1, "Weight: no dependencies. About 5 KB of CSS and 7 KB of optional JavaScript before compression."],
    [0, "Drag on real phones and tablets. It is tested with a simulated pointer only."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "React wrapper. Typed and written, not yet run inside a React project."],
    [0, "Older browsers. The marker relies on the CSS :has() selector, so it needs a browser from 2024 or later. Where animated custom properties are missing, it jumps instead of stretching."],
    [0, "Right-to-left languages. The marker moves the wrong way there until that is added."],
  ],
};
