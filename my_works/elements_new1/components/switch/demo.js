import { liquidSwitch } from "./switch.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

let effect = "liquid";              // which style the page shows: ascii or liquid
const look = { ...ASCII_DEFAULTS };   // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const sw = (variant, label, { on = false, off = false, block = false } = {}) =>
  `<label class="ui-switch" data-demo data-variant="${variant}"${block ? " data-block" : ""}>` +
  `<input class="ui-switch__input" type="checkbox" role="switch"${on ? " checked" : ""}${off ? " disabled" : ""}>` +
  `<span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>` +
  `<span class="ui-switch__label">${label}</span></label>`;
const LIST = [["Email me product updates", true], ["Weekly summary", false], ["Offers from partners", false]];
const list = (variant, labels = LIST) =>
  `<div class="sw-demo">${labels.map(([label, on]) => sw(variant, label, { on, block: true })).join("")}</div>`;

const asset = {
  id: "switch",
  num: "07",
  category: "Actions",
  name: "Switch",
  status: "In review",
  lead: "An on/off setting that takes effect the moment you flip it. The thumb stretches across like liquid, you can drag it, and it is big enough to hit with a thumb.",
  summary: "An on/off setting that is easy to hit, clear at a glance, and can be dragged.",
  words: "switch toggle on off setting checkbox preference enable disable",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${list(v)}</div>`).join(""),
  barNote: `<p class="count">Click a switch, or drag its thumb across.<br>Watch the thumb stretch as it crosses.</p>`,

  controls: [STYLE_CONTROL],
  setup({ stage, view, sync }) {
    this.fx = asciiControls(view, look, sync); this.fx.show(false);
    // Starts the switches with the current settings. Called again whenever a setting changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      (this.stops || []).forEach((stop) => stop());
      this.stops = [...stage.querySelectorAll(".ui-switch")].map((el) => liquidSwitch(el, { ...opts, ascii: fxArg() }));
    };
    this.start();
  },
  onControl(key, value, { sync }) {
    if (key !== "effect") return;
    effect = value; this.fx.show(value === "ascii"); this.start(); sync();
  },
  tune: {
    name: "switch",
    plain: ["switch.css", "switch.js"],
    shared: ["liquid.js", "ascii-surface.js"],
    embed: true,
    content: [{ key: "label", label: "Label", type: "text", def: "Email me product updates", max: 48 }],
    options: [
      { key: "stretch", label: "How far the thumb stretches", min: 0, max: 1.5, step: 0.1, def: 1 },
      { key: "attract", label: "Lean towards the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
      { key: "gloss", label: "Light that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
    ],
    fill(content, { stage }) {
      stage.querySelectorAll(".sw-demo").forEach((el) => { el.querySelector(".ui-switch__label").textContent = content.label ?? LIST[0][0]; });
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      if (effect === "ascii") opts = { ...opts, ascii: asciiArg(look) };
      const label = (content.label ?? LIST[0][0]).replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<label class="ui-switch" ${attrs}>
  <input class="ui-switch__input" type="checkbox" role="switch" name="updates" checked>
  <span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>
  <span class="ui-switch__label">${label}</span>
</label>

<script type="module">
  import { liquidSwitch } from "./switch.js";

  // The liquid thumb and dragging. Without this line it still works, with a simpler slide.
  liquidSwitch(document.querySelector(".ui-switch"), {${obj ? `\n    ${obj},` : ""}
    onChange: (on) => console.log(on ? "On" : "Off"),
  });
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj && `liquid={{ ${obj} }}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Switch } from "@/components/ux/switch/Switch";

export function UpdatesSetting() {
  const [on, setOn] = useState(true);

  return (
    <Switch checked={on} onChange={setOn} ${props.join(" ")}>
      ${label}
    </Switch>
  );
}`;
      // The paste-anywhere version of the same switch.
      const markup = (extra = "") => `<label ${extra ? extra + " " : ""}class="ui-switch" ${attrs}>
  <input class="ui-switch__input" type="checkbox" role="switch" name="updates" checked>
  <span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>
  <span class="ui-switch__label">${label}</span>
</label>`;
      return { html, react, markup, init: (el) => `liquidSwitch(${el}${obj ? `, { ${obj} }` : ""});` };
    },
  },
  preview(el, play) {
    el.innerHTML = `<div class="sw-demo" style="max-width:250px">${sw("filled", "Product updates", { on: true, block: true })}${sw("bordered", "Weekly summary", { block: true })}${sw("filled", "Partner offers", { block: true })}</div>`;
    const all = [...el.querySelectorAll(".ui-switch")];
    all.forEach((s) => liquidSwitch(s));
    // Flips each switch in turn, so the stretching thumb is seen.
    play((i) => {
      const input = all[i % all.length].querySelector("input");
      input.checked = !input.checked;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, 1300);
  },
  states(grid) {
    const cols = [["Off", {}], ["On", { on: true }], ["Unavailable", { off: true }]];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` + cols.map(([, o]) => sw(v, "Updates", o)).join("")).join("");
  },

  notes: {
    problem: [
      "The switch is tiny, so on a phone people miss it or hit the row next to it.",
      "On and off differ only by colour, so some people cannot tell which is which.",
      "It is used for things that need a Save button, so nobody knows when the change happens.",
      "It is built from a div, so the keyboard and screen readers cannot use it.",
      "There is no label, or the label does not say what turning it on does.",
    ],
    pattern: [
      "The whole row is the target, at least 44px tall. Tap the words or the switch.",
      "On and off differ by the thumb's position and by the track, never by colour alone.",
      "It is a real checkbox with the switch role: Tab to it, Space flips it, and it works in forms.",
      "Use it for settings that apply at once. For anything that waits for Save, use a checkbox.",
      "The thumb is liquid: its front edge sets off first and the rest pours after, so it stretches across and gathers. You can drag it, and it leans towards the cursor.",
    ],
    limits: [
      "Choices that only apply after pressing Save. Use a checkbox.",
      "Picking one of several options. Use a segmented control or radio buttons.",
      "An action, such as Delete or Send. Use a button.",
      "Agreeing to terms. People expect a checkbox there.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/switch/example.html" },
    { tab: "CSS", name: "switch.css", path: "components/switch/switch.css" },
    { tab: "JavaScript", name: "switch.js", path: "components/switch/switch.js" },
    { tab: "React", name: "Switch.tsx", path: "components/switch/Switch.tsx" },
  ],
  codeNote: "No dependencies. The switch works with the CSS alone; the script adds the liquid thumb and dragging. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid track, or an outlined track with a ring that fills in."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for a round thumb, <code>rounded</code> for a squared one."],
    ["data-size", "<code>md</code>", "Track height: 26px, 32px or 38px. The row is always at least 44px tall."],
    ["data-block", "off", "Label on the left, switch on the right, filling the width. For settings lists."],
    ["stretch", "<code>1</code>", "How far the thumb stretches as it crosses, from 0 to 1.5."],
    ["attract", "<code>3</code>", "How far the thumb leans towards the cursor, in pixels. 0 turns it off."],
    ["onChange", "none", "Called with true or false when the person flips it."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to it, Space flips it. Visible focus ring."],
    [1, "Reduced-motion version: the thumb changes side at once and does not lean."],
    [1, "Phone width: the whole row is the target and is at least 44px tall."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Real phones. Dragging the thumb with a finger is not tested on a device here."],
    [0, "Screen reader pass with VoiceOver and TalkBack."],
    [0, "Right-to-left languages."],
  ],
};
export default asset;
