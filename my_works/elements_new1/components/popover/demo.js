import { createPopover } from "./popover.js";

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const DEF = { label: "Share", title: "Share this page", text: "Anyone with the link can view it. They can't make changes." };
const ICON = {
  share: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2.5M5 5.5l3-3 3 3M3 9v3.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9"/></svg>',
  more: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3.5" cy="8" r=".6"/><circle cx="8" cy="8" r=".6"/><circle cx="12.5" cy="8" r=".6"/></svg>',
  edit: '<svg viewBox="0 0 16 16"><path d="M10.5 2.5l3 3L6 13H3v-3z"/></svg>',
  copy: '<svg viewBox="0 0 16 16"><rect x="5" y="5" width="8.5" height="8.5" rx="2"/><path d="M11 5V3.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5"/></svg>',
  bin: '<svg viewBox="0 0 16 16"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>',
};

const shareHTML = (id, variant, c) =>
  `<button class="ui-popover-button" type="button" data-demo data-variant="${variant === "filled" ? "filled" : "bordered"}" popovertarget="${id}">${ICON.share}${esc(c.label)}</button>` +
  `<div class="ui-popover" id="${id}" popover data-demo data-variant="${variant}">` +
  `<strong class="ui-popover__title">${esc(c.title)}</strong><p class="ui-popover__text">${esc(c.text)}</p>` +
  `<div class="ui-popover__actions"><button class="ui-popover-button" type="button" data-size="sm" data-variant="${variant === "filled" ? "bordered" : "filled"}" data-copy>Copy link</button></div></div>`;
const menuHTML = (id, variant) =>
  `<button class="ui-popover-button" type="button" data-demo data-variant="bordered" popovertarget="${id}" aria-label="More actions">${ICON.more}</button>` +
  `<div class="ui-popover" id="${id}" popover data-demo data-variant="${variant}"><ul class="ui-popover__list">` +
  [["edit", "Rename"], ["copy", "Duplicate"], ["bin", "Move to Trash"]].map(([i, t]) => `<li><button class="ui-popover__item" type="button">${ICON[i].replace("<svg", '<svg aria-hidden="true"')}${t}</button></li>`).join("") +
  `</ul></div>`;
const block = (variant) =>
  `<div class="demo"><span class="tag">${cap(variant)}</span><div class="pop-demo">${shareHTML(`pop-${variant}`, variant, DEF)}${menuHTML(`pop-${variant}-menu`, variant)}</div></div>`;

const mock = (variant) =>
  `<div class="pop-mock" data-variant="${variant}" aria-hidden="true"><span class="pop-mock__btn">${ICON.share}Share</span><span class="pop-mock__neck"></span>` +
  `<div class="pop-mock__panel"><b>Share this page</b><i></i><i></i></div></div>`;

