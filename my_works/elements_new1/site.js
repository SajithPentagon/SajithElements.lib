import { cursorLight } from "./components/liquid.js";
import { UIPeakAccess } from "./access.js";
import { recordCopy } from "./copies.js";
import { actionButton } from "./components/action-button/action-button.js";
import actionButtonAsset from "./components/action-button/demo.js";
import segmentedAsset from "./components/segmented/demo.js";
import passwordFieldAsset from "./components/password-field/demo.js";
import tabsAsset from "./components/tabs/demo.js";
import switchAsset from "./components/switch/demo.js";
import accordionAsset from "./components/accordion/demo.js";
import rangeAsset from "./components/range/demo.js";
import holdAsset from "./components/hold-confirm/demo.js";
import quantityAsset from "./components/quantity/demo.js";
import chipsAsset from "./components/chips/demo.js";
import popoverAsset from "./components/popover/demo.js";
import selectAsset from "./components/select/demo.js";
import otpAsset from "./components/otp/demo.js";
import checkAsset from "./components/check/demo.js";
import commandAsset from "./components/command/demo.js";
import tooltipAsset from "./components/tooltip/demo.js";
import liquidGalleryAsset from "./components/liquid-gallery/demo.js";

// Add each approved asset here. Everything else on the site is built from this list.
const assets = [actionButtonAsset, segmentedAsset, passwordFieldAsset, tabsAsset, switchAsset, accordionAsset, rangeAsset, holdAsset, quantityAsset, chipsAsset, popoverAsset, selectAsset, otpAsset, checkAsset, commandAsset, tooltipAsset, liquidGalleryAsset];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const TOKENS = { tab: "Tokens", name: "tokens.css", path: "components/tokens.css" };
// Where the library lives once it is on GitHub. Change these two lines after the repository exists.
const REPO = "uipeak/ui";
const SITE = "https://uipeak.io";
// Where the free components' files are served from, for blocks pasted into any website.
const CDN = "https://uipeak.github.io/ui/";

// Settings every installable asset shares. Each one writes a token, so the same change works in any project.
const FONTS = [["", "Your site's font"], ['"Manrope", system-ui, sans-serif', "Manrope"], ["system-ui, -apple-system, 'Segoe UI', sans-serif", "System"], ["Georgia, 'Times New Roman', serif", "Serif"], ["ui-monospace, 'SF Mono', Menlo, monospace", "Monospace"]];
const THEME = [
  { key: "r", label: "Corners", min: 0, max: 28, step: 1, def: 28, show: (v) => (v >= 28 ? "Pill" : v + "px"), css: (v) => (v >= 28 ? null : { "--ui-r": v + "px" }) },
  { key: "h", label: "Height", min: 36, max: 64, step: 2, def: 44, show: (v) => v + "px", css: (v) => ({ "--ui-h-md": v + "px" }) },
  { key: "border", label: "Outline", min: 1, max: 3, step: 0.5, def: 1, show: (v) => v + "px", css: (v) => ({ "--ui-border": v + "px" }) },
  { key: "speed", label: "Animation speed", min: 0.5, max: 2, step: 0.1, def: 1, show: (v) => v + "×", css: (v) => ({ "--ui-fast": Math.round(140 / v) + "ms", "--ui-base": Math.round(220 / v) + "ms", "--ui-slow": Math.round(420 / v) + "ms" }) },
];
// One control row: the name on the left, the value on the right, and the row itself fills like a bar.
// The real range input sits on top, invisible, so dragging, keys and screen readers all work as normal.
const rangeCtl = (kind, c, i) =>
  `<label class="fs" style="--p:${(c.def - c.min) / (c.max - c.min)}"><span class="fs__name">${c.label}</span><input type="range" data-kind="${kind}" data-i="${i}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.def}"><output>${(c.show || ((v) => v + (c.unit || "")))(c.def)}</output></label>`;
