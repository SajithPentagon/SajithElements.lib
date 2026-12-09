import { actionButton, liveButton } from "./action-button.js";
import { ASCII_DEFAULTS } from "../ascii-surface.js";
import { asciiControls, asciiArg, STYLE_CONTROL } from "../ascii-controls.js";

const CHECK = `<svg class="ui-btn__icon ui-btn__icon--check" viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>`;
const RETRY = `<svg class="ui-btn__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M12.6 8a4.6 4.6 0 1 1-1.4-3.3M12.6 2.6v2.6H10"/></svg>`;

function button(variant, state = "idle") {
  return `<button class="ui-btn" data-demo data-variant="${variant}" data-state="${state}" type="button">` +
    `<span class="ui-btn__face" data-face="idle">Save changes</span>` +
    `<span class="ui-btn__face" data-face="loading"><span class="ui-btn__spin"></span>Saving</span>` +
    `<span class="ui-btn__face" data-face="success">${CHECK}Saved</span>` +
    `<span class="ui-btn__face" data-face="error">${RETRY}Try again</span></button>`;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);



const asset = {
  id: "action-button",
  num: "01",
  category: "Actions",
  name: "Action Button",
  status: "Approved",
  lead: "A button that tells people their click landed, shows the wait, and confirms the result. It never changes size, never sends the same request twice, and never flashes a spinner for a response that was already fast.",
  summary: "Stops double submits, keeps its size, and confirms the result in place.",
  words: "action button loading success save submit spinner double click retry error actions",
  demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${button(v)}</div>`).join(""),
  barNote: `<p class="count">Clicks <b data-clicks>0</b> &middot; Requests sent <b data-reqs>0</b><br>Press a button and watch the letters and the fill. Click fast: only one request goes out.</p>`,
  controls: [
    STYLE_CONTROL,
    { key: "delay", label: "Response", options: [["80", "Instant"], ["1400", "Normal", true], ["4000", "Slow"]] },
    { key: "result", label: "Result", options: [["ok", "Works", true], ["fail", "Fails"]] },
  ],

  setup(ctx) {
    const { stage, view } = ctx;
    const set = (this.set = { delay: 1400, result: "ok", effect: "liquid" });
    this.look = { ...ASCII_DEFAULTS };
    this.ctx = ctx;
    this.fxShow = asciiControls(view, this.look, () => ctx.sync()).show;
    this.fxShow(false);
    let clicks = 0, reqs = 0;
    stage.querySelectorAll(".ui-btn").forEach((b) => b.addEventListener("click", () => { view.querySelector("[data-clicks]").textContent = ++clicks; }, true));
    // Starts the behaviour with the current settings. Called again whenever a setting changes.
    this.start = (opts = {}) => {
      (this.stops || []).forEach((stop) => stop());
      this.stops = [];
      this.opts = opts;
      const { estimate, light, gloss, ripple, gpu, ...timing } = opts;
      const ascii = set.effect === "ascii" ? this.look : false;
      stage.querySelectorAll(".ui-btn").forEach((b) => {
        b.dataset.state = "idle";
        this.stops.push(actionButton(b, () => new Promise((yes, no) => {
          view.querySelector("[data-reqs]").textContent = ++reqs;
          setTimeout(set.result === "ok" ? yes : no, set.delay);
        }), timing));
        this.stops.push(liveButton(b, { estimate, light, gloss, ripple, gpu, ascii }));
      });
    };
    this.start();
  },
  // The ascii setting for the generated code: true, or only the values that were changed.
  asciiCode() { return asciiArg(this.look); },
  tune: {
    name: "action-button",
    plain: ["action-button.css", "action-button.js"],
    shared: ["liquid.js", "ascii-surface.js"],
    options: [
      { key: "spinnerDelay", group: "Timing", label: "Wait before loading shows", min: 0, max: 500, step: 10, def: 150, unit: "ms" },
      { key: "minBusy", group: "Timing", label: "Loading stays at least", min: 0, max: 1500, step: 50, def: 500, unit: "ms" },
      { key: "hold", group: "Timing", label: "Success stays for", min: 600, max: 4000, step: 100, def: 1600, unit: "ms" },
      { key: "estimate", group: "Timing", label: "Usual time the work takes", min: 500, max: 8000, step: 250, def: 2000, unit: "ms" },
      { key: "light", group: "Effects", label: "Light follows the cursor", toggle: true, def: true },
      { key: "gloss", group: "Effects", label: "Strength of the light", min: 0, max: 1, step: 0.05, def: 0.35 },
      { key: "ripple", group: "Effects", label: "Press ripple", min: 0, max: 5, step: 0.5, def: 2, unit: "px" },
      { key: "gpu", group: "Effects", label: "Draw on the graphics chip", toggle: true, def: true },
    ],
    rebuild(opts) { asset.start(opts); },
    code({ variant, size, shape, opts }) {
      const { estimate, light, gloss, ripple, gpu, ...timing } = opts;
      const live = Object.fromEntries(Object.entries({ estimate, light, gloss, ripple, gpu }).filter(([, v]) => v !== undefined));
      if (asset.set?.effect === "ascii") live.ascii = asset.asciiCode();
      const obj = (o) => "{ " + Object.entries(o).map(([k, v]) => `${k}: ${v}`).join(", ") + " }";
      const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
      const html = `<button class="ui-btn" ${attrs} data-state="idle" type="button">
  <span class="ui-btn__face" data-face="idle">Save changes</span>
  <span class="ui-btn__face" data-face="loading"><span class="ui-btn__spin"></span>Saving</span>
  <span class="ui-btn__face" data-face="success">
    <svg class="ui-btn__icon ui-btn__icon--check" viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>Saved
  </span>
  <span class="ui-btn__face" data-face="error">
    <svg class="ui-btn__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M12.6 8a4.6 4.6 0 1 1-1.4-3.3M12.6 2.6v2.6H10"/></svg>Try again
  </span>
</button>

<script type="module">
  import { actionButton, liveButton } from "./action-button.js";

  const button = document.querySelector(".ui-btn");

  actionButton(button, async () => {
    // Your work goes here. Throw an error to show "Try again".
    const res = await fetch("/api/profile", { method: "POST" });
    if (!res.ok) throw new Error("Save failed");
  }${Object.keys(timing).length ? ", " + obj(timing) : ""});

  // ${live.ascii ? "The ASCII effect: built from characters in 3D, same states and timings." : "Rolling letters, progress fill and echo."} Delete this line for a plain button.
  liveButton(button${Object.keys(live).length ? ", " + obj(live) : ""});
</script>`;
      const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
        Object.keys(timing).length && `options={${obj(timing)}}`, Object.keys(live).length && `live={${obj(live)}}`].filter(Boolean);
      const react = `import { ActionButton } from "@/components/ux/action-button/ActionButton";

export function SaveButton() {
  async function save() {
    // Your work goes here. Throw an error to show "Try again".
    const res = await fetch("/api/profile", { method: "POST" });
    if (!res.ok) throw new Error("Save failed");
  }

  return (
    <ActionButton ${props.join(" ")} onAction={save}>
      Save changes
    </ActionButton>
  );
}`;
      return { html, react };
    },
  },
  onControl(key, value) {
    if (key === "delay") this.set.delay = +value;
    if (key === "result") this.set.result = value;
    if (key === "effect") {
      this.set.effect = value;
      this.fxShow(value === "ascii");
      this.start(this.opts);
      this.ctx?.sync();
    }
  },
  preview(el, play) {
    el.innerHTML = button("filled") + button("bordered");
    const buttons = [...el.querySelectorAll(".ui-btn")];
    buttons.forEach((b) => {
      b.dataset.size = "lg";
      actionButton(b, () => new Promise((yes) => setTimeout(yes, 1500)), { hold: 1300 });
      liveButton(b, { estimate: 1500 });
    });
    // Presses one button, then the other, so the wait and the confirmation are always on show.
    play((i) => buttons[i % 2].click(), 2100);
  },
  states(grid) {
    const names = ["idle", "loading", "success", "error"];
    grid.style.setProperty("--cols", names.length);
    grid.innerHTML = "<span></span>" + names.map((n) => `<span class="col">${cap(n)}</span>`).join("") +
      ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` + names.map((s) => button(v, s)).join("")).join("");
  },

  notes: {
    problem: [
      "Nothing happens on click, so people click again and the action runs twice.",
      "The label swaps to a spinner and the button changes width, pushing the layout around.",
      "A spinner flashes for a split second on a fast response and reads as a glitch.",
      "The result shows up somewhere else on the page, or not at all.",
      "Disabling the button drops keyboard focus, and screen readers hear nothing.",
    ],
    pattern: [
      "Further clicks are ignored from the first click until the result has been shown.",
      "All labels share one cell, so the width is fixed from the start.",
      "The loading state waits 150ms before it appears. Faster responses go straight to the result.",
      "Once shown, loading stays for at least half a second so it never flickers.",
      "Success confirms in place, then returns to rest. Failure stays and offers a retry.",
      "The button keeps focus the whole time and each change is announced.",
      "The label changes like a departure board: the letters roll out and the next word rolls in, one after another.",
      "The button is its own progress bar: a tint fills it while it works, finishes the moment the work is done, and drains back if it fails.",
      "On success an outline lifts off the button and fades, like an echo. A soft light follows the cursor across it.",
      "Optional ASCII effect: the whole button is built from characters standing in 3D. The fill, the ripple and the cursor all move the characters, while the label stays real, readable text.",
    ],
    limits: [
      "Navigation. A link that opens another page needs no success state.",
      "Waits over about ten seconds. Use a progress bar with an estimate instead.",
      "Actions people may want to take back, like delete. Use an undo pattern.",
      "Instant local changes such as a toggle or a like. Update straight away.",
      "Errors that need explaining. Keep the retry here, put the reason next to the field.",
    ],
  },
  files: [
    { tab: "HTML", name: "index.html", path: "components/action-button/example.html" },
    { tab: "CSS", name: "action-button.css", path: "components/action-button/action-button.css" },
    { tab: "JavaScript", name: "action-button.js", path: "components/action-button/action-button.js" },
    { tab: "React", name: "ActionButton.tsx", path: "components/action-button/ActionButton.tsx" },
    { tab: "ASCII", name: "ascii-surface.js", path: "components/ascii-surface.js" },
  ],
  codeNote: "No dependencies. The CSS and JavaScript shown here are the exact code running the buttons on this page. They also need the shared tokens.",
  options: [
    ["data-variant", "<code>filled</code> or <code>bordered</code>", "The look. Both use the same sizes, type and tokens."],
    ["data-shape", "<code>pill</code>", "<code>pill</code> for fully rounded ends, <code>rounded</code> for rounded corners. Works on the control or on any parent."],
    ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px. The small size still takes a 44px tap."],
    ["data-block", "off", "Fills the width of its container, for phone layouts."],
    ["spinnerDelay", "<code>150</code>", "Milliseconds to wait before showing the loading state."],
    ["minBusy", "<code>500</code>", "Shortest time the loading state stays on screen once shown."],
    ["hold", "<code>1600</code>", "How long the success state shows before returning to rest."],
    ["--ui-accent", "black, white in dark", "The one colour to change. Set <code>--ui-on-accent</code> with it for the text on top. Success and retry follow it unless you set <code>--ui-ok</code> and <code>--ui-bad</code>."],
    ["liveButton", "optional", "A second function in the same file. It adds the rolling letters, the progress fill, the echo and the cursor light. Without it the button shows a spinner."],
    ["estimate", "<code>2000</code>", "Roughly how long the work usually takes, in milliseconds. The fill reaches about two thirds by then and keeps creeping until the work is done."],
    ["light", "<code>true</code>", "The soft light that follows the cursor. Mouse only."],
    ["ascii", "<code>false</code>", "Builds the button from characters in 3D instead of the liquid fill. <code>true</code>, or settings: <code>chars</code>, <code>glyph</code>, <code>spacing</code>, <code>density</code>, <code>speed</code>, <code>movement</code>, <code>depth</code>, <code>tilt</code>, <code>reach</code>, <code>hover</code>, <code>ink</code>, <code>fill</code>. Change the object while it runs and the button follows. Needs <code>ascii-surface.js</code> next to <code>liquid.js</code>."],
    ["data-motion", "system setting", "Put <code>reduce</code> on any parent to force the reduced-motion version."],
  ],
  checklist: [
    [1, "Filled and Bordered variants from the shared token set."],
    [1, "Light and dark themes."],
    [1, "Keyboard path: Tab to focus, Enter or Space to run, focus stays on the button through every state."],
    [1, "Reduced-motion version: labels cross-fade with no rolling letters, light or echo. The progress fill stays, because it carries information."],
    [1, "Phone width: full-width option and 44px tap area at every size."],
    [1, "Weight: no dependencies. About 8 KB of CSS and 7 KB of JavaScript before compression. The optional part is 5 KB of that JavaScript."],
    [0, "Screen reader pass with VoiceOver and NVDA. The announcements are written but not yet heard on a real device."],
    [1, "ASCII effect: Filled and Bordered, same states and timings, reduced-motion still frames, plain look without WebGL2."],
    [0, "ASCII effect on a real graphics card and on phones. Tested only with software drawing so far."],
    [0, "React wrapper. Typed and written, not yet run inside a React project."],
    [0, "Safari and Firefox. The travelling border needs a recent browser; older ones show the dimmed outline only."],
    [0, "The progress fill is an estimate, not a measurement. It has not been tried against real, uneven response times."],
  ],
};

export default asset;
