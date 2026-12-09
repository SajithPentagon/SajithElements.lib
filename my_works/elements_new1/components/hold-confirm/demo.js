import { holdConfirm } from "./hold-confirm.js";

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const TICK = `<svg class="ui-hold__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>`;
const hold = (variant, { label = "Hold to delete", done = "Deleted", state = "idle", p = 0, attrs = "" } = {}) =>
  `<button class="ui-hold" data-demo data-variant="${variant}" data-state="${state}" type="button"${p ? ` style="--ui-hold-p:${p}"` : ""}${attrs}>` +
  `<span class="ui-hold__face" data-face="idle">${clean(label)}</span><span class="ui-hold__face" data-face="hint">Keep holding</span>` +
  `<span class="ui-hold__face" data-face="again">Press again to confirm</span><span class="ui-hold__face" data-face="done">${TICK}${clean(done)}</span></button>`;
// For the table of states: a still picture of the button part-way, with its liquid layer.
const frozen = (variant, opts) => {
  const html = hold(variant, opts);
  const faces = html.slice(html.indexOf("<span"), html.lastIndexOf("</button>"));
  return html.replace("</button>", `<span class="ui-hold__liquid" aria-hidden="true">${faces}</span></button>`);
};

const asset = {
  id: "hold-to-confirm",
  num: "10",
  category: "Actions",
  name: "Hold-to-Confirm Button",
  status: "In review",
  lead: "For actions that cannot be undone. Press and hold: the button fills like a glass and acts only when it is full. Let go early and it drains back. No “Are you sure?” pop-up.",
  summary: "Prevents accidental deletes without a pop-up. Hold to fill; let go to cancel.",
  words: "hold confirm delete destructive press long danger undo cancel button",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${hold(v)}</div>`).join(""),
  barNote: `<p class="count">Press and hold a button until it is full. Then try letting go early.<br>Deleted <b data-done>0</b> times.</p>`,

  setup({ stage, view }) {
    let done = 0;
    // Starts the buttons with the current settings. Called again whenever a setting changes.
    this.start = (opts = this.opts || {}) => {
      this.opts = opts;
      (this.stops || []).forEach((stop) => stop());
      this.stops = [...stage.querySelectorAll(".ui-hold")].map((b) => holdConfirm(b, () => { view.querySelector("[data-done]").textContent = ++done; }, opts));
    };
    this.start();
  },
  tune: {
    name: "hold-confirm",
    plain: ["hold-confirm.css", "hold-confirm.js"],
    shared: ["liquid.js"],
    content: [
      { key: "label", label: "Wording at rest", type: "text", def: "Hold to delete", max: 32 },
      { key: "done", label: "Wording when done", type: "text", def: "Deleted", max: 24 },
    ],
    options: [
      { key: "gloss", label: "Light that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "duration", label: "How long to hold", min: 600, max: 3000, step: 100, def: 1200, unit: "ms" },
      { key: "drain", label: "How fast it drains", min: 2, max: 12, step: 0.5, def: 5 },
      { key: "wave", label: "Wave on the liquid", min: 0, max: 14, step: 1, def: 7, unit: "px" },
    ],
    fill(content, { stage }) {
      (asset.stops || []).forEach((stop) => stop());
      asset.stops = [];
      stage.querySelectorAll(".demo").forEach((el) => {
        const variant = el.querySelector(".ui-hold").dataset.variant;
        el.querySelector(".ui-hold").outerHTML = hold(variant, { label: content.label ?? "Hold to delete", done: content.done ?? "Deleted" });
      });
      asset.start();
    },
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts, content }) {
      const label = clean(content.label ?? "Hold to delete"), done = clean(content.done ?? "Deleted");
      const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<button class="ui-hold" ${attrs} data-state="idle" type="button">
  <span class="ui-hold__face" data-face="idle">${label}</span>
  <span class="ui-hold__face" data-face="hint">Keep holding</span>
  <span class="ui-hold__face" data-face="again">Press again to confirm</span>
  <span class="ui-hold__face" data-face="done">
    <svg class="ui-hold__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>${done}
  </span>
</button>

<script type="module">
  import { holdConfirm } from "./hold-confirm.js";

  holdConfirm(document.querySelector(".ui-hold"), async () => {
    // This runs once, when the button has been held until full.
    await fetch("/api/project", { method: "DELETE" });
  }${obj ? `, { ${obj} }` : ""});
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        `doneLabel="${done}"`, obj && `options={{ ${obj} }}`].filter(Boolean);
      const react = `import { HoldConfirm } from "@/components/ux/hold-confirm/HoldConfirm";

export function DeleteProject() {
  async function remove() {
    // This runs once, when the button has been held until full.
    await fetch("/api/project", { method: "DELETE" });
  }

  return (
    <HoldConfirm onConfirm={remove} ${props.join(" ")}>
      ${label}
    </HoldConfirm>
  );
}`;
      return { html, react };
    },
  },
  preview(el, play) {
    el.innerHTML = hold("filled", { attrs: ' data-size="lg"' }) + hold("bordered", { label: "Hold to cancel plan", done: "Cancelled", attrs: ' data-size="lg"' });
    const [a, b] = [...el.querySelectorAll(".ui-hold")];
    holdConfirm(a, () => {}, { rest: 1100 });
    holdConfirm(b, () => {}, { rest: 1100 });
    // Holds the first button until it is full, then holds the second only part-way so it drains back.
    const press = (button, ms) => {
      button.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
      setTimeout(() => button.dispatchEvent(new KeyboardEvent("keyup", { key: " " })), ms);
    };
    play((i) => (i % 2 ? press(b, 650) : press(a, 1300)), 2700);
  },
  states(grid) {
    const cols = [["Rest", {}], ["Half held", { state: "holding", p: 0.5 }], ["Tapped", { state: "hint" }], ["Done", { state: "done", p: 1 }]];
    grid.style.setProperty("--cols", cols.length);
    grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` + cols.map(([, o]) => frozen(v, o)).join("")).join("");
  },

  notes: {
    problem: [
      "Delete buttons act on one click, so a slip of the finger loses real work.",
      "“Are you sure?” pop-ups appear so often that people click OK without reading.",
      "The pop-up covers the thing being deleted, so you cannot check you picked the right one.",
      "On a phone the confirm button sits exactly where the first tap was, so a double tap confirms by accident.",
    ],
    pattern: [
      "Nothing happens on a click. The action runs only after a deliberate hold, about a second.",
      "Progress is on the button itself: it fills, and the words change colour where the liquid has reached.",
      "Let go early and it drains back. Nothing happened, and nothing needs undoing.",
      "A quick tap shows “Keep holding”, so nobody thinks the button is broken.",
      "Keyboard: hold Space or Enter. Screen readers and switch devices, which cannot hold, press twice instead.",
      "The liquid has a surface: a wave on its leading edge that sloshes as it rises, leans towards the cursor, and settles when it stops.",
    ],
    limits: [
      "Everyday actions such as Save or Send. Holding would only slow people down.",
      "Actions that can simply be undone. Offer Undo afterwards instead.",
      "Very high-stakes actions, such as deleting an account. Ask the person to type its name.",
      "Anywhere the wording does not say “hold”. People will click once and wait.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/hold-confirm/example.html" },
    { tab: "CSS", name: "hold-confirm.css", path: "components/hold-confirm/hold-confirm.css" },
    { tab: "JavaScript", name: "hold-confirm.js", path: "components/hold-confirm/hold-confirm.js" },
    { tab: "React", name: "HoldConfirm.tsx", path: "components/hold-confirm/HoldConfirm.tsx" },
  ],
  codeNote: "No dependencies. This one needs its script: without it the button does nothing, which is the safe way for a delete button to fail. The code shown here is the exact code running on this page. It also needs the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid button that fills with the light colour, or an outlined button that fills with the dark one."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
    ["data-size", "<code>md</code>", "Height: 36px, 44px or 52px. The small size still takes a 44px tap."],
    ["data-block", "off", "Fills the width of its container."],
    ["duration", "<code>1200</code>", "How long to hold, in milliseconds."],
    ["drain", "<code>5</code>", "How fast it empties when let go. Higher is faster."],
    ["wave", "<code>7</code>", "How big the wave on the liquid's edge is, in pixels. 0 for a straight edge."],
    ["rest", "<code>1800</code>", "How long the finished wording shows before the button resets."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: hold Space or Enter. A press without a hold asks for a second press."],
    [1, "Reduced-motion version: the fill has a straight edge and the button does not shrink."],
    [1, "Phone width: 44px target, and a long press does not open the phone's menu."],
    [1, "Builds in a fresh Next.js project with no type or lint errors."],
    [0, "Real phones. Long press against text selection and scrolling is not tested on a device here."],
    [0, "Screen reader and switch-device pass. The press-twice path is tested only with scripted clicks."],
    [0, "Right-to-left languages. The liquid always fills from the left."],
  ],
};
export default asset;