const fsPaint = (el) => el.parentElement?.style.setProperty("--p", (el.value - el.min) / (el.max - el.min));
document.addEventListener("input", (e) => { if (e.target.matches?.(".fs > input[type=range]")) fsPaint(e.target); });
// A group of rows under an uppercase heading that folds away.
// One accordion section. Only one is open at a time, so the whole panel always fits on screen.
let grpN = 0;
const CHEV = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>`;
const grp = (title, body, cls = "") => { const id = "grp-" + ++grpN;
  return `<section class="grp ${cls}"><h2 class="grp__h"><button class="grp__head" type="button" aria-expanded="false" aria-controls="${id}"><span>${title}</span><i class="grp__n" hidden></i>${CHEV}</button></h2><div class="grp__body" id="${id}" role="region" aria-label="${title}" hidden>${body}</div></section>`; };
// Long lists are split so no section is ever taller than the screen allows.
const chunks = (rows, size) => rows.reduce((out, r, i) => (i % size ? out[out.length - 1].push(r) : out.push([r]), out), []);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

const SWATCHES = [["", "Black and white", "linear-gradient(135deg,#111 50%,#fff 50%)"], ["#2447F0", "Blue"], ["#0E7A4E", "Green"], ["#E5484D", "Red"], ["#F5B800", "Yellow"]];

const segCtl = (key, label, options) =>
  `<div class="ctl fs fs--seg"><span class="fs__name">${label}</span><div class="seg" role="group" aria-label="${label}" data-ctl="${key}">` +
  options.map(([v, text, on]) => `<button type="button" data-v="${v}"${on ? ' aria-pressed="true"' : ""}>${text}</button>`).join("") + "</div></div>";
// Style cards: a picture of each choice with its name under it.
const cardCtl = (key, label, options) =>
  `<div class="seg cards" role="group" aria-label="${label}" data-ctl="${key}">` +
  options.map(([v, text, on, pic]) => `<button type="button" data-v="${v}"${on ? ' aria-pressed="true"' : ""}><span class="cards__pic">${pic || ""}</span><span>${text}</span></button>`).join("") + "</div>";

// Shared settings and the components they really change. Each was tested: it must change the preview and the
// copied code. A component not listed here takes them all; [] means none.
const SHARED_ALL = ["variant", "shape", "size", "r", "h", "border", "speed", "colour", "font"];
const SHARED = {
  "action-button": SHARED_ALL.filter((k) => k !== "border"),   // the button draws its own outline
  "range-slider": SHARED_ALL.filter((k) => k !== "speed"),     // its motion is physics, not timed
  "toast": SHARED_ALL.filter((k) => k !== "shape" && k !== "size"),
  "quantity-stepper": SHARED_ALL.filter((k) => k !== "border"),  // its parts have no outline to thicken
  "web-loader": ["colour"],                                     // has its own size and motion settings
  "fire-cursor": [],
  "magnetic-smear": [],
  "glass-tab-bar": [],                                          // has its own glass and motion settings
  "wave-preloader": [],                                         // has its own style, paper and motion settings
  "liquid-carousel": [],                                        // has its own lens and motion settings
  "liquid-gallery": [],                                         // has its own glass, motion and picture settings
};
// Component settings that only acted out a scene and changed nothing you copy.
const DROP = { "action-button": ["delay", "result"] };
// Components shown with the preview and Copy code only: no settings panel at all.
const BARE = new Set(["magnetic-smear"]);
const sharedOf = (a) => new Set(SHARED[a.id] || SHARED_ALL);
// The ASCII style is switched off everywhere: at these sizes it adds noise, not clarity.
// Its code stays in the library, so it can come back as its own component later.
const ownControls = (a) => (a.controls || []).filter((c) => c.key !== "effect" && !(DROP[a.id] || []).includes(c.key));

const list = (items) => "<ul>" + items.map((t) => `<li>${t}</li>`).join("") + "</ul>";

// A component page is three things: the preview, the controls, and one Copy code button.
const COPY = `<span class="ui-btn__face" data-face="idle">Copy code</span><span class="ui-btn__face" data-face="loading">Copying</span>` +
  `<span class="ui-btn__face" data-face="success"><svg class="ui-btn__icon ui-btn__icon--check" viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>Copied</span>` +
  `<span class="ui-btn__face" data-face="error">Select it instead</span>`;
// Where to paste a copied block, for people who build with a site builder rather than code.
const PASTE = [
  ["Framer", "Insert, then Embed. Set it to HTML and paste. Make the embed tall enough for anything that opens."],
  ["Webflow", "Add a Code Embed element, paste, then Save and close."],
  ["WordPress", "Add a Custom HTML block and paste. WordPress.com needs a plan that allows code."],
  ["Squarespace", "Add a Code block and paste. It runs on the live site, not in the editor."],
  ["Shopify", "Customize your theme, Add section, Custom Liquid, then paste."],
  ["Wix", "Add, Embed code, Embed HTML, then paste. It sits in its own box, so give it room."],
  ["Your own HTML", "Paste it inside the body, where it should appear."],
];
const pasteHelp = (a) => `<button class="paste-help" type="button" popovertarget="paste-${a.id}"><span>Where to paste</span></button>
      <div class="paste-pop" id="paste-${a.id}" popover>
        <div class="paste-pop__head"><b>Paste it into any website</b><button class="icon-btn" type="button" popovertarget="paste-${a.id}" popovertargetaction="hide" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg></button></div>
        <p>Copy code gives you one block. Paste it as it is: it loads everything it needs.</p>
        <dl>${PASTE.map(([n, t]) => `<dt>${n}</dt><dd>${t}</dd>`).join("")}</dl>
      </div>`;
const PANEL = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="12" height="10" rx="2.5"/><path d="M6.5 3v10"/></svg>`;
function viewHTML(a) {
  const has = sharedOf(a), bare = BARE.has(a.id);
  const plain = ownControls(a).filter((c) => !c.cards).map((c) => segCtl(c.key, c.label, c.options)).join("");
  const sec = (title, body, cls) => (body.trim() ? grp(title, body, cls) : "");
  return `
  <div class="play">
    <div class="play__bar">
      ${bare ? "" : `<button class="icon-btn panel-open" type="button" aria-label="Show settings (S)">${PANEL}</button>`}
      <a class="icon-btn play__back" href="#library" aria-label="All components"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg></a>
      <h1 tabindex="-1">${a.name}</h1>
      <button class="tune__reset" type="button" hidden>Reset<b></b></button>
      ${a.tune?.embed && !UIPeakAccess.premium.has(a.id) ? pasteHelp(a) : ""}
      <button class="ui-btn copy-code" data-variant="filled" data-size="sm" data-state="idle" type="button">${COPY}</button>
    </div>
    <div class="stage"><div class="stage-in">${a.demo}</div></div>
    <div hidden>${a.barNote || ""}</div>
  </div>
  ${bare ? "" : `<aside class="ctrls" aria-label="Customise">
    <div class="ctrls__head">
      <a class="peak" href="#library" aria-label="UI Peak, all components"></a>
      <span class="ctrls__title">${a.category}</span>
      <button class="icon-btn panel-x" type="button" aria-label="Hide settings (S)">${PANEL}</button>
    </div>
    <div class="ctrls__body">
    <label class="grp-pick"><span class="ui-sr">Settings group</span><select></select>${CHEV}</label>
    <div class="bar">
      ${ownControls(a).filter((c) => c.cards).map((c) => grp(c.label, cardCtl(c.key, c.label, c.options), "grp--style")).join("")}
      ${sec("Basics", plain +
        (has.has("variant") ? segCtl("variant", "Copy as", [["filled", "Filled", true], ["bordered", "Bordered"]]) : ""))}
      ${sec("Shape", (has.has("shape") ? segCtl("shape", "Ends", [["pill", "Pill", true], ["rounded", "Rounded"]]) : "") +
        (has.has("size") ? segCtl("size", "Size", [["sm", "S"], ["md", "M", true], ["lg", "L"]]) : "") +
        (a.tune ? THEME.slice(0, 3).map((c, i) => (has.has(c.key) ? rangeCtl("theme", c, i) : "")).join("") : ""))}
      ${sec(a.tune && has.has("font") ? "Colour and type" : "Colour", (has.has("colour") ? `<div class="seg pick" role="group" aria-label="Accent colour" data-ctl="colour">
        ${SWATCHES.map(([v, n, bg], i) => `<button type="button" data-v="${v}" aria-label="${n}"${i ? "" : ' aria-pressed="true"'}><i style="background:${bg || v}"></i></button>`).join("")}
        <label class="custom" aria-label="Pick any colour"><input type="color" value="#7C3AED"></label></div>` : "") +
        (a.tune && has.has("font") ? `<label class="fs fs--select"><span class="fs__name">Font</span><select data-kind="font">${FONTS.map(([v, n]) => `<option value="${esc(v).replace(/"/g, "&quot;")}">${n}</option>`).join("")}</select></label>` : "") +
        (a.tune && has.has("speed") ? rangeCtl("theme", THEME[3], 3) : ""), "grp--colour")}
    </div>
    ${a.tune ? `<div class="tune">
      ${a.tune.content ? chunks(a.tune.content.map((c) => c.type === "choice"
          ? `<label class="fs fs--select"><span class="fs__name">${c.label}</span><select data-kind="content" data-key="${c.key}">${c.options.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></label>`
          : c.type === "image"
          ? `<div class="tune__pic"><label class="fs fs--text"><span class="fs__name">${c.label}</span><input type="url" inputmode="url" placeholder="Picture link" data-kind="content" data-key="${c.key}"></label><label class="tune__file">or choose a file<input class="ui-sr" type="file" accept="image/*" data-kind="file" data-key="${c.key}"></label></div>`
          : c.type === "area"
          ? `<label class="fs fs--area"><span class="fs__name">${c.label}</span><textarea rows="2" maxlength="${c.max || 240}" data-kind="content" data-key="${c.key}">${c.def}</textarea></label>`
          : `<label class="fs fs--text"><span class="fs__name">${c.label}</span><input type="text" maxlength="${c.max || 24}" value="${c.def}" data-kind="content" data-key="${c.key}"></label>`), 3)
          .map((rows, i, all) => grp(all.length > 1 ? `Content ${i + 1}` : "Content", rows.join(""))).join("") : ""}
      ${(() => {
        // Behaviour rows, kept under the section an option names (group), or split into fives.
        const rows = [...(a.tune.vars || []).map((c, i) => [c, rangeCtl("var", c, i)]),
          ...a.tune.options.map((c, i) => [c, c.toggle
            ? `<label class="fs fs--check"><span class="fs__name">${c.label}</span><input type="checkbox" data-kind="opt" data-i="${i}"${c.def ? " checked" : ""}><i class="fs__sw" aria-hidden="true"></i></label>`
            : rangeCtl("opt", c, i)])];
        const named = new Map();
        rows.filter(([c]) => c.group).forEach(([c, h]) => named.set(c.group, (named.get(c.group) || "") + h));
        const rest = chunks(rows.filter(([c]) => !c.group).map(([, h]) => h), 5);
        return rest.map((r, i) => grp(i ? "More behaviour" : "Behaviour", r.join(""))).join("") + [...named].map(([t, h]) => grp(t, h)).join("");
      })()}
    </div>` : ""}
    </div>
    <div class="ctrls__foot" aria-hidden="true"><span><kbd>C</kbd>Copy</span><span><kbd>R</kbd>Reset</span><span><kbd>S</kbd>Settings</span></div>
  </aside>`}`;
}

