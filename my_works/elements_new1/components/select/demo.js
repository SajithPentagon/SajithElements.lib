import { createSelect } from "./select.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DEF = {
  label: "Country",
  items: "India | +91\nUnited States | +1\nUnited Kingdom | +44\nGermany | +49\nJapan | +81\nBrazil | +55\nCanada | +1\nAustralia | +61\nSingapore | +65",
};
// "India | +91" becomes an option with a hint on the right.
const parse = (text) => String(text || DEF.items).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 40).map((l) => {
  const [name, hint = ""] = l.split("|").map((p) => p.trim());
  return { name, hint, value: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "option" };
});
const optionsHTML = (items, picked = 0, pad = "") =>
  items.map((o, i) => `${pad}<option value="${esc(o.value)}"${o.hint ? ` data-hint="${esc(o.hint)}"` : ""}${i === picked ? " selected" : ""}>${esc(o.name)}</option>`).join("\n");

let uid = 0;
const field = (variant, c, picked = 0) => {
  const id = "sel-" + ++uid;
  return `<div class="ui-select" data-demo data-variant="${variant}"><label class="ui-select__label" for="${id}">${esc(c.label)}</label>` +
    `<select class="ui-select__native" id="${id}">${optionsHTML(parse(c.items), picked)}</select></div>`;
};
const demos = (c) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v, c, v === "filled" ? 0 : 4)}</div>`).join("");

let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
  (live.get(stage) || []).forEach((s) => s.destroy());
  live.set(stage, [...stage.querySelectorAll(".ui-select__native")].map((el) => createSelect(el, settings)));
}

const asset = {
  id: "select",
  num: "22",
  category: "Forms",
  name: "Dropdown Select",
  status: "New",
  lead: "Pick one option from a list. The list unfolds out of the field around your current choice, a liquid marker follows the pointer, and picking folds the list back into the field. It is a real select underneath, so it works with forms and without any script.",
  summary: "A list that unfolds from the field and folds back into your choice.",
  words: "select dropdown drop-down picker menu listbox combobox options choose country sort form field",
  demo: demos(DEF),
  barNote: `<p class="count">Click the field, or press on it, drag to an option and let go.<br>Arrow keys, Home, End and typing a letter all work.</p>`,

  setup({ stage }) { start(stage); },
  tune: {
    name: "select",
    plain: ["select.css", "select.js"],
    embed: true,
    content: [
      { key: "label", label: "Label", type: "text", def: DEF.label, max: 30 },
      { key: "items", label: "Options, one per line. Add a hint after |", type: "area", def: DEF.items, max: 1200 },
    ],
    options: [
      { key: "unfold", label: "How liquid the opening is", min: 0, max: 1.5, step: 0.1, def: 1 },
      { key: "attract", label: "Marker pull towards the cursor", min: 0, max: 1, step: 0.05, def: 0.25 },
    ],
    fill(next, { stage }) {
      content = { ...DEF, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v)) };
      const inner = stage.querySelector(".stage-in");
      if (inner) inner.innerHTML = demos(content);
      start(stage);
    },
    rebuild(opts, { stage }) { settings = { ...opts }; start(stage); },
    code({ variant, size, shape, opts }) {
      const items = parse(content.items);
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<div class="ui-select" ${attrs}>
  <label class="ui-select__label" for="choice">${esc(content.label)}</label>
  <select class="ui-select__native" id="choice" name="choice">
${optionsHTML(items, 0, "    ")}
  </select>
</div>

<script type="module">
  import { createSelect } from "./select.js";

  // The unfolding list and the liquid marker. Without this line it is still a working select.
  createSelect(document.querySelector("#choice"), {${obj ? ` ${obj},` : ""}
    onChange: (value) => console.log("Picked", value),
  });
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj && `motion={{ ${obj} }}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Select } from "@/components/ux/select/Select";

const options = [
${items.map((o) => `  { value: "${o.value}", label: "${o.name.replace(/"/g, '\\"')}"${o.hint ? `, hint: "${o.hint.replace(/"/g, '\\"')}"` : ""} },`).join("\n")}
];

