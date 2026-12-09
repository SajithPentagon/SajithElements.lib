import { commandMenu } from "./command.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const SEARCH = '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="8" cy="8" r="5.5"/><path d="M12.2 12.2L16 16"/></svg>';
const ICONS = [
  '<svg class="ui-cmd__icon" viewBox="0 0 18 18" aria-hidden="true"><path d="M4.5 2.5h6l3 3v10h-9z"/><path d="M10.5 2.5v3h3"/></svg>',
  '<svg class="ui-cmd__icon" viewBox="0 0 18 18" aria-hidden="true"><path d="M10 2L4 10h5l-1 6 6-8H9z"/></svg>',
  '<svg class="ui-cmd__icon" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="6"/><path d="M9 6v3l2 2"/></svg>',
];
const DEF = {
  placeholder: "Search or jump to",
  items: "# Pages\nHome\nPricing\nComponents\nChangelog\n# Actions\nCopy link | ⌘C\nSwitch to dark mode\nInvite a teammate\nContact support",
};
// "# Pages" starts a group; "Copy link | ⌘C" is an item with a hint on the right.
const parse = (text) => {
  const groups = [];
  String(text || DEF.items).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 40).forEach((l) => {
    if (l.startsWith("#")) groups.push({ name: l.replace(/^#+\s*/, ""), items: [] });
    else {
      if (!groups.length) groups.push({ name: "", items: [] });
      const [name, hint = ""] = l.split("|").map((p) => p.trim());
      groups.at(-1).items.push({ name, hint });
    }
  });
  return groups.filter((g) => g.items.length);
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const itemsHTML = (groups, pad = "") => groups.map((g, gi) =>
  `${pad}<div class="ui-cmd__group">\n` + (g.name ? `${pad}  <p class="ui-cmd__heading">${esc(g.name)}</p>\n` : "") +
  g.items.map((it) => `${pad}  <button class="ui-cmd__item" type="button" data-value="${esc(slug(it.name))}">${ICONS[gi % ICONS.length]}<span class="ui-cmd__label">${esc(it.name)}</span>${it.hint ? `<span class="ui-cmd__hint">${esc(it.hint)}</span>` : ""}</button>`).join("\n") +
  `\n${pad}</div>`).join("\n");
const panel = (c, pad = "") =>
  `${pad}<div class="ui-cmd__panel">\n${pad}  <label class="ui-cmd__bar">${SEARCH}<input class="ui-cmd__input" type="search" placeholder="${esc(c.placeholder)}" aria-label="${esc(c.placeholder)}"><kbd class="ui-cmd__key">Esc</kbd></label>\n` +
  `${pad}  <div class="ui-cmd__list">\n${itemsHTML(parse(c.items), pad + "    ")}\n${pad}  </div>\n` +
  `${pad}  <p class="ui-cmd__empty" hidden>No results for “<span class="ui-cmd__query"></span>”</p>\n${pad}</div>`;
const trigger = (attrs, id, pad = "") =>
  `${pad}<button class="ui-cmd-trigger" type="button" ${attrs} commandfor="${id}" command="show-modal" data-cmd-open="${id}">${SEARCH}<span>Search</span><kbd>⌘K</kbd></button>`;

const demos = (c) => ["filled", "bordered"].map((v) =>
  `<div class="demo"><span class="tag">${cap(v)}</span><div class="ui-cmd" data-demo data-variant="${v}" style="width:300px;max-width:100%">${panel(c)}</div></div>`).join("") +
  `<dialog class="ui-cmd" id="cmd-demo" data-demo data-variant="filled" aria-label="Search">${panel(c)}</dialog>`;

let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
  (live.get(stage) || []).forEach((c) => c.destroy());
  live.set(stage, [...stage.querySelectorAll(".ui-cmd")].map((el) => commandMenu(el, {
    ...settings,
    maxHeight: el.tagName === "DIALOG" ? 360 : 232,
    // On this page nothing really happens when you pick; the dialog just closes.
    onSelect: () => (el.tagName === "DIALOG" ? undefined : false),
  })));
}

const asset = {
  id: "command-menu",
  num: "25",
  category: "Navigation",
  name: "Search Command Menu",
  status: "New",
  lead: "One search box to find a page or run an action, opened with ⌘K or Ctrl K. The list filters as you type and the panel grows and shrinks with the results. A liquid marker follows the arrow keys and the pointer. Every item is a normal link or button, so it works without any script.",
  summary: "A ⌘K search panel with a liquid marker that follows the results.",
  words: "command menu palette search cmd k ctrl k spotlight quick find jump launcher omnibox keyboard",
  demo: demos(DEF),
  barNote: `<p class="count">Type to filter, use the arrow keys, Enter to pick, Esc to clear.<br>Press ⌘K or Ctrl K to open it as a dialog over the page.</p>`,

  setup({ stage }) { start(stage); },
  tune: {
    name: "command",
    plain: ["command.css", "command.js"],
    embed: true,
    content: [
      { key: "placeholder", label: "Placeholder", type: "text", def: DEF.placeholder, max: 40 },
      { key: "items", label: "Items, one per line. # starts a group. Add a hint after |", type: "area", def: DEF.items, max: 1200 },
    ],
    options: [
      { key: "attract", label: "Marker pull towards the cursor", min: 0, max: 1, step: 0.05, def: 0.2 },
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
      const both = (id, extra = "") => `${trigger(attrs, id)}

<dialog ${extra ? extra + " " : ""}class="ui-cmd" id="${id}" ${attrs} aria-label="Search">
${panel(content, "  ")}
</dialog>`;
      const html = `${both("search")}

<script type="module">
  import { commandMenu } from "./command.js";

  // Filtering, the marker and ⌘K. Without this line the button still opens a list of working items.
  commandMenu(document.querySelector("#search"), {${obj ? ` ${obj},` : ""}
    onSelect: (item, value) => console.log("Picked", value),
  });
</script>`;
      const groups = parse(content.items);
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, opts.attract !== undefined && opts.attract !== 0.2 && `attract={${opts.attract}}`].filter(Boolean);
      const react = `"use client";

import { CommandMenu } from "@/components/ux/command/CommandMenu";

const groups = [
${groups.map((g) => `  {\n    heading: ${JSON.stringify(g.name)},\n    items: [\n${g.items.map((it) => `      { value: "${slug(it.name)}", label: ${JSON.stringify(it.name)}${it.hint ? `, hint: ${JSON.stringify(it.hint)}` : ""} },`).join("\n")}\n    ],\n  },`).join("\n")}
];

export function Search() {
  return (
    <CommandMenu
      placeholder=${JSON.stringify(content.placeholder)}
      groups={groups}
      onSelect={(value) => console.log("Picked", value)}
      ${props.join("\n      ")}
    />
  );
}`;
      // Pasted into another site, the button and the dialog share one id.
      const markup = (extra = "") => {
        const id = (extra.match(/id="([^"]+)"/) || [])[1] || "search";
        const rest = extra.replace(/id="[^"]+"\s*/, "").trim();
        return `<div${rest ? " " + rest : ""}>\n${both(id).replace(/^/gm, "  ")}\n</div>`;
      };
      return { html, react, markup, init: (el) => `commandMenu(${el}${obj ? `, { ${obj} }` : ""});` };
    },
  },
  // The card: a query is typed, the list shrinks to fit, the marker walks down, then it clears.
  preview(el, play) {
    el.innerHTML = `<div class="ui-cmd" data-variant="filled" data-size="sm" style="width:260px;font-size:13px">${panel({ placeholder: "Search", items: "# Pages\nHome\nPricing\nComponents\n# Actions\nCopy link\nDark mode" })}</div>`;
    const m = commandMenu(el.querySelector(".ui-cmd"), { maxHeight: 150, shortcut: false });
    const input = el.querySelector("input");
    const steps = ["", "p", "pr", "pri", "", "c", "co"];
    play((i) => {
      const s = i % 10;
      if (s < steps.length) m.search(steps[s]);
      else input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
    }, 650);
  },

  notes: {
    problem: [
      "People hunt through menus for a page or a setting they could simply name.",
      "Search boxes often hide what matched, so you can't tell why a result is there.",
      "Lists that jump in size as you type are hard to follow.",
    ],
    pattern: [
      "A real dialog of normal links and buttons: every item works without any script.",
      "⌘K or Ctrl K opens it from anywhere on the page. So does its search-style button.",
      "The list filters as you type, matching every word, and underlines the words that matched.",
      "Groups with nothing left disappear, and the panel grows and shrinks smoothly to fit.",
      "A liquid marker follows the arrow keys and the pointer: its leading edge moves first.",
      "Enter picks. Esc clears the search first, then closes.",
      "With reduced motion it fades, and the marker jumps.",
    ],
    limits: [
      "A site with only a few pages. Show the links instead.",
      "Searching thousands of records. Fetch the results from your server and fill the list as they arrive.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/command/example.html" },
    { tab: "CSS", name: "command.css", path: "components/command/command.css" },
    { tab: "JavaScript", name: "command.js", path: "components/command/command.js" },
    { tab: "React", name: "CommandMenu.tsx", path: "components/command/CommandMenu.tsx" },
  ],
  codeNote: "No dependencies. Without the script it is a dialog with a list of working links and buttons; the script adds filtering, the marker, ⌘K and the motion. It also needs the shared tokens file.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A floating panel with a solid marker, or a panel drawn with a line and a soft marker."],
    ["data-size", "<code>md</code>", "Panel width: <code>sm</code> 460px, <code>md</code> 560px, <code>lg</code> 640px."],
    ["data-words", "none", "On an item: extra words it should be found by, such as <code>billing invoice</code>."],
    ["shortcut", "<code>\"k\"</code>", "The letter that opens it with ⌘ or Ctrl. <code>false</code> for none."],
    ["maxHeight", "<code>360</code>", "Tallest the list gets before it scrolls, in pixels."],
    ["attract", "<code>0.2</code>", "How far the marker reaches towards the cursor."],
    ["onSelect", "none", "Called with the item and its value. Return <code>false</code> to keep the menu open."],
  ],
  checklist: [
    [1, "Filled and Bordered variants, three widths."],
    [1, "Light and dark themes."],
    [1, "Keyboard: ⌘K, arrows, Enter, Esc to clear then close."],
    [1, "Works as a dialog of plain links and buttons without the script."],
    [1, "Reduced-motion version."],
    [0, "Screen reader pass with VoiceOver and NVDA."],
    [0, "Real phones and Safari. Not tested on devices here."],
  ],
};
export default asset;
