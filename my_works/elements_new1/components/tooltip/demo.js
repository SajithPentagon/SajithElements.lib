import { tooltips } from "./tooltip.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const ICONS = [
  '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M5 3.5h5a3 3 0 0 1 0 6H5zM5 9.5h6a3 3 0 0 1 0 6H5z"/></svg>',
  '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M8 3.5h6M4 14.5h6M11 3.5l-4 11"/></svg>',
  '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7.5 10.5a3 3 0 0 0 4.2 0l2.3-2.3a3 3 0 0 0-4.2-4.2l-.8.8M10.5 7.5a3 3 0 0 0-4.2 0L4 9.8A3 3 0 0 0 8.2 14l.8-.8"/></svg>',
  '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 4.5h8M7 9h8M7 13.5h8M3.5 4.5h0M3.5 9h0M3.5 13.5h0"/></svg>',
  '<svg viewBox="0 0 18 18" aria-hidden="true"><rect x="2.5" y="3.5" width="13" height="11" rx="2"/><circle cx="6.5" cy="7.5" r="1.3"/><path d="M15.5 11.5l-3.5-3.5-6.5 6.5"/></svg>',
  '<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M9 3.5v11M3.5 9h11"/></svg>',
];
const DEF = { items: "Bold | ⌘B\nItalic | ⌘I\nAdd a link | ⌘K\nBulleted list\nInsert an image\nMore options" };
const parse = (text) => String(text || DEF.items).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => {
  const [name, key = ""] = l.split("|").map((p) => p.trim());
  return { name, key };
});
const bar = (attrs, items, pad = "", extra = "") =>
  `${pad}<div ${extra ? extra + " " : ""}class="ui-tips ui-tip-bar" ${attrs}>\n` + items.map((it, i) =>
    (i === 3 ? `${pad}  <span class="ui-tip-sep"></span>\n` : "") +
    `${pad}  <button class="ui-tip-btn" type="button" data-tip="${esc(it.name)}"${it.key ? ` data-tip-key="${esc(it.key)}"` : ""}>${ICONS[i % ICONS.length]}</button>`).join("\n") + `\n${pad}</div>`;
const demos = (c) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${bar(`data-demo data-variant="${v}"`, parse(c.items))}</div>`).join("");

let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
  (live.get(stage) || []).forEach((c) => c.destroy());
  live.set(stage, [...stage.querySelectorAll(".ui-tips")].map((el) => tooltips(el, settings)));
}

const asset = {
  id: "tooltip",
  num: "26",
  category: "Overlays",
  name: "Tooltip",
  status: "New",
  lead: "A short label for a button or icon. It grows out of the element you point at, and when you move to a neighbour it does not blink: it glides across, changing its width and words on the way. Add data-tip to any element and it works.",
  summary: "A label that grows out of the button and glides between neighbours.",
  words: "tooltip tip hint label hover help title icon button toolbar shortcut",
  demo: demos(DEF),
  barNote: `<p class="count">Point at a button and wait a moment. Then slide along the bar.<br>Tab to the buttons with the keyboard: it shows at once.</p>`,

  setup({ stage }) { start(stage); },
  tune: {
    name: "tooltip",
    plain: ["tooltip.css", "tooltip.js"],
    embed: true,
    content: [
      { key: "items", label: "Buttons, one per line. Add a shortcut after |", type: "area", def: DEF.items, max: 400 },
    ],
    options: [
      { key: "delay", label: "Wait before it shows", min: 0, max: 1200, step: 50, def: 450, unit: "ms" },
      { key: "glide", label: "Glide between buttons", toggle: true, def: true },
      { key: "gap", label: "Gap to the button", min: 4, max: 16, step: 1, def: 8, unit: "px" },
    ],
    fill(next, { stage }) {
      content = { ...DEF, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v)) };
      (live.get(stage) || []).forEach((c) => c.destroy());
      live.set(stage, []);
      const inner = stage.querySelector(".stage-in");
      if (inner) inner.innerHTML = demos(content);
      start(stage);
    },
    rebuild(opts, { stage }) { settings = { ...opts }; start(stage); },
    code({ variant, size, shape, opts }) {
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const items = parse(content.items);
      const html = `${bar(attrs, items)}

<!-- Any element works: give it data-tip="Its label", and data-tip-key for a shortcut. -->