const stages = [];

function mount(a) {
  // Card on the home page
  const card = document.createElement("article");
  card.className = "card asset";
  card.dataset.words = a.words;
  card.innerHTML = `
    <div class="asset-prev"></div>
    <div class="asset-body">
      <h3><a href="#${a.id}">${a.name}</a></h3>
      <span class="asset-cat">${a.category}</span>
    </div>`;
  cursorLight(card.querySelector(".asset-prev"), { gloss: 0.9, size: 220, reach: 60 });
  card.querySelector(".asset-prev").addEventListener("click", (e) => { if (e.isTrusted) location.hash = a.id; });   // the tile is a way in; its own demo clicks are not
  $("#grid").append(card);

  // The card shows the asset working by itself, so a first-time visitor sees what it does
  // without touching anything. It stops while the cursor or keyboard focus is on the card,
  // while the card is off screen, and for people who ask for reduced motion.
  // A preview may also hand in pause(): called whenever its loop stops (off screen, hovered, hidden tab),
  // so anything that runs on its own, like a driven cursor, can let go and stop drawing.
  let step = null, every = 0, pause = null, count = 0, timer = 0, seen = false, held = false;
  a.preview($(".asset-prev", card), (fn, ms, opts) => { step = fn; every = ms; pause = opts?.pause || null; });
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const run = () => {
    const on = step && seen && !held && !calm.matches && !document.hidden;
    if (on && !timer) timer = setInterval(() => step(count++), every);
    if (!on && timer) { clearInterval(timer); timer = 0; pause?.(); }
  };
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; run(); }, { threshold: 0.4 }).observe(card);
  card.addEventListener("pointerenter", () => { held = true; run(); });
  card.addEventListener("pointerleave", () => { held = card.contains(document.activeElement); run(); });
  card.addEventListener("focusin", () => { held = true; run(); });
  card.addEventListener("focusout", () => { held = card.matches(":hover"); run(); });
  document.addEventListener("visibilitychange", run);
  calm.addEventListener("change", run);

  // Its own page
  const view = document.createElement("div");
  view.className = "play-page";
  view.id = "view-" + a.id;
  view.hidden = true;
  view.innerHTML = viewHTML(a);
  $("#content").append(view);
  const stage = $(".stage", view);
  stages.push(stage);

  // Size and width are re-applied whenever an asset rebuilds its demo.
  const now = { size: "md", width: "desk", shape: "pill" };
  const sync = () => $$("[data-demo]", stage).forEach((el) => {
    el.dataset.size = now.size;
    el.dataset.shape = now.shape;
    now.width === "phone" ? el.setAttribute("data-block", "") : el.removeAttribute("data-block");
  });
  // Everything the person has changed. The demo and the generated code both read from here.
  const mine = { variant: "filled", accent: "", on: "", font: "", theme: {}, opts: {}, vars: {}, content: {} };
  let copyText = "";   // exactly what Copy code puts on the clipboard, rebuilt on every change
  // The paste-anywhere block: the component's files load from the library's public address,
  // so the block is short enough for every site builder and works without a code editor.
  const embedId = "uipeak-" + (a.tune?.name || "") + "-" + Math.random().toString(36).slice(2, 6);
  const canEmbed = !!a.tune?.embed && !UIPeakAccess.premium.has(a.id);   // free components only
  function embedCode(made) {
    const name = a.tune.name, url = CDN + "components/";
    const style = Object.entries({ ...themeVars(), ...mine.vars }).map(([k, v]) => `${k}: ${v}`).join("; ");
    const theme = stage.dataset.theme || document.body.dataset.theme || "light";
    const el = `document.getElementById("${embedId}")`;
    const init = made.init(el);
    const fns = made.imports || [init.match(/^\s*(\w+)\(/)[1]];   // a component can start with more than one function
    return `<!-- ${a.name} from UI Peak (${SITE}). Paste this whole block where it should appear. -->\n` +
      `<link rel="stylesheet" href="${url}tokens.embed.css">\n<link rel="stylesheet" href="${url}${name}/${name}.css">\n` +
      made.markup(`id="${embedId}" data-theme="${theme}"` + (style ? ` style="${style.replace(/"/g, "'")}"` : "")) +
      `\n<script type="module">\n  import { ${fns.join(", ")} } from "${url}${name}/${name}.js";\n  ${init}\n</` + `script>\n` +
      `<!-- Working in a code editor instead? Get the files with: npx github:${REPO} add ${name} --plain -->`;
  }
  const themeVars = () => {
    const out = {};
    if (mine.accent) { out["--ui-accent"] = mine.accent; out["--ui-on-accent"] = mine.on; }
    if (mine.font) out["--ui-font"] = mine.font;
    THEME.forEach((c) => { if (c.key in mine.theme) Object.assign(out, c.css(mine.theme[c.key]) || {}); });
    return out;
  };
  let painted = [];
  function paint() {
    if (!a.tune) return writeCode();
    const vars = { ...themeVars(), ...mine.vars };
    const els = [stage, ...$$("[data-demo]", stage)];
    els.forEach((el) => {
      painted.forEach((name) => el.style.removeProperty(name));
      Object.entries(vars).forEach(([name, value]) => el.style.setProperty(name, value));
    });
    painted = Object.keys(vars);
    writeCode();
  }
  function writeCode() {
    if (!a.tune) return usageCode();
    const made = a.tune.code({ variant: mine.variant, size: now.size, shape: now.shape, opts: mine.opts, vars: mine.vars, content: mine.content });
    if (canEmbed && made.markup) { copyText = embedCode(made); return; }   // one block that works pasted anywhere
    const theme = Object.entries({ ...themeVars(), ...mine.vars });
    copyText = `<!-- ${a.name} from UI Peak. Get the files with: npx github:${REPO} add ${a.tune.name} --plain -->\n` +
      (theme.length ? `<style>\n  :root {\n${theme.map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }\n</style>\n` : "") +
      `<link rel="stylesheet" href="tokens.css">\n<link rel="stylesheet" href="${a.tune.name}.css">\n\n` + made.html;
  }
  // Components without a code generator copy their usage file, with the look, size, ends and colour set as on the page.
  let usage = "";
  function usageCode() {
    if (!usage) return;
    const extra = (now.size !== "md" ? ` data-size="${now.size}"` : "") + (now.shape !== "pill" ? ` data-shape="${now.shape}"` : "");
    let text = usage.replace(/(<(?!!)[^>]*?)data-variant="(filled|bordered)"/g, (m, open) => `${open}data-variant="${mine.variant}"${extra}`);
    const vars = Object.entries(themeVars());
    if (vars.length) text = `<style>\n  :root {\n${vars.map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }\n</style>\n` + text;
    copyText = `<!-- ${a.name} from UI Peak. Get the files with: npx github:${REPO} add ${a.id} --plain -->\n` + text;
  }
  // "Copy as" shows which look will be copied: the other one is dimmed until you point at it.
  if (sharedOf(a).has("variant")) stage.dataset.copy = mine.variant;
  const ctx = { view, stage, sync: () => { sync(); paint(); } };
  a.setup?.(ctx);
  if ($(".states", view)) a.states($(".states", view), ctx);

  // The panel: accordion sections on wide screens, any number open at once. A dropdown on phones shows one.
  const ctrls = $(".ctrls", view) || document.createElement("aside"), pickSel = $(".grp-pick select", view) || document.createElement("select");
  const shown = () => $$(".grp", ctrls).filter((g) => { const h = g.parentElement.closest("[hidden]"); return !h || !ctrls.contains(h); });
  const isOpen = (g) => g.classList.contains("is-open");
  function setOpen(g, on) {
    if (!g) return;
    g.classList.toggle("is-open", on);
    $(".grp__head", g).setAttribute("aria-expanded", String(on));
    $(".grp__body", g).hidden = !on;
  }
  function syncPick() {
    const gs = shown(), first = gs.find(isOpen);
    pickSel.innerHTML = gs.map((g, i) => `<option value="${i}"${g === first ? " selected" : ""}>${$(".grp__head span", g).textContent}</option>`).join("");
  }
  ctrls.addEventListener("click", (e) => {
    const h = e.target.closest(".grp__head");
    if (h) { const g = h.closest(".grp"); setOpen(g, !isOpen(g)); return syncPick(); }
    // A style switch can show or hide sections: keep the dropdown in step.
    setTimeout(() => { if (!shown().some(isOpen)) setOpen(shown()[0], true); syncPick(); });
  });
  // The dropdown picks one section and shows only that one.
  pickSel.addEventListener("change", () => { const pick = shown()[+pickSel.value]; $$(".grp", ctrls).forEach((g) => setOpen(g, g === pick)); });
  setOpen(shown()[0], true); syncPick();

  // What has been changed: a count on each section and on Reset, and a mark on each changed row.
  $$(".seg[data-ctl], .fx-chips", ctrls).forEach((g) => { if (!g.dataset.def) g.dataset.def = Math.max(0, $$("button", g).findIndex((x) => x.getAttribute("aria-pressed") === "true")); });
  const resetBtn = $(".tune__reset", view);
  const changedIn = (root) => {
    let n = 0;
    $$(".seg[data-ctl], .fx-chips", root).forEach((g) => {
      const on = $$("button", g).findIndex((x) => x.getAttribute("aria-pressed") === "true") !== +g.dataset.def;
      g.closest(".fs")?.classList.toggle("is-changed", on); n += on;
    });
    $$(".fs:not(.fs--seg)", root).forEach((row) => {
      const el = $("input:not([type=color]), select, textarea", row), hex = $("[data-hex]", row);
      if (!el && !hex) return;
      const on = hex ? hex.textContent !== "Auto"
        : el.type === "checkbox" ? el.checked !== el.defaultChecked
        : el.tagName === "SELECT" ? el.selectedIndex !== Math.max(0, [...el.options].findIndex((o) => o.defaultSelected))
        : el.value !== el.defaultValue;
      row.classList.toggle("is-changed", on); n += on;
    });
    return n;
  };
  const recount = () => {
    let total = 0;
    shown().forEach((g) => { const n = changedIn(g), tag = $(".grp__n", g); total += n; if (tag) { tag.textContent = n || ""; tag.hidden = !n; } });
    resetBtn.hidden = !total; $("b", resetBtn).textContent = total || "";
  };
  ["input", "change", "click"].forEach((type) => ctrls.addEventListener(type, () => setTimeout(recount, 30)));
  // Reset puts every choice back, including the ones the component's own reset does not know about.
  resetBtn.addEventListener("click", () => {
    $$(".seg[data-ctl]:not(.pick)", ctrls).forEach((g) => { const all = $$("button", g), def = all[+g.dataset.def]; if (def && def.getAttribute("aria-pressed") !== "true") def.click(); });
    if (!a.tune) { $$(".pick button", view)[0]?.click(); }
    setTimeout(recount, 60);
  });
  // Double-click a slider to put just that one back.
  ctrls.addEventListener("dblclick", (e) => {
    const el = e.target.closest?.('.fs > input[type="range"]'); if (!el) return;
    el.value = el.defaultValue; el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // Hide the settings to give the component the whole screen.
  const togglePanel = () => { if (!BARE.has(a.id)) view.dataset.panel = view.dataset.panel === "closed" ? "" : "closed"; };
  if (BARE.has(a.id)) { view.dataset.panel = "closed"; view.dataset.bare = ""; }   // preview and Copy code only
  $$(".panel-x, .panel-open", view).forEach((b) => b.addEventListener("click", togglePanel));
  view.addEventListener("panel", togglePanel);
  setTimeout(recount, 0);

  // Colour: applies to this asset's page only. Text on top becomes black or white, whichever reads better.
  function setAccent(hex) {
    const props = ["--ui-accent", "--ui-on-accent"];
    const els = [view, stage];
    if (!hex) { mine.accent = mine.on = ""; els.forEach((el) => props.forEach((p) => el.style.removeProperty(p))); return paint(); }
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const on = 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "#FFFFFF" : "#000000";
    els.forEach((el) => { el.style.setProperty(props[0], hex); el.style.setProperty(props[1], on); });
    mine.accent = hex.toUpperCase(); mine.on = on;
    paint();
  }
  $('.pick input[type="color"]', view)?.addEventListener("input", (e) => {
    $$(".pick button", view).forEach((x) => x.setAttribute("aria-pressed", "false"));
    setAccent(e.target.value);
  });

  $$(".bar .seg", view).forEach((seg) => seg.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    $$("button", seg).forEach((x) => x.setAttribute("aria-pressed", String(x === btn)));
    const v = btn.dataset.v;
    switch (seg.dataset.ctl) {
      case "size": now.size = v; sync(); writeCode(); break;
      case "variant": mine.variant = v; stage.dataset.copy = v; writeCode(); break;
      case "shape": now.shape = v; sync(); writeCode(); break;
      case "width": now.width = v; stage.dataset.width = v; sync(); break;
      case "theme": stage.dataset.theme = v; stage.parentElement.dataset.theme = v; break;
      case "motion": v === "reduce" ? (stage.dataset.motion = "reduce") : delete stage.dataset.motion; break;
      case "colour": setAccent(v); break;
      default: a.onControl?.(seg.dataset.ctl, v, ctx);
    }
  }));

  // Make it yours: sliders write to the settings, the demo and the code follow.
  if (a.tune) {
    const tune = ctrls;   // every setting row lives in the panel (none for a bare component)
    const lists = { theme: THEME, var: a.tune.vars || [], opt: a.tune.options };
    tune.addEventListener("input", (e) => {
      const el = e.target, kind = el.dataset.kind;
      if (!kind) return;   // colour picker and effect rows have their own handlers
      if (kind === "content" || kind === "file") {
        const key = el.dataset.key;
        if (kind === "file") {
          if (!el.files[0]) return;
          mine.content[key + "Preview"] = URL.createObjectURL(el.files[0]);
          mine.content[key + "File"] = el.files[0].name;
        } else {
          mine.content[key] = el.value.trim();
          if (el.type === "url") { delete mine.content[key + "Preview"]; delete mine.content[key + "File"]; }
        }
        a.tune.fill(mine.content, ctx, key);
        return paint();
      }
      if (kind === "font") { mine.font = el.value; return paint(); }
      const c = lists[kind][+el.dataset.i];
      const value = c.toggle ? el.checked : +el.value;
      if (!c.toggle) el.nextElementSibling.textContent = (c.show || ((v) => v + (c.unit || "")))(value);
      const bag = kind === "theme" ? mine.theme : kind === "var" ? mine.vars : mine.opts;
      const key = c.key, stored = kind === "var" ? value + (c.unit || "") : value;
      value === c.def ? delete bag[key] : (bag[key] = stored);
      if (kind === "opt") a.tune.rebuild(mine.opts, ctx);
      paint();
    });
    $(".tune__reset", view).addEventListener("click", () => {
      $$("input[type=range][data-kind]", tune).forEach((el) => { const c = lists[el.dataset.kind][+el.dataset.i]; el.value = c.def; el.nextElementSibling.textContent = (c.show || ((v) => v + (c.unit || "")))(c.def); fsPaint(el); });
      $$("input[type=checkbox][data-kind]", tune).forEach((el) => { el.checked = !!lists.opt[+el.dataset.i].def; });
      const font = $('select[data-kind="font"]', tune); if (font) font.value = "";
      Object.assign(mine, { font: "", theme: {}, opts: {}, vars: {}, content: {} });
      $$('[data-kind="content"], [data-kind="file"]', tune).forEach((el) => {
        const c = a.tune.content.find((x) => x.key === el.dataset.key);
        el.value = c.def !== undefined ? c.def : el.tagName === "SELECT" ? c.options[0][0] : "";
      });
      a.tune.fill?.(mine.content, ctx);
      $$(".pick button", view).forEach((x, i) => x.setAttribute("aria-pressed", String(!i)));
      a.tune.rebuild(mine.opts, ctx);
      setAccent("");
    });
    writeCode();
  }

  // Components without settings copy their usage file as it is.
  if (!a.tune) view.addEventListener("open", () => {
    if (copyText) return;
    fetch(a.files[0].path).then((r) => (r.ok ? r.text() : "")).then((t) => { usage = t.trim(); usageCode(); }).catch(() => {});
  });
  // The one action on the page: copy the code, with every setting as it is now.
  actionButton($(".copy-code", view), async () => {
    if (a.tune) writeCode();   // picks up the stage's light or dark theme as it is now
    if (!copyText) throw new Error("Nothing to copy yet");
    await navigator.clipboard.writeText(a.copyTweak ? a.copyTweak(copyText) : copyText);
    recordCopy(a.id);   // counted only once the code is really on the clipboard
  }, { hold: 1400, spinnerDelay: 400 });
}

