import { checkboxes, radioGroup } from "./check.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="ui-check__tick" pathLength="1" d="M3.5 8.5l3 3 6-7"/><path class="ui-check__dash" d="M4.5 8h7"/></svg>';
const DEF = {
  checks: "Extra cheese\nMushrooms\nOlives\nJalapeños",
  legend: "Delivery",
  radios: "Standard | 3 to 5 days\nExpress | Tomorrow\nPick up in store | Today",
};
const lines = (text) => String(text || "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 12);
const parts = (line) => { const [name, hint = ""] = line.split("|").map((p) => p.trim()); return { name, hint }; };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "option";

const check = (attrs, name, { on = false, all = false, pad = "" } = {}) =>
  `${pad}<label class="ui-check" ${attrs}${all ? " data-all" : ""}>\n${pad}  <input class="ui-check__input" type="checkbox"${all ? "" : ` name="${esc(slug(name))}"`}${on ? " checked" : ""}>\n` +
  `${pad}  <span class="ui-check__box">${SVG}</span>\n${pad}  <span class="ui-check__label">${esc(name)}</span>\n${pad}</label>`;
const radio = (group, { name, hint }, on, pad = "") =>
  `${pad}<label class="ui-radio">\n${pad}  <input class="ui-radio__input" type="radio" name="${group}" value="${esc(slug(name))}"${on ? " checked" : ""}>\n` +
  `${pad}  <span class="ui-radio__ring"></span>\n${pad}  <span class="ui-radio__label">${esc(name)}${hint ? `<span class="ui-check__hint">${esc(hint)}</span>` : ""}</span>\n${pad}</label>`;

// The checkbox list: an "All" checkbox and one for each line.
const checkList = (attrs, c, pad = "", allLabel = "All toppings") =>
  `${pad}<div class="ui-check-list">\n` + [check(attrs, allLabel, { all: true, pad: pad + "  " }), ...lines(c.checks).map((n, i) => check(attrs, n, { on: i === 1, pad: pad + "  " }))].join("\n") + `\n${pad}</div>`;
const radioList = (attrs, c, group, pad = "", extra = "") =>
  `${pad}<fieldset ${extra ? extra + " " : ""}class="ui-radio-group" ${attrs}>\n${pad}  <legend>${esc(c.legend)}</legend>\n` +
  lines(c.radios).map(parts).map((o, i) => radio(group, o, i === 0, pad + "  ")).join("\n") + `\n${pad}</fieldset>`;

let uid = 0;
const block = (v, c) => {
  const attrs = `data-demo data-variant="${v}"`;
  return `<div class="demo"><span class="tag">${cap(v)}</span><div class="check-demo">${checkList(attrs, c)}${radioList(attrs, c, "delivery-" + ++uid)}</div></div>`;
};
const demos = (c) => ["filled", "bordered"].map((v) => block(v, c)).join("");

let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
  (live.get(stage) || []).forEach((c) => c.destroy());
  live.set(stage, [
    ...[...stage.querySelectorAll(".ui-check-list")].map((el) => checkboxes(el, { paint: settings.paint !== false })),
    ...[...stage.querySelectorAll(".ui-radio-group")].map((el) => radioGroup(el, { stretch: settings.stretch ?? 1 })),
  ]);
}

