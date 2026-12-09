import { quantityStepper } from "./quantity.js";

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const MINUS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg>`;
const PLUS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9"/></svg>`;
const qty = (variant, { label = "Add to bag", value = 0, attrs = "" } = {}) =>
  `<div class="ui-qty" data-demo data-variant="${variant}" role="group" aria-label="Quantity"${attrs}>` +
  `<button class="ui-qty__add" type="button">${clean(label)}</button>` +
  `<button class="ui-qty__step" type="button" aria-label="Remove one">${MINUS}</button><span class="ui-qty__count"></span>` +
  `<button class="ui-qty__step" type="button" aria-label="Add one">${PLUS}</button><input type="hidden" name="quantity" value="${value}"></div>`;

const asset = {
  id: "quantity-stepper",
  num: "11",
  category: "Actions",
  name: "Quantity Stepper",
  status: "In review",
  lead: "One “Add” button that splits like a drop of liquid into minus, a count and plus. Take the count back to zero and it joins up again. It never changes size, so nothing around it moves.",
  summary: "An Add button that splits into minus, count and plus, and joins back at zero.",
  words: "quantity stepper add cart bag counter plus minus number shop commerce",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${qty(v)}</div>`).join(""),
  barNote: `<p class="count">Press “Add to bag”, then plus and minus. Hold plus to count quickly.<br>Take it back to zero and watch it join up.</p>`,

  setup({ stage }) {
    // Starts the steppers with the current settings. Called again whenever a setting changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      const kept = (this.live || []).map((q, i) => { q.destroy(); return +stage.querySelectorAll(".ui-qty input")[i].value; });
      this.live = [...stage.querySelectorAll(".ui-qty")].map((el, i) => quantityStepper(el, { ...opts, value: kept[i] ?? 0 }));
    };
    this.start();
  },
  tune: {
    name: "quantity",
    plain: ["quantity.css", "quantity.js"],
    shared: ["liquid.js"],
    content: [{ key: "label", label: "Wording at zero", type: "text", def: "Add to bag", max: 18 }],
    options: [
      { key: "max", label: "Highest count", min: 2, max: 99, step: 1, def: 99 },
      { key: "gap", label: "Space between the parts", min: 2, max: 12, step: 1, def: 6, unit: "px" },
      { key: "speed", label: "Splitting speed", min: 5, max: 22, step: 1, def: 11 },
      { key: "attract", label: "Lean towards the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
      { key: "reach", label: "Edge reaches for the cursor", min: 0, max: 1.5, step: 0.1, def: 1 },
      { key: "gloss", label: "Sheen that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
    ],
    fill(content, { stage }) {
      stage.querySelectorAll(".ui-qty__add").forEach((el) => { el.textContent = content.label ?? "Add to bag"; });
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      const label = clean(content.label ?? "Add to bag");
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`);
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<div class="ui-qty" ${attrs} role="group" aria-label="Quantity">
  <button class="ui-qty__add" type="button">${label}</button>
  <button class="ui-qty__step" type="button" aria-label="Remove one">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg>
  </button>
  <span class="ui-qty__count"></span>
  <button class="ui-qty__step" type="button" aria-label="Add one">
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9"/></svg>
  </button>
  <input type="hidden" name="quantity" value="0">
</div>

<script type="module">
  import { quantityStepper } from "./quantity.js";

  quantityStepper(document.querySelector(".ui-qty"), {${obj.map((line) => `\n    ${line},`).join("")}
    onChange: (count) => console.log("In the bag:", count),
  });
</script>`;
      const { max, ...motion } = opts;
      const motionObj = Object.entries(motion).map(([k, v]) => `${k}: ${v}`).join(", ");
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        max !== undefined && `max={${max}}`, motionObj && `options={{ ${motionObj} }}`].filter(Boolean);
      const react = `"use client";

import { useState } from "react";
import { Quantity } from "@/components/ux/quantity/Quantity";