// Order on the page: these first, then the other Pro components, then the free ones.
const FIRST = ["liquid-carousel", "liquid-gallery", "wave-preloader", "magnetic-smear", "fire-cursor", "web-loader", "glass-tab-bar"];
const isPro = (a) => UIPeakAccess.premium.has(a.id);
const rest = assets.filter((a) => !FIRST.includes(a.id));
[...FIRST.map((id) => assets.find((a) => a.id === id)).filter(Boolean), ...rest.filter(isPro), ...rest.filter((a) => !isPro(a))].forEach(mount);

// Site theme: light by default, remembered on this device. Every demo stage follows it
// until someone picks a theme for that stage.
function setSite(v, save) {
  document.body.dataset.theme = v;
  stages.forEach((s) => { delete s.dataset.theme; delete s.parentElement.dataset.theme; });
  $$('[data-ctl="site"] button, [data-ctl="theme"] button').forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === v)));
  $$('.ctrls [data-ctl="theme"]').forEach((g) => (g.dataset.def = v === "dark" ? 1 : 0));   // the site theme is the starting point, not a change
  if (save) try { localStorage.setItem("ui-theme", v); } catch (e) {}
}
let saved = "light";
try { saved = localStorage.getItem("ui-theme") === "dark" ? "dark" : "light"; } catch (e) {}
setSite(saved);
$('[data-ctl="site"]').addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (btn) setSite(btn.dataset.v, true);
});