const asset = {
  id: "checkbox-radio",
  num: "24",
  category: "Forms",
  name: "Checkbox and Radio",
  status: "New",
  lead: "Tick one or more things, or pick one of a few. The tick draws itself in, you can drag across checkboxes to tick them all in one movement, and the radio dot flows from your old choice to the new one like a drop of liquid.",
  summary: "A tick that draws itself and a radio dot that flows to your new choice.",
  words: "checkbox check tick radio radio button option choose pick form select all agree terms",
  demo: demos(DEF),
  barNote: `<p class="count">Press on a checkbox and drag down the list to tick several at once.<br>Pick another delivery option and watch the dot flow to it.</p>`,

  setup({ stage }) {
    if (!document.getElementById("check-demo-css")) {
      document.head.insertAdjacentHTML("beforeend", `<style id="check-demo-css">.check-demo{display:grid;gap:20px;width:260px;max-width:100%}</style>`);
    }
    start(stage);
  },
  tune: {
    name: "check",
    plain: ["check.css", "check.js"],
    embed: true,
    content: [
      { key: "checks", label: "Checkboxes, one per line", type: "area", def: DEF.checks, max: 400 },
      { key: "legend", label: "Radio question", type: "text", def: DEF.legend, max: 40 },
      { key: "radios", label: "Radio options, one per line. Add a hint after |", type: "area", def: DEF.radios, max: 400 },
    ],
    options: [
      { key: "paint", label: "Drag across to tick several", toggle: true, def: true },
      { key: "stretch", label: "How far the radio dot stretches", min: 0, max: 1.5, step: 0.1, def: 1 },
    ],
    fill(next, { stage }) {
      content = { ...DEF, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v)) };
      const inner = stage.querySelector(".stage-in");
      if (inner) inner.innerHTML = demos(content);
      start(stage);
    },
    rebuild(opts, { stage }) { settings = { ...opts }; start(stage); },
    code({ variant, size, shape, opts }) {
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const paint = opts.paint === false ? "{ paint: false }" : "";
      const stretch = opts.stretch !== undefined && opts.stretch !== 1 ? `{ stretch: ${opts.stretch} }` : "";
      const body = (extra = "", group = "delivery") => `<div ${extra ? extra + " " : ""}class="ui-check-form">
${checkList(attrs, content, "  ")}

${radioList(attrs, content, group, "  ")}
</div>`;
      const html = `${body()}

<script type="module">
  import { checkboxes, radioGroup } from "./check.js";

  // Drag-to-tick and the flowing radio dot. Without these lines they are still normal checkboxes and radios.
  checkboxes(document.querySelector(".ui-check-list")${paint ? ", " + paint : ""});
  radioGroup(document.querySelector(".ui-radio-group")${stretch ? ", " + stretch : ""});
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`].filter(Boolean).join(" ");
      const opts2 = lines(content.radios).map(parts);
      const react = `"use client";

import { useState } from "react";
import { Checkbox, CheckboxList, RadioGroup } from "@/components/ux/check/Check";

const toppings = ${JSON.stringify(lines(content.checks))};
const delivery = [
${opts2.map((o) => `  { value: "${slug(o.name)}", label: ${JSON.stringify(o.name)}${o.hint ? `, hint: ${JSON.stringify(o.hint)}` : ""} },`).join("\n")}
];

export function OrderOptions() {
  const [picked, setPicked] = useState<string[]>([]);
  const [how, setHow] = useState(delivery[0].value);

  return (
    <>
      <CheckboxList allLabel="All toppings"${opts.paint === false ? " paint={false}" : ""} ${props}>
        {toppings.map((t) => (
          <Checkbox key={t} checked={picked.includes(t)} onChange={(on) => setPicked((p) => (on ? [...p, t] : p.filter((x) => x !== t)))}>
            {t}
          </Checkbox>
        ))}
      </CheckboxList>
      <RadioGroup legend=${JSON.stringify(content.legend)} name="delivery" options={delivery} value={how} onChange={setHow}${stretch ? ` stretch={${opts.stretch}}` : ""} ${props} />
    </>
  );
}`;
      const markup = (extra = "") => body(extra, "delivery-" + (((extra.match(/id="([^"]+)"/) || [])[1] || "x").slice(-4)));
      return {
        html, react, markup,
        init: (el) => `checkboxes(${el}.querySelector(".ui-check-list")${paint ? ", " + paint : ""});\n  radioGroup(${el}.querySelector(".ui-radio-group")${stretch ? ", " + stretch : ""});`,
        imports: ["checkboxes", "radioGroup"],
      };
    },
  },
  // The card: boxes tick down the list, then the radio dot flows between options.
  preview(el, play) {
    const attrs = 'data-variant="filled" data-size="sm"';
    el.innerHTML = `<div style="display:grid;grid-template-columns:auto auto;gap:22px;align-items:start">` +
      `<div class="ui-check-list" style="display:grid">${["Cheese", "Olives", "Basil"].map((n) => check(attrs, n)).join("")}</div>` +
      `<fieldset class="ui-radio-group" ${attrs}>${["Small", "Medium", "Large"].map((n, i) => radio("size-card", { name: n }, i === 0)).join("")}</fieldset></div>`;
    checkboxes(el.querySelector(".ui-check-list"));
    const r = radioGroup(el.querySelector(".ui-radio-group"));
    const boxes = [...el.querySelectorAll(".ui-check__input")];
    play((i) => {
      const step = i % 8;
      if (step < 3) boxes[step].checked = true;
      else if (step === 3) r.set("large");
      else if (step === 4) r.set("medium");
      else if (step < 7) boxes.forEach((b) => (b.checked = false));
      else r.set("small");
    }, 650);
  },

  notes: {
    problem: [
      "Browser checkboxes and radios are tiny, hard to hit and look different everywhere.",
      "Ticking ten things means ten separate clicks.",
      "Picking a new radio option gives no sense of where your choice went.",
    ],
    pattern: [
      "Real checkboxes and radios underneath: they work without any script, submit with a form and are read out properly.",
      "Every row is at least 44px tall, so it is easy to hit with a thumb.",
      "The tick draws itself in. An All checkbox shows a dash when only some are ticked.",
      "Press on a checkbox and drag across the others to tick, or untick, them all at once.",
      "The radio dot flows from the old choice to the new one: its front moves first and the back catches up.",
      "Rows can have a hint under the label, and can be unavailable.",
      "With reduced motion the dot simply moves and nothing bounces.",
    ],
    limits: [
      "One on/off setting that takes effect at once. Use a switch.",
      "Picking from more than about seven options. Use a dropdown select.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/check/example.html" },
    { tab: "CSS", name: "check.css", path: "components/check/check.css" },
    { tab: "JavaScript", name: "check.js", path: "components/check/check.js" },
    { tab: "React", name: "Check.tsx", path: "components/check/Check.tsx" },
  ],
  codeNote: "No dependencies. With the CSS alone they are styled checkboxes and radios with a tick that draws itself; the script adds drag-to-tick and the flowing dot. It also needs the shared tokens file.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "White boxes that float, or boxes drawn with a line."],
    ["data-size", "<code>md</code>", "<code>sm</code>, <code>md</code> or <code>lg</code>. Put it on a label or on the whole group."],
    ["data-shape", "<code>rounded</code>", "<code>pill</code> makes checkboxes round."],
    ["data-all", "off", "On a checkbox label: ticks or unticks all the others in its list."],
    ["data-row", "off", "On a radio group: options side by side instead of stacked."],
    ["paint", "<code>true</code>", "Drag across checkboxes to tick them all."],
    ["stretch", "<code>1</code>", "How far the radio dot stretches as it flows, from 0 to 1.5."],
  ],
  checklist: [
    [1, "Filled and Bordered variants, three sizes."],
    [1, "Light and dark themes."],
    [1, "Keyboard: Space ticks, arrows move between radio options."],
    [1, "Works without the script, and submits with a form."],
    [1, "Reduced-motion version."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "Real phones and Safari. Not tested on devices here."],
  ],
};
export default asset;