export function AddToBag() {
  const [count, setCount] = useState(0);

  return (
    <Quantity value={count} onChange={setCount} name="quantity" ${props.join(" ")}>
      ${label}
    </Quantity>
  );
}`;
      return { html, react };
    },
  },
  preview(el, play) {
    el.innerHTML = qty("filled", { attrs: ' data-size="lg"' }) + qty("bordered", { attrs: ' data-size="lg"' });
    const [a, b] = [...el.querySelectorAll(".ui-qty")].map((root) => quantityStepper(root));
    // Adds, counts up, and counts back down to zero, so the split and the join are both seen.
    const script = [[a, 1], [a, 2], [b, 1], [a, 3], [b, 2], [a, 2], [a, 1], [b, 1], [a, 0], [b, 0]];
    play((i) => { const [api, value] = script[i % script.length]; api.set(value); }, 850);
  },
  states(grid) {
    const cols = [["Nothing added", 0], ["One", 1], ["Several", 12]];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` + cols.map(([, value]) => qty(v, { value })).join("")).join("");
    const start = new ResizeObserver(() => {
      if (!grid.offsetHeight) return;
      start.disconnect();
      grid.querySelectorAll(".ui-qty").forEach((el) => quantityStepper(el));
    });
    start.observe(grid);
  },

  notes: {
    problem: [
      "Pressing “Add” swaps the button for a wider stepper, and the product card jumps.",
      "The plus and minus are tiny and close together, so on a phone people hit the wrong one.",
      "After adding, there is no sign on the product that it is in the bag, or how many.",
      "Going from 1 to 0 needs a separate Remove link somewhere else.",
      "Keyboard focus is lost when the button is replaced, so the next Tab starts from the top of the page.",
    ],
    pattern: [
      "One control does all of it: add, count up, count down, remove.",
      "It keeps the same width and height in every state, so nothing around it moves.",
      "Plus and minus are full-height targets at each end, as far apart as they can be.",
      "Hold plus to count quickly. Holding minus stops at 1, so nothing is removed by accident.",
      "Keyboard focus follows the split, and screen readers hear each new count.",
      "The three parts are one liquid shape: necks join them as they part and snap when far enough apart. Each press sends a bulge towards the number, and the number rolls.",
    ],
    limits: [
      "Large numbers, such as 250 units. Use a number field people can type into.",
      "Things you can only have one of, such as a subscription. Use a plain button.",
      "Values with decimals or units, such as 1.5 kg.",
      "Very narrow spaces, under about 130px. The three parts need room for a thumb.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/quantity/example.html" },
    { tab: "CSS", name: "quantity.css", path: "components/quantity/quantity.css" },
    { tab: "JavaScript", name: "quantity.js", path: "components/quantity/quantity.js" },
    { tab: "React", name: "Quantity.tsx", path: "components/quantity/Quantity.tsx" },
  ],
  codeNote: "No dependencies. The count is kept in a hidden input, so it is sent with a form. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "Solid drops, or outlined drops."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
    ["data-size", "<code>md</code>", "Height: 36px, 44px or 52px. The small size still takes a 44px tap."],
    ["data-block", "off", "Fills the width of its container. Otherwise it is 168px wide."],
    ["max", "<code>99</code>", "The highest count allowed."],
    ["gap", "<code>6</code>", "The space between the three parts when split, in pixels."],
    ["speed", "<code>11</code>", "How quickly it splits and joins. Higher is faster."],
    ["attract", "<code>3</code>", "How far plus and minus lean towards the cursor, in pixels."],
    ["onChange", "none", "Called with the new count."],
    ["set()", "", "Set the count from your own code."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab, then Space or Enter. Focus moves to plus on the split and back to Add on the join."],
    [1, "Reduced-motion version: it changes at once, with no necks, bulge or rolling."],
    [1, "Phone width: full-height targets, and the control never changes size."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Safari. The joined-liquid effect uses an SVG filter that is only tested in Chrome here."],
    [0, "Real phones, and a screen reader pass."],
    [0, "Wired to a real shop cart. The demo only counts."],
  ],
};
export default asset;