// Search. Pressing / jumps to it.
addEventListener("keydown", (e) => { if (e.key === "/" && !document.body.hasAttribute("data-play") && !e.target.closest("input, textarea, [contenteditable]")) { e.preventDefault(); $("#q").focus(); } });
const cards = $$(".asset");
$("#total").textContent = cards.length;
$("#q").addEventListener("input", (e) => {
  const words = e.target.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let shown = 0;
  cards.forEach((c) => {
    const hit = words.every((w) => c.dataset.words.includes(w));
    c.hidden = !hit;
    if (hit) shown++;
  });
  $("#none").hidden = shown > 0;
});
actionButton($("#clear"), async () => {
  $("#q").value = "";
  $("#q").dispatchEvent(new Event("input"));
  $("#q").focus();
}, { hold: 0 });

// Which page is open. Going back to the list returns you to where you were.
const views = $$('[id^="view-"]');
const kept = {};
function route(first) {
  const view = views.find((v) => v.id === "view-" + location.hash.slice(1)) || views[0];
  const from = views.find((v) => !v.hidden);
  if (from && first !== true) kept[from.id] = scrollY;
  views.forEach((v) => (v.hidden = v !== view));
  document.body.toggleAttribute("data-play", view !== views[0]);   // component pages are one full screen, with no site header
  view.dispatchEvent(new Event("open"));
  if (first === true) return;
  scrollTo(0, view === views[0] ? kept[view.id] || 0 : 0);
  $("h1", view).focus({ preventScroll: true });
}
addEventListener("hashchange", route);
route(true);
$("#skip").addEventListener("click", (e) => {
  e.preventDefault();
  $("h1", views.find((v) => !v.hidden)).focus();
});

// The preview sticks just under the site header, whatever height the header has on this screen.
const topBar = $(".top");
if (topBar) new ResizeObserver(() => document.documentElement.style.setProperty("--top-h", topBar.offsetHeight + "px")).observe(topBar);


// Keys on a component page: C copies the code, R resets, S shows or hides the settings.
addEventListener("keydown", (e) => {
  if (!document.body.hasAttribute("data-play") || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.target.closest?.("input, textarea, select, [contenteditable], dialog, [popover], .stage")) return;
  const view = views.find((v) => !v.hidden), key = e.key.toLowerCase();
  if (key === "c") $(".copy-code", view)?.click();
  else if (key === "r") { const r = $(".tune__reset", view); if (r && !r.hidden) r.click(); }
  else if (key === "s") view.dispatchEvent(new Event("panel"));
});