const asset = {
  id: "popover",
  num: "15",
  category: "Overlays",
  name: "Popover",
  status: "In review",
  lead: "A small panel attached to a button, for a few extra choices or details. It is pulled out of the button like a drop of liquid: it stretches away on a neck that thins and pinches off, and what is left settles into a small pointer.",
  summary: "A panel pulled out of its button on a liquid neck.",
  words: "popover popup dropdown menu panel flyout share more actions overflow",
  demo: ["filled", "bordered"].map(block).join(""),
  barNote: `<p class="count">Press Share or the dots. Watch the neck pinch off as the panel pulls away.<br>Esc or a click outside closes it. Keyboard users go straight into the panel.</p>`,

  setup({ stage }) {
    this.start = (opts = {}) => {
      (this.stops || []).forEach((c) => c.destroy());
      this.stops = [...stage.querySelectorAll(".ui-popover[popover]")].map((p) => createPopover(p, opts));
    };
    this.start();
    stage.addEventListener("click", (e) => {
      const b = e.target.closest("[data-copy]");
      if (!b) return;
      b.textContent = "Copied";
      setTimeout(() => { b.textContent = "Copy link"; b.closest("[popover]")?.hidePopover(); }, 900);
    });
  },
  tune: {
    name: "popover",
    plain: ["popover.css", "popover.js"],
    content: [
      { key: "label", label: "Button", type: "text", def: DEF.label, max: 18 },
      { key: "title", label: "Title", type: "text", def: DEF.title, max: 40 },
      { key: "text", label: "Words", type: "area", def: DEF.text, max: 160 },
    ],
    options: [
      { key: "neck", label: "How liquid the opening is", min: 0, max: 1.5, step: 0.1, def: 1 },
      { key: "offset", label: "Gap to the button", min: 6, max: 24, step: 1, def: 12, unit: "px" },
    ],
    fill(content, { stage }) {
      const c = { ...DEF, ...Object.fromEntries(Object.entries(content).filter(([, v]) => v)) };
      ["filled", "bordered"].forEach((v) => {
        const p = stage.querySelector(`#pop-${v}`);
        if (!p) return;
        p.querySelector(".ui-popover__title").textContent = c.title;
        p.querySelector(".ui-popover__text").textContent = c.text;
        const b = stage.querySelector(`[popovertarget="pop-${v}"]`);
        b.innerHTML = ICON.share + esc(c.label);
      });
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      const c = { ...DEF, ...Object.fromEntries(Object.entries(content).filter(([, v]) => v)) };
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<button class="ui-popover-button" data-variant="bordered" type="button" popovertarget="share">${esc(c.label)}</button>

<div class="ui-popover" id="share" popover ${attrs}>
  <strong class="ui-popover__title">${esc(c.title)}</strong>
  <p class="ui-popover__text">${esc(c.text)}</p>
</div>

<script type="module">
  import { createPopover } from "./popover.js";

  // Placement and the liquid opening. Without this line the button still opens and closes it.
  createPopover(document.querySelector("#share")${obj ? `, { ${obj} }` : ""});
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj && `motion={{ ${obj} }}`].filter(Boolean);
      const react = `"use client";

import { Popover } from "@/components/ux/popover/Popover";

export function ShareButton() {
  return (
    <Popover label="${esc(c.label)}" ${props.join(" ")}>
      <strong className="ui-popover__title">${esc(c.title)}</strong>
      <p className="ui-popover__text">${esc(c.text)}</p>
    </Popover>
  );
}`;
      return { html, react };
    },
  },
  preview(el, play) {
    el.innerHTML = mock("bordered");
    const m = el.querySelector(".pop-mock");
    play((i) => m.toggleAttribute("data-open", i % 2 === 0), 1400);
  },
  states(grid) {
    grid.style.setProperty("--cols", 2);
    const panel = (v, inner) => `<div class="pop-static"><div class="ui-popover" data-variant="${v}" data-side="bottom"><svg class="ui-popover__neck" aria-hidden="true"><path class="ui-popover__neck-fill" d="M50,1 C56,1 57,-6 60,-6 C63,-6 64,1 70,1 Z"/><path class="ui-popover__neck-line" d="M50,1 C56,1 57,-6 60,-6 C63,-6 64,1 70,1"/></svg>${inner}</div></div>`;
    grid.innerHTML = "<span></span><span class=\"col\">Details</span><span class=\"col\">Menu</span>" +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
        panel(v, `<strong class="ui-popover__title">${DEF.title}</strong><p class="ui-popover__text">${DEF.text}</p>`) +
        panel(v, `<ul class="ui-popover__list">${[["edit", "Rename"], ["copy", "Duplicate"], ["bin", "Move to Trash"]].map(([i, t]) => `<li><span class="ui-popover__item">${ICON[i]}${t}</span></li>`).join("")}</ul>`)
      ).join("");
  },

  notes: {
    problem: [
      "Menus open somewhere unexpected, or get cut off at the edge of the screen.",
      "They don't close with Esc or a click outside, or close when you didn't mean them to.",
      "Keyboard users press the button and nothing seems to happen: focus stays behind.",
      "It isn't clear which button the panel belongs to.",
    ],
    pattern: [
      "It is the browser's own popover: it sits above everything, and Esc or a click outside closes it.",
      "It opens below the button, or above when there's no room, and slides along to stay on screen.",
      "The panel is pulled out of its button on a liquid neck, and keeps a small pointer at it, so it's clear where it came from.",
      "Keyboard users go straight into the panel, and back to the button when it closes.",
      "Every open and close says why: the button, Esc, a click outside, or your code.",
    ],
    limits: [
      "A question that must be answered. Use a dialog.",
      "A one-word hint on hover. Use a tooltip.",
      "Long forms or many steps.",
      "Main navigation for the site.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/popover/example.html" },
    { tab: "CSS", name: "popover.css", path: "components/popover/popover.css" },
    { tab: "JavaScript", name: "popover.js", path: "components/popover/popover.js" },
    { tab: "React", name: "Popover.tsx", path: "components/popover/Popover.tsx" },
  ],
  codeNote: "No dependencies. The button opens and closes the panel with plain HTML; the script adds the placement, the liquid neck and the reasons. The code shown here is the exact code running on this page. It also needs the shared tokens file.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A dark panel, or a light panel drawn with one line, neck included."],
    ["data-size", "<code>md</code>", "Padding and text size: S, M or L."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for soft 20px corners, <code>rounded</code> to follow your corner setting."],
    ["popovertarget", "none", "Put on the button with the panel's id. This alone opens and closes it."],
    ["side", "<code>bottom</code>", "<code>bottom</code> or <code>top</code>. It flips when there's no room."],
    ["align", "<code>center</code>", "<code>center</code>, <code>start</code> or <code>end</code> of the button."],
    ["offset", "<code>12</code>", "Gap between button and panel, in pixels."],
    ["neck", "<code>1</code>", "How liquid the opening is, from 0 (no neck) to 1.5."],
    ["onOpenChange", "none", "Called with the reason and a <code>cancel()</code> that can stop it opening."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Enter or Space opens it and moves focus inside; Esc closes it and returns to the button."],
    [1, "Reduced-motion version: a plain fade."],
    [1, "Flips above the button and stays on screen at phone width."],
    [0, "Builds in a fresh Next.js project with no type or lint errors (not run here)."],
    [0, "Real phones and Safari. Not tested on devices here."],
    [0, "Screen reader pass with VoiceOver and TalkBack."],
  ],
};
export default asset;