export function ChoicePicker() {
  const [value, setValue] = useState(options[0].value);
  return (
    <Select
      label="${esc(content.label)}"
      name="choice"
      options={options}
      value={value}
      onChange={setValue}
      ${props.join("\n      ")}
    />
  );
}`;
      // The paste-anywhere version: same field, with its own ids so several can sit on one page.
      const markup = (extra = "") => {
        const id = ((extra.match(/id="([^"]+)"/) || [])[1] || "choice") + "-field";
        return `<div ${extra ? extra + " " : ""}class="ui-select" ${attrs}>
  <label class="ui-select__label" for="${id}">${esc(content.label)}</label>
  <select class="ui-select__native" id="${id}" name="choice">
${optionsHTML(items, 0, "    ")}
  </select>
</div>`;
      };
      return { html, react, markup, init: (el) => `createSelect(${el}.querySelector("select")${obj ? `, { ${obj} }` : ""});` };
    },
  },
  // The card: the list unfolds, the marker moves down, a pick folds it back. Then again from the new choice.
  preview(el, play) {
    el.innerHTML = `<div class="ui-select" data-variant="filled" style="width:210px"><select class="ui-select__native" aria-label="Show">` +
      ["Day", "Week", "Month"].map((n) => `<option>${n}</option>`).join("") + `</select></div>`;
    const s = createSelect(el.querySelector("select"), { inline: true });
    const sel = el.querySelector("select");
    let target = 1;
    play((i) => {
      const step = i % 4, now = sel.selectedIndex;
      if (step === 0) { target = (now + 1) % 3; s.open({ focus: false }); }
      else if (step === 1) s.highlight(now === target ? now : now + Math.sign(target - now));
      else if (step === 2) s.highlight(target);
      else s.pick(target);
    }, 700);
  },

  notes: {
    problem: [
      "The browser's own dropdown looks different everywhere and can't match the rest of the page.",
      "Custom dropdowns often break the basics: arrow keys, typing to jump, Esc, and screen readers.",
      "The list opens far from the field, so your eye has to find your place again.",
      "On a long list you can't tell the list scrolls.",
    ],
    pattern: [
      "It starts as a real select: it submits with a form and works before any script runs.",
      "The list unfolds around your current choice, which stays exactly where it was, so your eye never moves.",
      "A liquid marker follows the pointer: its leading edge moves first and the rest catches up, and the words change colour exactly where it crosses them.",
      "Picking folds the list back into the field around the new choice.",
      "Press on the field, drag to an option and let go to pick in one movement.",
      "Keyboard: Enter, Space or arrows open it; arrows, Home, End and typing letters move; Enter picks; Esc cancels.",
      "Long lists scroll, with soft fades showing there is more above or below.",
      "Options can have a hint on the right, be grouped, or be unavailable.",
      "With reduced motion it simply fades in and out.",
    ],
    limits: [
      "Two to five short options. Use a segmented control.",
      "Hundreds of options, or searching. Use a search field with suggestions.",
      "Picking several things. Use checkboxes or chips.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/select/example.html" },
    { tab: "CSS", name: "select.css", path: "components/select/select.css" },
    { tab: "JavaScript", name: "select.js", path: "components/select/select.js" },
    { tab: "React", name: "Select.tsx", path: "components/select/Select.tsx" },
  ],
  codeNote: "No dependencies. It is a styled select with the CSS alone; the script adds the unfolding list and the marker. It also needs the shared tokens file.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A white field that floats, or one drawn with a 1px line."],
    ["data-size", "<code>md</code>", "<code>sm</code>, <code>md</code> or <code>lg</code>."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
    ["data-block", "off", "Fills the width of its container."],
    ["data-hint", "none", "On an option: a short note shown on the right, such as a code or a price."],
    ["unfold", "<code>1</code>", "How liquid the opening is, from 0 (a plain fade) to 1.5."],
    ["attract", "<code>0.25</code>", "How far the marker reaches towards the cursor."],
    ["maxHeight", "<code>320</code>", "Tallest the list gets before it scrolls, in pixels."],
    ["onChange", "none", "Called with the new value. The select also fires a normal change event."],
  ],
  checklist: [
    [1, "Filled and Bordered variants, pill and rounded, three sizes."],
    [1, "Light and dark themes."],
    [1, "Keyboard: open, move, type to jump, pick, Esc and Tab."],
    [1, "Works as a plain select without the script, and submits with a form."],
    [1, "Reduced-motion version: a plain fade."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "Real phones and Safari. Not tested on devices here."],
  ],
};
export default asset;
