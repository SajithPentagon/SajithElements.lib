import { tabs } from "./tabs.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

let effect = "liquid";              // which style the page shows: ascii or liquid
const look = { ...ASCII_DEFAULTS };   // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);
let shown = 4;

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const VIEWS = [
  ["Overview", "Where things stand", "Design is signed off and the build is two weeks in. Launch is planned for the first week of March."],
  ["Activity", "What changed lately", "Three files were updated this week, and the homepage copy was approved on Tuesday."],
  ["Files", "Everything in one place", "Twelve files in four folders. The newest is the launch checklist, added yesterday."],
  ["Members", "Who is involved", "Five people can edit this project and two more can view it."],
  ["Settings", "How this project behaves", "Notifications are on, and new files are shared with the whole team by default."],
  ["Billing", "What this costs", "This project is on the team plan, billed once a year."],
];

function view(variant, count, { selected = 0, style = "", panels = true } = {}) {
  const list = VIEWS.slice(0, count);
  return `<div class="ui-tabs" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}>` +
    `<div class="ui-tabs__list" role="tablist" aria-label="Project">` +
      list.map(([name], i) => `<button role="tab" type="button" aria-selected="${i === selected}">${name}</button>`).join("") +
    `</div>` +
    (panels ? `<div class="ui-tabs__panels">` + list.map(([, title, text], i) =>
      `<div role="tabpanel"${i === selected ? " data-active" : ""}><h4 class="tabs-demo__title">${title}</h4><p class="tabs-demo__text">${text}</p></div>`).join("") + `</div>` : "") +
    `</div>`;
}
const wire = (root) => root.querySelectorAll(".ui-tabs").forEach((el) => tabs(el, root.matches(".stage") ? { ascii: fxArg() } : {}));
const pair = (count) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${view(v, count, { selected: 0 })}</div>`).join("");

export default {
  id: "tabs",
  num: "05",
  category: "Navigation",
  name: "Tabs",
  status: "In review",
  lead: "Switch between views without leaving the page. The current tab is unmistakable, the marker flows to the next one like liquid, and the content below never jumps.",
  summary: "Makes the current view obvious and switches without the page jumping.",
  words: "tabs tab bar navigation views sections switch panel underline indicator navigation",
  demo: pair(4),
  barNote: `<p class="count">Click a tab, or press it and use the arrow keys.<br>Hover another tab: the marker leans towards it.</p>`,
  controls: [STYLE_CONTROL, { key: "count", label: "Tabs", options: [["3", "3"], ["4", "4", true], ["6", "6"]] }],

  setup({ stage, view, sync }) { this.fx = asciiControls(view, look, sync); this.fx.show(false); wire(stage); },
  // Copied code carries the ASCII settings as they are now.
  copyTweak(text) {
    const list = VIEWS.slice(0, shown);
    text = text
      .replace(/(<div class="ui-tabs__list"[^>]*>)[\s\S]*?(\n  <\/div>)/, (m, open, close) => open + list.map(([name], i) => `\n    <button role="tab" type="button" aria-selected="${!i}">${name}</button>`).join("") + close)
      .replace(/(<div class="ui-tabs__panels">)[\s\S]*?(\n  <\/div>\n<\/div>)/, (m, open, close) => open + list.map(([name], i) => `\n    <div role="tabpanel"${i ? "" : " data-active"}>${name} content</div>`).join("") + close);
    return effect !== "ascii" ? text : text.replace('tabs(document.querySelector(".ui-tabs"), {', `tabs(document.querySelector(".ui-tabs"), {\n    ascii: ${asciiArg(look)},`);
  },
  onControl(key, value, { stage, sync }) {
    if (key === "effect") { effect = value; this.fx.show(value === "ascii"); }
    else if (key === "count") shown = +value;
    else return;
    stage.querySelector(".stage-in").innerHTML = pair(shown);
    wire(stage);
    sync();
  },
  preview(el, play) {
    el.innerHTML = `<div style="display:grid;gap:20px;justify-items:center;width:100%">` +
      view("filled", 3, { panels: false, style: "width:auto" }) + view("bordered", 3, { selected: 1, panels: false, style: "width:auto" }) + `</div>`;
    const all = [...el.querySelectorAll(".ui-tabs")].map((root) => [root, tabs(root)]);
    // Opens the next tab in each set in turn.
    play((i) => {
      const [root, api] = all[i % 2];
      const list = [...root.querySelectorAll('[role="tab"]')];
      api.select((list.findIndex((t) => t.getAttribute("aria-selected") === "true") + 1) % list.length);
    }, 1500);
  },
  states(grid) {
    const cols = ["Three tabs", "Second tab open", "More than fit"];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map((c) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
        view(v, 3, { panels: false, style: "width:auto" }) +
        view(v, 3, { selected: 1, panels: false, style: "width:auto" }) +
        view(v, 6, { selected: 2, panels: false, style: "width:250px" })).join("");
    wire(grid);
  },

  notes: {
    problem: [
      "The current tab looks almost like the others, so people lose track of where they are.",
      "Tabs are built from plain links, so arrow keys do nothing and screen readers don't say which one is open.",
      "Each view is a different height, so everything below jumps when you switch.",
      "On a phone the tabs that don't fit are cut off, with no sign that there are more.",
      "The marker slides stiffly or lags behind, and it ignores the reduced-motion setting.",
    ],
    pattern: [
      "A solid pill, or a bar along a baseline, marks the current tab. It never depends on colour alone.",
      "Built to the standard tab pattern: arrow keys move, Home and End jump, and screen readers hear which tab is open.",
      "All the views share one space, sized to the tallest, so the page below stays put.",
      "When the tabs don't fit, the row scrolls sideways, fades at the edges, and keeps the current tab in view.",
      "The marker flows to the new tab like liquid: its front edge leads and the rest pours after it.",
      "Near the cursor, the marker leans towards the tab being pointed at. The view slides in from the side you move towards.",
    ],
    limits: [
      "Moving between separate pages. Use navigation links, which can be bookmarked and opened in a new tab.",
      "Steps that must be done in order. Use a step indicator.",
      "A quick choice that changes one thing, like a view mode. Use the Segmented Control.",
      "More than six or seven views. Use a side menu, or a dropdown on phones.",
      "Content people need to compare side by side. Tabs hide all but one.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/tabs/usage.html.txt" },
    { tab: "CSS", name: "tabs.css", path: "components/tabs/tabs.css" },
    { tab: "JavaScript", name: "tabs.js", path: "components/tabs/tabs.js" },
    { tab: "React", name: "Tabs.tsx", path: "components/tabs/Tabs.tsx.txt" },
  ],
  codeNote: "No dependencies. The code shown here is the exact code running the tabs on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid pill behind the current tab, or a bar that runs along a baseline."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>. Changes the pill marker and the tab corners."],
    ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px tall. The small size still takes a 44px tap."],
    ["data-block", "off", "Fills the width of its container. Otherwise it is 440px wide."],
    ["aria-selected", "first tab", "Put <code>true</code> on the tab that starts open, and <code>data-active</code> on its panel."],
    ["onChange", "none", "Called with the new tab's position when the view changes."],
    ["lean", "<code>10</code>", "How far the marker leans towards a tab under the cursor, in pixels. <code>0</code> turns it off."],
    ["--ui-accent", "black, white in dark", "The colour of the marker."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Left and Right move, Home and End jump, Tab goes on into the open view."],
    [1, "Reduced-motion version: the marker jumps and views simply swap."],
    [1, "Phone width: the row scrolls with faded edges, and tabs take a 44px tap."],
    [1, "Weight: no dependencies. About 5 KB of CSS and 6 KB of JavaScript before compression."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "Swiping the row on real phones, and very long tab names."],
    [0, "React wrapper. Typed and written, not yet run inside a React project."],
    [0, "Right-to-left languages. The arrow keys and the marker run the wrong way there until that is added."],
    [0, "Linking to a tab. The open tab is not kept in the page address yet."],
  ],
};
