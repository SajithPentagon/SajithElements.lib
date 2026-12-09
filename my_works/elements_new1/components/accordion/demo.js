import { accordion } from "./accordion.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

let effect = "liquid";              // which style the page shows: ascii or liquid
const look = { ...ASCII_DEFAULTS };   // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const FAQ = [
  ["How long does delivery take?", "Most orders arrive in 3 to 5 working days. You get a tracking link as soon as it ships."],
  ["Can I return an order?", "Yes. You have 30 days to send it back, as long as it is unused. Refunds take about a week."],
  ["Do you ship abroad?", "We ship to 40 countries. The cost and delivery time show at checkout before you pay."],
];
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const item = ([q, a], open, pad = "") =>
  `${pad}<details class="ui-acc__item"${open ? " open" : ""}>\n${pad}  <summary class="ui-acc__q"><span>${clean(q)}</span><span class="ui-acc__icon" aria-hidden="true"></span></summary>\n` +
  `${pad}  <div class="ui-acc__panel"><div class="ui-acc__a"><p>${clean(a)}</p></div></div>\n${pad}</details>`;
const acc = (variant, { faq = FAQ, open = 0, style = "", attrs = "" } = {}) =>
  `<div class="ui-acc" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}${attrs}>${faq.map((entry, i) => item(entry, i === open)).join("")}</div>`;
// The questions and answers as the person has written them, with empty ones left out.
const mine = (content) => FAQ.map(([q, a], i) => [content["q" + (i + 1)] ?? q, content["a" + (i + 1)] ?? a]).filter(([q]) => q.trim());