<script type="module">
  import { tooltips } from "./tooltip.js";

  // One tooltip for every data-tip inside. Without this line a plain label shows on hover.
  tooltips(document.querySelector(".ui-tips")${obj ? `, { ${obj} }` : ""});
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        opts.delay !== undefined && opts.delay !== 450 && `delay={${opts.delay}}`, opts.glide === false && `glide={false}`, opts.gap !== undefined && opts.gap !== 8 && `gap={${opts.gap}}`].filter(Boolean);
      const react = `"use client";

import { Tooltips } from "@/components/ux/tooltip/Tooltips";

const tools = ${JSON.stringify(items.map((i) => (i.key ? { label: i.name, key: i.key } : { label: i.name })), null, 2).replace(/\n/g, "\n")};

export function Toolbar() {
  return (
    <Tooltips className="ui-tip-bar" ${props.join(" ")}>
      {tools.map((t) => (
        <button key={t.label} className="ui-tip-btn" type="button" data-tip={t.label} data-tip-key={t.key}>
          {/* your icon */}
        </button>
      ))}
    </Tooltips>
  );
}`;
      return { html, react, markup: (extra = "") => bar(attrs, items, "", extra), init: (el) => `tooltips(${el}${obj ? `, { ${obj} }` : ""});` };
    },
  },
  // The card: the tooltip appears over the first button, then glides along the bar.
  preview(el, play) {
    el.innerHTML = bar('data-variant="filled" data-size="sm"', parse(DEF.items).slice(0, 4));
    const t = tooltips(el.querySelector(".ui-tips"), { gap: 6 });
    const btns = [...el.querySelectorAll("[data-tip]")];
    play((i) => {
      const s = i % 7;
      if (s < 4) t.show(btns[s]);
      else if (s === 4) t.show(btns[1]);
      else if (s === 5) t.hide();
    }, 800);
  },

  notes: {
    problem: [
      "Icon buttons are a guessing game without a label.",
      "Tooltips that wait, appear, vanish and wait again make moving along a toolbar slow and flickery.",
      "The browser's own title tip is slow, small, and never shows for keyboard users.",
    ],
    pattern: [
      "Add data-tip to any element. A plain label shows even without the script.",
      "It grows out of the element you point at, from the side nearest to it.",
      "Moving to a neighbour while it shows: it glides across, its width and words changing on the way.",
      "Shortcuts show as a small key next to the label.",
      "It stays inside the window and flips below when there is no room above.",
      "Keyboard focus shows it at once; Esc hides it. Icon buttons with no words get the label as their name.",
      "With reduced motion it fades, and jumps instead of gliding.",
    ],
    limits: [
      "Anything someone has to read to use the page. Put it on the page.",
      "Links or buttons inside the tip. Use a popover.",
      "Touch screens, where there is no pointing. Label the buttons with words instead.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/tooltip/example.html" },
    { tab: "CSS", name: "tooltip.css", path: "components/tooltip/tooltip.css" },
    { tab: "JavaScript", name: "tooltip.js", path: "components/tooltip/tooltip.js" },
    { tab: "React", name: "Tooltips.tsx", path: "components/tooltip/Tooltips.tsx" },
  ],
  codeNote: "No dependencies. With the CSS alone a plain label shows on hover; the script adds the growing, gliding tooltip. It also needs the shared tokens file.",
  options: [
    ["data-tip", "none", "On any element: its label."],
    ["data-tip-key", "none", "On the element: a shortcut, shown as a small key."],
    ["data-tip-place", "<code>top</code>", "On the element: <code>top</code> or <code>bottom</code>."],
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "On the container: a dark tooltip, or a light one drawn with a line."],
    ["delay", "<code>450</code>", "How long to point before it shows, in milliseconds."],
    ["glide", "<code>true</code>", "Glide between neighbours instead of hiding and showing again."],
    ["gap", "<code>8</code>", "Space between the element and the tooltip, in pixels."],
  ],
  checklist: [
    [1, "Filled and Bordered variants, three sizes."],
    [1, "Light and dark themes."],
    [1, "Keyboard focus shows it, Esc hides it."],
    [1, "A plain label without the script."],
    [1, "Reduced-motion version."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "Safari and Firefox. Not tested here."],
  ],
};
export default asset;