const asset = {
  id: "accordion",
  num: "08",
  category: "Navigation",
  name: "Accordion",
  status: "In review",
  lead: "A list of questions that open to show their answers. One highlight flows from the answer you were reading to the one you opened, so you never lose your place.",
  summary: "Questions that open to show answers, with a highlight that flows to the open one.",
  words: "accordion faq questions answers collapse expand disclosure details help",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${acc(v)}</div>`).join(""),
  barNote: `<p class="count">Click a question. Then click another and watch the highlight flow to it.<br>Add your own questions under “Your content” below.</p>`,

  controls: [STYLE_CONTROL],
  onControl(key, value, { sync }) {
    if (key !== "effect") return;
    effect = value; this.fx.show(value === "ascii"); this.start(); sync();
  },
  setup({ stage, view, sync }) {
    this.fx = asciiControls(view, look, sync); this.fx.show(false);
    // Starts the lists with the current settings. Called again whenever a setting or the content changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      (this.live || []).forEach((a) => a.destroy());
      this.live = [...stage.querySelectorAll(".ui-acc")].map((el) => accordion(el, { ...opts, ascii: fxArg() }));
    };
    this.start();
  },
  tune: {
    name: "accordion",
    plain: ["accordion.css", "accordion.js"],
    shared: ["ascii-surface.js"],
    embed: true,
    contentHelp: "Type your own questions and answers. Leave a question empty to remove it.",
    content: FAQ.flatMap(([q, a], i) => [
      { key: "q" + (i + 1), label: `Question ${i + 1}`, type: "text", def: q, max: 90 },
      { key: "a" + (i + 1), label: `Answer ${i + 1}`, type: "area", def: a, max: 400 },
    ]),
    options: [
      { key: "single", label: "Only one open at a time", toggle: true, def: true },
      { key: "speed", label: "Opening speed", min: 6, max: 26, step: 1, def: 14 },
      { key: "stretch", label: "How far the highlight stretches", min: 0, max: 1, step: 0.1, def: 0.6 },
      { key: "attract", label: "Plus leans to the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
    ],
    fill(content, { stage }) {
      (asset.live || []).forEach((a) => a.destroy());
      asset.live = [];
      const faq = mine(content);
      stage.querySelectorAll(".ui-acc").forEach((el) => { el.innerHTML = faq.map((entry, i) => item(entry, i === 0)).join(""); });
      asset.start();
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      if (effect === "ascii") opts = { ...opts, ascii: asciiArg(look) };
      const faq = mine(content);
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const markup = (extra = "") => `<div ${extra ? extra + " " : ""}class="ui-acc" ${attrs}>\n${faq.map((entry, i) => item(entry, i === 0, "  ")).join("\n")}\n</div>`;
      const html = `${markup()}

<script type="module">
  import { accordion } from "./accordion.js";

  // Smooth opening and the flowing highlight. Without this line the questions still open and close.
  accordion(document.querySelector(".ui-acc")${obj ? `, { ${obj} }` : ""});
</script>`;
      const { single, ...motion } = opts;
      const motionObj = Object.entries(motion).map(([k, v]) => `${k}: ${v}`).join(", ");
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        single === false && `single={false}`, motionObj && `options={{ ${motionObj} }}`].filter(Boolean);
      const react = `import { Accordion } from "@/components/ux/accordion/Accordion";

const faq = [
${faq.map(([q, a]) => `  { question: ${JSON.stringify(q)}, answer: <p>${clean(a).replace(/[{}]/g, "")}</p> },`).join("\n")}
];

export function Faq() {
  return <Accordion items={faq} defaultOpen={0} ${props.join(" ")} />;
}`;
      return { html, react, markup, init: (el) => `accordion(${el}${obj ? `, { ${obj} }` : ""});`, missing: false };
    },
  },
  preview(el, play) {
    const short = [["How long is delivery?", "3 to 5 working days, with tracking."], ["Can I return it?", "Yes, within 30 days."], ["Do you ship abroad?", "To 40 countries."]];
    el.innerHTML = acc("filled", { faq: short, style: "width:100%;max-width:290px", attrs: ' data-size="sm"' });
    const api = accordion(el.querySelector(".ui-acc"));
    // Opens each question in turn, so the highlight is seen flowing.
    let at = 0;
    play(() => api.open((at = (at + 1) % short.length)), 1900);
  },
  states(grid) {
    const cols = [["All closed", -1], ["First open", 0], ["Last open", 2]];
    const short = [["Delivery", "3 to 5 working days."], ["Returns", "Within 30 days."], ["Abroad", "40 countries."]];
    grid.style.setProperty("--cols", cols.length);
    grid.style.alignItems = "start";
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
        cols.map(([, open]) => acc(v, { faq: short, open, style: "width:210px", attrs: ' data-size="sm"' })).join("")).join("");
    const start = new ResizeObserver(() => {
      if (!grid.offsetHeight) return;
      start.disconnect();
      grid.querySelectorAll(".ui-acc").forEach((el) => accordion(el));
    });
    start.observe(grid);
  },

  notes: {
    problem: [
      "Answers snap open, the page jumps, and people lose the question they clicked.",
      "Opening a second answer leaves the first open, so the list becomes a wall of text.",
      "Only the small arrow is clickable, not the whole question.",
      "The answers are hidden from the browser's “find in page”, so searching finds nothing.",
      "The keyboard cannot open it, and screen readers are not told whether it is open.",
    ],
    pattern: [
      "The whole question row is the target, at least 44px tall.",
      "Each item is a real details element: it opens without the script, and “find in page” opens the right answer.",
      "Answers open smoothly and can be interrupted. By default, opening one closes the others.",
      "Tab reaches each question, Enter or Space opens it, and Up, Down, Home and End move between them.",
      "A plus turns into a minus, so the state never depends on colour.",
      "One liquid highlight flows from the answer you were reading to the one you opened, stretching on the way. Each plus leans towards the cursor.",
    ],
    limits: [
      "Content everyone needs to read. Hidden answers get skipped, so just show it.",
      "A step-by-step process. Use a numbered list or a multi-step form.",
      "Switching between a few views of the same thing. Use tabs.",
      "Very long answers. Link to a page instead.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/accordion/example.html" },
    { tab: "CSS", name: "accordion.css", path: "components/accordion/accordion.css" },
    { tab: "JavaScript", name: "accordion.js", path: "components/accordion/accordion.js" },
    { tab: "React", name: "Accordion.tsx", path: "components/accordion/Accordion.tsx" },
  ],
  codeNote: "No dependencies. The questions open and close with the HTML alone; the script adds the smooth opening, one-at-a-time, arrow keys and the flowing highlight. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A tinted list with a solid highlight, or an outlined list with an outlined highlight."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for large corners, <code>rounded</code> for 12px corners."],
    ["data-size", "<code>md</code>", "Row height and text size: small, medium or large. Rows are always at least 44px."],
    ["data-block", "off", "Fills the width of its container. Otherwise it is 520px wide."],
    ["single", "on", "Opening one item closes the others."],
    ["speed", "<code>14</code>", "How quickly answers open. Higher is faster."],
    ["stretch", "<code>0.6</code>", "How far the highlight stretches as it flows, from 0 to 1."],
    ["attract", "<code>3</code>", "How far each plus leans towards the cursor, in pixels."],
    ["onToggle", "none", "Called with the item's position and whether it is now open."],
    ["open(), close()", "", "Open or close an item from your own code."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab, Enter or Space, and arrow keys between questions. Visible focus ring."],
    [1, "Reduced-motion version: answers open at once and the highlight jumps."],
    [1, "Phone width: full-width rows at least 44px tall, and no sideways scroll."],
    [1, "No-code path: type the questions, copy one block, paste it. Tested alone on a blank page."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Pasted into a real Webflow, Framer, WordPress, Wix or Shopify site."],
    [0, "Screen reader pass with VoiceOver and TalkBack."],
    [0, "Right-to-left languages."],
  ],
};
export default asset;
