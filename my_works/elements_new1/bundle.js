(() => {
"use strict";
const __defs = {}, __cache = {};
function __req(id) { if (__cache[id]) return __cache[id].exports; const module = __cache[id] = { exports: {} }; __defs[id](module, module.exports, (s) => __req(__res(id, s))); return module.exports; }
function __res(from, spec) { const parts = from.split('/'); parts.pop(); for (const p of spec.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); } return parts.join('/'); }
__defs["embed.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Lets the UI Peak website show this library inside its own layout.
//   ?embed=grid         the component grid only, in the site's card style
//   ?embed=page#<id>    one component page: preview, controls, Copy code
// Without ?embed the library works as before.
const access_js_1 = require("./access.js");
const copies_js_1 = require("./copies.js");
const mode = new URLSearchParams(location.search).get("embed");
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tell = (type, data = {}) => { if (parent !== window)
    parent.postMessage({ type: "uipeak:" + type, ...data }, "*"); };
const pro = () => Object.assign(document.createElement("span"), { className: "pro", textContent: "Pro", title: "Premium component" });
// A premium component that is free for a limited time gets a badge saying until when.
const free = (id, long) => Object.assign(document.createElement("span"), { className: "pro pro--free", textContent: long ? "Free for a limited time" : "Limited time", title: "Normally a Pro component. Free to copy for a limited time." });
const freeNow = (id) => !!(access_js_1.UIPeakAccess.freeNow && access_js_1.UIPeakAccess.freeNow(id));
// Like and share on each card.
// Likes are remembered in this browser. Every like, unlike and share is also reported to the website
// ("uipeak:track"), which can store it privately. Nothing is counted or shown publicly.
const SITE = "https://uipeak.io";
const LIKED = "uipeak:liked";
const liked = new Set((() => { try {
    return JSON.parse(localStorage.getItem(LIKED) || "[]");
}
catch {
    return [];
} })());
const saveLiked = () => { try {
    localStorage.setItem(LIKED, JSON.stringify([...liked]));
}
catch { } };
const shareUrl = (id) => `${SITE}/component?c=${encodeURIComponent(id)}&utm_source=share&utm_medium=card&utm_content=${encodeURIComponent(id)}`;
const HEART = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.6-4.5-7.6-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.6 2.7c0 5.7-7.6 10.2-7.6 10.2Z"/></svg>`;
const SHARE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>`;
function actions(card, item) {
    const box = document.createElement("div");
    box.className = "acts";
    box.innerHTML = `<button type="button" class="act act--like" aria-label="Like ${item.name}" aria-pressed="${liked.has(item.id)}">${HEART}</button>`
        + `<button type="button" class="act act--share" aria-label="Share ${item.name}">${SHARE}</button>`
        + `<span class="act-note" role="status" aria-live="polite"></span>`;
    const [like, share] = $$("button", box), note = $(".act-note", box);
    let t;
    const say = (text) => { note.textContent = text; box.dataset.note = "on"; clearTimeout(t); t = setTimeout(() => { delete box.dataset.note; }, 1600); };
    // The buttons sit on the preview tile, which opens the component: keep their clicks to themselves.
    for (const ev of ["click", "pointerdown"])
        box.addEventListener(ev, (e) => e.stopPropagation());
    like.addEventListener("click", () => {
        const on = !liked.has(item.id);
        on ? liked.add(item.id) : liked.delete(item.id);
        saveLiked();
        like.setAttribute("aria-pressed", String(on));
        if (on) {
            like.classList.remove("pop");
            void like.offsetWidth;
            like.classList.add("pop");
        }
        tell("track", { event: on ? "like" : "unlike", id: item.id });
    });
    share.addEventListener("click", async () => {
        const url = shareUrl(item.id), title = `${item.name} · UI Peak`;
        if (navigator.share && matchMedia("(pointer: coarse)").matches) {
            try {
                await navigator.share({ title, url });
                tell("track", { event: "share", id: item.id, via: "system" });
                return;
            }
            catch (err) {
                if (err?.name === "AbortError")
                    return;
            } // cancelled, or not allowed here: fall back to copying
        }
        try {
            await navigator.clipboard.writeText(url);
            say("Link copied");
            tell("track", { event: "share", id: item.id, via: "copy" });
        }
        catch {
            tell("share", { id: item.id, url, title });
        } // the website copies it instead
    });
    $(".asset-prev", card).append(box);
}
// How many times each component has been copied, as a quiet line under its name.
// The numbers are real (see copies.js) and refresh every two minutes while the grid is on screen.
// A component below the minimum in waitlist.json shows no line yet, rather than a small number.
const COPY_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.25" y="5.25" width="8" height="8" rx="2"/><path d="M10.75 5.25V4.5a1.75 1.75 0 0 0-1.75-1.75H4.5A1.75 1.75 0 0 0 2.75 4.5V9a1.75 1.75 0 0 0 1.75 1.75h.75"/></svg>`;
const copyLines = new Map(); // kept apart from the items, which are posted to the website and must stay plain data
function copiesLine(card, item) {
    const line = document.createElement("p");
    line.className = "asset-copies";
    line.dataset.empty = "";
    line.innerHTML = `${COPY_ICON}<span></span>`;
    $(".asset-body", card).after(line);
    copyLines.set(item.id, line);
}
async function showCopies(items) {
    const min = await (0, copies_js_1.copyMinimum)();
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0;
    const paint = (copies) => {
        // Once any card shows a count, every card keeps the line's space, so names stay level across a row.
        document.documentElement.toggleAttribute("data-copies", items.some((i) => (Number(copies[i.id]) || 0) >= min));
        for (const item of items) {
            const n = Math.max(0, Math.floor(Number(copies[item.id]) || 0)), line = copyLines.get(item.id), text = $("span", line);
            if (n < min) {
                line.dataset.empty = "";
                continue;
            }
            const label = `${(0, copies_js_1.short)(n)} ${n === 1 ? "copy" : "copies"}`;
            if (text.textContent === label)
                continue;
            const first = "empty" in line.dataset;
            text.textContent = label;
            delete line.dataset.empty;
            line.title = `Code copied ${n.toLocaleString("en-US")} ${n === 1 ? "time" : "times"}`;
            line.setAttribute("aria-label", line.title);
            if (!first && !calm.matches) {
                line.classList.remove("tick");
                void line.offsetWidth;
                line.classList.add("tick");
            }
        }
        tell("height", { height: Math.ceil($("#view-library").getBoundingClientRect().height) });
    };
    const load = async () => {
        clearTimeout(timer);
        if (!document.hidden) {
            const copies = await (0, copies_js_1.loadCopies)();
            if (copies)
                paint(copies);
        }
        timer = setTimeout(load, 120000);
    };
    addEventListener("visibilitychange", () => { if (!document.hidden)
        load(); });
    load();
}
// The website's theme. It arrives in the address (?theme=dark) and again whenever someone flips it ("uipeak:theme").
function setTheme(v) {
    v = v === "dark" ? "dark" : "light";
    document.documentElement.dataset.site = v;
    document.documentElement.style.colorScheme = v;
    const btn = $(`[data-ctl="site"] button[data-v="${v}"]`);
    if (btn)
        btn.click();
    else
        document.body.dataset.theme = v;
}
if (mode) {
    document.documentElement.dataset.embed = mode;
    const first = new URLSearchParams(location.search).get("theme");
    addEventListener("message", (e) => { const m = e.data || {}; if (m.type === "uipeak:theme")
        setTheme(m.theme); });
    addEventListener("load", () => { if (first)
        setTheme(first); (mode === "page" ? page : grid)(); });
}
function grid() {
    const cards = $$("#grid .card");
    const items = cards.map((card) => {
        const link = $("h3 a", card), id = link.hash.slice(1), premium = access_js_1.UIPeakAccess.isPremium(id);
        card.dataset.id = id;
        card.dataset.category = $(".asset-cat", card).textContent.trim();
        if (premium)
            $(".asset-body", card).append(pro());
        else if (freeNow(id))
            $(".asset-body", card).append(free(id));
        const item = { id, name: link.textContent.trim(), category: card.dataset.category, words: card.dataset.words, premium };
        actions(card, item);
        copiesLine(card, item);
        return item;
    });
    showCopies(items);
    const ids = new Set(items.map((i) => i.id));
    let query = "", category = "All";
    function filter() {
        const q = $("#q");
        q.value = query;
        q.dispatchEvent(new Event("input")); // the library's own search does the matching
        let shown = 0;
        cards.forEach((c) => {
            if (category !== "All" && c.dataset.category !== category)
                c.hidden = true;
            if (!c.hidden)
                shown++;
        });
        $("#none").hidden = shown > 0;
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const counts = { All: 0 };
        cards.forEach((c) => {
            if (!words.every((w) => c.dataset.words.includes(w)))
                return;
            counts.All++;
            counts[c.dataset.category] = (counts[c.dataset.category] || 0) + 1;
        });
        tell("count", { shown, total: cards.length, counts });
    }
    addEventListener("message", (e) => {
        const m = e.data || {};
        if (m.type === "uipeak:search") {
            query = String(m.query || "");
            category = m.category || "All";
            filter();
        }
    });
    $("#clear")?.addEventListener("click", () => { query = ""; category = "All"; tell("clear"); filter(); });
    // A card opens its page on the website, not inside this frame.
    addEventListener("hashchange", () => {
        const id = location.hash.slice(1);
        if (!ids.has(id))
            return;
        tell("open", { id });
        history.replaceState(null, "", location.pathname + location.search);
        dispatchEvent(new HashChangeEvent("hashchange")); // lets the library go back to its grid
    });
    addEventListener("keydown", (e) => {
        if (e.key === "/" && !e.target.closest("input, textarea, [contenteditable]")) {
            e.preventDefault();
            e.stopImmediatePropagation();
            tell("focus-search");
        }
    }, true);
    const size = () => tell("height", { height: Math.ceil($("#view-library").getBoundingClientRect().height) });
    new ResizeObserver(size).observe($("#view-library"));
    tell("ready", { items });
    filter();
    size();
}
function page() {
    const id = location.hash.slice(1);
    const view = document.getElementById("view-" + id);
    if (!view) {
        tell("missing", { id });
        return;
    }
    const title = $("h1", view), badge = pro();
    const mark = () => { const p = access_js_1.UIPeakAccess.isPremium(id, view); if (p && !badge.isConnected)
        title.after(badge); if (!p)
        badge.remove(); return p; };
    mark();
    if (freeNow(id))
        title.after(free(id, true));
    view.addEventListener("click", () => setTimeout(mark), true);
    // Premium: Copy code asks the access module first. Free: nothing changes.
    let allowed = false;
    view.addEventListener("click", async (e) => {
        const btn = e.target.closest?.(".copy-code");
        if (!btn || allowed || !access_js_1.UIPeakAccess.isPremium(id, view))
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (await access_js_1.UIPeakAccess.canCopy(id)) {
            allowed = true;
            btn.click();
            allowed = false;
        }
        else
            tell("premium", { id, name: title.textContent.trim() });
    }, true);
    // "Back" returns to the website's library.
    addEventListener("hashchange", () => {
        if (location.hash.slice(1) === id)
            return;
        tell("back");
        history.replaceState(null, "", location.pathname + location.search + "#" + id);
        dispatchEvent(new HashChangeEvent("hashchange"));
    });
    tell("ready", { id, name: title.textContent.trim(), premium: mark() });
}

};
__defs["access.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UIPeakAccess = void 0;
// UI Peak access control. This is the ONE place that decides who may copy code.
//
// Today (early access): free components copy straight away; premium ones always
// send the visitor to "Get early access".
// Later (subscriptions): replace canCopy() with a real check, for example a call to
// your backend that returns true for a signed-in subscriber. Nothing else changes.
exports.UIPeakAccess = {
    // Premium components, by id.
    premium: new Set(["web-loader", "magnetic-smear", "fire-cursor", "glass-tab-bar", "smart-field", "carousel", "dialog", "toast", "wave-preloader", "dither-hero", "liquid-carousel"]),
    // Premium components that are free for a limited time: id and the moment the offer ends.
    // After that moment the component is premium again by itself. Remove the line to end an offer early.
    freeUntil: { "magnetic-smear": "2026-12-04T23:59:59+05:30" },
    freeNow(id) { const t = this.freeUntil[id]; return !!t && Date.now() < Date.parse(t); },
    // Premium looks inside otherwise free components: [control key, value].
    premiumStyles: [["effect", "ascii"]],
    isPremium(id, view) {
        if (this.premium.has(id) && !this.freeNow(id))
            return true;
        return !!view && this.premiumStyles.some(([key, value]) => view.querySelector(`[data-ctl="${key}"] [data-v="${value}"][aria-pressed="true"]`));
    },
    // Return true when this visitor may copy premium code.
    async canCopy(id) {
        return false;
    },
};

};
__defs["copies.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordCopy = recordCopy;
exports.loadCopies = loadCopies;
exports.copyMinimum = copyMinimum;
exports.short = short;
// Local copy: the original counted copies on a remote server. Counting is switched off here,
// so these keep the same exports and do nothing over the network.
async function recordCopy(id) { return false; }
async function loadCopies() { return null; }
async function copyMinimum() { return 1; }
// 7 -> "7", 1234 -> "1.2K", 12500 -> "12.5K", 1_500_000 -> "1.5M"
function short(n) {
    if (n < 1000)
        return String(n);
    const [d, s] = n < 1e6 ? [1e3, "K"] : [1e6, "M"];
    const v = n / d;
    return (v < 100 ? Math.floor(v * 10) / 10 : Math.floor(v)).toString().replace(/\.0$/, "") + s;
}

};
__defs["site.js"] = function (module, exports, require) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const liquid_js_1 = require("./components/liquid.js");
const access_js_1 = require("./access.js");
const copies_js_1 = require("./copies.js");
const action_button_js_1 = require("./components/action-button/action-button.js");
const demo_js_1 = __importDefault(require("./components/action-button/demo.js"));
const demo_js_2 = __importDefault(require("./components/segmented/demo.js"));
const demo_js_3 = __importDefault(require("./components/password-field/demo.js"));
const demo_js_4 = __importDefault(require("./components/tabs/demo.js"));
const demo_js_5 = __importDefault(require("./components/switch/demo.js"));
const demo_js_6 = __importDefault(require("./components/accordion/demo.js"));
const demo_js_7 = __importDefault(require("./components/range/demo.js"));
const demo_js_8 = __importDefault(require("./components/hold-confirm/demo.js"));
const demo_js_9 = __importDefault(require("./components/quantity/demo.js"));
const demo_js_10 = __importDefault(require("./components/chips/demo.js"));
const demo_js_11 = __importDefault(require("./components/popover/demo.js"));
const demo_js_12 = __importDefault(require("./components/select/demo.js"));
const demo_js_13 = __importDefault(require("./components/otp/demo.js"));
const demo_js_14 = __importDefault(require("./components/check/demo.js"));
const demo_js_15 = __importDefault(require("./components/command/demo.js"));
const demo_js_16 = __importDefault(require("./components/tooltip/demo.js"));
const demo_js_17 = __importDefault(require("./components/liquid-gallery/demo.js"));
// Add each approved asset here. Everything else on the site is built from this list.
const assets = [demo_js_1.default, demo_js_2.default, demo_js_3.default, demo_js_4.default, demo_js_5.default, demo_js_6.default, demo_js_7.default, demo_js_8.default, demo_js_9.default, demo_js_10.default, demo_js_11.default, demo_js_12.default, demo_js_13.default, demo_js_14.default, demo_js_15.default, demo_js_16.default, demo_js_17.default];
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
const rangeCtl = (kind, c, i) => `<label class="fs" style="--p:${(c.def - c.min) / (c.max - c.min)}"><span class="fs__name">${c.label}</span><input type="range" data-kind="${kind}" data-i="${i}" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.def}"><output>${(c.show || ((v) => v + (c.unit || "")))(c.def)}</output></label>`;
const fsPaint = (el) => el.parentElement?.style.setProperty("--p", (el.value - el.min) / (el.max - el.min));
document.addEventListener("input", (e) => { if (e.target.matches?.(".fs > input[type=range]"))
    fsPaint(e.target); });
// A group of rows under an uppercase heading that folds away.
// One accordion section. Only one is open at a time, so the whole panel always fits on screen.
let grpN = 0;
const CHEV = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>`;
const grp = (title, body, cls = "") => {
    const id = "grp-" + ++grpN;
    return `<section class="grp ${cls}"><h2 class="grp__h"><button class="grp__head" type="button" aria-expanded="false" aria-controls="${id}"><span>${title}</span><i class="grp__n" hidden></i>${CHEV}</button></h2><div class="grp__body" id="${id}" role="region" aria-label="${title}" hidden>${body}</div></section>`;
};
// Long lists are split so no section is ever taller than the screen allows.
const chunks = (rows, size) => rows.reduce((out, r, i) => (i % size ? out[out.length - 1].push(r) : out.push([r]), out), []);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const SWATCHES = [["", "Black and white", "linear-gradient(135deg,#111 50%,#fff 50%)"], ["#2447F0", "Blue"], ["#0E7A4E", "Green"], ["#E5484D", "Red"], ["#F5B800", "Yellow"]];
const segCtl = (key, label, options) => `<div class="ctl fs fs--seg"><span class="fs__name">${label}</span><div class="seg" role="group" aria-label="${label}" data-ctl="${key}">` +
    options.map(([v, text, on]) => `<button type="button" data-v="${v}"${on ? ' aria-pressed="true"' : ""}>${text}</button>`).join("") + "</div></div>";
// Style cards: a picture of each choice with its name under it.
const cardCtl = (key, label, options) => `<div class="seg cards" role="group" aria-label="${label}" data-ctl="${key}">` +
    options.map(([v, text, on, pic]) => `<button type="button" data-v="${v}"${on ? ' aria-pressed="true"' : ""}><span class="cards__pic">${pic || ""}</span><span>${text}</span></button>`).join("") + "</div>";
// Shared settings and the components they really change. Each was tested: it must change the preview and the
// copied code. A component not listed here takes them all; [] means none.
const SHARED_ALL = ["variant", "shape", "size", "r", "h", "border", "speed", "colour", "font"];
const SHARED = {
    "action-button": SHARED_ALL.filter((k) => k !== "border"), // the button draws its own outline
    "range-slider": SHARED_ALL.filter((k) => k !== "speed"), // its motion is physics, not timed
    "toast": SHARED_ALL.filter((k) => k !== "shape" && k !== "size"),
    "quantity-stepper": SHARED_ALL.filter((k) => k !== "border"), // its parts have no outline to thicken
    "web-loader": ["colour"], // has its own size and motion settings
    "fire-cursor": [],
    "magnetic-smear": [],
    "glass-tab-bar": [], // has its own glass and motion settings
    "wave-preloader": [], // has its own style, paper and motion settings
    "liquid-carousel": [], // has its own lens and motion settings
    "liquid-gallery": [], // has its own glass, motion and picture settings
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
      ${a.tune?.embed && !access_js_1.UIPeakAccess.premium.has(a.id) ? pasteHelp(a) : ""}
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
    (0, liquid_js_1.cursorLight)(card.querySelector(".asset-prev"), { gloss: 0.9, size: 220, reach: 60 });
    card.querySelector(".asset-prev").addEventListener("click", (e) => { if (e.isTrusted)
        location.hash = a.id; }); // the tile is a way in; its own demo clicks are not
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
        if (on && !timer)
            timer = setInterval(() => step(count++), every);
        if (!on && timer) {
            clearInterval(timer);
            timer = 0;
            pause?.();
        }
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
    let copyText = ""; // exactly what Copy code puts on the clipboard, rebuilt on every change
    // The paste-anywhere block: the component's files load from the library's public address,
    // so the block is short enough for every site builder and works without a code editor.
    const embedId = "uipeak-" + (a.tune?.name || "") + "-" + Math.random().toString(36).slice(2, 6);
    const canEmbed = !!a.tune?.embed && !access_js_1.UIPeakAccess.premium.has(a.id); // free components only
    function embedCode(made) {
        const name = a.tune.name, url = CDN + "components/";
        const style = Object.entries({ ...themeVars(), ...mine.vars }).map(([k, v]) => `${k}: ${v}`).join("; ");
        const theme = stage.dataset.theme || document.body.dataset.theme || "light";
        const el = `document.getElementById("${embedId}")`;
        const init = made.init(el);
        const fns = made.imports || [init.match(/^\s*(\w+)\(/)[1]]; // a component can start with more than one function
        return `<!-- ${a.name} from UI Peak (${SITE}). Paste this whole block where it should appear. -->\n` +
            `<link rel="stylesheet" href="${url}tokens.embed.css">\n<link rel="stylesheet" href="${url}${name}/${name}.css">\n` +
            made.markup(`id="${embedId}" data-theme="${theme}"` + (style ? ` style="${style.replace(/"/g, "'")}"` : "")) +
            `\n<script type="module">\n  import { ${fns.join(", ")} } from "${url}${name}/${name}.js";\n  ${init}\n</` + `script>\n` +
            `<!-- Working in a code editor instead? Get the files with: npx github:${REPO} add ${name} --plain -->`;
    }
    const themeVars = () => {
        const out = {};
        if (mine.accent) {
            out["--ui-accent"] = mine.accent;
            out["--ui-on-accent"] = mine.on;
        }
        if (mine.font)
            out["--ui-font"] = mine.font;
        THEME.forEach((c) => { if (c.key in mine.theme)
            Object.assign(out, c.css(mine.theme[c.key]) || {}); });
        return out;
    };
    let painted = [];
    function paint() {
        if (!a.tune)
            return writeCode();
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
        if (!a.tune)
            return usageCode();
        const made = a.tune.code({ variant: mine.variant, size: now.size, shape: now.shape, opts: mine.opts, vars: mine.vars, content: mine.content });
        if (canEmbed && made.markup) {
            copyText = embedCode(made);
            return;
        } // one block that works pasted anywhere
        const theme = Object.entries({ ...themeVars(), ...mine.vars });
        copyText = `<!-- ${a.name} from UI Peak. Get the files with: npx github:${REPO} add ${a.tune.name} --plain -->\n` +
            (theme.length ? `<style>\n  :root {\n${theme.map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }\n</style>\n` : "") +
            `<link rel="stylesheet" href="tokens.css">\n<link rel="stylesheet" href="${a.tune.name}.css">\n\n` + made.html;
    }
    // Components without a code generator copy their usage file, with the look, size, ends and colour set as on the page.
    let usage = "";
    function usageCode() {
        if (!usage)
            return;
        const extra = (now.size !== "md" ? ` data-size="${now.size}"` : "") + (now.shape !== "pill" ? ` data-shape="${now.shape}"` : "");
        let text = usage.replace(/(<(?!!)[^>]*?)data-variant="(filled|bordered)"/g, (m, open) => `${open}data-variant="${mine.variant}"${extra}`);
        const vars = Object.entries(themeVars());
        if (vars.length)
            text = `<style>\n  :root {\n${vars.map(([k, v]) => `    ${k}: ${v};`).join("\n")}\n  }\n</style>\n` + text;
        copyText = `<!-- ${a.name} from UI Peak. Get the files with: npx github:${REPO} add ${a.id} --plain -->\n` + text;
    }
    // "Copy as" shows which look will be copied: the other one is dimmed until you point at it.
    if (sharedOf(a).has("variant"))
        stage.dataset.copy = mine.variant;
    const ctx = { view, stage, sync: () => { sync(); paint(); } };
    a.setup?.(ctx);
    if ($(".states", view))
        a.states($(".states", view), ctx);
    // The panel: accordion sections on wide screens, any number open at once. A dropdown on phones shows one.
    const ctrls = $(".ctrls", view) || document.createElement("aside"), pickSel = $(".grp-pick select", view) || document.createElement("select");
    const shown = () => $$(".grp", ctrls).filter((g) => { const h = g.parentElement.closest("[hidden]"); return !h || !ctrls.contains(h); });
    const isOpen = (g) => g.classList.contains("is-open");
    function setOpen(g, on) {
        if (!g)
            return;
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
        if (h) {
            const g = h.closest(".grp");
            setOpen(g, !isOpen(g));
            return syncPick();
        }
        // A style switch can show or hide sections: keep the dropdown in step.
        setTimeout(() => { if (!shown().some(isOpen))
            setOpen(shown()[0], true); syncPick(); });
    });
    // The dropdown picks one section and shows only that one.
    pickSel.addEventListener("change", () => { const pick = shown()[+pickSel.value]; $$(".grp", ctrls).forEach((g) => setOpen(g, g === pick)); });
    setOpen(shown()[0], true);
    syncPick();
    // What has been changed: a count on each section and on Reset, and a mark on each changed row.
    $$(".seg[data-ctl], .fx-chips", ctrls).forEach((g) => { if (!g.dataset.def)
        g.dataset.def = Math.max(0, $$("button", g).findIndex((x) => x.getAttribute("aria-pressed") === "true")); });
    const resetBtn = $(".tune__reset", view);
    const changedIn = (root) => {
        let n = 0;
        $$(".seg[data-ctl], .fx-chips", root).forEach((g) => {
            const on = $$("button", g).findIndex((x) => x.getAttribute("aria-pressed") === "true") !== +g.dataset.def;
            g.closest(".fs")?.classList.toggle("is-changed", on);
            n += on;
        });
        $$(".fs:not(.fs--seg)", root).forEach((row) => {
            const el = $("input:not([type=color]), select, textarea", row), hex = $("[data-hex]", row);
            if (!el && !hex)
                return;
            const on = hex ? hex.textContent !== "Auto"
                : el.type === "checkbox" ? el.checked !== el.defaultChecked
                    : el.tagName === "SELECT" ? el.selectedIndex !== Math.max(0, [...el.options].findIndex((o) => o.defaultSelected))
                        : el.value !== el.defaultValue;
            row.classList.toggle("is-changed", on);
            n += on;
        });
        return n;
    };
    const recount = () => {
        let total = 0;
        shown().forEach((g) => { const n = changedIn(g), tag = $(".grp__n", g); total += n; if (tag) {
            tag.textContent = n || "";
            tag.hidden = !n;
        } });
        resetBtn.hidden = !total;
        $("b", resetBtn).textContent = total || "";
    };
    ["input", "change", "click"].forEach((type) => ctrls.addEventListener(type, () => setTimeout(recount, 30)));
    // Reset puts every choice back, including the ones the component's own reset does not know about.
    resetBtn.addEventListener("click", () => {
        $$(".seg[data-ctl]:not(.pick)", ctrls).forEach((g) => { const all = $$("button", g), def = all[+g.dataset.def]; if (def && def.getAttribute("aria-pressed") !== "true")
            def.click(); });
        if (!a.tune) {
            $$(".pick button", view)[0]?.click();
        }
        setTimeout(recount, 60);
    });
    // Double-click a slider to put just that one back.
    ctrls.addEventListener("dblclick", (e) => {
        const el = e.target.closest?.('.fs > input[type="range"]');
        if (!el)
            return;
        el.value = el.defaultValue;
        el.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Hide the settings to give the component the whole screen.
    const togglePanel = () => { if (!BARE.has(a.id))
        view.dataset.panel = view.dataset.panel === "closed" ? "" : "closed"; };
    if (BARE.has(a.id)) {
        view.dataset.panel = "closed";
        view.dataset.bare = "";
    } // preview and Copy code only
    $$(".panel-x, .panel-open", view).forEach((b) => b.addEventListener("click", togglePanel));
    view.addEventListener("panel", togglePanel);
    setTimeout(recount, 0);
    // Colour: applies to this asset's page only. Text on top becomes black or white, whichever reads better.
    function setAccent(hex) {
        const props = ["--ui-accent", "--ui-on-accent"];
        const els = [view, stage];
        if (!hex) {
            mine.accent = mine.on = "";
            els.forEach((el) => props.forEach((p) => el.style.removeProperty(p)));
            return paint();
        }
        const [r, g, b] = [1, 3, 5].map((i) => {
            const c = parseInt(hex.slice(i, i + 2), 16) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const on = 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "#FFFFFF" : "#000000";
        els.forEach((el) => { el.style.setProperty(props[0], hex); el.style.setProperty(props[1], on); });
        mine.accent = hex.toUpperCase();
        mine.on = on;
        paint();
    }
    $('.pick input[type="color"]', view)?.addEventListener("input", (e) => {
        $$(".pick button", view).forEach((x) => x.setAttribute("aria-pressed", "false"));
        setAccent(e.target.value);
    });
    $$(".bar .seg", view).forEach((seg) => seg.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn)
            return;
        $$("button", seg).forEach((x) => x.setAttribute("aria-pressed", String(x === btn)));
        const v = btn.dataset.v;
        switch (seg.dataset.ctl) {
            case "size":
                now.size = v;
                sync();
                writeCode();
                break;
            case "variant":
                mine.variant = v;
                stage.dataset.copy = v;
                writeCode();
                break;
            case "shape":
                now.shape = v;
                sync();
                writeCode();
                break;
            case "width":
                now.width = v;
                stage.dataset.width = v;
                sync();
                break;
            case "theme":
                stage.dataset.theme = v;
                stage.parentElement.dataset.theme = v;
                break;
            case "motion":
                v === "reduce" ? (stage.dataset.motion = "reduce") : delete stage.dataset.motion;
                break;
            case "colour":
                setAccent(v);
                break;
            default: a.onControl?.(seg.dataset.ctl, v, ctx);
        }
    }));
    // Make it yours: sliders write to the settings, the demo and the code follow.
    if (a.tune) {
        const tune = ctrls; // every setting row lives in the panel (none for a bare component)
        const lists = { theme: THEME, var: a.tune.vars || [], opt: a.tune.options };
        tune.addEventListener("input", (e) => {
            const el = e.target, kind = el.dataset.kind;
            if (!kind)
                return; // colour picker and effect rows have their own handlers
            if (kind === "content" || kind === "file") {
                const key = el.dataset.key;
                if (kind === "file") {
                    if (!el.files[0])
                        return;
                    mine.content[key + "Preview"] = URL.createObjectURL(el.files[0]);
                    mine.content[key + "File"] = el.files[0].name;
                }
                else {
                    mine.content[key] = el.value.trim();
                    if (el.type === "url") {
                        delete mine.content[key + "Preview"];
                        delete mine.content[key + "File"];
                    }
                }
                a.tune.fill(mine.content, ctx, key);
                return paint();
            }
            if (kind === "font") {
                mine.font = el.value;
                return paint();
            }
            const c = lists[kind][+el.dataset.i];
            const value = c.toggle ? el.checked : +el.value;
            if (!c.toggle)
                el.nextElementSibling.textContent = (c.show || ((v) => v + (c.unit || "")))(value);
            const bag = kind === "theme" ? mine.theme : kind === "var" ? mine.vars : mine.opts;
            const key = c.key, stored = kind === "var" ? value + (c.unit || "") : value;
            value === c.def ? delete bag[key] : (bag[key] = stored);
            if (kind === "opt")
                a.tune.rebuild(mine.opts, ctx);
            paint();
        });
        $(".tune__reset", view).addEventListener("click", () => {
            $$("input[type=range][data-kind]", tune).forEach((el) => { const c = lists[el.dataset.kind][+el.dataset.i]; el.value = c.def; el.nextElementSibling.textContent = (c.show || ((v) => v + (c.unit || "")))(c.def); fsPaint(el); });
            $$("input[type=checkbox][data-kind]", tune).forEach((el) => { el.checked = !!lists.opt[+el.dataset.i].def; });
            const font = $('select[data-kind="font"]', tune);
            if (font)
                font.value = "";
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
    if (!a.tune)
        view.addEventListener("open", () => {
            if (copyText)
                return;
            fetch(a.files[0].path).then((r) => (r.ok ? r.text() : "")).then((t) => { usage = t.trim(); usageCode(); }).catch(() => { });
        });
    // The one action on the page: copy the code, with every setting as it is now.
    (0, action_button_js_1.actionButton)($(".copy-code", view), async () => {
        if (a.tune)
            writeCode(); // picks up the stage's light or dark theme as it is now
        if (!copyText)
            throw new Error("Nothing to copy yet");
        await navigator.clipboard.writeText(a.copyTweak ? a.copyTweak(copyText) : copyText);
        (0, copies_js_1.recordCopy)(a.id); // counted only once the code is really on the clipboard
    }, { hold: 1400, spinnerDelay: 400 });
}
// Order on the page: these first, then the other Pro components, then the free ones.
const FIRST = ["liquid-carousel", "liquid-gallery", "wave-preloader", "magnetic-smear", "fire-cursor", "web-loader", "glass-tab-bar"];
const isPro = (a) => access_js_1.UIPeakAccess.premium.has(a.id);
const rest = assets.filter((a) => !FIRST.includes(a.id));
[...FIRST.map((id) => assets.find((a) => a.id === id)).filter(Boolean), ...rest.filter(isPro), ...rest.filter((a) => !isPro(a))].forEach(mount);
// Site theme: light by default, remembered on this device. Every demo stage follows it
// until someone picks a theme for that stage.
function setSite(v, save) {
    document.body.dataset.theme = v;
    stages.forEach((s) => { delete s.dataset.theme; delete s.parentElement.dataset.theme; });
    $$('[data-ctl="site"] button, [data-ctl="theme"] button').forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.v === v)));
    $$('.ctrls [data-ctl="theme"]').forEach((g) => (g.dataset.def = v === "dark" ? 1 : 0)); // the site theme is the starting point, not a change
    if (save)
        try {
            localStorage.setItem("ui-theme", v);
        }
        catch (e) { }
}
let saved = "light";
try {
    saved = localStorage.getItem("ui-theme") === "dark" ? "dark" : "light";
}
catch (e) { }
setSite(saved);
$('[data-ctl="site"]').addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (btn)
        setSite(btn.dataset.v, true);
});
// Search. Pressing / jumps to it.
addEventListener("keydown", (e) => { if (e.key === "/" && !document.body.hasAttribute("data-play") && !e.target.closest("input, textarea, [contenteditable]")) {
    e.preventDefault();
    $("#q").focus();
} });
const cards = $$(".asset");
$("#total").textContent = cards.length;
$("#q").addEventListener("input", (e) => {
    const words = e.target.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach((c) => {
        const hit = words.every((w) => c.dataset.words.includes(w));
        c.hidden = !hit;
        if (hit)
            shown++;
    });
    $("#none").hidden = shown > 0;
});
(0, action_button_js_1.actionButton)($("#clear"), async () => {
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
    if (from && first !== true)
        kept[from.id] = scrollY;
    views.forEach((v) => (v.hidden = v !== view));
    document.body.toggleAttribute("data-play", view !== views[0]); // component pages are one full screen, with no site header
    view.dispatchEvent(new Event("open"));
    if (first === true)
        return;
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
if (topBar)
    new ResizeObserver(() => document.documentElement.style.setProperty("--top-h", topBar.offsetHeight + "px")).observe(topBar);
// Keys on a component page: C copies the code, R resets, S shows or hides the settings.
addEventListener("keydown", (e) => {
    if (!document.body.hasAttribute("data-play") || e.metaKey || e.ctrlKey || e.altKey || e.repeat)
        return;
    if (e.target.closest?.("input, textarea, select, [contenteditable], dialog, [popover], .stage"))
        return;
    const view = views.find((v) => !v.hidden), key = e.key.toLowerCase();
    if (key === "c")
        $(".copy-code", view)?.click();
    else if (key === "r") {
        const r = $(".tune__reset", view);
        if (r && !r.hidden)
            r.click();
    }
    else if (key === "s")
        view.dispatchEvent(new Event("panel"));
});

};
__defs["components/liquid.js"] = function (module, exports, require) {
"use strict";
/**
 * Liquid surface: the shared drawing engine.
 *
 * Several components in this library are made of shapes that join and part like
 * liquid. This file draws those shapes on the graphics chip (WebGL 2), so that:
 *   - Shapes merge with a true smooth blend, and pinch apart with a neck.
 *   - Outlines stay sharp and exactly as wide as the theme says at any size, in every browser.
 *   - The surface has a soft sheen that follows the cursor, like light on a drop.
 *   - The edge can reach out towards a nearby cursor, the way liquid is drawn to a finger.
 *   - A press can send a ripple through the shape: a ring of light that swells the edge as it passes.
 *   - A shape can be part-filled with a second tone that has a moving surface, for progress.
 *   - The top and bottom edges can carry waves, for outlines that react to typing.
 *
 * It is built to be cheap:
 *   - One graphics context is shared by every component on the page, however many there are.
 *   - Nothing is drawn unless something moved.
 *   - Each component only draws its own small rectangle.
 * If the browser has no WebGL 2, `liquidSurface` returns null and the component
 * falls back to its plain version, so nothing breaks.
 *
 * The real control (button, checkbox, slider) is always ordinary HTML on top.
 * This only draws the shape behind it.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDark = isDark;
exports.liquidSurface = liquidSurface;
exports.rippleSet = rippleSet;
exports.reachShape = reachShape;
exports.cursorLight = cursorLight;
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uSize;            // size of this drawing, in device pixels
uniform float uBase;           // where this drawing starts inside the shared canvas
uniform vec4 uShape[20];       // centre x, centre y, half width, half height
uniform float uRound[20];      // corner radius
uniform int uCount;
uniform float uBlend;          // how far apart shapes still join
uniform int uOutline;          // 0 = solid, 1 = outline with an inner fill
uniform vec4 uInk;             // main colour
uniform vec4 uInner;           // inner colour, for the outline look
uniform float uBorder;         // outline thickness
uniform vec2 uLight;           // where the cursor is
uniform float uGloss;          // strength of the sheen, 0 to 1
uniform float uDpr;
uniform vec3 uRipple[4];       // x, y, age (0 to 1; below 0 means none)
uniform vec2 uRippleLook;      // how far a ripple travels, and how much it swells the edge
uniform vec3 uLevel;           // x the fill has reached, wave height, time; x below 0 means none
uniform vec4 uLevelInk;        // the fill's colour
uniform float uWaveTop[24];    // waves along the top edge, left to right
uniform float uWaveBottom[24];
uniform vec3 uWaveSpan;        // left x, right x, middle y; right below left means none

float box(vec2 p, vec2 b, float r){ r = min(r, min(b.x, b.y)); vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// A smooth minimum: where two shapes come close, their edges flow into each other.
float join(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

void main(){
  vec2 p = vec2(gl_FragCoord.x, uSize.y - (gl_FragCoord.y - uBase));
  float d = 1e5;
  for (int i = 0; i < 20; i++) {
    if (i >= uCount) break;
    if (uShape[i].z <= 0.0 || uShape[i].w <= 0.0) continue;
    d = join(d, box(p - uShape[i].xy, uShape[i].zw, uRound[i]), uBlend);
  }
  // Waves on the top and bottom edges.
  if (uWaveSpan.y > uWaveSpan.x) {
    float t = clamp((p.x - uWaveSpan.x) / (uWaveSpan.y - uWaveSpan.x), 0.0, 1.0) * 23.0;
    int i = int(min(floor(t), 22.0));
    float f = t - float(i);
    float h = p.y < uWaveSpan.z ? mix(uWaveTop[i], uWaveTop[i + 1], f) : mix(uWaveBottom[i], uWaveBottom[i + 1], f);
    d -= h * smoothstep(0.0, 0.12, t / 23.0) * smoothstep(0.0, 0.12, 1.0 - t / 23.0);
  }
  // Ripples: each is a ring that grows from where it started, lifting the edge as it passes.
  float ring = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uRipple[i].z;
    if (age < 0.0) continue;
    float away = length(p - uRipple[i].xy) - age * uRippleLook.x;
    ring += exp(-(away * away) / (160.0 * uDpr * uDpr)) * pow(1.0 - age, 1.5);
  }
  d -= ring * uRippleLook.y;
  float edge = clamp(0.5 - d, 0.0, 1.0);
  if (edge <= 0.0) { o = vec4(0.0); return; }

  // Treat the shape as a low dome and light it from the cursor.
  vec2 slope = vec2(dFdx(d), -dFdy(d));
  float depth = clamp(-d / (9.0 * uDpr), 0.0, 1.0);
  vec3 normal = normalize(vec3(slope * (1.0 - depth) * 1.4, 1.0));
  vec3 toLight = normalize(vec3(uLight - p, 70.0 * uDpr));
  float shine = pow(max(dot(normal, normalize(toLight + vec3(0.0, 0.0, 1.0))), 0.0), 28.0);
  float glow = exp(-dot(uLight - p, uLight - p) / (2600.0 * uDpr * uDpr));

  // The part-fill, with a surface that moves like liquid.
  float filled = 0.0;
  if (uLevel.x >= 0.0) {
    float surface = uLevel.x + (sin(p.y * 0.19 / uDpr + uLevel.z * 5.0) + sin(p.y * 0.07 / uDpr - uLevel.z * 3.1) * 0.6) * uLevel.y;
    filled = clamp(0.5 - (p.x - surface), 0.0, 1.0);
  }

  vec4 c;
  if (uOutline == 0) {
    c = uInk;
    c.rgb = mix(c.rgb, uLevelInk.rgb, filled * uLevelInk.a);
    // Lighten a dark surface, darken a light one, so the sheen shows on any colour.
    float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
    vec3 toward = lum < 0.5 ? vec3(1.0) : vec3(0.0);
    c.rgb = mix(c.rgb, toward, min(1.0, uGloss * (shine * 0.4 + glow * 0.12) * (lum < 0.5 ? 1.0 : 0.3) + ring * 0.16));
  } else {
    float inside = clamp(0.5 - (d + uBorder), 0.0, 1.0);
    vec4 inner = uInner;
    // An empty inside takes the outline's colour, so light and ripples tint it instead of turning it black.
    if (inner.a <= 0.0) inner.rgb = uInk.rgb;
    inner = vec4(mix(inner.rgb, uLevelInk.rgb, filled * step(0.001, uLevelInk.a)), mix(inner.a, max(inner.a, uLevelInk.a), filled));
    inner.a = min(1.0, inner.a + uGloss * glow * 0.10 + ring * 0.12);
    c = mix(uInk, inner, inside);
  }
  o = vec4(c.rgb * c.a, c.a) * edge;
}`;
let shared = null; // one context for the whole page
function context() {
    if (shared !== null)
        return shared || null;
    shared = false;
    try {
        const canvas = document.createElement("canvas");
        const gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
        if (!gl)
            return null;
        const make = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
        const program = gl.createProgram();
        gl.attachShader(program, make(gl.VERTEX_SHADER, VERT));
        gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS))
            return null;
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const at = gl.getAttribLocation(program, "a");
        gl.enableVertexAttribArray(at);
        gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
        const u = {};
        for (const name of ["uSize", "uBase", "uShape", "uRound", "uCount", "uBlend", "uOutline", "uInk", "uInner", "uBorder", "uLight", "uGloss", "uDpr", "uRipple", "uRippleLook", "uLevel", "uLevelInk", "uWaveTop", "uWaveBottom", "uWaveSpan"])
            u[name] = gl.getUniformLocation(program, name);
        shared = { canvas, gl, u, lost: false };
        canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); shared.lost = true; });
        canvas.addEventListener("webglcontextrestored", () => { shared = null; });
    }
    catch {
        shared = false;
    }
    return shared || null;
}
// Turns any CSS colour the browser has worked out into four numbers.
// The cursor's light is for light themes only: on a dark surface a white glow reads as a smudge.
// Dark means data-theme="dark" or the .dark class on a parent, or the device set to dark with no light theme set.
function isDark(el) {
    const set = el.closest('[data-theme], .dark');
    if (set)
        return set.classList.contains("dark") || set.getAttribute("data-theme") === "dark";
    return matchMedia("(prefers-color-scheme: dark)").matches;
}
const probe = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d", { willReadFrequently: true }) : null;
const seen = new Map();
function rgba(css) {
    if (seen.has(css))
        return seen.get(css);
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = "#0000";
    probe.fillStyle = css;
    probe.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
    const value = a ? [r / 255, g / 255, b / 255, a / 255] : [0, 0, 0, 0];
    if (seen.size > 200)
        seen.clear();
    seen.set(css, value);
    return value;
}
/**
 * @param {HTMLElement} host  The component. It needs `position: relative` and `isolation: isolate`.
 * @param {{ pad?: number }} [options]  pad: room around the host for shapes that reach outside it. Default 16.
 * @returns {null | { draw: (shapes: {x:number,y:number,w:number,h:number,r:number}[], look?: object) => void, remove: () => void }}
 *   draw(shapes, look): shapes are in pixels from the host's top-left corner. look can set:
 *     outline (boolean), blend (px), border (px), gloss (0 to 1), light ([x, y] or null),
 *     ink and inner (CSS colours; by default the surface's own `color` and `caret-color`).
 */
// When something around a surface changes how it should look (a shape, size or theme set on a
// parent, or a colour changed on one), the drawing has to be made again. One watcher serves
// every surface on the page.
const watched = new Map();
let lookWatcher = null;
function watchLooks() {
    if (lookWatcher || typeof MutationObserver === "undefined")
        return;
    lookWatcher = new MutationObserver((changes) => {
        for (const [host, redo] of watched) {
            if (changes.some((c) => c.target.contains(host)))
                redo();
        }
    });
    lookWatcher.observe(document.documentElement, {
        attributes: true, subtree: true,
        attributeFilter: ["class", "style", "data-theme", "data-shape", "data-size", "data-variant", "data-width", "data-motion"],
    });
}
function liquidSurface(host, options = {}) {
    const ctx = context();
    if (!ctx)
        return null;
    const pad = options.pad ?? 16;
    const canvas = document.createElement("canvas");
    canvas.className = "ui-liquid";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { position: "absolute", left: -pad + "px", top: -pad + "px", zIndex: "-1", pointerEvents: "none" });
    host.prepend(canvas);
    const pen = canvas.getContext("2d");
    const shapeData = new Float32Array(80), roundData = new Float32Array(20), rippleData = new Float32Array(12);
    const waveTop = new Float32Array(24), waveBottom = new Float32Array(24);
    const resample = (from, to, scale) => { for (let i = 0; i < 24; i++) {
        const t = (i / 23) * (from.length - 1), a = Math.floor(t);
        to[i] = (from[a] + ((from[Math.min(from.length - 1, a + 1)] ?? 0) - from[a]) * (t - a)) * scale;
    } };
    function draw(shapes, look = {}) {
        const now = context();
        if (!now || now.lost)
            return;
        const { gl, u } = now;
        const dpr = Math.min(2, window.devicePixelRatio || 1); // sharper than this costs battery and shows no gain
        const w = host.offsetWidth + pad * 2, h = host.offsetHeight + pad * 2;
        if (!host.offsetWidth)
            return;
        const W = Math.round(w * dpr), H = Math.round(h * dpr);
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
            canvas.style.width = w + "px";
            canvas.style.height = h + "px";
        }
        if (now.canvas.width < W || now.canvas.height < H) {
            now.canvas.width = Math.max(now.canvas.width, W);
            now.canvas.height = Math.max(now.canvas.height, H);
        }
        const count = Math.min(20, shapes.length);
        for (let i = 0; i < count; i++) {
            const s = shapes[i];
            shapeData[i * 4] = (s.x + s.w / 2 + pad) * dpr;
            shapeData[i * 4 + 1] = (s.y + s.h / 2 + pad) * dpr;
            shapeData[i * 4 + 2] = Math.max(0, s.w / 2) * dpr;
            shapeData[i * 4 + 3] = Math.max(0, s.h / 2) * dpr;
            roundData[i] = Math.max(0, s.r) * dpr;
        }
        const style = getComputedStyle(canvas);
        const ink = rgba(look.ink || style.color), inner = rgba(look.inner || style.caretColor);
        const light = look.light || [-9999, -9999];
        gl.viewport(0, now.canvas.height - H, W, H);
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, now.canvas.height - H, W, H);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.uSize, W, H);
        gl.uniform1f(u.uBase, now.canvas.height - H);
        gl.uniform4fv(u.uShape, shapeData);
        gl.uniform1fv(u.uRound, roundData);
        gl.uniform1i(u.uCount, count);
        gl.uniform1f(u.uBlend, Math.max(0.001, (look.blend ?? 10) * dpr));
        gl.uniform1i(u.uOutline, look.outline ? 1 : 0);
        gl.uniform4f(u.uInk, ink[0], ink[1], ink[2], ink[3]);
        gl.uniform4f(u.uInner, inner[0], inner[1], inner[2], inner[3]);
        gl.uniform1f(u.uBorder, (look.border ?? (parseFloat(getComputedStyle(host).getPropertyValue("--ui-border")) || 1)) * dpr); // follows the theme's outline width
        gl.uniform2f(u.uLight, (light[0] + pad) * dpr, (light[1] + pad) * dpr);
        gl.uniform1f(u.uGloss, look.light && !isDark(host) ? look.gloss ?? 0.5 : 0); // no cursor nearby, or a dark theme: no sheen
        gl.uniform1f(u.uDpr, dpr);
        // Ripples, the part-fill and edge waves are all optional.
        const ripples = look.ripples || [];
        for (let i = 0; i < 4; i++) {
            const r = ripples[i];
            rippleData[i * 3] = r ? (r.x + pad) * dpr : 0;
            rippleData[i * 3 + 1] = r ? (r.y + pad) * dpr : 0;
            rippleData[i * 3 + 2] = r ? r.age : -1;
        }
        gl.uniform3fv(u.uRipple, rippleData);
        gl.uniform2f(u.uRippleLook, (look.rippleReach ?? 120) * dpr, (look.rippleSwell ?? 2) * dpr);
        const level = look.level == null ? -1 : (look.level + pad) * dpr;
        gl.uniform3f(u.uLevel, level, (look.levelWave ?? 1.5) * dpr, (look.time ?? 0));
        const levelInk = rgba(look.levelInk || style.outlineColor);
        gl.uniform4f(u.uLevelInk, levelInk[0], levelInk[1], levelInk[2], levelInk[3]);
        if (look.wave) {
            resample(look.wave.top, waveTop, dpr);
            resample(look.wave.bottom, waveBottom, dpr);
            gl.uniform1fv(u.uWaveTop, waveTop);
            gl.uniform1fv(u.uWaveBottom, waveBottom);
            gl.uniform3f(u.uWaveSpan, (look.wave.from + pad) * dpr, (look.wave.to + pad) * dpr, (look.wave.middle + pad) * dpr);
        }
        else
            gl.uniform3f(u.uWaveSpan, 0, -1, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // Copy just this component's rectangle out of the shared canvas.
        pen.clearRect(0, 0, W, H);
        pen.drawImage(now.canvas, 0, 0, W, H, 0, 0, W, H); // the drawing sits in the top-left corner of the shared canvas
    }
    if (options.onLook) {
        let soon = 0, later = 0;
        // Once straight away, and once more after colours and corners have finished easing.
        // What the surface looks like, as text. Nothing is redrawn unless this changes, so a part
        // that updates its own styles while it animates cannot set off an endless loop.
        const looksLike = () => {
            const a = getComputedStyle(host), b = getComputedStyle(canvas);
            return [a.borderTopLeftRadius, a.width, a.height, ...["--ui-r", "--ui-border", "--ui-accent", "--ui-ink", "--ui-bg", "--ui-surface", "--ui-line-strong", "--ui-h-sm", "--ui-h-md", "--ui-h-lg"].map((n) => a.getPropertyValue(n)), b.color, b.caretColor, b.outlineColor, host.dataset.variant].join("|");
        };
        let seen = looksLike();
        watched.set(host, () => {
            const nowLooks = looksLike();
            if (nowLooks === seen)
                return;
            seen = nowLooks;
            if (!soon)
                soon = requestAnimationFrame(() => { soon = 0; options.onLook(); });
            clearTimeout(later);
            later = setTimeout(options.onLook, 380);
        });
        watchLooks();
    }
    return { draw, remove: () => { watched.delete(host); canvas.remove(); } };
}
/**
 * Keeps track of ripples for a component. Call add() on a press, step() every frame
 * (it returns false once they have all faded), and pass `list` to draw() as `ripples`.
 */
function rippleSet(life = 0.75) {
    const list = [];
    return {
        list,
        add(x, y) { list.push({ x, y, age: 0 }); if (list.length > 4)
            list.shift(); },
        step(dt) {
            for (const r of list)
                r.age += dt / life;
            while (list.length && list[0].age >= 1)
                list.shift();
            return list.length > 0;
        },
    };
}
/**
 * A small helper most liquid components share: the shape that reaches towards a nearby cursor.
 * Give it the cursor's position relative to the host, and it returns one extra shape to add
 * (or null when the cursor is inside the host or too far away).
 */
function reachShape(pointer, host, strength = 1) {
    if (!pointer || !strength)
        return null;
    const [x, y] = pointer, w = host.offsetWidth, h = host.offsetHeight;
    // The nearest point on the host's edge, and how far the cursor is from it.
    const nx = Math.max(0, Math.min(w, x)), ny = Math.max(0, Math.min(h, y));
    const away = Math.hypot(x - nx, y - ny);
    if (away <= 0 || away > 36)
        return null;
    // A bump that grows out of the edge towards the cursor. It always touches the host, so it never floats free.
    // It is a wide circle sitting mostly inside the host, so what shows is a gentle swelling, not a point.
    const r = 18 * strength * (1 - away / 36);
    const cx = nx - ((x - nx) / away) * r * 0.55, cy = ny - ((y - ny) / away) * r * 0.55;
    return { x: cx - r, y: cy - r, w: r * 2, h: r * 2, r };
}
/**
 * A soft light on an ordinary element that follows the cursor: the same look as the
 * light on the graphics-chip surfaces, for parts that do not need one. It draws the light
 * as a background image on top of the element's own colour. Mouse only, and off for reduced motion.
 *
 * @param {HTMLElement} el
 * @param {{ gloss?: number, reach?: number, size?: number }} [options]
 *   gloss  Strength, 0 to 1. 0 turns it off. Default 0.35.
 *   reach  How far outside the element the cursor still lights it, in pixels. Default 40.
 *   size   Radius of the light, in pixels. Default 90.
 * @returns {() => void} Call it to remove the light.
 */
function cursorLight(el, options = {}) {
    const { gloss = 0.35, reach = 40, size = 90 } = options;
    if (!el || !gloss)
        return () => { };
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!el.closest('[data-motion="reduce"]');
    let lit = false, frame = 0, at = null;
    function paint() {
        frame = 0;
        const box = el.getBoundingClientRect();
        const x = at[0] - box.left, y = at[1] - box.top;
        const near = !still() && !isDark(el) && x > -reach && y > -reach && x < box.width + reach && y < box.height + reach;
        if (near) {
            el.style.backgroundImage = `radial-gradient(circle ${size}px at ${x.toFixed(1)}px ${y.toFixed(1)}px, rgb(255 255 255 / ${(gloss * 0.4).toFixed(3)}), transparent)`;
            lit = true;
        }
        else if (lit) {
            el.style.backgroundImage = "";
            lit = false;
        }
    }
    function onMove(event) {
        if (event.pointerType !== "mouse")
            return;
        at = [event.clientX, event.clientY];
        if (!frame)
            frame = requestAnimationFrame(paint);
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
        window.removeEventListener("pointermove", onMove);
        cancelAnimationFrame(frame);
        el.style.backgroundImage = "";
    };
}

};
__defs["components/action-button/action-button.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.actionButton = actionButton;
exports.liveButton = liveButton;
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
// One shared, hidden status line. Screen readers read out whatever is written to it.
let statusLine;
function announce(message) {
    if (!message)
        return;
    if (!statusLine) {
        statusLine = document.createElement("div");
        statusLine.className = "ui-sr";
        statusLine.setAttribute("role", "status");
        document.body.append(statusLine);
    }
    statusLine.textContent = "";
    requestAnimationFrame(() => { statusLine.textContent = message; });
}
/**
 * Runs an async action from a button and walks it through
 * idle -> loading -> success, or idle -> loading -> error (retry).
 *
 * @param {HTMLButtonElement} button
 * @param {(event: MouseEvent) => Promise<unknown>} action  Reject or throw to show the retry state.
 * @param {{ spinnerDelay?: number, minBusy?: number, hold?: number }} [options]
 * @returns {() => void} Call it to remove the behaviour.
 */
function actionButton(button, action, options = {}) {
    const { spinnerDelay = 150, minBusy = 500, hold = 1600 } = options;
    const faces = [...button.querySelectorAll("[data-face]")];
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    let run = 0;
    let resetTimer;
    function show(state, speak) {
        // "pending" is the short gap before the loading state appears: the button
        // already ignores clicks but still looks idle.
        const face = state === "pending" ? "idle" : state;
        const busy = state === "pending" || state === "loading";
        button.dataset.state = state;
        button.setAttribute("aria-busy", String(busy));
        // aria-disabled, not disabled: the button keeps keyboard focus while it works.
        if (busy)
            button.setAttribute("aria-disabled", "true");
        else
            button.removeAttribute("aria-disabled");
        for (const el of faces)
            el.setAttribute("aria-hidden", String(el.dataset.face !== face));
        if (speak)
            announce(faces.find((el) => el.dataset.face === face)?.textContent.trim());
    }
    async function onClick(event) {
        const state = button.dataset.state;
        if (state === "pending" || state === "loading" || state === "success") {
            event.preventDefault();
            return;
        }
        const id = ++run;
        clearTimeout(resetTimer);
        show("pending");
        let shownAt = 0;
        const spinnerTimer = setTimeout(() => {
            if (id !== run)
                return;
            shownAt = performance.now();
            show("loading", true);
        }, spinnerDelay);
        let ok = true;
        try {
            await action(event);
        }
        catch {
            ok = false;
        }
        clearTimeout(spinnerTimer);
        if (id !== run)
            return;
        if (shownAt) {
            const left = minBusy - (performance.now() - shownAt);
            if (left > 0)
                await wait(left);
            if (id !== run)
                return;
        }
        show(ok ? "success" : "error", true);
        if (ok)
            resetTimer = setTimeout(() => { if (id === run)
                show("idle"); }, hold);
    }
    button.addEventListener("click", onClick);
    show(button.dataset.state || "idle");
    return () => {
        run++;
        clearTimeout(resetTimer);
        button.removeEventListener("click", onClick);
    };
}
/**
 * Live button. Optional: the button works without it.
 * With it, three things happen that plain buttons don't do:
 *   - The label changes like a departure board: each letter rolls out and the
 *     next word rolls in, one letter after another.
 *   - The button is its own progress bar. While it works, a tint fills it from
 *     left to right, quick at first and slower as it waits, then finishes the
 *     moment the work is done. If the work fails, the tint drains back.
 *   - On success an outline lifts off the button and fades, like an echo.
 * A soft light also follows the cursor across the button.
 * People who ask their device for reduced motion get letters that simply swap,
 * and no light or echo. The progress fill stays, because it carries information.
 *
 * @param {HTMLButtonElement} button
 * With `gpu` on (the default) the button's body is drawn on the graphics chip:
 * the progress becomes liquid with a moving surface, a press sends a ripple through
 * the button that swells its edge as it passes, the light on it follows the cursor,
 * and the edge swells towards a nearby cursor. Without WebGL 2 it falls back to the
 * plain version by itself.
 *
 * @param {{ estimate?: number, light?: boolean, gpu?: boolean, gloss?: number, ripple?: number, ascii?: boolean | object }} [options]
 *   estimate  Roughly how long the work usually takes, in milliseconds. The fill
 *             reaches about two thirds by then and keeps creeping. Default 2000.
 *   light     The soft light that follows the cursor. Default true.
 *   gpu       Draw the button's body on the graphics chip. Default true.
 *   gloss     Strength of the light on the surface, 0 to 1. Default 0.35.
 *   ripple    How much a press ripple swells the edge, in pixels. 0 turns ripples off. Default 2.
 *   ascii     Build the button entirely from characters in 3D instead of liquid: true, or an object of
 *             settings (see ASCII_DEFAULTS in ascii-surface.js) that can be changed while it runs.
 *             The label stays plain text, and every state and timing is the same. Default false.
 * @returns {() => void} Call it to remove the behaviour.
 */
function liveButton(button, options = {}) {
    const { estimate = 2000, light = true, gpu = true, gloss = 0.35, ripple = 2, ascii = false } = options;
    const span = (name) => { const el = document.createElement("span"); el.className = name; el.setAttribute("aria-hidden", "true"); return el; };
    const under = span("ui-btn__under");
    const bar = span("ui-btn__bar");
    const sheen = span("ui-btn__sheen");
    const echo = span("ui-btn__echo");
    under.append(bar, sheen);
    button.prepend(under);
    button.append(echo);
    button.setAttribute("data-live", "");
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!button.closest('[data-motion="reduce"]');
    // Split each label into letters, so they can roll one after another.
    const faces = [...button.querySelectorAll("[data-face]")];
    const original = new Map();
    faces.forEach((face) => {
        original.set(face, face.innerHTML);
        let n = 0;
        [...face.childNodes].forEach((node) => {
            if (node.nodeType !== 3 || !node.textContent.trim())
                return;
            const letters = document.createDocumentFragment();
            // Screen readers get the whole word once; the separate letters are hidden from them.
            const whole = document.createElement("span");
            whole.className = "ui-sr";
            whole.textContent = node.textContent;
            letters.append(whole);
            for (const ch of node.textContent) {
                const el = document.createElement("span");
                el.className = "ui-btn__ch";
                el.setAttribute("aria-hidden", "true");
                el.style.setProperty("--i", n++);
                el.textContent = ch;
                letters.append(el);
            }
            node.replaceWith(letters);
        });
    });
    const faceFor = (state) => faces.find((f) => f.dataset.face === (state === "pending" ? "idle" : state));
    // The body, drawn on the graphics chip when it can be.
    // With `ascii`, the body is a cloud of characters instead (same states, same timings).
    let chars = null;
    if (gpu && ascii) {
        let readLast = performance.now(), lastValue = 0, speed = 0;
        chars = (0, ascii_surface_js_1.asciiSurface)(button, () => {
            const now = performance.now(), dt = Math.min(0.05, (now - readLast) / 1000 || 0.016);
            readLast = now;
            const calm = still();
            ripples.step(dt);
            speed += (Math.min(1, Math.abs(value - lastValue) / dt * 2.2) - speed) * Math.min(1, dt * 6);
            lastValue = value;
            const w = button.offsetWidth, filling = value > 0.001 && value < 0.999;
            return {
                filled: button.dataset.variant !== "bordered",
                level: value > 0.001 ? value * w : null,
                levelWave: calm || !filling ? 0 : 1.6,
                frontSpeed: calm ? 0 : Math.max(speed, filling ? 0.35 : 0),
                ripples: calm ? [] : ripples.list,
                reach: Math.max(120, w),
                light: light ? pointer : null,
                quiet: labelBox(),
                still: calm,
                time: now / 1000,
            };
        }, ascii === true ? {} : ascii);
        if (chars)
            button.setAttribute("data-ascii", "");
    }
    const surface = gpu && !chars ? (0, liquid_js_1.liquidSurface)(button, { onLook: () => repaint() }) : null;
    const ripples = (0, liquid_js_1.rippleSet)(0.8);
    let pointer = null, paintFrame = 0, paintLast = 0;
    if (surface || chars)
        button.setAttribute("data-gpu", "");
    // Where the current label sits, so the characters can part around it.
    function labelBox() {
        const face = faceFor(button.dataset.state || "idle");
        if (!face)
            return null;
        const b = button.getBoundingClientRect(), f = face.getBoundingClientRect();
        const sx = b.width ? button.offsetWidth / b.width : 1; // undo any press scale
        return { x: (f.left - b.left) * sx - 4, y: (f.top - b.top) * sx - 2, w: f.width * sx + 8, h: f.height * sx + 4 };
    }
    function paint(now = performance.now()) {
        paintFrame = 0;
        if (!surface)
            return;
        const dt = Math.min(0.05, (now - paintLast) / 1000 || 0.016);
        paintLast = now;
        const calm = still();
        const active = !calm && ripples.step(dt);
        const w = button.offsetWidth, h = button.offsetHeight;
        const radius = Math.min(parseFloat(getComputedStyle(button).borderTopLeftRadius) || 0, h / 2);
        const shapes = [{ x: 0, y: 0, w, h, r: radius }];
        const filling = value > 0.001 && value < 0.999;
        surface.draw(shapes, {
            outline: button.dataset.variant === "bordered",
            blend: 12,
            gloss: calm || !light ? 0 : gloss,
            light: pointer,
            ripples: ripples.list,
            rippleReach: Math.max(120, w),
            rippleSwell: ripple,
            level: value > 0.001 ? value * w : null,
            levelWave: calm || !filling ? 0 : 1.6,
            time: now / 1000,
        });
        // Keep drawing while a ripple is travelling or the liquid's surface is moving.
        if (active || (filling && !calm))
            paintFrame = requestAnimationFrame(paint);
    }
    const repaint = () => { if (chars) {
        if (still())
            chars.redraw();
        else
            chars.start();
    } if (surface && !paintFrame) {
        paintLast = performance.now();
        paintFrame = requestAnimationFrame(paint);
    } };
    // Progress: fast at first, slower as it waits, never quite full until the work is done.
    let frame = 0;
    let value = 0;
    const set = (v) => { value = v; button.style.setProperty("--ui-btn-progress", v.toFixed(4)); repaint(); };
    function creep(startedAt) {
        const run = (now) => {
            set(0.92 * (1 - Math.exp(-(now - startedAt) / (estimate * 0.9))));
            frame = requestAnimationFrame(run);
        };
        frame = requestAnimationFrame(run);
    }
    function glide(to, ms, then) {
        cancelAnimationFrame(frame);
        const from = value, startedAt = performance.now();
        const run = (now) => {
            const t = Math.min(1, (now - startedAt) / ms);
            set(from + (to - from) * (1 - (1 - t) ** 3));
            if (t < 1)
                frame = requestAnimationFrame(run);
            else
                then?.();
        };
        frame = requestAnimationFrame(run);
    }
    let before = button.dataset.state || "idle";
    const states = new MutationObserver(() => {
        const now = button.dataset.state;
        repaint(); // shape, size or variant may have changed, not only the state
        if (now === before)
            return;
        const old = faceFor(before), next = faceFor(now);
        if (old && old !== next) {
            old.setAttribute("data-leaving", "");
            setTimeout(() => old.removeAttribute("data-leaving"), 280);
        }
        if (now === "loading") {
            cancelAnimationFrame(frame);
            set(0);
            creep(performance.now());
        }
        if (before === "loading" && (now === "success" || now === "error")) {
            button.setAttribute("data-filling", "");
            const done = () => setTimeout(() => { button.removeAttribute("data-filling"); set(0); }, 220);
            if (now === "success")
                glide(1, 220, done); // finishes the moment the work is done
            else
                glide(0, 380, done); // drains back on failure
        }
        if (now === "success" && !still()) {
            echo.animate([{ outlineOffset: "0px", opacity: 0.9 }, { outlineOffset: "10px", opacity: 0 }], { duration: 700, easing: "cubic-bezier(.2,.7,.2,1)" });
        }
        // Success sends one ripple out from the middle.
        if (now === "success" && ripple)
            ripples.add(button.offsetWidth / 2, button.offsetHeight / 2);
        before = now;
        repaint();
    });
    states.observe(button, { attributes: true, attributeFilter: ["data-state", "data-variant", "data-size", "data-shape", "data-block"] });
    // A soft light drifts after the cursor, a little behind it.
    const spot = { x: 0, y: 0, tx: 0, ty: 0, frame: 0 };
    function drift() {
        spot.x += (spot.tx - spot.x) * 0.18;
        spot.y += (spot.ty - spot.y) * 0.18;
        button.style.setProperty("--ui-btn-mx", spot.x.toFixed(1) + "px");
        button.style.setProperty("--ui-btn-my", spot.y.toFixed(1) + "px");
        spot.frame = Math.abs(spot.tx - spot.x) + Math.abs(spot.ty - spot.y) > 0.3 ? requestAnimationFrame(drift) : 0;
    }
    function onNear(event) {
        if (event.pointerType !== "mouse" || still())
            return;
        const r = button.getBoundingClientRect();
        if (!r.width)
            return;
        if (surface || chars) {
            const x = event.clientX - r.left, y = event.clientY - r.top;
            const close = x > -60 && y > -60 && x < r.width + 60 && y < r.height + 60;
            if (close || pointer) {
                pointer = close ? [x, y] : null;
                repaint();
            }
        }
        const close = event.clientX > r.left - 28 && event.clientX < r.right + 28 &&
            event.clientY > r.top - 28 && event.clientY < r.bottom + 28;
        if (!close) {
            button.removeAttribute("data-near");
            return;
        }
        spot.tx = event.clientX - r.left;
        spot.ty = event.clientY - r.top;
        if (!button.hasAttribute("data-near")) {
            spot.x = spot.tx;
            spot.y = spot.ty;
            button.setAttribute("data-near", "");
        }
        if (!spot.frame)
            spot.frame = requestAnimationFrame(drift);
    }
    if (light || surface || chars)
        window.addEventListener("pointermove", onNear, { passive: true });
    // A press starts a ripple where it landed. A keyboard press starts one in the middle.
    const onPress = (event) => {
        if (!(surface || chars) || !ripple || still())
            return;
        const r = button.getBoundingClientRect();
        ripples.add(event.clientX - r.left, event.clientY - r.top);
        repaint();
    };
    const onKeyPress = (event) => {
        if (!(surface || chars) || !ripple || still() || event.repeat || (event.key !== "Enter" && event.key !== " "))
            return;
        ripples.add(button.offsetWidth / 2, button.offsetHeight / 2);
        repaint();
    };
    button.addEventListener("pointerdown", onPress);
    button.addEventListener("keydown", onKeyPress);
    button.addEventListener("pointerenter", repaint);
    button.addEventListener("pointerleave", repaint);
    const resize = surface ? new ResizeObserver(repaint) : null;
    resize?.observe(button);
    repaint();
    return () => {
        cancelAnimationFrame(frame);
        cancelAnimationFrame(spot.frame);
        cancelAnimationFrame(paintFrame);
        resize?.disconnect();
        button.removeEventListener("pointerdown", onPress);
        button.removeEventListener("keydown", onKeyPress);
        button.removeEventListener("pointerenter", repaint);
        button.removeEventListener("pointerleave", repaint);
        surface?.remove();
        chars?.remove();
        button.removeAttribute("data-ascii");
        button.removeAttribute("data-gpu");
        states.disconnect();
        window.removeEventListener("pointermove", onNear);
        faces.forEach((face) => { face.innerHTML = original.get(face); face.removeAttribute("data-leaving"); });
        under.remove();
        echo.remove();
        ["data-live", "data-near", "data-filling"].forEach((a) => button.removeAttribute(a));
        button.style.removeProperty("--ui-btn-progress");
    };
}

};
__defs["components/ascii-surface.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ASCII_DEFAULTS = void 0;
exports.asciiSurface = re;
const J = { chars: ".:-=+*ozxadbhk8&$#%BMW@", glyph: 6.4, spacing: 5.6, density: 1, speed: 1, movement: 1, reach: 30, hover: 1, depth: 1, tilt: 1, ink: null, fill: null }, ie = `#version 300 es
precision highp float;
in vec2 aPos;        // place on the shape, CSS px from the top-left corner
in vec4 aData;       // rim (0 or 1), random a, random b, depth inside the edge (px)
uniform vec2 uSize;
uniform float uRadius;
uniform float uPad;
uniform vec2 uCanvas;
uniform float uDpr;
uniform vec2 uTilt;
uniform float uTime;
uniform float uMove;   // swell amount (0 when still)
uniform float uDepth;
uniform vec3 uLevel;   // front x (px, below 0 = none), wave height (px), front speed (0 to 1)
uniform vec3 uRipple[4];
uniform float uReach;
uniform vec4 uLight;   // x, y, strength, radius
uniform vec4 uQuiet;   // label box x, y, w, h (w 0 = none)
uniform vec4 uBlock;   // a raised block on the surface: x, y, w, h (w 0 = none)
uniform float uBlockR; // its corner radius
uniform float uBase;   // how domed the whole shape is: 1 for a button, 0 for a flat track
uniform int uFilled;
uniform float uGlyphPx;
uniform float uCount;
out float vIdx;
out float vAlpha;
out float vFill;

// Distance to the component's own outline (negative inside).
float edge(vec2 q){
  vec2 d = abs(q - uSize * 0.5) - uSize * 0.5 + uRadius;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uRadius;
}
// Distance to the raised block's outline (negative inside).
float blockEdge(vec2 q){
  vec2 hs = uBlock.zw * 0.5;
  vec2 d = abs(q - uBlock.xy - hs) - hs + uBlockR;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uBlockR;
}
float frontAt(vec2 q){
  return uLevel.x + sin(q.y * 0.19 + uTime * 5.0) * uLevel.y + sin(q.y * 0.07 - uTime * 3.1) * 0.6 * uLevel.y;
}
float ringAt(vec2 q){
  float ring = 0.0;
  for (int i = 0; i < 4; i++) {
    float age = uRipple[i].z;
    if (age < 0.0) continue;
    float away = length(q - uRipple[i].xy) - age * uReach;
    ring += exp(-away * away / 140.0) * pow(1.0 - age, 1.5);
  }
  return ring;
}
float lensAt(vec2 q){
  vec2 d = q - uLight.xy;
  return exp(-dot(d, d) / (2.0 * uLight.w * uLight.w)) * uLight.z;
}
// The real surface: a rounded dome over the shape, with every effect as a true bump on it.
float height(vec2 q){
  float H = uSize.y;
  float t = clamp(-edge(q) / (H * 0.5), 0.0, 1.0);
  float z = H * 0.34 * uDepth * uBase * sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));
  if (uBlock.z > 0.0) {
    float bt = clamp(-blockEdge(q) / (uBlock.w * 0.5), 0.0, 1.0);
    z += uBlock.w * 0.36 * uDepth * sqrt(max(1.0 - (1.0 - bt) * (1.0 - bt), 0.0));
  }
  // A slow swell that travels across, instead of each character twitching on its own.
  z += uMove * (sin(q.x * 0.045 + uTime * 1.1) * cos(q.y * 0.11 - uTime * 0.7) + 0.5 * sin(q.x * 0.021 - uTime * 0.6)) * H * 0.03 * smoothstep(0.0, 0.5, t);
  if (uLevel.x >= 0.0) { float df = q.x - frontAt(q); z += exp(-df * df / 110.0) * H * 0.22 * uLevel.z * uDepth; }
  z += ringAt(q) * H * 0.2 * uDepth;
  z += lensAt(q) * H * 0.2;
  return z;
}
void main(){
  vec2 p = aPos;
  float rim = aData.x, rb = aData.z;
  float H = uSize.y;
  float z = height(p);
  float fill = uLevel.x >= 0.0 ? smoothstep(2.0, -2.0, p.x - frontAt(p)) : 0.0;
  float ring = ringAt(p), lit = lensAt(p);

  // Light the surface like a real object: slope gives the normal, the normal gives light and shadow,
  // and light and shadow choose the character. That is how ASCII shading works.
  float e = 1.5;
  vec2 slope = vec2(height(p + vec2(e, 0.0)) - height(p - vec2(e, 0.0)), height(p + vec2(0.0, e)) - height(p - vec2(0.0, e))) / (2.0 * e);
  slope = clamp(slope, -2.5, 2.5);
  vec3 n = normalize(vec3(-slope, 1.0));
  vec3 sun = normalize(vec3(-0.42 + uTilt.y * 1.6, -0.58 - uTilt.x * 1.6, 0.68));          // from the top left, leaning with the tilt
  vec3 lamp = normalize(vec3(uLight.xy - p, H * 1.1));                                      // the cursor is a small lamp
  vec3 L = normalize(mix(sun, lamp, 0.65 * clamp(uLight.z, 0.0, 1.0)));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
  float bright = clamp(diff * 0.9 + spec * 0.7, 0.0, 1.0);

  // The outline never moves. Only the raised inside shifts a touch towards the tilt, which reads as depth.
  vec2 par = vec2(sin(uTilt.y), -sin(uTilt.x)) * z * 0.55 * (1.0 - rim);
  float f = 1.0 + z / (H * 7.0);
  vec2 s = p + par + uPad;
  gl_Position = vec4(s / uCanvas * 2.0 - 1.0, 0.0, 1.0);
  gl_Position.y = -gl_Position.y;

  float zn = clamp(z / (H * 0.5), 0.0, 1.0);
  // Around the label the surface softens: lighter, thinner characters, so the words read cleanly.
  float calm = 1.0;
  if (uQuiet.z > 0.0) {
    vec2 c = uQuiet.xy + uQuiet.zw * 0.5;
    vec2 q = (p - c) / (uQuiet.zw * 0.5 + 6.0);
    calm = smoothstep(0.75, 1.35, length(q));
  }
  // Shadow = dense characters, light = thin ones. A pinch of grain keeps it from looking printed.
  float dens = mix(0.98, 0.26, bright) + (rb - 0.5) * 0.08;
  if (uFilled == 1 && rim < 0.5) dens *= mix(1.0, 0.5, fill);       // behind the progress wave, lighter characters
  if (uFilled == 0 && rim < 0.5) dens = mix(dens, dens * 0.8 + 0.2, fill);
  if (rim < 0.5) dens *= mix(0.3, 1.0, calm);
  // A raised block (a marker): solid inside it, a quiet track around it.
  float inside = uBlock.z > 0.0 ? smoothstep(1.2, -1.2, blockEdge(p)) : 0.0;
  if (uBlock.z > 0.0) dens *= mix(0.42, 1.0, inside);
  vIdx = clamp(dens, 0.0, 1.0) * (uCount - 1.0);
  gl_PointSize = uGlyphPx * (0.92 + 0.22 * zn + 0.2 * ring + 0.15 * lit) * mix(0.82, 1.0, calm) * f * uDpr;

  float a;
  if (uFilled == 1) a = mix(1.0, 0.72, bright) * mix(0.2, 1.0, max(calm, rim)) * mix(1.0, 0.7, fill);
  else a = rim > 0.5 ? mix(0.95, 0.5, bright) : max(fill * (0.45 + 0.55 * zn), max(lit, ring) * 0.7) * mix(0.25, 1.0, calm);
  if (uBlock.z > 0.0) {
    if (uFilled == 1) a *= mix(0.3, 1.0, inside);
    else if (rim < 0.5) a = max(a, inside * mix(1.0, 0.7, bright));
  }
  vAlpha = a;
  vFill = fill;
}`, oe = `#version 300 es
precision highp float;
in float vIdx;
in float vAlpha;
in float vFill;
uniform sampler2D uGlyphs;
uniform vec2 uGrid;
uniform float uCount;
uniform vec4 uInk;
uniform vec4 uFillInk;
out vec4 o;
float glyph(float i){
  vec2 cell = vec2(mod(i, uGrid.x), floor(i / uGrid.x));
  return texture(uGlyphs, (cell + clamp(gl_PointCoord, 0.02, 0.98)) / uGrid).r;
}
void main(){
  // One character melts into the next as the light changes, so nothing ever pops.
  float i0 = floor(vIdx), i1 = min(i0 + 1.0, uCount - 1.0);
  float g = mix(glyph(i0), glyph(i1), smoothstep(0.2, 0.8, vIdx - i0));
  vec3 ink = mix(uInk.rgb, uFillInk.rgb, vFill * uFillInk.a);
  float a = g * vAlpha * uInk.a;
  if (a < 0.003) discard;
  o = vec4(ink * a, a);
}`;
exports.ASCII_DEFAULTS = J;
let S = null;
function Z() { if (S !== null)
    return S || null; S = !1; try {
    const n = document.createElement("canvas"), a = n.getContext("webgl2", { premultipliedAlpha: !0, antialias: !1, depth: !1, stencil: !1, powerPreference: "low-power" });
    if (!a)
        return null;
    const i = a.createProgram();
    for (const [c, o] of [[a.VERTEX_SHADER, ie], [a.FRAGMENT_SHADER, oe]]) {
        const m = a.createShader(c);
        if (a.shaderSource(m, o), a.compileShader(m), !a.getShaderParameter(m, a.COMPILE_STATUS))
            throw new Error(a.getShaderInfoLog(m));
        a.attachShader(i, m);
    }
    if (a.linkProgram(i), !a.getProgramParameter(i, a.LINK_STATUS))
        throw new Error(a.getProgramInfoLog(i));
    const f = Object.fromEntries(["uSize", "uRadius", "uPad", "uCanvas", "uDpr", "uTilt", "uTime", "uMove", "uDepth", "uLevel", "uRipple", "uReach", "uLight", "uQuiet", "uBlock", "uBlockR", "uBase", "uFilled", "uGlyphPx", "uCount", "uGlyphs", "uGrid", "uInk", "uFillInk"].map(c => [c, a.getUniformLocation(i, c)]));
    a.enable(a.BLEND), a.blendFunc(a.ONE, a.ONE_MINUS_SRC_ALPHA), S = { canvas: n, gl: a, p: i, u: f, sheets: new Map, lost: !1, aPos: a.getAttribLocation(i, "aPos"), aData: a.getAttribLocation(i, "aData") }, n.addEventListener("webglcontextlost", c => { c.preventDefault(), S.lost = !0; }), n.addEventListener("webglcontextrestored", () => { S = null; });
}
catch (n) {
    console.warn("ascii surface:", n), S = !1;
} return S || null; }
function ne(n, a) { if (n.sheets.has(a))
    return n.sheets.get(a); const { gl: i } = n, f = [...a], c = 8, o = Math.max(1, Math.ceil(f.length / c)), m = 64, e = document.createElement("canvas"); e.width = c * m, e.height = o * m; const x = e.getContext("2d"); x.fillStyle = "#fff", x.textAlign = "center", x.textBaseline = "middle", x.font = `700 ${m * .74}px ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace`, f.forEach((b, E) => x.fillText(b, E % c * m + m / 2, Math.floor(E / c) * m + m * .54)); const R = i.createTexture(); i.activeTexture(i.TEXTURE0), i.bindTexture(i.TEXTURE_2D, R), i.texImage2D(i.TEXTURE_2D, 0, i.RGBA, i.RGBA, i.UNSIGNED_BYTE, e), i.generateMipmap(i.TEXTURE_2D), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MIN_FILTER, i.LINEAR_MIPMAP_LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_MAG_FILTER, i.LINEAR), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_S, i.CLAMP_TO_EDGE), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_T, i.CLAMP_TO_EDGE); const k = { tex: R, grid: [c, o], count: f.length }; return n.sheets.size > 12 && n.sheets.clear(), n.sheets.set(a, k), k; }
const U = typeof document < "u" ? document.createElement("canvas").getContext("2d", { willReadFrequently: !0 }) : null, G = new Map;
function ee(n) { if (G.has(n))
    return G.get(n); U.clearRect(0, 0, 1, 1), U.fillStyle = "#0000", U.fillStyle = n, U.fillRect(0, 0, 1, 1); const [a, i, f, c] = U.getImageData(0, 0, 1, 1).data, o = c ? [a / 255, i / 255, f / 255, c / 255] : [0, 0, 0, 0]; return G.size > 100 && G.clear(), G.set(n, o), o; }
function le(n, a, i, f, c) { const o = Math.min(i, a / 2, n / 2), m = (l, t) => { const r = Math.abs(l - n / 2) - n / 2 + o, s = Math.abs(t - a / 2) - a / 2 + o; return Math.hypot(Math.max(r, 0), Math.max(s, 0)) + Math.min(Math.max(r, s), 0) - o; }; let e = 7; const x = () => (e = e * 16807 % 2147483647) / 2147483647, R = [], k = [], b = (l, t, r) => { R.push(l, t), k.push(r, x(), x(), Math.max(0, -m(l, t))); }, E = f * 1.2, g = Math.max(1, Math.floor(n / f)), L = Math.max(1, Math.floor(a / E)), B = (n - (g - 1) * f) / 2, _ = (a - (L - 1) * E) / 2; for (let l = 0; l < L; l++)
    for (let t = 0; t < g; t++) {
        const r = B + t * f, s = _ + l * E, p = x();
        m(r, s) < -f * .8 && p < c && b(r, s, 0);
    } const v = f * .5, d = Math.max(0, o - v), H = Math.max(0, n - 2 * o), O = Math.max(0, a - 2 * o), I = Math.PI / 2 * d, F = [H, I, O, I, H, I, O, I], q = F.reduce((l, t) => l + t, 0), T = Math.max(12, Math.round(q / (f * .85))), h = (l, t, r, s) => [l + Math.cos(r + s / Math.max(d, .001)) * d, t + Math.sin(r + s / Math.max(d, .001)) * d]; for (let l = 0; l < T; l++) {
    let t = l / T * q, r = 0;
    for (; r < 7 && t > F[r];)
        t -= F[r], r++;
    let s, p;
    r === 0 ? [s, p] = [o + t, v] : r === 1 ? [s, p] = h(n - o, o, -Math.PI / 2, t) : r === 2 ? [s, p] = [n - v, o + t] : r === 3 ? [s, p] = h(n - o, a - o, 0, t) : r === 4 ? [s, p] = [n - o - t, a - v] : r === 5 ? [s, p] = h(o, a - o, Math.PI / 2, t) : r === 6 ? [s, p] = [v, a - o - t] : [s, p] = h(o, o, Math.PI, t), b(s, p, 1);
} return { pos: new Float32Array(R), data: new Float32Array(k), count: R.length / 2 }; }
function re(n, a, i = {}) { const f = Z(); if (!f)
    return null; const c = 22, o = document.createElement("canvas"); o.className = "ui-liquid", o.setAttribute("aria-hidden", "true"), Object.assign(o.style, { position: "absolute", left: -c + "px", top: -c + "px", zIndex: "-1", pointerEvents: "none" }), n.prepend(o); const m = o.getContext("2d"), { gl: e } = f, x = e.createVertexArray(), R = e.createBuffer(), k = e.createBuffer(); let b = null, E = "", g = 0, L = !1, B = !0, _ = 0; const v = { x: 0, y: 0 }, d = { x: -999, y: -999, s: 0 }, H = () => ({ ...J, ...i }); function O(T, h, l, t) { const r = [T, h, l, t.spacing, t.density].join("|"); r !== E && (E = r, b = le(T, h, l, Math.max(2.5, t.spacing), Math.min(1, Math.max(.1, t.density))), e.bindVertexArray(x), e.bindBuffer(e.ARRAY_BUFFER, R), e.bufferData(e.ARRAY_BUFFER, b.pos, e.STATIC_DRAW), e.enableVertexAttribArray(f.aPos), e.vertexAttribPointer(f.aPos, 2, e.FLOAT, !1, 0, 0), e.bindBuffer(e.ARRAY_BUFFER, k), e.bufferData(e.ARRAY_BUFFER, b.data, e.STATIC_DRAW), e.enableVertexAttribArray(f.aData), e.vertexAttribPointer(f.aData, 4, e.FLOAT, !1, 0, 0), e.bindVertexArray(null)); } let I = performance.now(); function F(T = performance.now()) { g = 0; const h = Z(); if (!h || h.lost || !n.offsetWidth)
    return; const l = H(), t = a(), r = Math.min(.05, (T - I) / 1e3); I = T, t.still || (_ += r * l.speed); const s = n.offsetWidth, p = n.offsetHeight, Y = parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0; O(s, p, Y, l); const X = ne(h, l.chars || J.chars), W = Math.min(2, devicePixelRatio || 1), Q = s + c * 2, j = p + c * 2, w = Math.round(Q * W), A = Math.round(j * W); (o.width !== w || o.height !== A) && (o.width = w, o.height = A, o.style.width = Q + "px", o.style.height = j + "px"), (h.canvas.width < w || h.canvas.height < A) && (h.canvas.width = Math.max(h.canvas.width, w), h.canvas.height = Math.max(h.canvas.height, A)); const C = 1 - Math.exp(-r * 5.5 * Math.max(.3, l.speed)), te = t.light ? (t.light[1] / p - .5) * -.34 : Math.sin(_ * .53) * .06, ae = t.light ? (t.light[0] / s - .5) * .4 : Math.sin(_ * .38) * .09; v.x += ((t.still ? 0 : te * l.tilt) - v.x) * C, v.y += ((t.still ? 0 : ae * l.tilt) - v.y) * C; const $ = t.light && !t.still && l.hover > 0; $ && (d.s < .01 && (d.x = t.light[0], d.y = t.light[1]), d.x += (t.light[0] - d.x) * Math.min(1, C * 1.6), d.y += (t.light[1] - d.y) * Math.min(1, C * 1.6)), d.s += (($ ? l.hover : 0) - d.s) * C; const K = getComputedStyle(o), N = ee(l.ink || K.color); let M = ee(l.fill || K.outlineColor); (!t.filled || l.fill) && (M = [M[0], M[1], M[2], M[3] > 0 ? 1 : 0]), e.viewport(0, h.canvas.height - A, w, A), e.enable(e.SCISSOR_TEST), e.scissor(0, h.canvas.height - A, w, A), e.clearColor(0, 0, 0, 0), e.clear(e.COLOR_BUFFER_BIT); const u = h.u; e.useProgram(h.p), e.uniform2f(u.uSize, s, p), e.uniform1f(u.uRadius, Math.min(Y, p / 2, s / 2)), e.uniform1f(u.uPad, c), e.uniform2f(u.uCanvas, Q, j), e.uniform1f(u.uDpr, W), e.uniform2f(u.uTilt, v.x, v.y), e.uniform1f(u.uTime, _), e.uniform1f(u.uMove, t.still ? 0 : l.movement), e.uniform1f(u.uDepth, l.depth), e.uniform3f(u.uLevel, t.level == null ? -1 : t.level, t.levelWave ?? 0, t.frontSpeed ?? 0); const V = new Float32Array(12); for (let z = 0; z < 4; z++) {
    const D = (t.ripples || [])[z];
    V[z * 3] = D ? D.x : 0, V[z * 3 + 1] = D ? D.y : 0, V[z * 3 + 2] = D ? D.age : -1;
} e.uniform3fv(u.uRipple, V), e.uniform1f(u.uReach, t.reach ?? Math.max(120, s)), e.uniform4f(u.uLight, d.x, d.y, d.s, Math.max(6, l.reach)); const P = t.quiet; e.uniform4f(u.uQuiet, P ? P.x : 0, P ? P.y : 0, P ? P.w : 0, P ? P.h : 0); const y = t.block; e.uniform4f(u.uBlock, y ? y.x : 0, y ? y.y : 0, y ? y.w : 0, y ? y.h : 0), e.uniform1f(u.uBlockR, y ? Math.min(y.r ?? 0, y.w / 2, y.h / 2) : 0), e.uniform1f(u.uBase, t.flat ? 0 : 1), e.uniform1i(u.uFilled, t.filled ? 1 : 0), e.uniform1f(u.uGlyphPx, l.glyph), e.uniform1f(u.uCount, X.count), e.activeTexture(e.TEXTURE0), e.bindTexture(e.TEXTURE_2D, X.tex), e.uniform1i(u.uGlyphs, 0), e.uniform2f(u.uGrid, X.grid[0], X.grid[1]), e.uniform4f(u.uInk, N[0], N[1], N[2], N[3]), e.uniform4f(u.uFillInk, M[0], M[1], M[2], M[3]), e.bindVertexArray(x), e.drawArrays(e.POINTS, 0, b.count), e.bindVertexArray(null), m.clearRect(0, 0, w, A), m.drawImage(h.canvas, 0, 0, w, A, 0, 0, w, A), L && B && !t.still && (g = requestAnimationFrame(F)); } const q = new IntersectionObserver(([T]) => { B = T.isIntersecting, B && L && !g && (g = requestAnimationFrame(F)); }); return q.observe(n), { start() { L = !0, g || (I = performance.now(), g = requestAnimationFrame(F)); }, redraw() { g || (g = requestAnimationFrame(F)); }, remove() { L = !1, cancelAnimationFrame(g), q.disconnect(), o.remove(), e.deleteVertexArray(x), e.deleteBuffer(R), e.deleteBuffer(k); } }; }

};
__defs["components/action-button/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const action_button_js_1 = require("./action-button.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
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
        ascii_controls_js_1.STYLE_CONTROL,
        { key: "delay", label: "Response", options: [["80", "Instant"], ["1400", "Normal", true], ["4000", "Slow"]] },
        { key: "result", label: "Result", options: [["ok", "Works", true], ["fail", "Fails"]] },
    ],
    setup(ctx) {
        const { stage, view } = ctx;
        const set = (this.set = { delay: 1400, result: "ok", effect: "liquid" });
        this.look = { ...ascii_surface_js_1.ASCII_DEFAULTS };
        this.ctx = ctx;
        this.fxShow = (0, ascii_controls_js_1.asciiControls)(view, this.look, () => ctx.sync()).show;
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
                this.stops.push((0, action_button_js_1.actionButton)(b, () => new Promise((yes, no) => {
                    view.querySelector("[data-reqs]").textContent = ++reqs;
                    setTimeout(set.result === "ok" ? yes : no, set.delay);
                }), timing));
                this.stops.push((0, action_button_js_1.liveButton)(b, { estimate, light, gloss, ripple, gpu, ascii }));
            });
        };
        this.start();
    },
    // The ascii setting for the generated code: true, or only the values that were changed.
    asciiCode() { return (0, ascii_controls_js_1.asciiArg)(this.look); },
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
            if (asset.set?.effect === "ascii")
                live.ascii = asset.asciiCode();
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
        if (key === "delay")
            this.set.delay = +value;
        if (key === "result")
            this.set.result = value;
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
            (0, action_button_js_1.actionButton)(b, () => new Promise((yes) => setTimeout(yes, 1500)), { hold: 1300 });
            (0, action_button_js_1.liveButton)(b, { estimate: 1500 });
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
exports.default = asset;

};
__defs["components/ascii-controls.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STYLE_CONTROL = exports.PIC_LIQUID = exports.PIC_ASCII = void 0;
exports.asciiArg = L;
exports.asciiControls = E;
const ascii_surface_js_1 = require("./ascii-surface.js");
const h = { glyph: [3, 12, .2, 1, "px"], spacing: [3, 12, .2, 1, "px"], density: [.2, 1, .05, 0, "%"], speed: [0, 3, .1, 1, "\xD7"], movement: [0, 3, .1, 1, "\xD7"], depth: [0, 2, .1, 1, "\xD7"], tilt: [0, 2, .1, 1, "\xD7"], reach: [10, 90, 2, 0, "px"], hover: [0, 2, .1, 1, "\xD7"] }, g = [["Classic", ascii_surface_js_1.ASCII_DEFAULTS.chars], ["Letters", "oazxsdbhkKBMW&$#"], ["Code", ".,:;-_=+<>/\\{}[]#"], ["Binary", "..::0011"], ["Dots", ".\xB7:\u2022\u25CF"], ["Blocks", " \u2591\u2592\u2593\u2588"]], $ = `
.fx-chips { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; border-radius: 12px; background: color-mix(in srgb, var(--ui-ink) 5%, transparent); }
.fx-chips button { all: unset; cursor: pointer; text-align: center; padding: 7px 4px; border-radius: 9px; font: 500 13px/1 var(--ui-font); color: var(--ui-ink-2); }
.fx-chips button:hover { color: var(--ui-ink); }
.fx-chips button[aria-pressed="true"] { background: var(--ui-surface); color: var(--ui-ink); box-shadow: 0 0 0 1px var(--ui-line), 0 1px 2px rgb(0 0 0 / .06); }
.fx-chips button:focus-visible { outline: 2px solid var(--ui-focus); outline-offset: 1px; }
.fs--text input.fx-own { font: 400 13px/1 ui-monospace, "Geist Mono", monospace; letter-spacing: .06em; max-width: 62%; }
.fs--colour { cursor: pointer; }
.fs--colour input { position: absolute; inset: 0; z-index: 2; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.fs--colour b { display: inline-flex; align-items: center; gap: 8px; font: 600 13px/1 var(--ui-font); color: var(--ui-ink); font-variant-numeric: tabular-nums; }
.fs--colour b i { width: 20px; height: 20px; border-radius: 50%; border: 1px solid var(--ui-line); }
.fs--colour:has(input:focus-visible) { outline: 2px solid var(--ui-focus); outline-offset: 2px; }
/* The two pictures on the Style cards */
.pic-btn { display: grid; place-items: center; width: 108px; height: 36px; border-radius: 999px; font: 600 12px/1 var(--ui-font); }
.pic-btn--liquid { background: var(--ui-ink); color: var(--ui-surface); }
.pic-btn--ascii { position: relative; overflow: hidden; color: var(--ui-ink); }
.pic-btn--ascii pre { position: absolute; inset: -2px -4px; margin: 0; font: 400 7px/7px ui-monospace, "Geist Mono", monospace; letter-spacing: 1px; color: var(--ui-ink); opacity: .55; white-space: pre; -webkit-mask: radial-gradient(closest-side, #000 82%, transparent 100%); mask: radial-gradient(closest-side, #000 82%, transparent 100%); }
.pic-btn--ascii span { position: relative; padding: 2px 6px; border-radius: 6px; background: var(--ui-surface); }`, S = `<span class="pic-btn pic-btn--ascii"><pre>${Array.from({ length: 6 }, (i, s) => Array.from({ length: 26 }, (n, r) => ".:-=+*#%@"[(r * 7 + s * 5) % 9]).join("")).join(`
`)}</pre><span>Save</span></span>`, C = '<span class="pic-btn pic-btn--liquid">Save</span>', w = { key: "effect", label: "Style", cards: !0, options: [["liquid", "Original", !0, C], ["ascii", "ASCII", !1, S]] };
exports.PIC_ASCII = S;
exports.PIC_LIQUID = C;
exports.STYLE_CONTROL = w;
function L(i) { const s = Object.entries(i).filter(([n, r]) => r !== ascii_surface_js_1.ASCII_DEFAULTS[n]); return s.length ? "{ " + s.map(([n, r]) => `${n}: ${typeof r == "string" ? JSON.stringify(r) : +(+r).toFixed(2)}`).join(", ") + " }" : "true"; }
function E(i, s, n = () => { }) {
    document.getElementById("fx-style") || document.head.insertAdjacentHTML("beforeend", `<style id="fx-style">${$}</style>`);
    const r = document.createElement("div");
    r.className = "fx", r.hidden = !0, (i.querySelector(".grp--style") || i.querySelector(".bar")).after(r);
    const b = { glyph: "Character size", spacing: "Spacing", density: "Density", speed: "Speed", movement: "Drift", depth: "Depth", tilt: "Tilt", reach: "Cursor reach", hover: "Cursor lift" }, m = e => { const [, , , t, a] = h[e]; return a === "%" ? Math.round(s[e] * 100) + "%" : (+s[e]).toFixed(t) + (a === "px" ? "px" : a); }, o = e => { const [t, a, y] = h[e]; return `<label class="fs"><span class="fs__name">${b[e]}</span><input type="range" data-fx="${e}" min="${t}" max="${a}" step="${y}" value="${s[e]}"><output data-out="${e}"></output></label>`; }, x = (e, t) => `<label class="fs fs--colour"><span class="fs__name">${t}</span><input type="color" data-colour="${e}" aria-label="${t}"><b><i data-swatch="${e}"></i><span data-hex="${e}"></span></b></label>`, p = (e, t) => `<section class="grp"><h2 class="grp__h"><button class="grp__head" type="button" aria-expanded="false"><span>${e}</span><i class="grp__n" hidden></i><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></button></h2><div class="grp__body" role="region" aria-label="${e}" hidden>${t}</div></section>`;
    r.innerHTML = p("Characters", `<div class="fx-chips" role="group" aria-label="Character set">${g.map(([e, t]) => `<button type="button" data-set="${t.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">${e}</button>`).join("")}</div>
        <label class="fs fs--text"><span class="fs__name">Your own</span><input class="fx-own" type="text" spellcheck="false" maxlength="40" aria-label="Your own characters, lightest first"></label>`) + p("Particles", o("glyph") + o("spacing") + o("density")) + p("Motion", ["speed", "movement", "depth", "tilt"].map(o).join("")) + p("Cursor and colour", o("reach") + o("hover") + x("ink", "Characters") + x("fill", "Loading wave"));
    const c = e => r.querySelector(e), u = e => [...r.querySelectorAll(e)], v = e => { const t = i.querySelector(`.stage .ui-btn[data-variant="${e === "ink" ? "filled" : "bordered"}"]`) || i, a = document.createElement("canvas").getContext("2d"); return a.fillStyle = getComputedStyle(t).getPropertyValue(e === "ink" ? "--ui-accent" : "--ui-line-strong").trim() || "#86868B", a.fillStyle.length === 7 ? a.fillStyle.toUpperCase() : "#86868B"; }, d = e => { u("[data-fx]").forEach(t => { const a = t.dataset.fx; t.value = s[a], t.parentElement.style.setProperty("--p", (s[a] - t.min) / (t.max - t.min)); }), u("[data-out]").forEach(t => t.textContent = m(t.dataset.out)), u("[data-set]").forEach(t => t.setAttribute("aria-pressed", String(t.dataset.set === s.chars))), e || (c(".fx-own").value = g.some(([, t]) => t === s.chars) ? "" : s.chars), c(".fx-own").placeholder = s.chars; for (const t of ["ink", "fill"]) {
        const a = s[t] || v(t);
        c(`[data-swatch="${t}"]`).style.background = a, c(`[data-hex="${t}"]`).textContent = s[t] ? a : "Auto", c(`[data-colour="${t}"]`).value = a.toLowerCase();
    } }, l = (e, t, a) => { s[e] = t, d(a), n(); };
    return r.addEventListener("input", e => { const t = e.target; if (t.dataset.fx)
        l(t.dataset.fx, +t.value);
    else if (t.dataset.colour)
        l(t.dataset.colour, t.value.toUpperCase());
    else if (t.classList.contains("fx-own")) {
        const a = t.value.replace(/\s/g, "");
        a.length >= 2 && l("chars", a, !0);
    } }), r.addEventListener("click", e => { const t = e.target.closest("[data-set]"); t && l("chars", t.dataset.set); }), i.querySelector(".tune__reset")?.addEventListener("click", () => { Object.assign(s, ascii_surface_js_1.ASCII_DEFAULTS), d(), n(); }), { show(e) { r.hidden = !e, e && d(); } };
}

};
__defs["components/segmented/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const segmented_js_1 = require("./segmented.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
// Starts the liquid marker on every control inside root, with the current settings.
let settings = {};
let effect = "liquid"; // which style the page shows: ascii or liquid
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS }; // the live ASCII settings; the controls read it every frame
const stops = new Map();
function fluid(root) {
    (stops.get(root) || []).forEach((stop) => stop());
    stops.set(root, [...root.querySelectorAll(".ui-seg")].map((el) => (0, segmented_js_1.fluidSegmented)(el, root.matches(".stage") ? { ...settings, ascii: effect === "ascii" ? look : false } : {})));
}
const NAMES = ["List", "Board", "Calendar", "Timeline", "Table"];
let count = 3; // how many options the page shows, and so how many the copied code has
let uid = 0;
function seg(variant, count, { picked = 0, disabled = -1, label = "View", names = NAMES } = {}) {
    const name = "seg-" + ++uid;
    return `<div class="ui-seg" data-demo data-variant="${variant}" role="radiogroup" aria-label="${label}">` +
        names.slice(0, count).map((n, i) => `<label><input type="radio" name="${name}" value="${n.toLowerCase()}"${i === picked ? " checked" : ""}${i === disabled ? " disabled" : ""}><span>${n}</span></label>`).join("") + "</div>";
}
function demos(count) {
    return ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${v[0].toUpperCase() + v.slice(1)}</span>${seg(v, count, { picked: 1 })}</div>`).join("");
}
exports.default = {
    id: "segmented-control",
    num: "02",
    category: "Actions",
    name: "Segmented Control",
    status: "Approved",
    lead: "A small set of choices where one is always picked. The pick is obvious at a glance, every option is the same size, and it works from the keyboard without any JavaScript.",
    summary: "Makes the current choice obvious and keeps every option the same size.",
    words: "segmented control toggle switch view options radio tabs choice picker filter actions",
    demo: demos(3),
    barNote: `<p class="count">Showing <b data-out>Board</b><br>Move the cursor near it, click, drag, or use the arrow keys.</p>`,
    controls: [ascii_controls_js_1.STYLE_CONTROL, { key: "count", label: "Options", options: [["2", "2"], ["3", "3", true], ["4", "4"], ["5", "5"]] }],
    tune: {
        name: "segmented",
        plain: ["segmented.css", "segmented.js"],
        shared: ["liquid.js", "ascii-surface.js"],
        options: [
            { key: "lead", label: "Marker speed", min: 80, max: 400, step: 10, def: 230 },
            { key: "follow", label: "Back edge speed (lower trails more)", min: 60, max: 260, step: 5, def: 150 },
            { key: "stretch", label: "Stretch while moving", min: 0, max: 0.6, step: 0.02, def: 0.28 },
            { key: "attract", label: "Pull towards the cursor", min: 0, max: 1, step: 0.05, def: 0.25 },
            { key: "gloss", label: "Light that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
            { key: "bud", label: "Drop under the option you point at", toggle: true, def: true },
            { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
        ],
        rebuild(opts, { stage }) { settings = { ...opts }; fluid(stage); },
        code({ variant, size, shape, opts }) {
            opts = effect === "ascii" ? { ...opts, ascii: (0, ascii_controls_js_1.asciiArg)(look) } : opts;
            const has = Object.keys(opts).length;
            const obj = "{ " + Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ") + " }";
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
            const items = NAMES.slice(0, count).map((n, i) => `  <label><input type="radio" name="view" value="${n.toLowerCase()}"${i ? "" : " checked"}><span>${n}</span></label>`).join("\n");
            const html = `<div class="ui-seg" ${attrs} role="radiogroup" aria-label="View">
${items}
</div>

<script type="module">
  import { fluidSegmented } from "./segmented.js";

  const control = document.querySelector(".ui-seg");

  // The liquid marker and drag to pick. Without this line it still works, with a simpler marker.
  fluidSegmented(control${has ? ", " + obj : ""});

  control.addEventListener("change", (event) => {
    console.log(event.target.value); // "list", "board" or "calendar"
  });
</script>`;
            const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, has && `fluid={${obj}}`].filter(Boolean);
            const react = `"use client";

import { useState } from "react";
import { Segmented } from "@/components/ux/segmented/Segmented";

export function ViewPicker() {
  const [view, setView] = useState<"list" | "board" | "calendar">("list");

  return (
    <Segmented
      label="View"
      name="view"
      value={view}
      onChange={setView}
      ${props.join("\n      ")}
      options={[
        { value: "list", label: "List" },
        { value: "board", label: "Board" },
        { value: "calendar", label: "Calendar" },
      ]}
    />
  );
}`;
            return { html, react };
        },
    },
    setup({ stage, view, sync }) {
        this.fx = (0, ascii_controls_js_1.asciiControls)(view, look, sync);
        this.fx.show(false);
        fluid(stage);
        stage.addEventListener("change", (e) => {
            const label = e.target.closest("label");
            if (label)
                view.querySelector("[data-out]").textContent = label.textContent;
        });
    },
    onControl(key, value, { stage, view, sync }) {
        if (key === "effect") {
            effect = value;
            this.fx.show(value === "ascii");
            fluid(stage);
            return sync();
        }
        if (key !== "count")
            return;
        count = +value;
        stage.querySelector(".stage-in").innerHTML = demos(count);
        fluid(stage);
        view.querySelector("[data-out]").textContent = NAMES[1];
        sync(); // re-apply size and width to the new controls
    },
    preview(el, play) {
        const names = ["Day", "Week", "Month"]; // short labels, so the small card preview never wraps
        el.innerHTML = seg("filled", 3, { picked: 0, names }) + seg("bordered", 3, { picked: 1, names });
        fluid(el);
        // Picks the next option in each control in turn, so the liquid marker is seen flowing.
        const controls = [...el.querySelectorAll(".ui-seg")];
        play((i) => {
            const radios = [...controls[i % 2].querySelectorAll("input")];
            const next = radios[(radios.findIndex((r) => r.checked) + 1) % radios.length];
            next.checked = true;
            next.dispatchEvent(new Event("change", { bubbles: true }));
        }, 1500);
    },
    states(grid) {
        const cols = ["Two options", "Three options", "One unavailable"];
        grid.style.setProperty("--cols", cols.length);
        grid.innerHTML = "<span></span>" + cols.map((c) => `<span class="col">${c}</span>`).join("") +
            ["filled", "bordered"].map((v) => `<span class="col">${v[0].toUpperCase() + v.slice(1)}</span>` +
                seg(v, 2) + seg(v, 3, { picked: 1 }) + seg(v, 3, { picked: 0, disabled: 2 })).join("");
    },
    notes: {
        problem: [
            "The chosen option looks almost the same as the others, so people can't tell what is on.",
            "Options are different widths, and the control jumps when the labels change.",
            "The options are tiny and packed together, so taps land on the wrong one.",
            "It is built from plain boxes, so arrow keys do nothing and screen readers don't say which one is picked.",
            "The moving marker stretches or lags, and it ignores the reduced-motion setting.",
        ],
        pattern: [
            "A solid or outlined marker sits behind the chosen option, so the pick never depends on colour alone.",
            "Every option is the same width, set by the longest label.",
            "Each option is at least 44px tall to tap, and long labels wrap instead of being cut off.",
            "Real radio buttons underneath: Tab enters, arrow keys move, and it submits with a form.",
            "The marker flows like thick liquid: the front glides to the new pick and the rest pours after it, with a full head and a thinner tail, then eases to rest with no bounce.",
            "It can be dragged: it flows behind the finger and lands on the nearest option.",
            "The letters change colour exactly where the marker's edge crosses them.",
            "It is drawn to the cursor: as the pointer comes near, the marker reaches out towards it, then lets go as the pointer leaves.",
            "It sinks slightly when pressed.",
            "With reduced motion it jumps straight to the new place.",
        ],
        limits: [
            "More than five options, or long labels. Use a dropdown instead.",
            "Five options on a phone. Keep to three or four there, with short labels.",
            "Switching between pages or large sections. Use tabs.",
            "A single on or off setting. Use a switch.",
            "Picking several things at once. Use checkboxes or chips.",
            "Choices that need explaining. Use a radio list with a line of help under each.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/segmented/example.html" },
        { tab: "CSS", name: "segmented.css", path: "components/segmented/segmented.css" },
        { tab: "JavaScript", name: "segmented.js", path: "components/segmented/segmented.js" },
        { tab: "React", name: "Segmented.tsx", path: "components/segmented/Segmented.tsx" },
    ],
    codeNote: "No dependencies. It works with the CSS alone; the script is optional and adds the liquid marker and drag. The code shown here is the exact code running the controls on this page. It also needs the shared tokens.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "The look. Both use the same sizes, type and tokens."],
        ["data-shape", "<code>pill</code>", "<code>pill</code> for fully rounded ends, <code>rounded</code> for rounded corners. Works on the control or on any parent."],
        ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px. The small size still takes a 44px tap."],
        ["data-block", "off", "Fills the width of its container, for phone layouts."],
        ["Options", "2 to 5", "One <code>label</code> per option. The control counts them itself."],
        ["checked", "first option", "Put <code>checked</code> on the option that starts selected."],
        ["disabled", "off", "Put <code>disabled</code> on an option that can't be picked right now."],
        ["segmented.js", "optional", "Turns the marker liquid and adds drag to pick. Without it the marker still slides and settles."],
        ["lead", "<code>230</code>", "How quickly the front glides to the new pick."],
        ["follow", "<code>150</code>", "How quickly the back edge follows. Lower leaves a longer trail."],
        ["stretch", "<code>0.28</code>", "The most the marker may lengthen while it travels, as a share of one option. Its height and corners never change."],
        ["attract", "<code>0.25</code>", "How far the marker reaches towards the cursor, in options. <code>0</code> turns it off."],
        ["--ui-accent", "black, white in dark", "The colour of the marker. Set <code>--ui-on-accent</code> with it for the Filled label."],
    ],
    checklist: [
        [1, "Filled and Bordered variants from the shared token set."],
        [1, "Light and dark themes."],
        [1, "Keyboard path: Tab to enter, arrow keys to move, built on real radio buttons."],
        [1, "Reduced-motion version: the marker jumps, with no flowing or stretching. Drag still works."],
        [1, "Phone width: full-width option, 44px tap area at every size, labels wrap."],
        [1, "Weight: no dependencies. About 5 KB of CSS and 7 KB of optional JavaScript before compression."],
        [0, "Drag on real phones and tablets. It is tested with a simulated pointer only."],
        [0, "Screen reader pass with VoiceOver and NVDA."],
        [0, "React wrapper. Typed and written, not yet run inside a React project."],
        [0, "Older browsers. The marker relies on the CSS :has() selector, so it needs a browser from 2024 or later. Where animated custom properties are missing, it jumps instead of stretching."],
        [0, "Right-to-left languages. The marker moves the wrong way there until that is added."],
    ],
};

};
__defs["components/segmented/segmented.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fluidSegmented = fluidSegmented;
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
/**
 * Liquid marker for the segmented control. The control works without this file;
 * with it, the marker flows like a drop of thick liquid:
 *   - the front glides to the new pick and the rest pours after it, with a full
 *     rounded head and a thinner tail, then eases to rest with no bounce
 *   - the letters change colour exactly where the marker's edge crosses them
 *   - it is drawn to the cursor: as the pointer comes near, the marker reaches out
 *     towards it, sideways and a little up or down, and lets go as the pointer leaves
 *   - it sinks slightly when pressed
 *   - it can be dragged, flowing behind the finger and landing on the nearest option
 * People who ask their device for reduced motion get a marker that simply jumps.
 *
 * @param {HTMLElement} control  The .ui-seg element.
 * @param {{ lead?: number, follow?: number, stretch?: number, attract?: number, gpu?: boolean, gloss?: number, bud?: boolean }} [options]
 *   lead    How quickly the front glides to its target. Default 230.
 *   follow  How quickly the back edge follows. Lower leaves a longer trail. Default 150.
 *   stretch The most the marker may lengthen while it travels, as a share of one option, 0 to 0.6. Default 0.28.
 *           Its height and corners never change.
 *   attract How far the marker reaches towards the cursor, in options. 0 turns it off. Default 0.25.
 *   ascii   Build the control from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   gpu     Draw the marker on the graphics chip. Default true; falls back by itself if it cannot.
 *   gloss   Strength of the light on the marker that follows the cursor, 0 to 1. Default 0.35.
 *   bud     A small drop appears under the option you point at, and the marker absorbs it when it arrives. Default true.
 * @returns {() => void} Call it to remove the behaviour.
 */
function fluidSegmented(control, options = {}) {
    const { lead = 230, follow = 150, stretch = 0.28, attract = 0.25, gpu = true, gloss = 0.35, bud = true, ascii = false } = options;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    const path = document.createElementNS(NS, "path");
    svg.setAttribute("class", "ui-seg__liquid");
    svg.setAttribute("aria-hidden", "true");
    svg.append(path);
    // A second copy of the labels in the "picked" colour, shown only inside the marker's
    // shape. As the marker flows across a word, the letters change colour exactly at its edge.
    const ink = document.createElement("div");
    ink.className = "ui-seg__ink";
    ink.setAttribute("aria-hidden", "true");
    control.querySelectorAll("label").forEach((label) => {
        const copy = document.createElement("span");
        copy.textContent = label.textContent;
        if (label.querySelector("input:disabled"))
            copy.setAttribute("data-off", "");
        ink.append(copy);
    });
    control.append(svg, ink);
    control.setAttribute("data-liquid", "");
    // The marker is drawn on the graphics chip when it can be. The SVG path is still worked out,
    // because the letters' colour change is cut to its shape.
    // With `ascii`, the track and marker are characters instead: a quiet track with the marker raised on it.
    const scene = { block: null, quiet: null };
    let pointer = null;
    const chars = gpu && ascii ? (0, ascii_surface_js_1.asciiSurface)(control, () => {
        const calm = still();
        return { filled: control.dataset.variant !== "bordered", flat: true, block: scene.block, quiet: scene.quiet,
            light: calm ? null : pointer, ripples: [], still: calm };
    }, ascii === true ? {} : ascii) : null;
    if (chars)
        control.setAttribute("data-ascii", "");
    const surface = gpu && !chars ? (0, liquid_js_1.liquidSurface)(control, { pad: 12, onLook: () => draw() }) : null;
    if (surface || chars)
        control.setAttribute("data-gpu", "");
    const drop = { x: 0, to: 0, at: 0 }; // the bud: how grown it is, and which option it sits under
    const radios = () => [...control.querySelectorAll('input[type="radio"]')];
    const labels = () => [...control.querySelectorAll("label")];
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!control.closest('[data-motion="reduce"]');
    // The marker's left and right edges each glide to their target with no bounce. The front
    // one is quick, the back one slow, and a little surface tension keeps them together.
    // A third value is how tall the marker is when pressed.
    let picked = Math.max(0, radios().findIndex((r) => r.checked));
    const left = { x: picked, v: 0, to: picked };
    const right = { x: picked + 1, v: 0, to: picked + 1 };
    const tall = { x: 1, v: 0, to: 1 };
    const bob = { x: 0, v: 0, to: 0 }; // pixels the marker drifts up or down towards the cursor
    let frame = 0;
    let last = 0;
    let heading = 0; // which way the marker is flowing: -1, 0 or 1
    let lean = 0; // the same, smoothed, so the head and tail swap over gradually
    let start = null;
    let dragging = false;
    function step(dt) {
        const aim = (left.to + right.to) / 2 - (left.x + right.x) / 2;
        if (Math.abs(aim) > 0.03)
            heading = Math.sign(aim);
        lean += (heading - lean) * Math.min(1, dt * 14);
        const length = right.x - left.x;
        const pull = 10 * (length - 1) + 4 * (right.v - left.v); // surface tension and thickness
        // Damping is set close to the point where a spring stops bouncing, so everything eases in.
        const force = (edge, isFront, inward) => {
            const k = heading === 0 ? 160 : isFront ? lead : follow;
            return k * (edge.to - edge.x) - 1.85 * Math.sqrt(k) * edge.v + inward;
        };
        const fl = force(left, heading < 0, pull);
        const fr = force(right, heading > 0, -pull);
        left.v += fl * dt;
        right.v += fr * dt;
        left.x += left.v * dt;
        right.x += right.v * dt;
        tall.v += (-260 * (tall.x - tall.to) - 30 * tall.v) * dt;
        tall.x += tall.v * dt;
        bob.v += (-140 * (bob.x - bob.to) - 22 * bob.v) * dt;
        bob.x += bob.v * dt;
        drop.x += (drop.to - drop.x) * Math.min(1, dt * 16);
    }
    function draw() {
        const box = control.getBoundingClientRect();
        if (!box.width)
            return; // hidden, nothing to draw yet
        const pad = parseFloat(getComputedStyle(control).paddingLeft) || 0;
        const count = radios().length || 1;
        const w = (box.width - 2 * pad) / count;
        const fullH = box.height - 2 * pad;
        const radius = Math.min(Number.isFinite(parseFloat(getComputedStyle(labels()[0] || control).borderTopLeftRadius)) ? parseFloat(getComputedStyle(labels()[0] || control).borderTopLeftRadius) : 8, fullH / 2);
        // The track's walls stop the marker; being pressed against one makes it bulge.
        let x0 = pad + Math.max(0, left.x) * w + 0.5;
        let x1 = pad + Math.min(count, right.x) * w - 0.5;
        if (x1 - x0 < 2 * radius) {
            const mid = (x0 + x1) / 2;
            x0 = mid - radius;
            x1 = mid + radius;
        }
        // One solid capsule from start to finish. The front edge leads and the back edge follows
        // a moment later, so the marker gets a little longer while it travels. Its height and
        // corners never change, and the extra length has a soft ceiling, so it cannot smear,
        // pinch in the middle or lose its shape.
        if (still()) { /* drawn exactly on the option */ }
        else {
            const most = Math.max(0, stretch) * w;
            const extra = Math.max(0, x1 - x0 - w);
            const cut = most > 0 ? extra - most * Math.tanh(extra / most) : extra;
            const tail = (1 + lean) / 2; // 1 when the back edge is the left one
            x0 += cut * tail;
            x1 -= cut * (1 - tail);
        }
        const half = (fullH * tall.x - 1) / 2;
        const cy = pad + fullH / 2;
        const r = Math.min(radius, half);
        const f = (n) => n.toFixed(2);
        const d = `M${f(x0 + r)} ${f(cy - half)}H${f(x1 - r)}` +
            `A${f(r)} ${f(r)} 0 0 1 ${f(x1)} ${f(cy - half + r)}V${f(cy + half - r)}` +
            `A${f(r)} ${f(r)} 0 0 1 ${f(x1 - r)} ${f(cy + half)}H${f(x0 + r)}` +
            `A${f(r)} ${f(r)} 0 0 1 ${f(x0)} ${f(cy + half - r)}V${f(cy - half + r)}` +
            `A${f(r)} ${f(r)} 0 0 1 ${f(x0 + r)} ${f(cy - half)}Z`;
        path.setAttribute("d", d);
        ink.style.clipPath = `path("${d}")`;
        if (chars) {
            scene.block = { x: x0, y: cy - half, w: x1 - x0, h: half * 2, r };
            // The chosen word sits in a calm patch of the marker, so it always reads.
            const at = Math.max(0, radios().findIndex((radio) => radio.checked)), word = labels()[at]?.querySelector("span");
            const tw = word ? Math.min(w - 8, word.scrollWidth) : w * 0.5;
            scene.quiet = { x: (x0 + x1) / 2 - tw / 2 + 6, y: cy - 7, w: Math.max(4, tw - 12), h: 14 };
            still() ? chars.redraw() : chars.start();
            return;
        }
        if (!surface)
            return;
        const shapes = [{ x: x0, y: cy - half, w: x1 - x0, h: half * 2, r }];
        // The bud: a small drop under the option being pointed at.
        if (drop.x > 0.02) {
            const dr = 3 * drop.x;
            const bx = pad + (drop.at + 0.5) * w, by = pad + fullH - 6;
            // Drawn only while the marker is clear of it, so the two never merge into a lump.
            if (bx + dr + 10 < x0 || bx - dr - 10 > x1)
                shapes.push({ x: bx - dr, y: by - dr, w: dr * 2, h: dr * 2, r: dr });
        }
        surface.draw(shapes, { outline: control.dataset.variant === "bordered", blend: 0.01, gloss: still() ? 0 : gloss, light: pointer });
    }
    function tick(now) {
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        for (let i = 0; i < 4; i++)
            step(dt / 4);
        draw();
        const moving = [left, right, tall, bob].some((s) => Math.abs(s.x - s.to) > 0.002 || Math.abs(s.v) > 0.02) || Math.abs(drop.to - drop.x) > 0.02;
        frame = moving ? requestAnimationFrame(tick) : 0;
        if (!moving) {
            [left, right, tall, bob].forEach((s) => { s.x = s.to; s.v = 0; });
            heading = 0;
            lean = 0;
            draw();
        }
    }
    function go() {
        if (still()) {
            [left, right, tall, bob].forEach((s) => { s.x = s.to; s.v = 0; });
            draw();
            return;
        }
        if (!frame) {
            last = performance.now();
            frame = requestAnimationFrame(tick);
        }
    }
    function settle(index) {
        left.to = index;
        right.to = index + 1;
        tall.to = 1;
        bob.to = 0;
        go();
    }
    function onChange() {
        picked = Math.max(0, radios().findIndex((r) => r.checked));
        drop.to = 0;
        settle(picked);
    }
    // Where the pointer is, counted in options: 1.5 is the middle of the second one.
    function place(event) {
        const box = control.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(control).paddingLeft) || 0;
        const count = radios().length;
        const at = (event.clientX - box.left - pad) / ((box.width - 2 * pad) / count);
        return { count, at, index: Math.min(count - 1, Math.max(0, Math.floor(at))) };
    }
    function onDown(event) {
        if (event.button)
            return;
        near = false;
        start = { x: event.clientX, id: event.pointerId };
        tall.to = 0.94; // sink a little
        go();
    }
    function onMove(event) {
        if (!start)
            return;
        const { count, at } = place(event);
        if (event.pointerId !== start.id)
            return;
        // After a small movement it becomes a drag, so a plain tap is never mistaken for one.
        if (!dragging) {
            if (Math.abs(event.clientX - start.x) < 6)
                return;
            dragging = true;
            control.setPointerCapture(start.id);
            control.setAttribute("data-drag", "");
        }
        const edge = Math.min(count - 1, Math.max(0, at - 0.5));
        left.to = edge;
        right.to = edge + 1;
        go();
    }
    function onUp(event) {
        if (!start || event.pointerId !== start.id)
            return;
        const wasDragging = dragging;
        start = null;
        dragging = false;
        control.removeAttribute("data-drag");
        if (!wasDragging)
            return settle(picked);
        // Letting go over an option that can't be picked returns the marker to where it was.
        const { index } = place(event);
        const target = radios()[index];
        if (event.type === "pointerup" && target && !target.disabled && index !== picked) {
            target.checked = true;
            target.dispatchEvent(new Event("change", { bubbles: true }));
            target.focus({ preventScroll: true });
        }
        else {
            settle(picked);
        }
    }
    // The cursor attracts the marker. The pull is strongest over the control and fades
    // to nothing about two control-heights away. Mouse only; touch has no hover.
    let near = false;
    function onNear(event) {
        if (start || !attract || event.pointerType !== "mouse" || still())
            return;
        const box = control.getBoundingClientRect();
        if (!box.width)
            return;
        const { count, at } = place(event);
        const dy = event.clientY - (box.top + box.height / 2);
        const above = Math.max(0, Math.abs(dy) / box.height - 0.5); // 0 while over the control
        const beside = Math.max(0, -at, at - count); // 0 while between its ends
        const strength = Math.max(0, 1 - above / 1.5) * Math.max(0, 1 - beside / 1.5);
        if (!strength) {
            if (near) {
                near = false;
                settle(picked);
            }
            return;
        }
        near = true;
        const away = at - (picked + 0.5); // cursor relative to the marker's middle
        const reach = Math.sign(away) * Math.min(attract, Math.max(0, Math.abs(away) - 0.5) * 0.6) * strength;
        const drift = Math.max(-0.5, Math.min(0.5, away)) * 0.1 * strength; // a small shift while inside it
        left.to = picked + drift + (reach < 0 ? reach : reach * 0.12);
        right.to = picked + 1 + drift + (reach > 0 ? reach : reach * 0.12);
        bob.to = 0;
        go();
    }
    const events = [
        ["change", onChange], ["pointerdown", onDown], ["pointermove", onMove],
        ["pointerup", onUp], ["pointercancel", onUp],
    ];
    events.forEach(([name, fn]) => control.addEventListener(name, fn));
    window.addEventListener("pointermove", onNear, { passive: true });
    // For the graphics-chip marker: where the cursor is (for the light), and which option it is over (for the bud).
    function onPoint(event) {
        if (event.pointerType !== "mouse")
            return;
        const box = control.getBoundingClientRect();
        const x = event.clientX - box.left, y = event.clientY - box.top;
        const close = x > -50 && y > -50 && x < box.width + 50 && y < box.height + 50;
        const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
        const over = inside ? place(event).index : -1;
        const wants = bud && !still() && !dragging && over >= 0 && over !== picked && !radios()[over]?.disabled ? 1 : 0;
        if (wants)
            drop.at = over;
        if (close || pointer || wants !== drop.to) {
            pointer = close ? [x, y] : null;
            drop.to = wants;
            if (!frame) {
                if (still())
                    draw();
                else
                    go();
            }
        }
    }
    if (surface || chars)
        window.addEventListener("pointermove", onPoint, { passive: true });
    const resize = new ResizeObserver(draw);
    resize.observe(control);
    // Redraw when the shape, size or look is switched on the control itself.
    const watch = new MutationObserver(draw);
    watch.observe(control, { attributes: true, attributeFilter: ["data-shape", "data-size", "data-variant"] });
    draw();
    return () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onNear);
        window.removeEventListener("pointermove", onPoint);
        surface?.remove();
        chars?.remove();
        control.removeAttribute("data-gpu");
        control.removeAttribute("data-ascii");
        resize.disconnect();
        watch.disconnect();
        events.forEach(([name, fn]) => control.removeEventListener(name, fn));
        control.removeAttribute("data-liquid");
        svg.remove();
        ink.remove();
    };
}

};
__defs["components/password-field/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const password_field_js_1 = require("./password-field.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
let effect = "liquid";
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS };
let shown = [];
function wire(stage) {
    shown.forEach((f) => f.destroy());
    shown = [...stage.querySelectorAll(".ui-pass")].map((el) => (0, password_field_js_1.passwordField)(el, { ascii: effect === "ascii" ? look : false }));
}
const EYE = `<button class="ui-pass__eye" type="button"><svg viewBox="0 0 20 20" aria-hidden="true">` +
    `<g class="ui-pass__shut"><path d="M2.5 9q7.5 6.5 15 0"/><path d="M5.2 12.4l-1.1 1.9M10 13.6v2.3M14.8 12.4l1.1 1.9"/></g>` +
    `<g class="ui-pass__open"><path d="M2 10q8-7.6 16 0-8 7.6-16 0z"/><circle class="ui-pass__pupil" cx="10" cy="10" r="2.5"/></g></svg></button>`;
let uid = 0;
const cap = (s) => s[0].toUpperCase() + s.slice(1);
function field(variant, { value = "", rules = true, style = "" } = {}) {
    const id = "pass-" + ++uid;
    return `<div class="ui-field ui-pass" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}>` +
        `<label class="ui-field__label" for="${id}">Password</label>` +
        `<div class="ui-field__box"><span class="ui-pass__level" aria-hidden="true"><i></i></span>` +
        `<input class="ui-field__input" id="${id}" type="password" autocomplete="new-password" required value="${value}" aria-describedby="${id}-rules ${id}-msg">` +
        `<span class="ui-pass__caps"></span>${EYE}</div>` +
        (rules ? `<ul class="ui-pass__rules" id="${id}-rules"></ul><p class="ui-field__msg" id="${id}-msg"></p>` : "") + `</div>`;
}
exports.default = {
    id: "password-field",
    num: "04",
    category: "Forms",
    name: "Password Field",
    status: "Approved",
    lead: "A password field that lets you see what you typed and tells you the rules before you break them. The rules tick off as you go, and a liquid level rises inside the field as you get closer.",
    summary: "Show and hide, rules that tick off as you type, and a Caps Lock notice.",
    words: "password field show hide reveal eye rules strength requirements caps lock sign up login form forms",
    demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v)}</div>`).join(""),
    barNote: `<p class="count">Type a password and watch the rules tick off.<br>Press the eye, and try Caps Lock.</p>`,
    controls: [ascii_controls_js_1.STYLE_CONTROL],
    setup({ stage, view }) { this.fx = (0, ascii_controls_js_1.asciiControls)(view, look); this.fx.show(false); wire(stage); },
    onControl(key, value, { stage }) {
        if (key === "effect") {
            effect = value;
            this.fx.show(value === "ascii");
            wire(stage);
        }
    },
    copyTweak: (text) => effect !== "ascii" ? text : text.replace('passwordField(document.querySelector(".ui-pass"));', `passwordField(document.querySelector(".ui-pass"), { ascii: ${(0, ascii_controls_js_1.asciiArg)(look)} });`),
    preview(el, play) {
        let live = [];
        const build = () => {
            live.forEach((f) => f.destroy());
            el.innerHTML = `<div style="display:grid;gap:12px;width:100%;max-width:270px">` +
                field("filled", { rules: false }) + field("bordered", { rules: false }) + `</div>`;
            live = [...el.querySelectorAll(".ui-pass")].map((f) => { f.setAttribute("data-block", ""); return (0, password_field_js_1.passwordField)(f); });
        };
        build();
        // Types a password, shows it, and finishes it, in one field and then the other. Then starts again.
        const text = "sunrise2026";
        const type = (which, n) => {
            const input = el.querySelectorAll("input")[which];
            if (n === 8)
                live[which].show(true);
            const length = n < 8 ? n : n - 1;
            if (n !== 8 && length <= text.length) {
                input.value = text.slice(0, length);
                input.dispatchEvent(new Event("input", { bubbles: true }));
            }
        };
        play((i) => {
            const n = i % 56;
            if (n === 0)
                build();
            else if (n <= 13)
                type(0, n);
            else if (n >= 20 && n <= 33)
                type(1, n - 19);
        }, 150);
    },
    states(grid) {
        const cols = [["Typing", "sunrise"], ["Shown", "sunrise2026"], ["All met", "sunrise2026"]];
        grid.style.setProperty("--cols", cols.length);
        grid.style.alignItems = "start";
        grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
            ["filled", "bordered"].map((v) => `<span class="col" style="padding-top:34px">${cap(v)}</span>` +
                cols.map(([, value]) => field(v, { value, style: "width:232px" })).join("")).join("");
        grid.querySelectorAll(".ui-pass").forEach((el, i) => {
            const api = (0, password_field_js_1.passwordField)(el, { liquid: false });
            if (i % 3 === 1)
                api.show(true);
        });
    },
    notes: {
        problem: [
            "You can't see what you typed, so one slip means starting again or being locked out.",
            "The rules only appear after you break them, one at a time.",
            "The rules are a paragraph of small print that nobody reads.",
            "Pressing “show” moves the caret to the end or drops focus, so you lose your place.",
            "Caps Lock is on and nothing tells you.",
            "Pasting is blocked, which breaks password managers and pushes people to weaker passwords.",
        ],
        pattern: [
            "A show and hide button that keeps focus and the caret where they were. It hides again when the form is sent.",
            "The rules are listed from the start, and each one ticks off the moment it is met.",
            "Nothing is marked wrong while you type. Missing rules are only pointed out once you leave the field.",
            "A liquid level rises inside the field as rules are met, so progress is visible without reading.",
            "A notice appears in the field when Caps Lock is on.",
            "Pasting and password managers work as normal. Length counts more than odd characters.",
            "The eye opens when the password is shown and glances towards the caret, and a wave runs through the outline.",
        ],
        limits: [
            "Sign-in forms should not list rules. Pass an empty rule list and it becomes a plain show and hide field.",
            "One-time codes. Use a code input with one box per digit.",
            "Card numbers and PINs. Those need masking, not a show button.",
            "A second “confirm password” field. With a show button, people can check it themselves.",
            "Real strength scoring. These rules are simple checks, not a measure of how guessable a password is.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/password-field/usage.html.txt" },
        { tab: "CSS", name: "password-field.css", path: "components/password-field/password-field.css" },
        { tab: "JavaScript", name: "password-field.js", path: "components/password-field/password-field.js" },
        { tab: "React", name: "PasswordField.tsx", path: "components/password-field/PasswordField.tsx.txt" },
    ],
    codeNote: "It builds on the Smart Field, so it needs that asset's CSS and JavaScript as well, plus the shared tokens. No other dependencies. The code shown here is the exact code running the fields on this page.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "The look. Both use the same sizes, type and tokens."],
        ["data-shape", "<code>pill</code>", "<code>pill</code> for fully rounded ends, <code>rounded</code> for rounded corners."],
        ["data-size", "<code>md</code>", "<code>sm</code> 36px, <code>md</code> 44px, <code>lg</code> 52px tall. The eye button is always at least 44px wide."],
        ["data-block", "off", "Fills the width of its container. Otherwise the field is 280px wide."],
        ["rules", "3 built-in rules", "A list of rules, each with a label, a fix and a test. Pass an empty list for sign-in."],
        ["labels", "English", "The words for the button, the Caps Lock notice and the screen-reader progress line."],
        ["autocomplete", "set on the input", "<code>new-password</code> when creating one, <code>current-password</code> when signing in, so password managers know what to do."],
        ["Smart Field options", "same defaults", "<code>liquid</code>, <code>ripple</code>, <code>attract</code> and <code>messages</code> all work here too."],
        ["--ui-accent", "black, white in dark", "The colour of the level, the ticks and the outline."],
    ],
    checklist: [
        [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
        [1, "Light and dark themes."],
        [1, "Keyboard path: Tab to the field, Tab to the eye button, Enter or Space to show and hide."],
        [1, "Reduced-motion version: the eye, ticks and level change without springing or drawing."],
        [1, "Phone width: full-width option, 44px eye button, 16px text so iPhones don't zoom."],
        [1, "Weight: about 4 KB of CSS and 6 KB of JavaScript before compression, on top of the Smart Field."],
        [0, "Password managers and browser autofill, which add their own buttons inside the field."],
        [0, "Screen reader pass with VoiceOver and NVDA: the button's label, the rules and the progress line."],
        [0, "Caps Lock on real keyboards. Browsers only report it when a key is pressed, so the notice appears on the first keystroke."],
        [0, "React wrapper. Typed and written, not yet run inside a React project."],
        [0, "Safari and Firefox, and on-screen keyboards on real phones."],
    ],
};

};
__defs["components/password-field/password-field.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultRules = void 0;
exports.passwordField = passwordField;
const smart_field_js_1 = require("../smart-field/smart-field.js");
const COMMON = ["password", "password1", "password123", "passw0rd", "1234567890", "12345678910", "qwertyuiop",
    "qwerty1234", "qwerty12345", "iloveyou12", "letmein123", "welcome123", "admin12345", "abc1234567", "1q2w3e4r5t"];
/** The default rules. Length first: long passwords matter more than odd characters. */
exports.defaultRules = [
    { label: "10 or more characters", fix: "Use at least 10 characters.", test: (v) => v.length >= 10 },
    { label: "A letter and a number", fix: "Add a letter and a number.", test: (v) => /[A-Za-z]/.test(v) && /\d/.test(v) },
    { label: "Not a common password", fix: "That one is too common.", test: (v) => v.length > 0 && !COMMON.includes(v.toLowerCase()) },
];
const TICK = `<svg viewBox="0 0 10 10" aria-hidden="true"><path pathLength="1" d="M2 5.3l2 2 4-4.4"/></svg>`;
/**
 * Password field: see what you typed, and know the rules before you break them.
 *
 *   - A show and hide button that keeps your place in the text.
 *   - The rules are listed up front and tick off the moment each is met.
 *   - A liquid level rises inside the field as rules are met.
 *   - A notice when Caps Lock is on.
 *   - Pasting and password managers work as normal.
 *   - It hides the password again when the form is sent.
 * Problems are only pointed out after leaving the field, the same as the Smart Field.
 *
 * @param {HTMLElement} field  The .ui-field.ui-pass element.
 * @param {{
 *   rules?: { label: string, fix: string, test: (value: string) => boolean }[],
 *   labels?: { show?: string, hide?: string, caps?: string, progress?: (met: number, total: number) => string },
 * } & Parameters<typeof smartField>[1]} [options]
 *   rules   Your own rules. Pass an empty list for a sign-in field, which should not show rules.
 *   labels  The words for the button, the Caps Lock notice and the screen-reader progress line.
 *   Any Smart Field option (liquid, ripple, attract, messages) also works here.
 * @returns {{ check: () => Promise<boolean>, show: (visible: boolean) => void, destroy: () => void }}
 */
function passwordField(field, options = {}) {
    const { rules = exports.defaultRules, labels = {}, ...rest } = options;
    const words = {
        show: "Show password",
        hide: "Hide password",
        caps: "Caps Lock on",
        progress: (met, total) => `${met} of ${total} password rules met`,
        ...labels,
    };
    const input = field.querySelector("input");
    const eye = field.querySelector(".ui-pass__eye");
    const list = field.querySelector(".ui-pass__rules");
    const caps = field.querySelector(".ui-pass__caps");
    // Build the list from the rules, so the words and the checks live in one place.
    if (list) {
        list.innerHTML = rules.map((rule) => `<li><span class="ui-pass__dot">${TICK}</span>${rule.label}</li>`).join("");
        list.hidden = !rules.length;
    }
    if (caps) {
        caps.textContent = words.caps;
        caps.setAttribute("role", "status");
    }
    const items = list ? [...list.children] : [];
    // One quiet line for screen readers, updated after a pause so it does not talk over typing.
    const spoken = document.createElement("span");
    spoken.className = "ui-sr";
    spoken.setAttribute("role", "status");
    field.append(spoken);
    let speakTimer;
    const smart = (0, smart_field_js_1.smartField)(field, {
        ...rest,
        validate: (value) => rules.find((rule) => !rule.test(value))?.fix,
    });
    function update() {
        const value = input.value;
        let met = 0;
        rules.forEach((rule, i) => {
            const ok = rule.test(value);
            if (ok)
                met++;
            items[i]?.toggleAttribute("data-met", ok);
        });
        field.style.setProperty("--ui-pass-level", rules.length && value ? met / rules.length : 0);
        clearTimeout(speakTimer);
        if (rules.length && value)
            speakTimer = setTimeout(() => { spoken.textContent = words.progress(met, rules.length); }, 700);
        look();
    }
    // The open eye glances towards the caret: left for the start of the text, right for the end.
    function look() {
        const length = input.value.length || 1;
        const at = (input.selectionEnd ?? length) / length;
        eye?.style.setProperty("--ui-pass-look", ((at - 0.5) * -3).toFixed(2) + "px");
    }
    function show(visible) {
        const start = input.selectionStart, end = input.selectionEnd, focused = document.activeElement === input;
        input.type = visible ? "text" : "password";
        eye.setAttribute("aria-pressed", String(visible));
        eye.setAttribute("aria-label", visible ? words.hide : words.show);
        // Changing the type can lose the caret; put it back where it was.
        if (focused && start != null)
            requestAnimationFrame(() => input.setSelectionRange(start, end));
        // A wave runs through the outline from the button's side.
        smart.wave(field.querySelector(".ui-field__box").getBoundingClientRect().width - 30, visible ? 90 : -70, 40);
    }
    const onEye = () => show(input.type === "password");
    const onKey = (event) => {
        if (event.getModifierState)
            field.toggleAttribute("data-caps", event.getModifierState("CapsLock"));
    };
    const onBlur = () => field.removeAttribute("data-caps");
    const onSubmit = () => { if (input.type === "text")
        show(false); };
    eye.addEventListener("click", onEye);
    input.addEventListener("input", update);
    input.addEventListener("keydown", onKey);
    input.addEventListener("keyup", onKey);
    input.addEventListener("keyup", look);
    input.addEventListener("click", look);
    input.addEventListener("blur", onBlur);
    input.form?.addEventListener("submit", onSubmit);
    eye.setAttribute("aria-pressed", "false");
    eye.setAttribute("aria-label", words.show);
    update();
    return {
        check: smart.check,
        show,
        destroy() {
            clearTimeout(speakTimer);
            smart.destroy();
            spoken.remove();
            eye.removeEventListener("click", onEye);
            input.removeEventListener("input", update);
            input.removeEventListener("keydown", onKey);
            input.removeEventListener("keyup", onKey);
            input.removeEventListener("keyup", look);
            input.removeEventListener("click", look);
            input.removeEventListener("blur", onBlur);
            input.form?.removeEventListener("submit", onSubmit);
        },
    };
}

};
__defs["components/smart-field/smart-field.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.smartField = Vt;
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
function Vt(d, xt = {}) { const { validate: _, debounce: $t = 250, messages: At = {}, liquid: Lt = !0, attract: et = 4, ripple: G = 1, gpu: nt = !0, gloss: St = .35, ascii: Q = !1 } = xt, a = d.querySelector("input, textarea"), s = d.querySelector(".ui-field__box"), L = d.querySelector(".ui-field__msg"), Et = (d.querySelector(".ui-field__label")?.textContent || "this").trim().toLowerCase(), Ft = L ? L.textContent.trim() : "", w = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!d.closest('[data-motion="reduce"]'); let Z = !1, N = 0, W; const x = { required: `Enter your ${Et}.`, email: "Check for a missing @ or dot.", url: "Start the address with https://", tooShort: `Use at least ${a.minLength} characters.`, tooLong: `Use ${a.maxLength} characters or fewer.`, min: `Enter ${a.min} or more.`, max: `Enter ${a.max} or less.`, pattern: a.title || "That isn't in the right format.", failed: "We couldn't check this. Try again.", ...At }; function rt() { const r = a.validity; return r.valid ? "" : r.valueMissing ? x.required : r.typeMismatch ? a.type === "url" ? x.url : x.email : r.tooShort ? x.tooShort : r.tooLong ? x.tooLong : r.rangeUnderflow ? x.min : r.rangeOverflow ? x.max : r.patternMismatch ? x.pattern : a.validationMessage; } function R(r, l = "") { if (S && r !== d.dataset.state && (r === "invalid" && S.shudder(), r === "valid" && S.swell()), d.dataset.state = r, r === "invalid" ? a.setAttribute("aria-invalid", "true") : a.removeAttribute("aria-invalid"), !L)
    return; const f = r === "invalid" ? l : Ft; L.textContent !== f && (L.textContent = f, w() || L.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)" })); } async function j() { const r = ++N; clearTimeout(W); const l = a.value; if (!l && !a.required)
    return R("idle"), !0; let f = rt(); if (!f && _) {
    let $ = _(l);
    if ($ instanceof Promise) {
        R("checking");
        try {
            $ = await $;
        }
        catch {
            $ = x.failed;
        }
        if (r !== N)
            return d.dataset.state !== "invalid";
    }
    f = $ || "";
} return R(f ? "invalid" : "valid", f), !f; } function it() { Z = !0, S?.drop(qt()), clearTimeout(W); const r = d.dataset.state; r === "invalid" || r === "checking" ? W = setTimeout(j, $t) : r === "valid" && (N++, R("idle")); } const at = () => { (Z || a.value) && j(); }; function ot(r) { Z = !0; const l = rt() || (_ && !(_(a.value) instanceof Promise) ? _(a.value) : ""); l && R("invalid", l), d.dataset.state === "invalid" && !r.defaultPrevented && (r.preventDefault(), a.focus()); } let X = null; const st = r => { X = r.clientX - s.getBoundingClientRect().left, S?.push(X, -70, 26), r.target !== a && (r.preventDefault(), a.focus()); }; function lt() { const r = s.getBoundingClientRect().width, l = X ?? 0; X = null, s.style.setProperty("--ui-field-x", l + "px"), s.style.setProperty("--ui-field-reach", Math.max(l, r - l) + 40 + "px"), S?.push(l, 70, 36); } let J; function qt() { J ||= document.createElement("canvas").getContext("2d"); const r = getComputedStyle(a); J.font = `${r.fontWeight} ${r.fontSize} ${r.fontFamily}`; const l = a.value.slice(0, a.selectionEnd ?? a.value.length); return parseFloat(r.paddingLeft) + J.measureText(l).width - a.scrollLeft; } function Ct() { const r = "http://www.w3.org/2000/svg", l = t => { const i = document.createElementNS(r, "svg"); i.setAttribute("class", t), i.setAttribute("aria-hidden", "true"); const e = document.createElementNS(r, "path"); return e.setAttribute("transform", "translate(12 12)"), i.append(e), i; }, f = l("ui-field__shape"), $ = l("ui-field__ring"); s.prepend(f, $), s.setAttribute("data-liquid", ""); const A = (0, liquid_js_1.rippleSet)(.9); let D = null, z = 0, K = 0, ct = performance.now(), P = 0; const kt = (t, i) => { const e = a.value.length, n = document.activeElement === a; if (!e && !n)
    return null; const m = parseFloat(getComputedStyle(a).fontSize) || 15, g = Math.min(t - 28, e * m * .56 + 10); return { x: 14, y: i / 2 - 7, w: Math.max(6, g), h: 14 }; }, v = nt && Q ? (0, ascii_surface_js_1.asciiSurface)(s, () => { const t = performance.now(), i = Math.min(.05, (t - ct) / 1e3 || .016); ct = t; const e = w(); A.step(i); const n = s.offsetWidth, m = s.offsetHeight, g = parseFloat(d.style.getPropertyValue("--ui-pass-level")) || 0, k = Math.abs(g - P); return P += (g - P) * (e ? 1 : Math.min(1, i * 6)), { filled: d.dataset.variant !== "bordered", level: P > .004 ? P * n : null, levelWave: e ? 0 : 1.2, frontSpeed: e ? 0 : Math.min(1, .25 + k * 4), ripples: e ? [] : A.list, reach: Math.max(160, n), light: e ? null : D, quiet: kt(n, m), still: e }; }, Q === !0 ? {} : Q) : null; v && (s.setAttribute("data-ascii", ""), v.start()); const F = nt && !v ? (0, liquid_js_1.liquidSurface)(s, { pad: 12, onLook: () => U() }) : null; (F || v) && s.setAttribute("data-gpu", ""); const ut = new Float32Array(40), dt = new Float32Array(40), p = 40, mt = () => ({ h: new Float32Array(p), v: new Float32Array(p), to: new Float32Array(p) }), y = mt(), b = mt(); let u = 0, c = 0, h = 0, E = 0, tt = 0; const I = t => h + (u - 2 * h) * t / (p - 1), O = t => Math.sin(Math.PI * t / (p - 1)) ** .7, ft = (t, i, e) => Math.exp(-((t - i) ** 2) / (2 * e * e)); function Tt() { const t = s.getBoundingClientRect(); u = t.width, c = t.height, h = Math.min(parseFloat(getComputedStyle(s).borderRadius) || 0, c / 2); } function q() { if (!u)
    return; const t = .5, i = Math.max(0, h - t), e = o => o.toFixed(2), n = o => { let Y = ""; for (let H = 1; H < o.length; H++) {
    const [bt, Mt] = o[H - 1], [Rt, zt] = o[H];
    Y += `Q${e(bt)} ${e(Mt)} ${e((bt + Rt) / 2)} ${e((Mt + zt) / 2)}`;
} const [M, T] = o[o.length - 1]; return Y + `L${e(M)} ${e(T)}`; }, m = [], g = []; for (let o = 0; o < p; o++)
    m.push([I(o), t - Math.max(-6, Math.min(6, y.h[o])) * O(o)]), g.unshift([I(o), c - t + Math.max(-6, Math.min(6, b.h[o])) * O(o)]); const k = `M${e(h)} ${e(t)}` + n(m) + `A${e(i)} ${e(i)} 0 0 1 ${e(u - t)} ${e(h)}V${e(c - h)}A${e(i)} ${e(i)} 0 0 1 ${e(u - h)} ${e(c - t)}` + n(g) + `A${e(i)} ${e(i)} 0 0 1 ${e(t)} ${e(c - h)}V${e(h)}A${e(i)} ${e(i)} 0 0 1 ${e(h)} ${e(t)}Z`; if (f.firstChild.setAttribute("d", k), $.firstChild.setAttribute("d", k), v) {
    w() ? v.redraw() : v.start();
    return;
} if (F) {
    for (let o = 0; o < p; o++)
        ut[o] = Math.max(-6, Math.min(6, y.h[o])) * O(o), dt[o] = Math.max(-6, Math.min(6, b.h[o])) * O(o);
    F.draw([{ x: 0, y: 0, w: u, h: c, r: h }], { outline: d.dataset.variant === "bordered", gloss: w() ? 0 : St, light: D, ripples: A.list, rippleReach: Math.max(160, u), rippleSwell: 1.5, wave: { top: ut, bottom: dt, from: h, to: u - h, middle: c / 2 } });
} } function ht(t) { z = 0; const i = A.step(Math.min(.05, (t - K) / 1e3 || .016)); K = t, E || q(), i && (z = requestAnimationFrame(ht)); } const _t = () => { F && !z && (K = performance.now(), z = requestAnimationFrame(ht)); }; function pt(t, i) { for (let n = 0; n < p; n++) {
    const m = n ? t.h[n - 1] : 0, g = n < p - 1 ? t.h[n + 1] : 0;
    t.v[n] += (90 * (t.to[n] - t.h[n]) + 700 * (m + g - 2 * t.h[n]) - 9 * t.v[n]) * i;
} let e = 0; for (let n = 0; n < p; n++)
    t.h[n] += t.v[n] * i, e += Math.abs(t.v[n]) + Math.abs(t.to[n] - t.h[n]) * 8; return e; } function vt(t) { const i = Math.min(.032, Math.max(.001, (t - tt) / 1e3 || .016)) / 2; tt = t; let e = 0; for (let n = 0; n < 2; n++)
    e = pt(y, i) + pt(b, i); q(), E = e > 1.5 ? requestAnimationFrame(vt) : 0, E || ([y, b].forEach(n => { n.h.set(n.to), n.v.fill(0); }), q()); } function B() { if (w())
    return [y, b].forEach(t => { t.h.fill(0), t.v.fill(0), t.to.fill(0); }), q(); E || (tt = performance.now(), E = requestAnimationFrame(vt)); } const C = (t, i, e, n) => { for (let m = 0; m < p; m++)
    t.v[m] += e * ft(I(m), i, n); }; function gt(t) { if (t.pointerType !== "mouse" || w() || !u)
    return; const i = s.getBoundingClientRect(), e = t.clientX - i.left, n = t.clientY - i.top; if (F || v) {
    const M = e > -60 && n > -60 && e < u + 60 && n < c + 60;
    (M || D) && (D = M ? [e, n] : null, E || q());
} if (!et)
    return; const m = Math.max(0, -e, e - u), g = Math.max(0, -n, n - c), k = Math.max(0, 1 - Math.hypot(m, g) / 70), o = n < c / 2, Y = Math.min(1, Math.abs(n - c / 2) / (c / 2)); for (let M = 0; M < p; M++) {
    const T = et * k * Y * ft(I(M), e, 48);
    y.to[M] = o ? T : -T * .3, b.to[M] = o ? -T * .3 : T;
} B(); } window.addEventListener("pointermove", gt, { passive: !0 }); const U = () => { Tt(), q(); }, wt = new ResizeObserver(U); wt.observe(s); const yt = new MutationObserver(U); return yt.observe(d, { attributes: !0, attributeFilter: ["data-shape", "data-size", "data-variant"] }), U(), { drop(t) { C(b, t, 64 * G, 17), C(y, t, 28 * G, 17), B(), v && G && !w() && A.add(t, c / 2); }, push(t, i, e) { C(y, t, i, e), C(b, t, i, e), B(), w() || (A.add(t, c / 2), _t()); }, swell() { C(y, u / 2, 50, u / 3.2), C(b, u / 2, 50, u / 3.2), B(), v && !w() && A.add(u / 2, c / 2); }, shudder() { for (let t = 0; t < p; t++) {
        const i = 80 * Math.sin(t * .95);
        y.v[t] += i, b.v[t] -= i;
    } B(), v && !w() && (A.add(0, c / 2), A.add(u, c / 2)); }, destroy() { cancelAnimationFrame(z), F?.remove(), v?.remove(), s.removeAttribute("data-gpu"), s.removeAttribute("data-ascii"), cancelAnimationFrame(E), window.removeEventListener("pointermove", gt), wt.disconnect(), yt.disconnect(), f.remove(), $.remove(), s.removeAttribute("data-liquid"); } }; } const S = Lt ? Ct() : null, V = a.form; return V && (V.noValidate = !0, V.addEventListener("submit", ot)), a.addEventListener("input", it), a.addEventListener("blur", at), a.addEventListener("focus", lt), s.addEventListener("pointerdown", st), d.dataset.state || (d.dataset.state = "idle"), L && L.setAttribute("aria-live", "polite"), { check: j, wave: (r, l = 70, f = 36) => S?.push(r, l, f), destroy() { N++, clearTimeout(W), S?.destroy(), V?.removeEventListener("submit", ot), a.removeEventListener("input", it), a.removeEventListener("blur", at), a.removeEventListener("focus", lt), s.removeEventListener("pointerdown", st); } }; }

};
__defs["components/tabs/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const tabs_js_1 = require("./tabs.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
let effect = "liquid"; // which style the page shows: ascii or liquid
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS }; // the live ASCII settings; the components read it every frame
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
        (panels ? `<div class="ui-tabs__panels">` + list.map(([, title, text], i) => `<div role="tabpanel"${i === selected ? " data-active" : ""}><h4 class="tabs-demo__title">${title}</h4><p class="tabs-demo__text">${text}</p></div>`).join("") + `</div>` : "") +
        `</div>`;
}
const wire = (root) => root.querySelectorAll(".ui-tabs").forEach((el) => (0, tabs_js_1.tabs)(el, root.matches(".stage") ? { ascii: fxArg() } : {}));
const pair = (count) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${view(v, count, { selected: 0 })}</div>`).join("");
exports.default = {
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
    controls: [ascii_controls_js_1.STYLE_CONTROL, { key: "count", label: "Tabs", options: [["3", "3"], ["4", "4", true], ["6", "6"]] }],
    setup({ stage, view, sync }) { this.fx = (0, ascii_controls_js_1.asciiControls)(view, look, sync); this.fx.show(false); wire(stage); },
    // Copied code carries the ASCII settings as they are now.
    copyTweak(text) {
        const list = VIEWS.slice(0, shown);
        text = text
            .replace(/(<div class="ui-tabs__list"[^>]*>)[\s\S]*?(\n  <\/div>)/, (m, open, close) => open + list.map(([name], i) => `\n    <button role="tab" type="button" aria-selected="${!i}">${name}</button>`).join("") + close)
            .replace(/(<div class="ui-tabs__panels">)[\s\S]*?(\n  <\/div>\n<\/div>)/, (m, open, close) => open + list.map(([name], i) => `\n    <div role="tabpanel"${i ? "" : " data-active"}>${name} content</div>`).join("") + close);
        return effect !== "ascii" ? text : text.replace('tabs(document.querySelector(".ui-tabs"), {', `tabs(document.querySelector(".ui-tabs"), {\n    ascii: ${(0, ascii_controls_js_1.asciiArg)(look)},`);
    },
    onControl(key, value, { stage, sync }) {
        if (key === "effect") {
            effect = value;
            this.fx.show(value === "ascii");
        }
        else if (key === "count")
            shown = +value;
        else
            return;
        stage.querySelector(".stage-in").innerHTML = pair(shown);
        wire(stage);
        sync();
    },
    preview(el, play) {
        el.innerHTML = `<div style="display:grid;gap:20px;justify-items:center;width:100%">` +
            view("filled", 3, { panels: false, style: "width:auto" }) + view("bordered", 3, { selected: 1, panels: false, style: "width:auto" }) + `</div>`;
        const all = [...el.querySelectorAll(".ui-tabs")].map((root) => [root, (0, tabs_js_1.tabs)(root)]);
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

};
__defs["components/tabs/tabs.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tabs = tabs;
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
/**
 * Tabs.
 *
 *   - Click or tap a tab, or use the keyboard: Left and Right move between tabs,
 *     Home and End jump to the first and last. Tab moves on into the panel.
 *   - Screen readers hear "tab, 2 of 4, selected" and which panel it controls.
 *   - The marker flows to the new tab like liquid: its front edge leads and the
 *     rest pours after it. Near the cursor, it leans towards the tab being pointed at.
 *   - Panels slide in from the side you are moving towards.
 *   - If the tabs do not fit, the row scrolls, fades at the edges, and keeps the
 *     current tab in view.
 * People who ask their device for reduced motion get a marker that jumps.
 *
 * @param {HTMLElement} root  The .ui-tabs element.
 * @param {{ onChange?: (index: number, tab: HTMLElement) => void, lean?: number, gloss?: number, ascii?: boolean | object }} [options]
 *   onChange  Called when the current tab changes.
 *   lean      How far the marker leans towards a tab under the cursor, in pixels. 0 turns it off. Default 10.
 *   ascii     Build the row and its marker from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 * @returns {{ select: (index: number) => void, destroy: () => void }}
 */
let tabsCount = 0;
function tabs(root, options = {}) {
    const { onChange, lean = 10, gloss = 0.35, ascii = false } = options;
    const list = root.querySelector('[role="tablist"]');
    const items = [...list.querySelectorAll('[role="tab"]')];
    const panels = [...root.querySelectorAll('[role="tabpanel"]')];
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    // Link each tab to its panel, for screen readers.
    const uid = "ui-tabs-" + ++tabsCount;
    items.forEach((tab, i) => {
        tab.id ||= `${uid}-tab-${i}`;
        if (panels[i]) {
            panels[i].id ||= `${uid}-panel-${i}`;
            tab.setAttribute("aria-controls", panels[i].id);
            panels[i].setAttribute("aria-labelledby", tab.id);
            panels[i].tabIndex = 0;
        }
    });
    const ink = document.createElement("span");
    ink.className = "ui-tabs__ink";
    ink.setAttribute("aria-hidden", "true");
    list.append(ink);
    root.setAttribute("data-live", "");
    // With `ascii`, the row is characters instead: a quiet track with the marker raised on it.
    // It sits behind the row, not inside it, so the row can still scroll sideways.
    const scene = { block: null, quiet: null };
    let pointer = null, bed = null;
    if (ascii) {
        bed = document.createElement("span");
        bed.className = "ui-tabs__chars";
        bed.setAttribute("aria-hidden", "true");
        root.prepend(bed);
    }
    const chars = bed ? (0, ascii_surface_js_1.asciiSurface)(bed, () => {
        const calm = still();
        return { filled: root.dataset.variant !== "bordered", flat: true, block: scene.block, quiet: scene.quiet,
            light: calm ? null : pointer, ripples: [], still: calm };
    }, ascii === true ? {} : ascii) : null;
    if (chars)
        root.setAttribute("data-ascii", "");
    else
        bed?.remove();
    const unlight = chars ? () => { } : (0, liquid_js_1.cursorLight)(ink, { gloss, size: 70, reach: 30 });
    let current = Math.max(0, items.findIndex((t) => t.getAttribute("aria-selected") === "true"));
    // The marker's two edges, in pixels from the left of the row. Each glides to its target.
    const left = { x: 0, v: 0, to: 0 };
    const right = { x: 0, v: 0, to: 0 };
    let frame = 0, last = 0, hovered = -1;
    // Bordered runs a bar under the label, a little narrower than the tab.
    const inset = () => (!chars && root.dataset.variant === "bordered" ? 12 : 0);
    function aim() {
        const tab = items[current];
        let a = tab.offsetLeft + inset(), b = tab.offsetLeft + tab.offsetWidth - inset();
        if (hovered >= 0 && hovered !== current && lean && !still()) {
            if (hovered > current)
                b += lean;
            else
                a -= lean; // lean towards the tab under the cursor
        }
        left.to = a;
        right.to = b;
    }
    function paint() {
        const natural = Math.max(1, items[current].offsetWidth - 2 * inset());
        const stretch = Math.max(0, (right.x - left.x) / natural - 1);
        ink.style.setProperty("--ui-tabs-l", left.x.toFixed(2) + "px");
        ink.style.setProperty("--ui-tabs-w", Math.max(4, right.x - left.x).toFixed(2) + "px");
        ink.style.setProperty("--ui-tabs-thin", (1 - Math.min(0.06, stretch * 0.08)).toFixed(3));
        if (!chars)
            return;
        const h = list.offsetHeight, s = list.scrollLeft, tab = items[current];
        bed.style.height = h + "px";
        const r = Math.min(parseFloat(getComputedStyle(bed).borderTopLeftRadius) || 0, h / 2);
        const side = parseFloat(getComputedStyle(tab).paddingLeft) || 16;
        scene.block = { x: left.x - s, y: 0, w: Math.max(2 * r, right.x - left.x), h, r };
        // The current tab's name sits in a calm patch of the marker, so it always reads.
        scene.quiet = { x: tab.offsetLeft - s + side + 6, y: h / 2 - 7, w: Math.max(4, tab.offsetWidth - 2 * side - 12), h: 14 };
        still() ? chars.redraw() : chars.start();
    }
    function tick(now) {
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        for (let n = 0; n < 3; n++) {
            // The edge in front moves quickly; the one behind pours after it. No bounce.
            for (const [edge, leads] of [[left, left.to < left.x], [right, right.to > right.x]]) {
                const k = leads ? 240 : 150;
                edge.v += (k * (edge.to - edge.x) - 1.9 * Math.sqrt(k) * edge.v) * (dt / 3);
                edge.x += edge.v * (dt / 3);
            }
        }
        paint();
        const moving = [left, right].some((e) => Math.abs(e.to - e.x) > 0.15 || Math.abs(e.v) > 2);
        frame = moving ? requestAnimationFrame(tick) : 0;
        if (!moving) {
            left.x = left.to;
            right.x = right.to;
            left.v = right.v = 0;
            paint();
        }
    }
    function flow(jump) {
        aim();
        if (jump || still()) {
            left.x = left.to;
            right.x = right.to;
            left.v = right.v = 0;
            return paint();
        }
        if (!frame) {
            last = performance.now();
            frame = requestAnimationFrame(tick);
        }
    }
    function fades() {
        const more = [];
        if (list.scrollLeft > 2)
            more.push("start");
        if (list.scrollLeft < list.scrollWidth - list.clientWidth - 2)
            more.push("end");
        list.setAttribute("data-more", more.join(" "));
        if (chars)
            paint();
    }
    function select(index, { focus = false, quiet = false } = {}) {
        index = Math.max(0, Math.min(items.length - 1, index));
        const from = current;
        current = index;
        items.forEach((tab, i) => {
            tab.setAttribute("aria-selected", String(i === index));
            tab.tabIndex = i === index ? 0 : -1;
        });
        panels.forEach((panel, i) => {
            // Panels to the right wait on the right; panels to the left wait on the left.
            panel.style.setProperty("--ui-tabs-from", i < index ? -1 : 1);
            panel.toggleAttribute("data-active", i === index);
            panel.toggleAttribute("inert", i !== index);
        });
        if (focus)
            items[index].focus({ preventScroll: true });
        // Keep the current tab in view when the row scrolls.
        const tab = items[index];
        const start = tab.offsetLeft - 24, end = tab.offsetLeft + tab.offsetWidth + 24;
        if (start < list.scrollLeft)
            list.scrollLeft = start;
        else if (end > list.scrollLeft + list.clientWidth)
            list.scrollLeft = end - list.clientWidth;
        flow(quiet);
        if (!quiet && index !== from)
            onChange?.(index, tab);
    }
    const onClick = (event) => {
        const tab = event.target.closest('[role="tab"]');
        if (tab)
            select(items.indexOf(tab));
    };
    const onKey = (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        let next = null;
        if (step)
            next = (current + step + items.length) % items.length;
        if (event.key === "Home")
            next = 0;
        if (event.key === "End")
            next = items.length - 1;
        if (next === null)
            return;
        event.preventDefault();
        select(next, { focus: true });
    };
    const onOver = (event) => {
        if (event.pointerType !== "mouse")
            return;
        const tab = event.target.closest('[role="tab"]');
        hovered = tab ? items.indexOf(tab) : -1;
        flow();
    };
    const onLeave = () => { hovered = -1; pointer = null; flow(); };
    const onPoint = (event) => {
        if (!chars || event.pointerType !== "mouse")
            return;
        const box = list.getBoundingClientRect();
        pointer = [event.clientX - box.left, event.clientY - box.top];
    };
    list.addEventListener("click", onClick);
    list.addEventListener("keydown", onKey);
    list.addEventListener("pointerover", onOver);
    list.addEventListener("pointerleave", onLeave);
    list.addEventListener("pointermove", onPoint, { passive: true });
    list.addEventListener("scroll", fades, { passive: true });
    const resize = new ResizeObserver(() => { fades(); flow(true); });
    resize.observe(list);
    const looks = new MutationObserver(() => flow(true));
    looks.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape", "data-block"] });
    select(current, { quiet: true });
    fades();
    return {
        select: (index) => select(index),
        destroy() {
            unlight();
            cancelAnimationFrame(frame);
            resize.disconnect();
            looks.disconnect();
            list.removeEventListener("click", onClick);
            list.removeEventListener("keydown", onKey);
            list.removeEventListener("pointerover", onOver);
            list.removeEventListener("pointerleave", onLeave);
            list.removeEventListener("pointermove", onPoint);
            list.removeEventListener("scroll", fades);
            chars?.remove();
            bed?.remove();
            root.removeAttribute("data-ascii");
            ink.remove();
            root.removeAttribute("data-live");
        },
    };
}

};
__defs["components/switch/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const switch_js_1 = require("./switch.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
let effect = "liquid"; // which style the page shows: ascii or liquid
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS }; // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const sw = (variant, label, { on = false, off = false, block = false } = {}) => `<label class="ui-switch" data-demo data-variant="${variant}"${block ? " data-block" : ""}>` +
    `<input class="ui-switch__input" type="checkbox" role="switch"${on ? " checked" : ""}${off ? " disabled" : ""}>` +
    `<span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>` +
    `<span class="ui-switch__label">${label}</span></label>`;
const LIST = [["Email me product updates", true], ["Weekly summary", false], ["Offers from partners", false]];
const list = (variant, labels = LIST) => `<div class="sw-demo">${labels.map(([label, on]) => sw(variant, label, { on, block: true })).join("")}</div>`;
const asset = {
    id: "switch",
    num: "07",
    category: "Actions",
    name: "Switch",
    status: "In review",
    lead: "An on/off setting that takes effect the moment you flip it. The thumb stretches across like liquid, you can drag it, and it is big enough to hit with a thumb.",
    summary: "An on/off setting that is easy to hit, clear at a glance, and can be dragged.",
    words: "switch toggle on off setting checkbox preference enable disable",
    demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${list(v)}</div>`).join(""),
    barNote: `<p class="count">Click a switch, or drag its thumb across.<br>Watch the thumb stretch as it crosses.</p>`,
    controls: [ascii_controls_js_1.STYLE_CONTROL],
    setup({ stage, view, sync }) {
        this.fx = (0, ascii_controls_js_1.asciiControls)(view, look, sync);
        this.fx.show(false);
        // Starts the switches with the current settings. Called again whenever a setting changes.
        this.start = (opts = this.opts || {}) => {
            this.opts = opts;
            (this.stops || []).forEach((stop) => stop());
            this.stops = [...stage.querySelectorAll(".ui-switch")].map((el) => (0, switch_js_1.liquidSwitch)(el, { ...opts, ascii: fxArg() }));
        };
        this.start();
    },
    onControl(key, value, { sync }) {
        if (key !== "effect")
            return;
        effect = value;
        this.fx.show(value === "ascii");
        this.start();
        sync();
    },
    tune: {
        name: "switch",
        plain: ["switch.css", "switch.js"],
        shared: ["liquid.js", "ascii-surface.js"],
        embed: true,
        content: [{ key: "label", label: "Label", type: "text", def: "Email me product updates", max: 48 }],
        options: [
            { key: "stretch", label: "How far the thumb stretches", min: 0, max: 1.5, step: 0.1, def: 1 },
            { key: "attract", label: "Lean towards the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
            { key: "gloss", label: "Light that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
        ],
        fill(content, { stage }) {
            stage.querySelectorAll(".sw-demo").forEach((el) => { el.querySelector(".ui-switch__label").textContent = content.label ?? LIST[0][0]; });
        },
        rebuild(opts) { asset.start(opts); },
        code({ variant, size, shape, opts, content }) {
            if (effect === "ascii")
                opts = { ...opts, ascii: (0, ascii_controls_js_1.asciiArg)(look) };
            const label = (content.label ?? LIST[0][0]).replace(/&/g, "&amp;").replace(/</g, "&lt;");
            const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
            const html = `<label class="ui-switch" ${attrs}>
  <input class="ui-switch__input" type="checkbox" role="switch" name="updates" checked>
  <span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>
  <span class="ui-switch__label">${label}</span>
</label>

<script type="module">
  import { liquidSwitch } from "./switch.js";

  // The liquid thumb and dragging. Without this line it still works, with a simpler slide.
  liquidSwitch(document.querySelector(".ui-switch"), {${obj ? `\n    ${obj},` : ""}
    onChange: (on) => console.log(on ? "On" : "Off"),
  });
</script>`;
            const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj && `liquid={{ ${obj} }}`].filter(Boolean);
            const react = `"use client";

import { useState } from "react";
import { Switch } from "@/components/ux/switch/Switch";

export function UpdatesSetting() {
  const [on, setOn] = useState(true);

  return (
    <Switch checked={on} onChange={setOn} ${props.join(" ")}>
      ${label}
    </Switch>
  );
}`;
            // The paste-anywhere version of the same switch.
            const markup = (extra = "") => `<label ${extra ? extra + " " : ""}class="ui-switch" ${attrs}>
  <input class="ui-switch__input" type="checkbox" role="switch" name="updates" checked>
  <span class="ui-switch__track"><span class="ui-switch__thumb"></span></span>
  <span class="ui-switch__label">${label}</span>
</label>`;
            return { html, react, markup, init: (el) => `liquidSwitch(${el}${obj ? `, { ${obj} }` : ""});` };
        },
    },
    preview(el, play) {
        el.innerHTML = `<div class="sw-demo" style="max-width:250px">${sw("filled", "Product updates", { on: true, block: true })}${sw("bordered", "Weekly summary", { block: true })}${sw("filled", "Partner offers", { block: true })}</div>`;
        const all = [...el.querySelectorAll(".ui-switch")];
        all.forEach((s) => (0, switch_js_1.liquidSwitch)(s));
        // Flips each switch in turn, so the stretching thumb is seen.
        play((i) => {
            const input = all[i % all.length].querySelector("input");
            input.checked = !input.checked;
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }, 1300);
    },
    states(grid) {
        const cols = [["Off", {}], ["On", { on: true }], ["Unavailable", { off: true }]];
        grid.style.setProperty("--cols", cols.length);
        grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
            ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` + cols.map(([, o]) => sw(v, "Updates", o)).join("")).join("");
    },
    notes: {
        problem: [
            "The switch is tiny, so on a phone people miss it or hit the row next to it.",
            "On and off differ only by colour, so some people cannot tell which is which.",
            "It is used for things that need a Save button, so nobody knows when the change happens.",
            "It is built from a div, so the keyboard and screen readers cannot use it.",
            "There is no label, or the label does not say what turning it on does.",
        ],
        pattern: [
            "The whole row is the target, at least 44px tall. Tap the words or the switch.",
            "On and off differ by the thumb's position and by the track, never by colour alone.",
            "It is a real checkbox with the switch role: Tab to it, Space flips it, and it works in forms.",
            "Use it for settings that apply at once. For anything that waits for Save, use a checkbox.",
            "The thumb is liquid: its front edge sets off first and the rest pours after, so it stretches across and gathers. You can drag it, and it leans towards the cursor.",
        ],
        limits: [
            "Choices that only apply after pressing Save. Use a checkbox.",
            "Picking one of several options. Use a segmented control or radio buttons.",
            "An action, such as Delete or Send. Use a button.",
            "Agreeing to terms. People expect a checkbox there.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/switch/example.html" },
        { tab: "CSS", name: "switch.css", path: "components/switch/switch.css" },
        { tab: "JavaScript", name: "switch.js", path: "components/switch/switch.js" },
        { tab: "React", name: "Switch.tsx", path: "components/switch/Switch.tsx" },
    ],
    codeNote: "No dependencies. The switch works with the CSS alone; the script adds the liquid thumb and dragging. The code shown here is the exact code running on this page. It also needs the shared tokens.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid track, or an outlined track with a ring that fills in."],
        ["data-shape", "<code>pill</code>", "<code>pill</code> for a round thumb, <code>rounded</code> for a squared one."],
        ["data-size", "<code>md</code>", "Track height: 26px, 32px or 38px. The row is always at least 44px tall."],
        ["data-block", "off", "Label on the left, switch on the right, filling the width. For settings lists."],
        ["stretch", "<code>1</code>", "How far the thumb stretches as it crosses, from 0 to 1.5."],
        ["attract", "<code>3</code>", "How far the thumb leans towards the cursor, in pixels. 0 turns it off."],
        ["onChange", "none", "Called with true or false when the person flips it."],
    ],
    checklist: [
        [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
        [1, "Light and dark themes."],
        [1, "Keyboard path: Tab to it, Space flips it. Visible focus ring."],
        [1, "Reduced-motion version: the thumb changes side at once and does not lean."],
        [1, "Phone width: the whole row is the target and is at least 44px tall."],
        [1, "Builds in a fresh Next.js project with no type or lint errors."],
        [0, "Real phones. Dragging the thumb with a finger is not tested on a device here."],
        [0, "Screen reader pass with VoiceOver and TalkBack."],
        [0, "Right-to-left languages."],
    ],
};
exports.default = asset;

};
__defs["components/switch/switch.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.liquidSwitch = liquidSwitch;
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
/**
 * Switch, with a liquid thumb.
 *
 * The switch already works with the CSS alone. This adds the motion and dragging:
 *   - When it flips, the thumb's front edge sets off first and the back edge pours
 *     after it, so the thumb stretches across and then gathers. No bounce.
 *   - Drag the thumb across with a mouse or a finger, or just click.
 *   - With a mouse, the thumb leans a little towards the cursor when it is close.
 * People who ask for reduced motion get a thumb that simply changes side.
 *
 * @param {HTMLElement} root  The .ui-switch element.
 * @param {{ stretch?: number, attract?: number, gloss?: number, onChange?: (on: boolean) => void, ascii?: boolean | object }} [options]
 *   stretch   How far the thumb stretches as it crosses, from 0 (not at all) to 1.5. Default 1.
 *   attract   How far the thumb leans towards the cursor, in pixels. 0 turns it off. Default 3.
 *   onChange  Called with true or false when the person flips it.
 *   ascii     Build the track and thumb from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 * @returns {() => void} Call it to remove the behaviour.
 */
function liquidSwitch(root, options = {}) {
    const { stretch = 1, attract = 3, gloss = 0.35, onChange, ascii = false } = options;
    const input = root.querySelector(".ui-switch__input");
    const track = root.querySelector(".ui-switch__track");
    const thumb = root.querySelector(".ui-switch__thumb");
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const travel = () => track.offsetWidth - 6 - (track.offsetHeight - 6);
    root.setAttribute("data-live", "");
    let a = input.checked ? travel() : 0, b = a; // back and front edge, in pixels
    let lean = 0, leanTo = 0, drag = null, frame = 0, last = 0, pointer = null;
    // With `ascii`, the switch is characters instead. Off is a small raised dot at the start of a quiet
    // track. On, the dot has poured across into a solid bar, with a calm disc at its end for the thumb.
    const chars = ascii ? (0, ascii_surface_js_1.asciiSurface)(track, () => {
        const calm = still(), pad = 3, t = track.offsetHeight - 6;
        const front = Math.max(0, Math.max(a, b) + lean), on = Math.min(1, Math.max(0, (a + b) / 2 / Math.max(1, travel())));
        const r = Math.min(parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || t / 2, t / 2), d = Math.max(0.01, (t - 16) * on);
        return { filled: root.dataset.variant !== "bordered", flat: true,
            block: { x: pad, y: pad, w: t + front, h: t, r },
            quiet: on > 0.05 ? { x: pad + front + t / 2 - d / 2, y: pad + t / 2 - d / 2, w: d, h: d } : null,
            light: calm ? null : pointer, ripples: [], still: calm };
    }, ascii === true ? {} : ascii) : null;
    if (chars)
        root.setAttribute("data-ascii", "");
    const unlight = chars ? () => { } : (0, liquid_js_1.cursorLight)(track, { gloss, size: 46, reach: 24 });
    function draw() {
        thumb.style.setProperty("--ui-sw-a", Math.min(a, b).toFixed(2) + "px");
        thumb.style.setProperty("--ui-sw-b", Math.max(a, b).toFixed(2) + "px");
        thumb.style.setProperty("--ui-sw-lean", lean.toFixed(2) + "px");
        if (chars)
            still() ? chars.redraw() : chars.start();
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const max = travel();
        const goal = drag ? drag.at : input.checked ? max : 0;
        if (still() || drag) {
            a = b = goal;
            lean = 0;
        }
        else {
            // Whichever edge faces the goal leads. The other pours after it.
            const fast = Math.min(1, dt * 20), slow = Math.min(1, dt * (20 / (1 + stretch * 0.7)));
            const right = goal > (a + b) / 2;
            b += (goal - b) * (right ? fast : slow);
            a += (goal - a) * (right ? slow : fast);
            lean += (leanTo - lean) * Math.min(1, dt * 12);
        }
        draw();
        if (Math.abs(goal - a) > 0.05 || Math.abs(goal - b) > 0.05 || Math.abs(leanTo - lean) > 0.05)
            run();
        else {
            a = b = goal;
            draw();
        }
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    const onInput = () => { run(); onChange?.(input.checked); };
    // Dragging the thumb across.
    function onDown(event) {
        if (event.button || input.disabled)
            return;
        drag = { x: event.clientX, from: input.checked ? travel() : 0, at: input.checked ? travel() : 0, moved: false, id: event.pointerId };
    }
    function onMove(event) {
        if (drag) {
            const dx = event.clientX - drag.x;
            if (!drag.moved && Math.abs(dx) < 4)
                return;
            if (!drag.moved) {
                drag.moved = true;
                root.setAttribute("data-dragging", "");
                root.setPointerCapture(drag.id);
            }
            drag.at = Math.max(0, Math.min(travel(), drag.from + dx));
            return run();
        }
        if (event.pointerType !== "mouse" || still() || input.disabled)
            return;
        const box = track.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / 70);
        if (chars)
            pointer = near > 0 ? [event.clientX - box.left, event.clientY - box.top] : null;
        // It can only lean into the empty side of the track.
        const side = input.checked ? Math.min(0, Math.sign(dx)) : Math.max(0, Math.sign(dx));
        leanTo = side * near * attract;
        run();
    }
    function onUp() {
        if (!drag)
            return;
        const { moved, at } = drag;
        drag = null;
        root.removeAttribute("data-dragging");
        if (!moved)
            return;
        const on = at > travel() / 2;
        // The drag decides the state, so the click that follows must not flip it again.
        const swallow = (e) => e.preventDefault();
        root.addEventListener("click", swallow, { capture: true, once: true });
        setTimeout(() => root.removeEventListener("click", swallow, { capture: true }), 0);
        if (on !== input.checked) {
            input.checked = on;
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }
        run();
    }
    input.addEventListener("change", onInput);
    input.addEventListener("ui-sync", run); // the value was changed from code, not by the person
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    window.addEventListener("pointermove", onMove, { passive: true });
    const resize = new ResizeObserver(() => { if (!drag) {
        a = b = input.checked ? travel() : 0;
        draw();
    } });
    resize.observe(track);
    draw();
    return () => {
        unlight();
        chars?.remove();
        root.removeAttribute("data-ascii");
        cancelAnimationFrame(frame);
        resize.disconnect();
        input.removeEventListener("change", onInput);
        input.removeEventListener("ui-sync", run);
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("pointerup", onUp);
        root.removeEventListener("pointercancel", onUp);
        window.removeEventListener("pointermove", onMove);
        root.removeAttribute("data-live");
        ["--ui-sw-a", "--ui-sw-b", "--ui-sw-lean"].forEach((name) => thumb.style.removeProperty(name));
    };
}

};
__defs["components/accordion/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const accordion_js_1 = require("./accordion.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
let effect = "liquid"; // which style the page shows: ascii or liquid
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS }; // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const FAQ = [
    ["How long does delivery take?", "Most orders arrive in 3 to 5 working days. You get a tracking link as soon as it ships."],
    ["Can I return an order?", "Yes. You have 30 days to send it back, as long as it is unused. Refunds take about a week."],
    ["Do you ship abroad?", "We ship to 40 countries. The cost and delivery time show at checkout before you pay."],
];
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const item = ([q, a], open, pad = "") => `${pad}<details class="ui-acc__item"${open ? " open" : ""}>\n${pad}  <summary class="ui-acc__q"><span>${clean(q)}</span><span class="ui-acc__icon" aria-hidden="true"></span></summary>\n` +
    `${pad}  <div class="ui-acc__panel"><div class="ui-acc__a"><p>${clean(a)}</p></div></div>\n${pad}</details>`;
const acc = (variant, { faq = FAQ, open = 0, style = "", attrs = "" } = {}) => `<div class="ui-acc" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}${attrs}>${faq.map((entry, i) => item(entry, i === open)).join("")}</div>`;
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
    controls: [ascii_controls_js_1.STYLE_CONTROL],
    onControl(key, value, { sync }) {
        if (key !== "effect")
            return;
        effect = value;
        this.fx.show(value === "ascii");
        this.start();
        sync();
    },
    setup({ stage, view, sync }) {
        this.fx = (0, ascii_controls_js_1.asciiControls)(view, look, sync);
        this.fx.show(false);
        // Starts the lists with the current settings. Called again whenever a setting or the content changes.
        this.start = (opts = this.opts || {}) => {
            this.opts = opts;
            (this.live || []).forEach((a) => a.destroy());
            this.live = [...stage.querySelectorAll(".ui-acc")].map((el) => (0, accordion_js_1.accordion)(el, { ...opts, ascii: fxArg() }));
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
            if (effect === "ascii")
                opts = { ...opts, ascii: (0, ascii_controls_js_1.asciiArg)(look) };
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
        const api = (0, accordion_js_1.accordion)(el.querySelector(".ui-acc"));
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
            if (!grid.offsetHeight)
                return;
            start.disconnect();
            grid.querySelectorAll(".ui-acc").forEach((el) => (0, accordion_js_1.accordion)(el));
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
exports.default = asset;

};
__defs["components/accordion/accordion.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.accordion = accordion;
const ascii_surface_js_1 = require("../ascii-surface.js");
/**
 * Accordion.
 *
 * Every item is a <details> element, so it already opens and closes without this
 * script. This adds:
 *   - Answers that open and close smoothly, and can be interrupted part-way.
 *   - One open at a time, if you want that (the default).
 *   - Up, Down, Home and End move between the questions.
 *   - One liquid highlight that flows from the item that was open to the one that
 *     is now, stretching on the way. With a mouse, each plus leans towards the cursor.
 * People who ask for reduced motion get answers that open at once.
 *
 * @param {HTMLElement} root  The .ui-acc element.
 * @param {{ single?: boolean, speed?: number, stretch?: number, attract?: number, ascii?: boolean | object, onToggle?: (index: number, open: boolean) => void }} [options]
 *   single    Opening one item closes the others. Default true.
 *   speed     How quickly answers open. Higher is faster. Default 14.
 *   stretch   How far the highlight stretches as it flows, from 0 to 1. Default 0.6.
 *   attract   How far each plus leans towards the cursor, in pixels. 0 turns it off. Default 3.
 *   ascii     Build the highlight from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   onToggle  Called with the item's position and whether it is now open.
 * @returns {{ open: (index: number) => void, close: (index: number) => void, destroy: () => void }}
 */
function accordion(root, options = {}) {
    const { single = true, speed = 14, stretch = 0.6, attract = 3, ascii = false, onToggle } = options;
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const items = [...root.querySelectorAll(":scope > .ui-acc__item")].map((el) => ({
        el,
        q: el.querySelector(".ui-acc__q"),
        panel: el.querySelector(".ui-acc__panel"),
        icon: el.querySelector(".ui-acc__icon"),
        want: el.open, // where it is heading
        h: null, // the panel's height while it moves; null when resting
    }));
    const flow = document.createElement("span");
    flow.className = "ui-acc__flow";
    flow.setAttribute("aria-hidden", "true");
    root.prepend(flow);
    root.setAttribute("data-live", "");
    // With `ascii`, the highlight is characters instead: a crisp outline with a faint field inside,
    // kept calm so the words on top read cleanly. Opening an item sends a ripple across it.
    const rings = [];
    let cursor = null;
    const chars = ascii ? (0, ascii_surface_js_1.asciiSurface)(flow, () => {
        const calm = still(), w = flow.offsetWidth, h = flow.offsetHeight, now = performance.now();
        while (rings.length && now - rings[0] > 900)
            rings.shift();
        let light = null;
        if (cursor && !calm) {
            const box = flow.getBoundingClientRect();
            const x = cursor[0] - box.left, y = cursor[1] - box.top;
            if (x > -30 && y > -30 && x < box.width + 30 && y < box.height + 30)
                light = [x, y];
        }
        return { filled: root.dataset.variant !== "bordered", quiet: { x: -w * 0.45, y: -h * 0.45, w: w * 1.9, h: h * 1.9 },
            light, ripples: calm ? [] : rings.map((t) => ({ x: w - 34, y: Math.min(h / 2, 34), age: (now - t) / 900 })), reach: Math.max(160, w), still: calm };
    }, ascii === true ? {} : ascii) : null;
    if (chars)
        root.setAttribute("data-ascii", "");
    // The highlight's top and bottom edge, and how visible it is.
    let top = 0, bottom = 0, on = 0, placed = false, frame = 0, last = 0;
    const full = (item) => item.panel.scrollHeight;
    function set(item, open) {
        if (item.want === open)
            return;
        item.want = open;
        if (open) {
            item.el.open = true;
            item.el.removeAttribute("data-closing");
            if (item.h === null) {
                item.h = 0;
                item.panel.style.height = "0px";
            }
        }
        else {
            if (item.h === null)
                item.h = full(item);
            item.el.setAttribute("data-closing", "");
        }
        onToggle?.(items.indexOf(item), open);
        if (open && chars)
            rings.push(performance.now());
        if (open && single)
            items.forEach((other) => other !== item && set(other, false));
        run();
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const calm = still();
        let moving = false;
        for (const item of items) {
            if (item.h === null)
                continue;
            const goal = item.want ? full(item) : 0;
            item.h = calm ? goal : item.h + (goal - item.h) * Math.min(1, dt * speed);
            if (Math.abs(goal - item.h) < 0.5) {
                // Arrived. An open panel goes back to its natural height so its content can reflow.
                item.h = null;
                item.panel.style.height = "";
                if (!item.want) {
                    item.el.open = false;
                    item.el.removeAttribute("data-closing");
                }
            }
            else {
                item.panel.style.height = item.h.toFixed(1) + "px";
                moving = true;
            }
        }
        // The highlight follows the open item (the last one, if several are open).
        const target = items.filter((item) => item.want).pop();
        if (target) {
            const t = target.el.offsetTop, b = t + target.el.offsetHeight;
            if (!placed || calm) {
                top = t;
                bottom = b;
                placed = true;
            }
            else {
                // The edge facing the move leads; the other follows, so the shape stretches and then gathers.
                const fast = Math.min(1, dt * speed * 1.25), slow = Math.min(1, dt * speed * 1.25 / (1 + stretch * 1));
                const down = t > top + 0.5;
                const up = t < top - 0.5;
                top += (t - top) * (down ? slow : fast);
                bottom += (b - bottom) * (up ? slow : fast);
            }
            on = calm ? 1 : on + (1 - on) * Math.min(1, dt * speed);
            if (Math.abs(t - top) > 0.3 || Math.abs(b - bottom) > 0.3 || on < 0.99)
                moving = true;
        }
        else {
            on = calm ? 0 : on + (0 - on) * Math.min(1, dt * speed);
            if (on > 0.01)
                moving = true;
            else {
                on = 0;
                placed = false;
            }
        }
        flow.style.setProperty("--ui-acc-y", top.toFixed(1) + "px");
        flow.style.setProperty("--ui-acc-h", Math.max(0, bottom - top).toFixed(1) + "px");
        flow.style.setProperty("--ui-acc-on", on.toFixed(3));
        if (chars)
            calm ? chars.redraw() : chars.start();
        if (moving)
            run();
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    function onClick(event) {
        const q = event.target.closest(".ui-acc__q");
        const item = q && items.find((entry) => entry.q === q);
        if (!item)
            return;
        event.preventDefault(); // we open it ourselves, so it can be animated
        set(item, !item.want);
    }
    function onKey(event) {
        const at = items.findIndex((item) => item.q === document.activeElement);
        if (at < 0)
            return;
        const next = { ArrowDown: (at + 1) % items.length, ArrowUp: (at - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
        if (next === undefined)
            return;
        event.preventDefault();
        items[next].q.focus();
    }
    // "Find in page" and links can open an item without a click.
    function onNative(event) {
        const item = items.find((entry) => entry.el === event.target);
        if (!item || item.el.open === item.want || item.h !== null)
            return;
        item.want = item.el.open;
        if (item.want && single)
            items.forEach((other) => other !== item && set(other, false));
        run();
    }
    function onNear(event) {
        if (chars && event.pointerType === "mouse")
            cursor = [event.clientX, event.clientY];
        if (event.pointerType !== "mouse" || still() || !attract)
            return;
        for (const { icon } of items) {
            const box = icon.getBoundingClientRect();
            if (!box.width)
                continue;
            const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
            const distance = Math.hypot(dx, dy);
            const pull = Math.max(0, 1 - distance / 80) * attract * Math.min(1, distance / 16);
            icon.style.setProperty("--ui-acc-pull-x", (distance ? (dx / distance) * pull : 0).toFixed(2) + "px");
            icon.style.setProperty("--ui-acc-pull-y", (distance ? (dy / distance) * pull : 0).toFixed(2) + "px");
        }
    }
    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);
    root.addEventListener("toggle", onNative, true);
    window.addEventListener("pointermove", onNear, { passive: true });
    const resize = new ResizeObserver(run);
    resize.observe(root);
    run();
    return {
        open: (index) => items[index] && set(items[index], true),
        close: (index) => items[index] && set(items[index], false),
        destroy() {
            cancelAnimationFrame(frame);
            resize.disconnect();
            root.removeEventListener("click", onClick);
            root.removeEventListener("keydown", onKey);
            root.removeEventListener("toggle", onNative, true);
            window.removeEventListener("pointermove", onNear);
            items.forEach((item) => {
                item.panel.style.height = "";
                item.el.removeAttribute("data-closing");
                item.el.open = item.want;
                item.icon.style.removeProperty("--ui-acc-pull-x");
                item.icon.style.removeProperty("--ui-acc-pull-y");
            });
            chars?.remove();
            flow.remove();
            root.removeAttribute("data-ascii");
            root.removeAttribute("data-live");
        },
    };
}

};
__defs["components/range/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const range_js_1 = require("./range.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
const ascii_controls_js_1 = require("../ascii-controls.js");
let effect = "liquid"; // which style the page shows: ascii or liquid
const look = { ...ascii_surface_js_1.ASCII_DEFAULTS }; // the live ASCII settings; the components read it every frame
const fxArg = () => (effect === "ascii" ? look : false);
const cap = (s) => s[0].toUpperCase() + s.slice(1);
let uid = 0;
const range = (variant, { label = "Monthly budget", min = 0, max = 500, step = 10, value = 200, off = false, style = "" } = {}) => {
    const id = "range-" + ++uid;
    return `<div class="ui-range" data-demo data-variant="${variant}"${style ? ` style="${style}"` : ""}>` +
        `<div class="ui-range__top"><label class="ui-range__label" for="${id}">${label}</label><output class="ui-range__value" for="${id}"></output></div>` +
        `<div class="ui-range__box"><input class="ui-range__input" id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}"${off ? " disabled" : ""}></div></div>`;
};
const money = (unit) => (value) => unit + value;
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const asset = {
    id: "range-slider",
    num: "09",
    category: "Forms",
    name: "Range Slider",
    status: "In review",
    lead: "Pick a number by dragging. The value rises out of the thumb in a bubble, joined to it like a drop of liquid, so your finger never hides the number you are choosing.",
    summary: "Pick a number by dragging, with the value always in view above your finger.",
    words: "range slider number value drag budget price amount volume input",
    demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${range(v)}</div>`).join(""),
    barNote: `<p class="count">Drag the thumb, or click it and use the arrow keys.<br>Drag quickly and watch the bubble trail behind.</p>`,
    controls: [ascii_controls_js_1.STYLE_CONTROL],
    onControl(key, value, { sync }) {
        if (key !== "effect")
            return;
        effect = value;
        this.fx.show(value === "ascii");
        this.start();
        sync();
    },
    setup({ stage, view, sync }) {
        this.fx = (0, ascii_controls_js_1.asciiControls)(view, look, sync);
        this.fx.show(false);
        this.unit = "$";
        // Starts the sliders with the current settings. Called again whenever a setting changes.
        this.start = (opts = this.opts || {}) => {
            this.opts = opts;
            (this.live || []).forEach((r) => r.destroy());
            this.live = [...stage.querySelectorAll(".ui-range")].map((el) => (0, range_js_1.liquidRange)(el, { ...opts, format: money(this.unit), ascii: fxArg() }));
        };
        this.start();
    },
    tune: {
        name: "range",
        plain: ["range.css", "range.js"],
        shared: ["liquid.js", "ascii-surface.js"],
        content: [
            { key: "label", label: "Label", type: "text", def: "Monthly budget", max: 40 },
            { key: "unit", label: "Sign before the number", type: "text", def: "$", max: 4 },
            { key: "min", label: "Lowest value", type: "text", def: "0", max: 8 },
            { key: "max", label: "Highest value", type: "text", def: "500", max: 8 },
        ],
        options: [
            { key: "rise", label: "How high the bubble rises", min: 22, max: 40, step: 1, def: 30, unit: "px" },
            { key: "trail", label: "Bubble trail (lower is longer)", min: 40, max: 400, step: 10, def: 180 },
            { key: "attract", label: "Thumb swells near the cursor", toggle: true, def: true },
            { key: "gloss", label: "Sheen that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
            { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
        ],
        fill(content, { stage }) {
            const min = Number(content.min ?? 0) || 0, max = Number(content.max ?? 500) || 100;
            asset.unit = content.unit ?? "$";
            stage.querySelectorAll(".ui-range").forEach((el) => {
                el.querySelector(".ui-range__label").textContent = content.label ?? "Monthly budget";
                const input = el.querySelector("input");
                input.min = min;
                input.max = Math.max(min + 1, max);
                input.step = Math.max(1, Math.round((max - min) / 50));
                input.value = Math.round((min + (max - min) * 0.4) / input.step) * input.step;
            });
            asset.start();
        },
        rebuild(opts) { asset.start(opts); },
        code({ variant, size, shape, opts, content }) {
            if (effect === "ascii")
                opts = { ...opts, ascii: (0, ascii_controls_js_1.asciiArg)(look) };
            const label = clean(content.label ?? "Monthly budget"), unit = content.unit ?? "$";
            const min = Number(content.min ?? 0) || 0, max = Math.max(min + 1, Number(content.max ?? 500) || 100);
            const step = Math.max(1, Math.round((max - min) / 50)), value = Math.round((min + (max - min) * 0.4) / step) * step;
            const format = unit ? `(value) => ${JSON.stringify(unit)} + value` : "";
            const obj = [format && `format: ${format}`, ...Object.entries(opts).map(([k, v]) => `${k}: ${v}`)].filter(Boolean);
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape && shape !== "pill" ? ` data-shape="${shape}"` : "");
            const html = `<div class="ui-range" ${attrs}>
  <div class="ui-range__top">
    <label class="ui-range__label" for="amount">${label}</label>
    <output class="ui-range__value" for="amount"></output>
  </div>
  <div class="ui-range__box">
    <input class="ui-range__input" id="amount" type="range" min="${min}" max="${max}" step="${step}" value="${value}">
  </div>
</div>

<script type="module">
  import { liquidRange } from "./range.js";

  liquidRange(document.querySelector(".ui-range"), {${obj.map((line) => `\n    ${line},`).join("")}
    onChange: (value) => console.log(value),
  });
</script>`;
            const motion = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
            const props = [`min={${min}}`, `max={${max}}`, `step={${step}}`, format && `format={${format}}`, `variant="${variant}"`, size !== "md" && `size="${size}"`, motion && `options={{ ${motion} }}`].filter(Boolean);
            const react = `"use client";

import { useState } from "react";
import { Range } from "@/components/ux/range/Range";

export function AmountPicker() {
  const [amount, setAmount] = useState(${value});

  return (
    <Range
      label="${label}"
      value={amount}
      onChange={setAmount}
      ${props.join("\n      ")}
    />
  );
}`;
            return { html, react };
        },
    },
    preview(el, play) {
        el.innerHTML = `<div style="display:grid;gap:10px;width:100%;max-width:260px">${range("filled", { label: "Budget", style: "width:100%" })}${range("bordered", { label: "Team size", min: 1, max: 50, step: 1, value: 12, style: "width:100%" })}</div>`;
        const [a, b] = [...el.querySelectorAll(".ui-range")];
        (0, range_js_1.liquidRange)(a, { format: money("$") });
        (0, range_js_1.liquidRange)(b);
        // Slides each one to a new value in turn, with the bubble up, as if someone were dragging it.
        const moves = [[a, 380], [b, 34], [a, 120], [b, 8]];
        const glide = (root, to) => {
            const input = root.querySelector("input"), from = +input.value, start = performance.now();
            input.dispatchEvent(new Event("pointerdown"));
            const step = (now) => {
                const t = Math.min(1, (now - start) / 900), e = t * t * (3 - 2 * t);
                input.value = from + (to - from) * e;
                input.dispatchEvent(new Event("input", { bubbles: true }));
                if (t < 1)
                    requestAnimationFrame(step);
                else
                    setTimeout(() => input.dispatchEvent(new Event("pointerup")), 350);
            };
            requestAnimationFrame(step);
        };
        play((i) => glide(...moves[i % moves.length]), 1700);
    },
    states(grid) {
        const cols = [["Low", { value: 50 }], ["High", { value: 420 }], ["Unavailable", { value: 200, off: true }]];
        grid.style.setProperty("--cols", cols.length);
        grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
            ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
                cols.map(([, o]) => range(v, { ...o, label: "Budget", style: "width:200px" })).join("")).join("");
        const start = new ResizeObserver(() => {
            if (!grid.offsetHeight)
                return;
            start.disconnect();
            grid.querySelectorAll(".ui-range").forEach((el) => (0, range_js_1.liquidRange)(el, { format: money("$") }));
        });
        start.observe(grid);
    },
    notes: {
        problem: [
            "Your finger covers the thumb, so you cannot see the number you are choosing.",
            "The thumb is tiny and hard to grab on a phone.",
            "Dragging it also scrolls the page.",
            "The current value is not shown anywhere, or only after you let go.",
            "It is built from divs, so the keyboard and screen readers cannot use it.",
        ],
        pattern: [
            "The value rises above the thumb in a bubble while you drag, so a finger never hides it. It also stays in the corner at all times.",
            "The grab area is 44px tall however thin the track looks.",
            "Only sideways drags are taken. The page still scrolls up and down.",
            "It is a real range input: arrow keys, Page Up and Down, Home and End all work, and screen readers hear the formatted value.",
            "The bubble is liquid: it buds out of the thumb, stays joined by a neck, trails a little behind as you drag, and sinks back when you let go. The thumb swells as the cursor comes near.",
        ],
        limits: [
            "Exact numbers, such as a quantity of 3. Use a stepper or a number field.",
            "A very wide range, such as 0 to 100,000. Small moves jump too far. Use a field.",
            "Fewer than five choices. Use a segmented control.",
            "A value people already know and want to type, such as their age.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/range/example.html" },
        { tab: "CSS", name: "range.css", path: "components/range/range.css" },
        { tab: "JavaScript", name: "range.js", path: "components/range/range.js" },
        { tab: "React", name: "Range.tsx", path: "components/range/Range.tsx" },
    ],
    codeNote: "No dependencies. Without the script it is the browser's own slider; the script draws the track, thumb and bubble. The code shown here is the exact code running on this page. It also needs the shared tokens.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "A solid fill and thumb, or an outlined track and thumb with a thin line for the fill."],
        ["data-size", "<code>md</code>", "Thumb size: 20px, 24px or 28px. The grab area is always 44px tall."],
        ["data-block", "off", "Fills the width of its container. Otherwise it is 320px wide."],
        ["min, max, step", "<code>0</code>, <code>100</code>, <code>1</code>", "Set on the input, as with any range input."],
        ["format", "the number", "Turns the number into the text shown, for example adding a currency sign."],
        ["rise", "<code>30</code>", "How high the bubble rises above the thumb, in pixels."],
        ["trail", "<code>180</code>", "How closely the bubble follows the thumb. Lower trails further behind."],
        ["attract", "on", "The thumb swells as the cursor comes near."],
        ["onChange", "none", "Called with the new value as the person moves it."],
        ["set()", "", "Set the value from your own code."],
    ],
    checklist: [
        [1, "Filled and Bordered variants from the shared token set."],
        [1, "Light and dark themes."],
        [1, "Keyboard path: Tab to it, arrow keys, Home and End. Visible focus ring on the thumb."],
        [1, "Reduced-motion version: the bubble appears and moves at once."],
        [1, "Phone width: 44px grab area, and the page still scrolls up and down."],
        [1, "Builds in a fresh Next.js project with no type or lint errors."],
        [0, "Real phones. Dragging with a finger is not tested on a device here."],
        [0, "Safari. The joined-liquid effect uses an SVG filter that is only tested in Chrome here."],
        [0, "Screen reader pass with VoiceOver and TalkBack."],
        [0, "Right-to-left languages."],
    ],
};
exports.default = asset;

};
__defs["components/range/range.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.liquidRange = liquidRange;
/**
 * Range slider, with a liquid value bubble.
 *
 * The slider is a real range input, so dragging, touch, the arrow keys and screen
 * readers work as they always do. This draws the track and thumb on top and adds:
 *   - A bubble with the current value that rises out of the thumb while you drag
 *     or use the keyboard. It is joined to the thumb like a drop of liquid, trails
 *     a little behind it, and sinks back in when you let go.
 *   - With a mouse, the thumb swells slightly as the cursor comes near.
 * People who ask for reduced motion get a bubble that appears and moves at once.
 *
 * @param {HTMLElement} root  The .ui-range element.
 * @param {{ format?: (value: number) => string, rise?: number, trail?: number, attract?: boolean, gloss?: number, gpu?: boolean, ascii?: boolean | object, onChange?: (value: number) => void }} [options]
 *   format    Turns the number into the text shown, for example (v) => "$" + v. Default: the number.
 *   rise      How high the bubble rises above the thumb, in pixels. Default 30.
 *   trail     How closely the bubble follows the thumb. Lower trails further behind. Default 180.
 *   attract   The thumb swells as the cursor comes near. Default true.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   ascii     Build the slider from characters in 3D: true, or settings (see ASCII_DEFAULTS in ascii-surface.js).
 *   onChange  Called with the new value as the person moves it.
 * @returns {{ set: (value: number) => void, destroy: () => void }}
 */
const liquid_js_1 = require("../liquid.js");
const ascii_surface_js_1 = require("../ascii-surface.js");
let uid = 0;
function liquidRange(root, options = {}) {
    const { format = (value) => String(value), rise = 30, trail = 180, attract = true, gloss = 0.35, gpu = true, ascii = false, onChange } = options;
    const input = root.querySelector(".ui-range__input");
    const box = root.querySelector(".ui-range__box");
    const output = root.querySelector(".ui-range__value");
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const outlined = () => root.dataset.variant === "bordered";
    // What gets drawn: track, fill, then one picture holding the thumb and the bubble.
    const id = "ui-range-goo-" + ++uid;
    box.insertAdjacentHTML("beforeend", `<span class="ui-range__track"></span><span class="ui-range__fill"></span>` +
        `<svg class="ui-range__goo" aria-hidden="true"><defs>` +
        // Blurring two shapes and then sharpening the result makes them join when they are close.
        `<filter id="${id}" x="-50%" y="-200%" width="200%" height="500%" color-interpolation-filters="sRGB">` +
        `<feGaussianBlur in="SourceGraphic" stdDeviation="4"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -10" result="joined"/>` +
        // For the outlined look: keep a 1px rim of the joined shape and fill the inside with the surface colour.
        `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
        `<feFlood style="flood-color: var(--ui-surface)"/><feComposite in2="inner" operator="in" result="fill"/>` +
        `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
        `<g filter="url(#${id})" fill="currentColor"><circle class="ui-range__dot"/><circle class="ui-range__drop"/><circle class="ui-range__neck"/></g></svg>` +
        `<span class="ui-range__bubble-text" aria-hidden="true"></span><span class="ui-range__focus"></span>`);
    const merge = box.querySelector("feMerge feMergeNode");
    // The thumb and bubble are drawn on the graphics chip when they can be. Otherwise the SVG filter above does the same job.
    // With `ascii`, the slider is characters instead: a quiet track, with the value as a raised bar
    // whose round end is the handle. Letting go sends a ripple out from the handle.
    const rings = (0, liquid_js_1.rippleSet)(0.9);
    let bed = null, lamp = null;
    if (gpu && ascii) {
        bed = document.createElement("span");
        bed.className = "ui-range__chars";
        bed.setAttribute("aria-hidden", "true");
        box.prepend(bed);
    }
    const chars = bed ? (0, ascii_surface_js_1.asciiSurface)(bed, () => {
        const calm = still(), t = bed.offsetHeight, r = t / 2, cx = x ?? r;
        return { filled: !outlined(), flat: true,
            block: { x: 0, y: 0, w: Math.min(bed.offsetWidth, cx + r), h: t, r: Math.min(parseFloat(getComputedStyle(bed).borderTopLeftRadius) || r, r) },
            light: calm ? null : active ? [cx, r] : lamp, ripples: calm ? [] : rings.list, reach: 90, still: calm };
    }, ascii === true ? {} : ascii) : null;
    if (chars)
        root.setAttribute("data-ascii", "");
    else
        bed?.remove();
    const surface = gpu && !chars ? (0, liquid_js_1.liquidSurface)(box, { pad: 40, onLook: () => { x = null; run(); } }) : null;
    if (surface) {
        box.querySelector(".ui-liquid").classList.add("ui-range__goo-gpu");
        box.querySelector(".ui-range__goo").style.display = "none";
    }
    let pointer = null;
    const [dot, drop, neck] = box.querySelectorAll("circle");
    const text = box.querySelector(".ui-range__bubble-text");
    root.setAttribute("data-live", "");
    let x = null, bx = 0, v = 0; // thumb x, bubble x and its speed
    let lift = 0, swell = 0, near = 0; // 0 to 1: how far the bubble has risen, how swollen the thumb is
    let active = false, frame = 0, last = 0;
    const min = () => +input.min || 0, max = () => (input.max === "" ? 100 : +input.max);
    const p = () => (max() === min() ? 0 : (+input.value - min()) / (max() - min()));
    function say() {
        const shown = format(+input.value);
        if (output)
            output.textContent = shown;
        text.textContent = shown;
        input.setAttribute("aria-valuetext", shown);
        root.style.setProperty("--ui-range-p", p().toFixed(4));
    }
    function draw() {
        const t = parseFloat(getComputedStyle(root).getPropertyValue("--ui-range-thumb")) || 24;
        const r = t / 2, cy = box.clientHeight / 2;
        const r2 = 17; // the bubble
        const by = cy - lift * rise;
        merge.setAttribute("in", outlined() ? "fill" : "joined");
        dot.setAttribute("cx", x.toFixed(2));
        dot.setAttribute("cy", cy);
        dot.setAttribute("r", (r * (1 + swell * 0.14)).toFixed(2));
        drop.setAttribute("cx", bx.toFixed(2));
        drop.setAttribute("cy", by.toFixed(2));
        drop.setAttribute("r", Math.max(0, 2 + (r2 - 2) * lift).toFixed(2));
        // A small bead between them keeps them joined a little longer as they part.
        neck.setAttribute("cx", ((x + bx) / 2).toFixed(2));
        neck.setAttribute("cy", ((cy + by) / 2).toFixed(2));
        neck.setAttribute("r", Math.max(0, lift * (1 - lift) * 14).toFixed(2));
        text.style.transform = `translate(${bx.toFixed(2)}px, ${by.toFixed(2)}px) translate(-50%, -50%)`;
        text.style.opacity = Math.max(0, lift * 2 - 1).toFixed(3);
        if (chars)
            still() ? chars.redraw() : chars.start();
        if (!surface)
            return;
        const circle = (cx, cyy, rr) => ({ x: cx - rr, y: cyy - rr, w: rr * 2, h: rr * 2, r: rr });
        // The handle follows the theme's corners: round for pill, a soft square for rounded.
        const themed = parseFloat(getComputedStyle(root).getPropertyValue("--ui-r"));
        const corner = Number.isFinite(themed) ? Math.min(1, themed / 28) : 1;
        root.style.setProperty("--ui-range-corner", (corner * 50).toFixed(1) + "%");
        const handle = circle(x, cy, r * (1 + swell * 0.14));
        handle.r *= corner;
        surface.draw([
            handle,
            circle(bx, by, Math.max(0, 2 + (r2 - 2) * lift) * (lift > 0.02 ? 1 : 0)),
            circle((x + bx) / 2, (cy + by) / 2, Math.max(0, lift * (1 - lift) * 14)),
        ], { outline: outlined(), blend: 12, gloss: still() ? 0 : gloss, light: pointer });
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const W = box.clientWidth;
        if (!W)
            return;
        const t = parseFloat(getComputedStyle(root).getPropertyValue("--ui-range-thumb")) || 24;
        const goal = t / 2 + (W - t) * p();
        const up = active ? 1 : 0;
        if (x === null || still()) {
            x = bx = goal;
            v = 0;
            lift = up;
            swell = 0;
        }
        else {
            x += (goal - x) * Math.min(1, dt * 40);
            // The bubble follows like something heavy in liquid: it catches up and never overshoots.
            const c = 2 * Math.sqrt(trail);
            v += ((x - bx) * trail - v * c) * dt;
            bx += v * dt;
            lift += (up - lift) * Math.min(1, dt * (up ? 14 : 9));
            swell += (Math.max(near, up) - swell) * Math.min(1, dt * 12);
        }
        const rippling = rings.step(dt);
        draw();
        if (rippling || Math.abs(goal - x) > 0.05 || Math.abs(x - bx) > 0.05 || Math.abs(v) > 0.5 || Math.abs(up - lift) > 0.005 || Math.abs(Math.max(near, up) - swell) > 0.01)
            run();
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    const onInput = () => { say(); run(); onChange?.(+input.value); };
    const on = () => { active = true; run(); };
    const off = () => { active = input.matches(":focus-visible"); if (chars && x !== null && !still())
        rings.add(x, bed.offsetHeight / 2); run(); };
    const onBlur = () => { active = false; run(); };
    const onFocus = () => { if (input.matches(":focus-visible"))
        on(); };
    function onNear(event) {
        if (!attract || event.pointerType !== "mouse" || still() || x === null)
            return;
        const rect = box.getBoundingClientRect();
        const distance = Math.hypot(event.clientX - (rect.left + x), event.clientY - (rect.top + rect.height / 2));
        const next = Math.max(0, 1 - distance / 60);
        if (surface)
            pointer = distance < 120 ? [event.clientX - rect.left, event.clientY - rect.top] : null;
        if (chars)
            lamp = distance < 120 ? [event.clientX - rect.left, event.clientY - rect.top - (rect.height - bed.offsetHeight) / 2] : null;
        if (next !== near || (surface && distance < 120)) {
            near = next;
            run();
        }
    }
    input.addEventListener("input", onInput);
    input.addEventListener("pointerdown", on);
    input.addEventListener("pointerup", off);
    input.addEventListener("pointercancel", off);
    input.addEventListener("keydown", on);
    input.addEventListener("focus", onFocus);
    input.addEventListener("blur", onBlur);
    window.addEventListener("pointermove", onNear, { passive: true });
    const resize = new ResizeObserver(() => { x = null; run(); });
    resize.observe(box);
    const watch = new MutationObserver(() => { x = null; run(); });
    watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
    say();
    run();
    return {
        set(value) { input.value = String(value); say(); run(); },
        destroy() {
            cancelAnimationFrame(frame);
            resize.disconnect();
            watch.disconnect();
            input.removeEventListener("input", onInput);
            input.removeEventListener("pointerdown", on);
            input.removeEventListener("pointerup", off);
            input.removeEventListener("pointercancel", off);
            input.removeEventListener("keydown", on);
            input.removeEventListener("focus", onFocus);
            input.removeEventListener("blur", onBlur);
            window.removeEventListener("pointermove", onNear);
            box.querySelectorAll(".ui-range__track, .ui-range__fill, .ui-range__goo, .ui-range__bubble-text, .ui-range__focus").forEach((el) => el.remove());
            surface?.remove();
            chars?.remove();
            bed?.remove();
            root.removeAttribute("data-ascii");
            root.removeAttribute("data-live");
        },
    };
}

};
__defs["components/hold-confirm/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const hold_confirm_js_1 = require("./hold-confirm.js");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const TICK = `<svg class="ui-hold__icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>`;
const hold = (variant, { label = "Hold to delete", done = "Deleted", state = "idle", p = 0, attrs = "" } = {}) => `<button class="ui-hold" data-demo data-variant="${variant}" data-state="${state}" type="button"${p ? ` style="--ui-hold-p:${p}"` : ""}${attrs}>` +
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
            this.stops = [...stage.querySelectorAll(".ui-hold")].map((b) => (0, hold_confirm_js_1.holdConfirm)(b, () => { view.querySelector("[data-done]").textContent = ++done; }, opts));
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
        (0, hold_confirm_js_1.holdConfirm)(a, () => { }, { rest: 1100 });
        (0, hold_confirm_js_1.holdConfirm)(b, () => { }, { rest: 1100 });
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
exports.default = asset;

};
__defs["components/hold-confirm/hold-confirm.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.holdConfirm = holdConfirm;
const liquid_js_1 = require("../liquid.js");
/**
 * Hold-to-Confirm Button.
 *
 * For actions that cannot be undone, such as Delete. Instead of a pop-up asking
 * "Are you sure?", the person presses and holds:
 *   - The button fills like a glass while it is held, and acts only when it is full.
 *   - Let go early and the liquid drains back. A quick tap shows "Keep holding".
 *   - Keyboard: hold Space or Enter. It fills the same way.
 *   - Screen readers and switch devices cannot hold, so an activation without a
 *     hold asks for a second press instead: "Press again to confirm".
 *
 * The liquid has a surface: its leading edge is a wave that sloshes as it rises,
 * leans towards the cursor, and settles when it stops. No bounce.
 * People who ask for reduced motion get a straight edge.
 *
 * @param {HTMLButtonElement} button  The .ui-hold element.
 * @param {() => unknown | Promise<unknown>} onConfirm  Runs once, when the button is full.
 * @param {{ duration?: number, drain?: number, wave?: number, rest?: number, gloss?: number }} [options]
 *   duration  How long to hold, in milliseconds. Default 1200.
 *   drain     How fast it empties when let go. Higher is faster. Default 5.
 *   wave      How big the wave on the liquid's edge is, in pixels. 0 for a straight edge. Default 7.
 *   rest      How long the finished wording shows before the button resets. Default 1800.
 * @returns {() => void} Call it to remove the behaviour.
 */
function holdConfirm(button, onConfirm, options = {}) {
    const { duration = 1200, drain = 5, wave = 7, rest = 1800, gloss = 0.35 } = options;
    const unlight = (0, liquid_js_1.cursorLight)(button, { gloss, size: 80, reach: 30 });
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!button.closest('[data-motion="reduce"]');
    // The liquid: a copy of the wording in the opposite colours, hidden from screen readers.
    const liquid = document.createElement("span");
    liquid.className = "ui-hold__liquid";
    liquid.setAttribute("aria-hidden", "true");
    liquid.innerHTML = [...button.querySelectorAll(":scope > .ui-hold__face")].map((face) => face.outerHTML).join("");
    button.append(liquid);
    // What screen readers hear as things change.
    const say = document.createElement("span");
    say.className = "ui-sr";
    say.setAttribute("aria-live", "polite");
    button.append(say);
    let p = 0, speed = 0; // how full, and how fast that is changing
    let slosh = 0, sloshV = 0; // the wave's lean, as a spring
    let pointerY = 0.5, phase = 0;
    let holding = false, since = 0, done = false, frame = 0, last = 0, timer = 0, byKey = false;
    const state = (name) => { button.dataset.state = name; };
    state("idle");
    function draw() {
        const w = button.offsetWidth, h = button.offsetHeight;
        const x = p * w;
        const size = still() || p <= 0.001 || p >= 0.999 ? 0 : wave * Math.min(1, p * 6, (1 - p) * 6 + 0.25);
        if (!size) {
            liquid.style.clipPath = `inset(0 ${(w - x).toFixed(1)}px 0 0)`;
            return;
        }
        // The right-hand edge of the liquid, drawn as a wave from top to bottom.
        const pts = [];
        for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            // The middle runs ahead in a rounded dome, like the front of liquid moving through a tube.
            const dome = Math.max(1.5, size * 0.75 + Math.max(-size * 0.45, Math.min(size * 0.6, slosh)));
            const bulge = Math.sqrt(Math.sin(t * Math.PI)) * dome;
            const ripple = Math.sin(t * Math.PI * 2 + phase) * size * 0.35 * Math.min(1, Math.abs(speed) * 1.4 + 0.25);
            const lean = Math.max(0, Math.cos((t - pointerY) * Math.PI)) * size * 0.25; // reaches towards the cursor
            pts.push(`${(x + bulge + ripple + lean).toFixed(1)}px ${(t * h).toFixed(1)}px`);
        }
        liquid.style.clipPath = `polygon(0px 0px,${pts.join(",")},0px ${h}px)`;
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const before = p;
        if (done)
            p = Math.max(0, p - dt * drain * 0.6 * Math.max(0.15, p));
        else if (holding)
            p = Math.min(1, p + (dt * 1000) / duration);
        else
            p = Math.max(0, p - dt * drain * Math.max(0.12, p)); // drains quickly at first, then eases out
        speed = (p - before) / dt;
        // The wave leans back when the liquid speeds up and forward when it stops, like water in a glass.
        sloshV += ((-speed * 3 - slosh) * 90 - sloshV * 14) * dt;
        slosh += sloshV * dt;
        phase += dt * 7;
        button.style.setProperty("--ui-hold-p", p.toFixed(4));
        draw();
        if (holding && p >= 1 && !done)
            return finish();
        if (holding || p > 0.0005 || Math.abs(slosh) > 0.05)
            run();
        else {
            p = 0;
            slosh = sloshV = 0;
            draw();
        }
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    function finish() {
        holding = false;
        done = true;
        p = 1;
        draw();
        state("done");
        say.textContent = button.querySelector('[data-face="done"]')?.textContent.trim() || "Done";
        Promise.resolve().then(onConfirm).catch(() => { });
        clearTimeout(timer);
        timer = setTimeout(() => { state("idle"); say.textContent = ""; run(); setTimeout(() => { done = false; }, 600); }, rest);
    }
    function start() {
        if (button.disabled || done || holding)
            return;
        clearTimeout(timer);
        holding = true;
        since = performance.now();
        state("holding");
        run();
    }
    function stop() {
        if (!holding)
            return;
        holding = false;
        // A quick tap: say what to do instead.
        if (performance.now() - since < 350 && p < 0.35) {
            state("hint");
            clearTimeout(timer);
            timer = setTimeout(() => state("idle"), 1400);
        }
        else
            state("idle");
        run();
    }
    function onDown(event) {
        if (event.button)
            return;
        button.setPointerCapture(event.pointerId);
        start();
    }
    function onMove(event) {
        const box = button.getBoundingClientRect();
        pointerY = Math.max(0, Math.min(1, (event.clientY - box.top) / box.height));
    }
    function onKeyDown(event) {
        if ((event.key !== " " && event.key !== "Enter") || event.repeat)
            return;
        event.preventDefault();
        byKey = true;
        start();
    }
    function onKeyUp(event) {
        if (event.key !== " " && event.key !== "Enter")
            return;
        event.preventDefault();
        stop();
        setTimeout(() => { byKey = false; }, 0);
    }
    // A click that did not come from a held pointer or key is an assistive device pressing the
    // button. It cannot hold, so it gets two presses instead.
    let armed = false, handled = 0;
    function onClick(event) {
        if (performance.now() - handled < 400 || byKey || done)
            return;
        if (event.detail !== 0)
            return; // real pointer clicks are handled by the hold
        if (armed) {
            armed = false;
            p = 1;
            return finish();
        }
        armed = true;
        state("again");
        say.textContent = button.querySelector('[data-face="again"]')?.textContent.trim() || "Press again to confirm";
        clearTimeout(timer);
        timer = setTimeout(() => { armed = false; state("idle"); say.textContent = ""; }, 5000);
    }
    const onUp = () => { handled = performance.now(); stop(); };
    const noMenu = (event) => event.preventDefault(); // a long press on a phone must not open the menu
    button.addEventListener("pointerdown", onDown);
    button.addEventListener("pointermove", onMove);
    button.addEventListener("pointerup", onUp);
    button.addEventListener("pointercancel", onUp);
    button.addEventListener("keydown", onKeyDown);
    button.addEventListener("keyup", onKeyUp);
    button.addEventListener("blur", stop);
    button.addEventListener("click", onClick);
    button.addEventListener("contextmenu", noMenu);
    return () => {
        unlight();
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        button.removeEventListener("pointerdown", onDown);
        button.removeEventListener("pointermove", onMove);
        button.removeEventListener("pointerup", onUp);
        button.removeEventListener("pointercancel", onUp);
        button.removeEventListener("keydown", onKeyDown);
        button.removeEventListener("keyup", onKeyUp);
        button.removeEventListener("blur", stop);
        button.removeEventListener("click", onClick);
        button.removeEventListener("contextmenu", noMenu);
        liquid.remove();
        say.remove();
        button.style.removeProperty("--ui-hold-p");
        state("idle");
    };
}

};
__defs["components/quantity/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const quantity_js_1 = require("./quantity.js");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const MINUS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg>`;
const PLUS = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9M8 3.5v9"/></svg>`;
const qty = (variant, { label = "Add to bag", value = 0, attrs = "" } = {}) => `<div class="ui-qty" data-demo data-variant="${variant}" role="group" aria-label="Quantity"${attrs}>` +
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
            this.live = [...stage.querySelectorAll(".ui-qty")].map((el, i) => (0, quantity_js_1.quantityStepper)(el, { ...opts, value: kept[i] ?? 0 }));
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
        const [a, b] = [...el.querySelectorAll(".ui-qty")].map((root) => (0, quantity_js_1.quantityStepper)(root));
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
            if (!grid.offsetHeight)
                return;
            start.disconnect();
            grid.querySelectorAll(".ui-qty").forEach((el) => (0, quantity_js_1.quantityStepper)(el));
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
exports.default = asset;

};
__defs["components/quantity/quantity.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.quantityStepper = quantityStepper;
/**
 * Quantity Stepper that splits.
 *
 * At zero it is one "Add" button. Press it and the count becomes 1 and the button
 * divides into three joined drops: minus, the count, and plus. Take the count back
 * to zero and they pour together into one button again.
 *
 *   - Hold plus or minus to keep counting.
 *   - Keyboard: Tab to a button and press Space or Enter. Focus follows the split,
 *     so it is never lost.
 *   - Screen readers hear the new count each time it changes.
 *   - The control stays the same size throughout, so nothing around it moves.
 *
 * The three parts are one liquid shape: thin necks join them as they part and
 * snap when they are far enough apart. Each press sends a small bulge from the
 * button towards the number, the number rolls, and with a mouse the plus and
 * minus lean towards the cursor.
 * People who ask for reduced motion get an instant change.
 *
 * @param {HTMLElement} root  The .ui-qty element.
 * @param {{ value?: number, max?: number, gap?: number, speed?: number, attract?: number, gloss?: number, reach?: number, gpu?: boolean, onChange?: (value: number) => void }} [options]
 *   value     The starting count. Default: the hidden input's value, or 0.
 *   max       The highest count allowed. Default 99.
 *   gap       The space between the three parts when split, in pixels. Default 6.
 *   speed     How quickly it splits and joins. Higher is faster. Default 11.
 *   attract   How far plus and minus lean towards the cursor, in pixels. Default 3.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   reach     How far the edge reaches out towards a nearby cursor, 0 to 1.5. Default 1.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   onChange  Called with the new count.
 * @returns {{ set: (value: number) => void, destroy: () => void }}
 */
const liquid_js_1 = require("../liquid.js");
let uid = 0;
function quantityStepper(root, options = {}) {
    const input = root.querySelector('input[type="hidden"]');
    const { max = 99, gap = 6, speed = 11, attract = 3, gloss = 0.35, reach = 1, gpu = true, onChange } = options;
    const add = root.querySelector(".ui-qty__add");
    const [minus, plus] = root.querySelectorAll(".ui-qty__step");
    const count = root.querySelector(".ui-qty__count");
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const outlined = () => root.dataset.variant === "bordered";
    // The liquid is drawn on the graphics chip when it can be. Otherwise an SVG filter does the same job.
    const surface = gpu ? (0, liquid_js_1.liquidSurface)(root, { onLook: () => draw() }) : null;
    if (surface)
        root.querySelector(".ui-liquid").classList.add("ui-qty__shape");
    let pointer = null;
    // One picture holds the whole shape, so the parts can join and part like liquid.
    const id = "ui-qty-goo-" + ++uid;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "ui-qty__shape");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML =
        `<defs><filter id="${id}" x="-20%" y="-40%" width="140%" height="180%" color-interpolation-filters="sRGB">` +
            // Blurring the shapes and then sharpening the result makes them join when they are close.
            `<feGaussianBlur in="SourceGraphic" stdDeviation="3.5"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="joined"/>` +
            // For the outlined look: keep a 1px rim of the joined shape and fill the inside with the surface colour.
            `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
            `<feFlood style="flood-color: var(--ui-surface)"/><feComposite in2="inner" operator="in" result="fill"/>` +
            `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
            `<g filter="url(#${id})" fill="currentColor"><rect/><rect/><rect/><rect/><rect/></g>`;
    if (!surface)
        root.prepend(svg);
    const merge = svg.querySelector("feMergeNode");
    const [a, b, c, neckL, neckR] = svg.querySelectorAll("rect");
    root.setAttribute("data-live", "");
    let value = Math.max(0, Math.min(max, options.value ?? (+input?.value || 0)));
    let s = value > 0 ? 1 : 0; // 0 = one button, 1 = fully split
    let bulge = 0, bulgeSide = 0; // a bump that travels from a button to the number
    let frame = 0, last = 0, repeat = 0;
    function shape(rect, x, y, w, h) {
        rect.setAttribute("x", x.toFixed(2));
        rect.setAttribute("y", y.toFixed(2));
        rect.setAttribute("width", Math.max(0, w).toFixed(2));
        rect.setAttribute("height", Math.max(0, h).toFixed(2));
        rect.setAttribute("rx", Math.min(Math.max(0, h) / 2, Math.max(0, w) / 2, Number.isFinite(parseFloat(getComputedStyle(root).borderTopLeftRadius)) ? parseFloat(getComputedStyle(root).borderTopLeftRadius) : 999).toFixed(2));
    }
    function draw() {
        const W = root.clientWidth, H = root.clientHeight;
        if (!W)
            return;
        const g = gap * s;
        merge.setAttribute("in", outlined() ? "fill" : "joined");
        // The middle part swells a little on the side that was just pressed.
        const swellL = bulgeSide < 0 ? bulge * 5 : 0, swellR = bulgeSide > 0 ? bulge * 5 : 0;
        shape(a, 0, 0, H, H);
        shape(c, W - H, 0, H, H);
        shape(b, H + g - swellL, 0, W - 2 * H - 2 * g + swellL + swellR, H);
        // The necks: full height when joined, thinning as the parts separate, gone when they snap.
        const thin = Math.max(0, 1 - s * 1.35);
        const neckH = H * thin;
        // Each neck runs from the middle of an end button to the flat part of the count, so that joined they make one smooth pill.
        shape(neckL, H / 2, (H - neckH) / 2, H + g, neckH);
        shape(neckR, W - H * 1.5 - g, (H - neckH) / 2, H + g, neckH);
        [neckL, neckR].forEach((n) => n.setAttribute("rx", "0"));
        if (!surface)
            return;
        // The same five shapes, handed to the graphics chip, plus one that reaches for the cursor.
        let shapes = [a, b, c, neckL, neckR].map((el) => ({ x: +el.getAttribute("x"), y: +el.getAttribute("y"), w: +el.getAttribute("width"), h: +el.getAttribute("height"), r: +el.getAttribute("rx") }));
        // The necks are drawn thinner here, because joining adds thickness where shapes overlap.
        for (const neck of shapes.slice(3)) {
            const trim = Math.min(neck.h, 14);
            neck.y += trim / 2;
            neck.h -= trim;
        }
        // Fully joined, it is exactly one clean pill.
        if (s < 0.015)
            shapes = [{ x: 0, y: 0, w: W, h: H, r: +a.getAttribute("rx") }];
        const extra = still() ? null : (0, liquid_js_1.reachShape)(pointer, root, reach);
        if (extra)
            shapes.push(extra);
        surface.draw(shapes, { outline: outlined(), blend: 7, gloss: still() ? 0 : gloss, light: pointer });
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const goal = value > 0 ? 1 : 0;
        if (still()) {
            s = goal;
            bulge = 0;
        }
        else {
            s += (goal - s) * Math.min(1, dt * speed);
            bulge += (0 - bulge) * Math.min(1, dt * 9);
        }
        draw();
        if (Math.abs(goal - s) > 0.002 || bulge > 0.01)
            run();
        else {
            s = goal;
            bulge = 0;
            draw();
        }
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    // The number rolls up when it grows and down when it shrinks.
    function roll(from, to) {
        const old = count.querySelector(".ui-qty__num");
        const next = document.createElement("span");
        next.className = "ui-qty__num";
        next.textContent = String(to);
        count.append(next);
        if (!old)
            return;
        if (still() || !old.animate)
            return old.remove();
        const dir = to > from ? 1 : -1;
        const timing = { duration: 260, easing: "cubic-bezier(.2,.7,.2,1)", fill: "forwards" };
        old.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: `translateY(${-60 * dir}%)`, opacity: 0 }], timing).onfinish = () => old.remove();
        next.animate([{ transform: `translateY(${60 * dir}%)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], timing);
    }
    function sync(from) {
        const open = value > 0;
        root.toggleAttribute("data-open", open);
        // Hidden parts must not be reachable by keyboard or screen reader.
        add.tabIndex = open ? -1 : 0;
        add.setAttribute("aria-hidden", String(open));
        [minus, plus].forEach((btn) => { btn.tabIndex = open ? 0 : -1; btn.setAttribute("aria-hidden", String(!open)); });
        plus.setAttribute("aria-disabled", String(value >= max));
        minus.setAttribute("aria-label", value === 1 ? "Remove" : "Remove one");
        if (input)
            input.value = String(value);
        if (from !== value)
            roll(from, value);
    }
    function set(next, side = 0, focus = true) {
        next = Math.max(0, Math.min(max, next));
        if (next === value)
            return;
        const from = value, had = document.activeElement;
        value = next;
        sync(from);
        count.setAttribute("aria-label", value ? `${value} selected` : "");
        if (side) {
            bulge = 1;
            bulgeSide = side;
        }
        // Keep keyboard focus on something that still exists.
        if (focus && root.contains(had)) {
            if (from === 0)
                plus.focus({ preventScroll: true });
            else if (value === 0)
                add.focus({ preventScroll: true });
        }
        run();
        onChange?.(value);
    }
    const step = (dir) => set(value + dir, dir);
    // Hold plus or minus to keep counting, slowly at first and then faster.
    function hold(dir) {
        step(dir);
        let wait = 420;
        const again = () => {
            if ((dir > 0 && value >= max) || (dir < 0 && value <= 1))
                return; // holding minus stops at 1, so it cannot remove by accident
            step(dir);
            wait = Math.max(70, wait * 0.82);
            repeat = setTimeout(again, wait);
        };
        repeat = setTimeout(again, wait);
    }
    const release = () => { clearTimeout(repeat); if (performance.now() - handled < 60000)
        handled = performance.now(); };
    const onDown = (event) => {
        const btn = event.target.closest(".ui-qty__step");
        if (!btn || event.button)
            return;
        hold(btn === plus ? 1 : -1);
        handled = performance.now();
    };
    let handled = 0;
    // Keyboard and assistive devices arrive as a click with no pointer press before it.
    const onClick = (event) => {
        if (event.target.closest(".ui-qty__add"))
            return set(1, 1);
        const btn = event.target.closest(".ui-qty__step");
        if (btn && performance.now() - handled > 500)
            step(btn === plus ? 1 : -1);
    };
    function onNear(event) {
        if (event.pointerType !== "mouse")
            return;
        if (surface) {
            const box = root.getBoundingClientRect();
            const x = event.clientX - box.left, y = event.clientY - box.top;
            const close = x > -60 && y > -60 && x < box.width + 60 && y < box.height + 60;
            if (close || pointer) {
                pointer = close ? [x, y] : null;
                if (!frame)
                    draw();
            }
        }
        if (still() || !attract)
            return;
        for (const btn of [minus, plus]) {
            const box = btn.getBoundingClientRect();
            if (!box.width)
                continue;
            const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
            const distance = Math.hypot(dx, dy);
            const pull = Math.max(0, 1 - distance / 70) * attract * Math.min(1, distance / 14);
            btn.style.setProperty("--ui-qty-pull-x", (distance ? (dx / distance) * pull : 0).toFixed(2) + "px");
            btn.style.setProperty("--ui-qty-pull-y", (distance ? (dy / distance) * pull : 0).toFixed(2) + "px");
        }
    }
    root.addEventListener("pointerdown", onDown);
    root.addEventListener("click", onClick);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("pointermove", onNear, { passive: true });
    const resize = new ResizeObserver(draw);
    resize.observe(root);
    const watch = new MutationObserver(draw);
    watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
    count.setAttribute("aria-live", "polite");
    count.innerHTML = `<span class="ui-qty__num">${value}</span>`;
    sync(value);
    draw();
    return {
        set: (next) => set(next, 0, false),
        destroy() {
            cancelAnimationFrame(frame);
            clearTimeout(repeat);
            resize.disconnect();
            watch.disconnect();
            root.removeEventListener("pointerdown", onDown);
            root.removeEventListener("click", onClick);
            window.removeEventListener("pointerup", release);
            window.removeEventListener("pointercancel", release);
            window.removeEventListener("pointermove", onNear);
            svg.remove();
            surface?.remove();
            root.removeAttribute("data-live");
        },
    };
}

};
__defs["components/chips/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const chips_js_1 = require("./chips.js");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const clean = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const TICK = `<span class="ui-chip__tick" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2.5 7.5l3 3 6-7"/></svg></span>`;
const NAMES = ["Small", "Medium", "Large", "Extra large"];
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
let uid = 0;
const chips = (variant, { names = NAMES, on = [1, 2], legend = "Sizes in stock", off = [], attrs = "", hide = false } = {}) => {
    const name = "chips-" + ++uid;
    return `<fieldset class="ui-chips" data-demo data-variant="${variant}"${attrs}><legend${hide ? ' class="ui-sr"' : ""}>${clean(legend)}</legend>` +
        names.map((n, i) => `<label class="ui-chip"><input type="checkbox" name="${name}" value="${slug(n)}"${on.includes(i) ? " checked" : ""}${off.includes(i) ? " disabled" : ""}>${TICK}${clean(n)}</label>`).join("") + `</fieldset>`;
};
const list = (content) => (content.options ?? NAMES.join(", ")).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
const asset = {
    id: "merging-chips",
    num: "12",
    category: "Forms",
    name: "Merging Chips",
    status: "In review",
    lead: "Pick any number of options. Chosen chips that sit next to each other join into one liquid shape, so a run of choices reads as a group at a glance.",
    summary: "Multi-select chips where chosen neighbours join into one shape.",
    words: "chips tags filter multi select checkbox pills options choose categories",
    demo: ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${chips(v)}</div>`).join(""),
    barNote: `<p class="count">Click chips to choose them. Choose two side by side and watch them join.<br>Un-choose one in the middle and the shape pinches apart.</p>`,
    setup({ stage }) {
        // Starts the chips with the current settings. Called again whenever a setting or the content changes.
        this.start = (opts = this.opts || {}) => {
            this.opts = opts;
            (this.stops || []).forEach((stop) => stop());
            this.stops = [...stage.querySelectorAll(".ui-chips")].map((el) => (0, chips_js_1.mergingChips)(el, opts));
        };
        this.start();
    },
    tune: {
        name: "chips",
        plain: ["chips.css", "chips.js"],
        shared: ["liquid.js"],
        contentHelp: "Type your own options, separated by commas. Up to eight.",
        content: [
            { key: "legend", label: "Label above the chips", type: "text", def: "Sizes in stock", max: 40 },
            { key: "options", label: "Options", type: "text", def: NAMES.join(", "), max: 120 },
        ],
        options: [
            { key: "join", label: "Chosen neighbours join", toggle: true, def: true },
            { key: "speed", label: "Filling speed", min: 5, max: 24, step: 1, def: 12 },
            { key: "attract", label: "Swell towards the cursor", min: 0, max: 6, step: 0.5, def: 3, unit: "px" },
            { key: "gloss", label: "Sheen that follows the cursor", min: 0, max: 1, step: 0.05, def: 0.35 },
            { key: "gpu", label: "Draw on the graphics chip", toggle: true, def: true },
        ],
        fill(content, { stage }) {
            (asset.stops || []).forEach((stop) => stop());
            asset.stops = [];
            stage.querySelectorAll(".demo").forEach((el) => {
                const old = el.querySelector(".ui-chips");
                old.outerHTML = chips(old.dataset.variant, { names: list(content), legend: content.legend ?? "Sizes in stock" });
            });
            asset.start();
        },
        rebuild(opts) { asset.start(opts); },
        code({ variant, size, shape, opts, content }) {
            const names = list(content), legend = clean(content.legend ?? "Sizes in stock");
            const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`);
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
            const tick = `<span class="ui-chip__tick" aria-hidden="true"><svg viewBox="0 0 14 14"><path d="M2.5 7.5l3 3 6-7"/></svg></span>`;
            const html = `<fieldset class="ui-chips" ${attrs}>
  <legend>${legend}</legend>
${names.map((n) => `  <label class="ui-chip"><input type="checkbox" name="choice" value="${slug(n)}">${tick}${clean(n)}</label>`).join("\n")}
</fieldset>

<script type="module">
  import { mergingChips } from "./chips.js";

  // The liquid joining. Without this line the chips still work, each with its own colour.
  mergingChips(document.querySelector(".ui-chips"), {${obj.map((line) => `\n    ${line},`).join("")}
    onChange: (values) => console.log("Chosen:", values),
  });
</script>`;
            const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj.length && `liquid={{ ${obj.join(", ")} }}`].filter(Boolean);
            const react = `"use client";

import { useState } from "react";
import { Chips } from "@/components/ux/chips/Chips";

const options = [
${names.map((n) => `  { value: ${JSON.stringify(slug(n))}, label: ${JSON.stringify(n)} },`).join("\n")}
];

export function Picker() {
  const [chosen, setChosen] = useState<string[]>([]);

  return <Chips label="${legend}" name="choice" options={options} value={chosen} onChange={setChosen} ${props.join(" ")} />;
}`;
            return { html, react };
        },
    },
    preview(el, play) {
        el.innerHTML = `<div style="display:grid;gap:14px;justify-items:center">` +
            chips("filled", { names: ["Mon", "Tue", "Wed", "Thu", "Fri"], on: [1], legend: "Days", hide: true, attrs: ' data-size="sm"' }) +
            chips("bordered", { names: ["Mon", "Tue", "Wed", "Thu", "Fri"], on: [3], legend: "Days", hide: true, attrs: ' data-size="sm"' }) + `</div>`;
        const sets = [...el.querySelectorAll(".ui-chips")];
        sets.forEach((s) => (0, chips_js_1.mergingChips)(s));
        // Chooses neighbours so they join, then un-chooses one in the middle so the shape pinches apart.
        const script = [[0, 2], [1, 2], [0, 3], [1, 1], [0, 2], [1, 2], [0, 3], [0, 0], [1, 1], [0, 0]];
        play((i) => {
            const [which, index] = script[i % script.length];
            const input = sets[which].querySelectorAll("input")[index];
            input.checked = !input.checked;
            input.dispatchEvent(new Event("change", { bubbles: true }));
        }, 900);
    },
    states(grid) {
        const cols = [["None chosen", { on: [] }], ["Two apart", { on: [0, 2] }], ["Two joined", { on: [0, 1] }], ["One unavailable", { on: [1], off: [2] }]];
        const names = ["One", "Two", "Three"];
        grid.style.setProperty("--cols", cols.length);
        grid.innerHTML = "<span></span>" + cols.map(([c]) => `<span class="col">${c}</span>`).join("") +
            ["filled", "bordered"].map((v) => `<span class="col">${cap(v)}</span>` +
                cols.map(([, o]) => chips(v, { ...o, names, legend: "Pick", hide: true, attrs: ' data-size="sm"' })).join("")).join("");
        const start = new ResizeObserver(() => {
            if (!grid.offsetHeight)
                return;
            start.disconnect();
            grid.querySelectorAll(".ui-chips").forEach((el) => (0, chips_js_1.mergingChips)(el));
        });
        start.observe(grid);
    },
    notes: {
        problem: [
            "Chosen and not chosen differ only by colour, so some people cannot tell them apart.",
            "With several chips chosen, it is hard to see at a glance which ones, or how many.",
            "Chips are small and packed tightly, so on a phone people hit the neighbour.",
            "They are built from divs, so the keyboard, screen readers and forms cannot use them.",
        ],
        pattern: [
            "Each chip is a real checkbox: it works in forms, with Tab and Space, and without the script.",
            "A tick draws itself in when a chip is chosen, so the state never depends on colour alone.",
            "Chips are at least 44px tall to tap, however small they look.",
            "Chosen chips that sit side by side join into one liquid shape, so a run of choices reads as one group. Un-choose one in the middle and the shape pinches apart.",
            "A chosen chip fills from its middle outwards, and swells slightly towards the cursor.",
        ],
        limits: [
            "Picking exactly one option. Use a segmented control or radio buttons.",
            "More than about a dozen options. Use a list with search.",
            "On/off settings that apply at once. Use switches.",
            "Options with long names. Chips are for one or two words.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/chips/example.html" },
        { tab: "CSS", name: "chips.css", path: "components/chips/chips.css" },
        { tab: "JavaScript", name: "chips.js", path: "components/chips/chips.js" },
        { tab: "React", name: "Chips.tsx", path: "components/chips/Chips.tsx" },
    ],
    codeNote: "No dependencies. The chips work with the CSS alone; the script adds the liquid filling and joining. The code shown here is the exact code running on this page. It also needs the shared tokens.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "Tinted chips that fill solid, or outlined chips that join into one outline."],
        ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
        ["data-size", "<code>md</code>", "Height: 36px, 44px or 52px. The small size still takes a 44px tap."],
        ["join", "on", "Chosen neighbours join into one shape."],
        ["speed", "<code>12</code>", "How quickly chips fill and join. Higher is faster."],
        ["attract", "<code>3</code>", "How far a chosen chip swells towards the cursor, in pixels."],
        ["onChange", "none", "Called with the list of chosen values."],
    ],
    checklist: [
        [1, "Filled and Bordered variants from the shared token set, in pill and rounded shapes."],
        [1, "Light and dark themes."],
        [1, "Keyboard path: Tab to each chip, Space to choose. Visible focus ring."],
        [1, "Reduced-motion version: shapes appear joined, with no movement."],
        [1, "Phone width: chips wrap onto new rows, and only chips on the same row join."],
        [1, "Builds in a fresh Next.js project with no type or lint errors."],
        [0, "Safari. The joined-liquid effect uses an SVG filter that is only tested in Chrome here."],
        [0, "Real phones, and a screen reader pass."],
        [0, "Right-to-left languages."],
    ],
};
exports.default = asset;

};
__defs["components/chips/chips.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mergingChips = mergingChips;
/**
 * Merging Chips.
 *
 * The chips are checkboxes, so choosing already works without this script.
 * This adds the liquid:
 *   - A chosen chip fills from the middle outwards.
 *   - Chosen chips that sit side by side reach for each other and join into one
 *     shape. Un-choose one and the shape pinches apart again.
 *   - With a mouse, a chosen chip swells slightly towards the cursor.
 * People who ask for reduced motion get the joined shapes with no movement.
 *
 * @param {HTMLElement} root  The .ui-chips element.
 * @param {{ speed?: number, join?: boolean, attract?: number, gloss?: number, gpu?: boolean, onChange?: (values: string[]) => void }} [options]
 *   speed     How quickly chips fill and join. Higher is faster. Default 12.
 *   join      Chosen neighbours join into one shape. Default true.
 *   attract   How far a chosen chip swells towards the cursor, in pixels. 0 turns it off. Default 3.
 *   gloss     Strength of the sheen that follows the cursor, 0 to 1. Default 0.35.
 *   gpu       Draw the liquid on the graphics chip. Default true; falls back by itself if it cannot.
 *   onChange  Called with the list of chosen values.
 * @returns {() => void} Call it to remove the behaviour.
 */
const liquid_js_1 = require("../liquid.js");
let uid = 0;
function mergingChips(root, options = {}) {
    const { speed = 12, join = true, attract = 3, gloss = 0.35, gpu = true, onChange } = options;
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const outlined = () => root.dataset.variant === "bordered";
    const chips = [...root.querySelectorAll(".ui-chip")].map((el) => ({ el, input: el.querySelector("input"), on: 0, bridge: 0, pull: 0, pullTo: 0 }));
    // The liquid is drawn on the graphics chip when it can be (up to ten chips). Otherwise an SVG filter does the same job.
    const surface = gpu && chips.length <= 10 ? (0, liquid_js_1.liquidSurface)(root, { pad: 8, onLook: () => run() }) : null;
    const picture = surface ? root.querySelector(".ui-liquid") : null;
    picture?.classList.add("ui-chips__shape");
    let pointer = null;
    // One picture holds every chosen chip, so neighbours can join like liquid.
    const id = "ui-chips-goo-" + ++uid;
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "ui-chips__shape");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML =
        `<defs><filter id="${id}" x="-10%" y="-30%" width="120%" height="160%" color-interpolation-filters="sRGB">` +
            // Blurring the shapes and then sharpening the result makes them join when they are close.
            `<feGaussianBlur in="SourceGraphic" stdDeviation="3"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="joined"/>` +
            // For the outlined look: keep a 1px rim of the joined shape and tint the inside.
            `<feMorphology in="joined" operator="erode" radius="1" result="inner"/><feComposite in="joined" in2="inner" operator="out" result="rim"/>` +
            `<feFlood style="flood-color: color-mix(in srgb, var(--ui-ink) 9%, var(--ui-bg, #fff))"/><feComposite in2="inner" operator="in" result="fill"/>` +
            `<feMerge><feMergeNode in="joined"/><feMergeNode in="rim"/></feMerge></filter></defs>` +
            `<g filter="url(#${id})" fill="currentColor">${chips.map(() => "<rect/><rect/>").join("")}</g>`;
    if (!surface)
        root.prepend(svg);
    const merge = svg.querySelector("feMergeNode");
    const rects = [...svg.querySelectorAll("rect")];
    root.setAttribute("data-live", "");
    let frame = 0, last = 0;
    function rect(el, x, y, w, h, r) {
        el.setAttribute("x", x.toFixed(2));
        el.setAttribute("y", y.toFixed(2));
        el.setAttribute("width", Math.max(0, w).toFixed(2));
        el.setAttribute("height", Math.max(0, h).toFixed(2));
        el.setAttribute("rx", Math.max(0, Math.min(r, h / 2, w / 2)).toFixed(2));
    }
    function tick(now) {
        frame = 0;
        const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        const calm = still();
        const rate = calm ? 1 : Math.min(1, dt * speed);
        const radius = parseFloat(getComputedStyle(chips[0].el).borderTopLeftRadius) || 999;
        merge.setAttribute("in", outlined() ? "fill" : "joined");
        let moving = false;
        // Measure every chip once per frame, relative to the picture they are drawn in.
        // The drawing's own corner is the origin (a fieldset's legend shifts where its children start).
        const pictureBox = picture?.getBoundingClientRect();
        const origin = surface ? { left: pictureBox.left + 8, top: pictureBox.top + 8 } : svg.getBoundingClientRect();
        const drawn = [];
        const boxes = chips.map((chip) => { const r = chip.el.getBoundingClientRect(); return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }; });
        chips.forEach((chip, i) => {
            const next = chips[i + 1];
            const goal = chip.input.checked ? 1 : 0;
            // A bridge forms to the next chip when both are chosen and they sit on the same row.
            const sameRow = next && Math.abs(boxes[i + 1].y - boxes[i].y) < 4;
            const bridgeGoal = join && goal && sameRow && next.input.checked ? 1 : 0;
            chip.on += (goal - chip.on) * rate;
            chip.bridge += (bridgeGoal - chip.bridge) * (calm ? 1 : Math.min(1, dt * speed * 0.8));
            chip.pull += (chip.pullTo * goal - chip.pull) * (calm ? 1 : Math.min(1, dt * 12));
            if (Math.abs(goal - chip.on) > 0.004 || Math.abs(bridgeGoal - chip.bridge) > 0.004 || Math.abs(chip.pullTo * goal - chip.pull) > 0.02)
                moving = true;
            const { x, y, w, h } = boxes[i];
            // The fill grows from the middle of the chip.
            const fw = w * chip.on, fh = h * Math.min(1, chip.on * 1.6);
            const lean = calm ? 0 : chip.pull;
            rect(rects[i * 2], x + (w - fw) / 2 + Math.min(0, lean), y + (h - fh) / 2, fw + Math.abs(lean), fh, radius);
            drawn.push({ x: x + (w - fw) / 2 + Math.min(0, lean), y: y + (h - fh) / 2, w: fw + Math.abs(lean), h: fh, r: Math.min(radius, fh / 2) });
            // The bridge: a neck across the gap that thickens as the two join.
            if (sameRow) {
                const gapW = boxes[i + 1].x - (x + w);
                const bh = h * chip.bridge;
                rect(rects[i * 2 + 1], x + w - h / 2, y + (h - bh) / 2, gapW + h, bh, 0);
                // Slightly shorter than the chips, because joining adds a little thickness where shapes overlap.
                const gh = Math.max(0, bh - 9 * chip.bridge);
                if (gh > 0.5)
                    drawn.push({ x: x + w - h / 2, y: y + (h - gh) / 2, w: gapW + h, h: gh, r: 0 });
            }
            else
                rect(rects[i * 2 + 1], 0, 0, 0, 0, 0);
        });
        surface?.draw(drawn, { outline: outlined(), blend: 4, gloss: calm ? 0 : gloss, light: pointer });
        if (moving)
            run();
    }
    function run() { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } }
    const onInput = () => { run(); onChange?.(chips.filter((chip) => chip.input.checked).map((chip) => chip.input.value)); };
    function onNear(event) {
        if (event.pointerType !== "mouse")
            return;
        if (surface) {
            const box = root.getBoundingClientRect();
            const pic = picture.getBoundingClientRect();
            const x = event.clientX - pic.left - 8, y = event.clientY - pic.top - 8;
            const close = x > -60 && y > -60 && x < box.width + 60 && y < box.height + 60;
            if (close || pointer) {
                pointer = close ? [x, y] : null;
                run();
            }
        }
        if (still() || !attract)
            return;
        for (const chip of chips) {
            const box = chip.el.getBoundingClientRect();
            if (!box.width)
                continue;
            const dx = event.clientX - (box.left + box.width / 2), dy = event.clientY - (box.top + box.height / 2);
            const inside = Math.abs(dy) < box.height;
            const next = inside && Math.abs(dx) < box.width / 2 + 40 && Math.abs(dx) > box.width / 2 ? Math.sign(dx) * attract * (1 - (Math.abs(dx) - box.width / 2) / 40) : 0;
            if (next !== chip.pullTo) {
                chip.pullTo = next;
                run();
            }
        }
    }
    root.addEventListener("change", onInput);
    window.addEventListener("pointermove", onNear, { passive: true });
    const resize = new ResizeObserver(run);
    resize.observe(root);
    const watch = new MutationObserver(run);
    watch.observe(root, { attributes: true, attributeFilter: ["data-variant", "data-size", "data-shape"] });
    // Start in place, with no animation.
    chips.forEach((chip, i) => { chip.on = chip.input.checked ? 1 : 0; chip.bridge = join && chip.on && chips[i + 1]?.input.checked ? 1 : 0; });
    run();
    return () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        watch.disconnect();
        root.removeEventListener("change", onInput);
        window.removeEventListener("pointermove", onNear);
        svg.remove();
        surface?.remove();
        root.removeAttribute("data-live");
    };
}

};
__defs["components/popover/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const popover_js_1 = require("./popover.js");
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
const shareHTML = (id, variant, c) => `<button class="ui-popover-button" type="button" data-demo data-variant="${variant === "filled" ? "filled" : "bordered"}" popovertarget="${id}">${ICON.share}${esc(c.label)}</button>` +
    `<div class="ui-popover" id="${id}" popover data-demo data-variant="${variant}">` +
    `<strong class="ui-popover__title">${esc(c.title)}</strong><p class="ui-popover__text">${esc(c.text)}</p>` +
    `<div class="ui-popover__actions"><button class="ui-popover-button" type="button" data-size="sm" data-variant="${variant === "filled" ? "bordered" : "filled"}" data-copy>Copy link</button></div></div>`;
const menuHTML = (id, variant) => `<button class="ui-popover-button" type="button" data-demo data-variant="bordered" popovertarget="${id}" aria-label="More actions">${ICON.more}</button>` +
    `<div class="ui-popover" id="${id}" popover data-demo data-variant="${variant}"><ul class="ui-popover__list">` +
    [["edit", "Rename"], ["copy", "Duplicate"], ["bin", "Move to Trash"]].map(([i, t]) => `<li><button class="ui-popover__item" type="button">${ICON[i].replace("<svg", '<svg aria-hidden="true"')}${t}</button></li>`).join("") +
    `</ul></div>`;
const block = (variant) => `<div class="demo"><span class="tag">${cap(variant)}</span><div class="pop-demo">${shareHTML(`pop-${variant}`, variant, DEF)}${menuHTML(`pop-${variant}-menu`, variant)}</div></div>`;
const mock = (variant) => `<div class="pop-mock" data-variant="${variant}" aria-hidden="true"><span class="pop-mock__btn">${ICON.share}Share</span><span class="pop-mock__neck"></span>` +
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
            this.stops = [...stage.querySelectorAll(".ui-popover[popover]")].map((p) => (0, popover_js_1.createPopover)(p, opts));
        };
        this.start();
        stage.addEventListener("click", (e) => {
            const b = e.target.closest("[data-copy]");
            if (!b)
                return;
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
                if (!p)
                    return;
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
                panel(v, `<ul class="ui-popover__list">${[["edit", "Rename"], ["copy", "Duplicate"], ["bin", "Move to Trash"]].map(([i, t]) => `<li><span class="ui-popover__item">${ICON[i]}${t}</span></li>`).join("")}</ul>`)).join("");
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
exports.default = asset;

};
__defs["components/popover/popover.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPopover = createPopover;
/**
 * Popover: a small panel attached to a button, for a few extra choices or details.
 *
 * Built on the browser's own popover, so it sits above everything, closes with Esc or a click
 * outside, and the button reports whether it is open. This script adds the placement and motion:
 *   - The panel is pulled out of its button like a drop of liquid: it stretches away on a
 *     liquid neck, the neck thins and pinches off, and what is left settles into a small
 *     pointer that wobbles once.
 *   - It opens below the button, or above when there is no room, and slides along to stay on screen.
 *   - The words inside rise in just after the panel.
 *   - Closing is a quick shrink back towards the button.
 * People who ask for reduced motion get a plain fade.
 *
 * Every open and close says why: onOpenChange(open, { reason, event, cancel })
 *   reason is "trigger", "api", "outside" or "escape". cancel() can stop it opening.
 *
 * @param {HTMLElement} popover  The <div class="ui-popover" popover> element.
 * @param {{
 *   trigger?: HTMLElement, side?: "bottom" | "top", align?: "center" | "start" | "end",
 *   offset?: number, neck?: number,
 *   onOpenChange?: (open: boolean, details: { reason: string, event?: Event, cancel: () => void }) => void,
 * }} [options]
 *   trigger  The button. Default: the element with popovertarget pointing at this popover.
 *   side     "bottom" (default) or "top". It flips when there is not enough room.
 *   align    Line the panel up with the button's "center" (default), "start" or "end".
 *   offset   Gap between button and panel, in pixels. Default 12.
 *   neck     How liquid the opening is, 0 (no neck) to 1.5. Default 1.
 * @returns {{ open: () => void, close: () => void, destroy: () => void }}
 */
function createPopover(popover, options = {}) {
    const { side = "bottom", align = "center", offset = 12, neck = 1, onOpenChange } = options;
    const trigger = options.trigger || document.querySelector(`[popovertarget="${popover.id}"]`);
    if (!popover.hasAttribute("popover"))
        popover.setAttribute("popover", "auto");
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "ui-popover__neck");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = '<path class="ui-popover__neck-fill"/><path class="ui-popover__neck-line"/>';
    popover.prepend(svg);
    popover.setAttribute("data-live", "");
    const [fillPath, linePath] = svg.querySelectorAll("path");
    // The browser links the button and the panel itself (popovertarget), including aria-expanded.
    const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!popover.closest('[data-motion="reduce"]') || !!trigger?.closest('[data-motion="reduce"]');
    const n = Math.max(0, Math.min(1.5, neck));
    const S = {
        sx: spring(420, 30), sy: spring(300, 15), // the panel: width settles quickly, height overshoots a little
        d: spring(260, 22), // gap between button and panel
        waist: spring(170, 24), // the neck's narrowest point
        nub: spring(520, 12), // the pointer left behind, which wobbles
    };
    let frame = 0, last = 0, placed = null, pinched = false, items = [], reason = "trigger", why = null, keyboard = false;
    // ---------- placement ----------
    function place() {
        const t = trigger.getBoundingClientRect();
        popover.style.left = "0px";
        popover.style.top = "0px";
        const w = popover.offsetWidth, h = popover.offsetHeight, vw = innerWidth, vh = innerHeight, m = 8;
        const below = vh - t.bottom - offset - m, above = t.top - offset - m;
        const s = side === "top" ? (above >= h || above >= below ? "top" : "bottom") : (below >= h || below >= above ? "bottom" : "top");
        let x = align === "start" ? t.left : align === "end" ? t.right - w : t.left + t.width / 2 - w / 2;
        x = Math.max(m, Math.min(vw - w - m, x));
        const y = s === "bottom" ? t.bottom + offset : t.top - offset - h;
        popover.style.left = x + "px";
        popover.style.top = y + "px";
        popover.dataset.side = s;
        // Where the neck joins: under the middle of the button, kept clear of the panel's corners.
        const r = parseFloat(getComputedStyle(popover).borderTopLeftRadius) || 0;
        const base = Math.min(30, t.width * 0.6, w - 2 * r);
        const c = Math.max(r + base / 2, Math.min(w - r - base / 2, t.left + t.width / 2 - x));
        placed = { side: s, w, h, c, base, tip: Math.min(t.width * 0.5, base * 0.8) };
        popover.style.transformOrigin = `${c}px ${s === "bottom" ? 0 : h}px`;
    }
    // ---------- drawing ----------
    function draw() {
        const p = placed, dir = p.side === "bottom" ? -1 : 1; // which way the button is from the panel
        const sx = S.sx.value, sy = S.sy.value, d = Math.max(0, S.d.value);
        // The panel travels from the button's edge to its resting place.
        popover.style.transform = `translateY(${(-dir * (d - offset)).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
        // The neck is drawn in the panel's own space, so it scales back against the panel's scale.
        const edge = p.side === "bottom" ? 0 : p.h;
        const c = p.c, B = p.base, T = p.tip;
        let path = "", line = "";
        if (!pinched) {
            const W = Math.max(0, S.waist.value);
            const len = d / Math.max(0.05, sy) + 1;
            const y0 = edge - dir * 1, y1 = edge + dir * len, ym = (y0 + y1) / 2;
            const bx = B / 2 / sx, tx = T / 2 / sx, wx = W / 2 / sx;
            path = `M${c - bx},${y0} C${c - bx},${lerp(y0, ym, 0.6)} ${c - wx},${lerp(y0, ym, 0.6)} ${c - wx},${ym} C${c - wx},${lerp(ym, y1, 0.4)} ${c - tx},${lerp(ym, y1, 0.4)} ${c - tx},${y1} L${c + tx},${y1} C${c + tx},${lerp(ym, y1, 0.4)} ${c + wx},${lerp(ym, y1, 0.4)} ${c + wx},${ym} C${c + wx},${lerp(y0, ym, 0.6)} ${c + bx},${lerp(y0, ym, 0.6)} ${c + bx},${y0} Z`;
            // The outline runs down each side of the neck, not across its ends.
            line = `M${c - bx},${y0} C${c - bx},${lerp(y0, ym, 0.6)} ${c - wx},${lerp(y0, ym, 0.6)} ${c - wx},${ym} C${c - wx},${lerp(ym, y1, 0.4)} ${c - tx},${lerp(ym, y1, 0.4)} ${c - tx},${y1} M${c + tx},${y1} C${c + tx},${lerp(ym, y1, 0.4)} ${c + wx},${lerp(ym, y1, 0.4)} ${c + wx},${ym} C${c + wx},${lerp(y0, ym, 0.6)} ${c + bx},${lerp(y0, ym, 0.6)} ${c + bx},${y0}`;
        }
        else {
            // What is left: a soft pointer on the panel, aimed at the button.
            const nh = Math.max(0, S.nub.value) / Math.max(0.05, sy), bw = Math.min(B, 22) / 2 / sx;
            const y0 = edge - dir * 1, y1 = edge + dir * nh;
            line = nh < 0.3 ? "" : `M${c - bw},${y0} C${c - bw * 0.45},${y0} ${c - bw * 0.35},${y1} ${c},${y1} C${c + bw * 0.35},${y1} ${c + bw * 0.45},${y0} ${c + bw},${y0}`;
            path = line && line + " Z";
        }
        fillPath.setAttribute("d", path);
        linePath.setAttribute("d", line);
        const q = clamp((Math.min(sx, sy) - 0.55) / 0.45);
        items.forEach((el, i) => {
            const k = smooth(clamp((q - i * 0.08) / 0.8));
            el.style.opacity = k.toFixed(3);
            el.style.translate = `0 ${(-dir * (1 - k) * 6).toFixed(2)}px`;
        });
    }
    function tick(now) {
        frame = 0;
        let dt = (now - last) / 1000;
        if (!(dt > 0))
            dt = 1 / 120;
        dt = Math.min(0.05, dt);
        last = now;
        let done = true;
        while (dt > 1e-6) {
            const h = Math.min(dt, 1 / 240);
            for (const s of Object.values(S))
                done = s.step(h) && done;
            dt -= h;
        }
        // The neck pinches off once the panel is most of the way out.
        if (!pinched && S.d.value > offset * 0.55)
            S.waist.set(0);
        if (!pinched && S.waist.value < 0.6 && S.waist.target === 0) {
            pinched = true;
            S.nub.jump(Math.max(2, S.d.value * 0.6));
            S.nub.set(n > 0 ? 6 : 0);
            done = false;
        }
        draw();
        if (!done || !pinched)
            frame = requestAnimationFrame(tick);
        else
            settle();
    }
    function settle() {
        popover.style.transform = "";
        items.forEach((el) => { el.style.opacity = ""; el.style.translate = ""; });
        popover.dataset.state = "open";
    }
    // ---------- open and close ----------
    function opening() {
        place();
        popover.setAttribute("data-placed", "");
        items = [...popover.children].filter((el) => el !== svg);
        cancelAnimationFrame(frame);
        frame = 0;
        popover.dataset.state = "opening";
        if (still()) {
            pinched = true;
            S.sx.jump(1);
            S.sy.jump(1);
            S.d.jump(offset);
            S.nub.jump(n > 0 ? 6 : 0);
            draw();
            settle();
            return;
        }
        pinched = n === 0;
        const p = placed;
        S.sx.jump(Math.min(1, (p.base + 8) / p.w));
        S.sy.jump(0.12);
        S.d.jump(0);
        S.waist.jump(p.base * (0.55 + 0.25 * n));
        S.nub.jump(n > 0 ? 6 : 0);
        S.sx.set(1);
        S.sy.set(1);
        S.d.set(offset);
        S.waist.set(p.base * 0.5);
        draw();
        last = performance.now();
        frame = requestAnimationFrame(tick);
        // A keyboard user goes straight into the panel.
        if (keyboard)
            requestAnimationFrame(() => popover.querySelector("a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])")?.focus({ preventScroll: true }));
    }
    const onBefore = (e) => {
        const open = e.newState === "open";
        const r = open ? reason : why?.reason || "api";
        let stopped = false;
        onOpenChange?.(open, { reason: r, event: why?.event, cancel: () => { stopped = true; } });
        if (stopped && open && e.cancelable)
            e.preventDefault();
        if (!open) {
            cancelAnimationFrame(frame);
            frame = 0;
            popover.style.transform = "";
            popover.dataset.state = "closing";
        }
        why = null;
        reason = "api";
    };
    const onToggle = (e) => {
        if (e.newState === "open")
            opening();
        else {
            popover.removeAttribute("data-placed");
            popover.dataset.state = "closed";
        }
    };
    // Work out why it is closing, from what happened just before.
    const onDocDown = (e) => {
        if (!popover.matches(":popover-open"))
            return;
        if (!popover.contains(e.target) && !trigger?.contains(e.target))
            why = { reason: "outside", event: e };
    };
    const onKey = (e) => { if (e.key === "Escape" && popover.matches(":popover-open"))
        why = { reason: "escape", event: e }; };
    const onTriggerDown = (e) => { keyboard = false; reason = "trigger"; if (popover.matches(":popover-open"))
        why = { reason: "trigger", event: e }; };
    const onTriggerKey = (e) => { if (e.key === "Enter" || e.key === " ") {
        keyboard = true;
        reason = "trigger";
        if (popover.matches(":popover-open"))
            why = { reason: "trigger", event: e };
    } };
    const onScroll = () => { if (popover.matches(":popover-open") && placed) {
        const t = popover.style.transform;
        place();
        popover.style.transform = t;
    } };
    popover.addEventListener("beforetoggle", onBefore);
    popover.addEventListener("toggle", onToggle);
    document.addEventListener("pointerdown", onDocDown, true);
    document.addEventListener("keydown", onKey, true);
    trigger?.addEventListener("pointerdown", onTriggerDown);
    trigger?.addEventListener("keydown", onTriggerKey);
    addEventListener("resize", onScroll);
    addEventListener("scroll", onScroll, true);
    return {
        open() { reason = "api"; if (!popover.matches(":popover-open"))
            popover.showPopover({ source: trigger }); },
        close() { why = { reason: "api" }; if (popover.matches(":popover-open"))
            popover.hidePopover(); },
        destroy() {
            cancelAnimationFrame(frame);
            popover.removeEventListener("beforetoggle", onBefore);
            popover.removeEventListener("toggle", onToggle);
            document.removeEventListener("pointerdown", onDocDown, true);
            document.removeEventListener("keydown", onKey, true);
            trigger?.removeEventListener("pointerdown", onTriggerDown);
            trigger?.removeEventListener("keydown", onTriggerKey);
            removeEventListener("resize", onScroll);
            removeEventListener("scroll", onScroll, true);
            svg.remove();
            popover.removeAttribute("data-live");
        },
    };
}
function spring(stiffness, damping) {
    let x = 0, target = 0;
    const s = {
        v: 0,
        get value() { return x; },
        get target() { return target; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            s.v += (-stiffness * (x - target) - damping * s.v) * dt;
            x += s.v * dt;
            const size = Math.max(1, Math.abs(target));
            if (Math.abs(s.v) < 0.003 * size && Math.abs(x - target) < 0.0008 * size) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

};
__defs["components/select/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const select_js_1 = require("./select.js");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DEF = {
    label: "Country",
    items: "India | +91\nUnited States | +1\nUnited Kingdom | +44\nGermany | +49\nJapan | +81\nBrazil | +55\nCanada | +1\nAustralia | +61\nSingapore | +65",
};
// "India | +91" becomes an option with a hint on the right.
const parse = (text) => String(text || DEF.items).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 40).map((l) => {
    const [name, hint = ""] = l.split("|").map((p) => p.trim());
    return { name, hint, value: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "option" };
});
const optionsHTML = (items, picked = 0, pad = "") => items.map((o, i) => `${pad}<option value="${esc(o.value)}"${o.hint ? ` data-hint="${esc(o.hint)}"` : ""}${i === picked ? " selected" : ""}>${esc(o.name)}</option>`).join("\n");
let uid = 0;
const field = (variant, c, picked = 0) => {
    const id = "sel-" + ++uid;
    return `<div class="ui-select" data-demo data-variant="${variant}"><label class="ui-select__label" for="${id}">${esc(c.label)}</label>` +
        `<select class="ui-select__native" id="${id}">${optionsHTML(parse(c.items), picked)}</select></div>`;
};
const demos = (c) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v, c, v === "filled" ? 0 : 4)}</div>`).join("");
let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
    (live.get(stage) || []).forEach((s) => s.destroy());
    live.set(stage, [...stage.querySelectorAll(".ui-select__native")].map((el) => (0, select_js_1.createSelect)(el, settings)));
}
const asset = {
    id: "select",
    num: "22",
    category: "Forms",
    name: "Dropdown Select",
    status: "New",
    lead: "Pick one option from a list. The list unfolds out of the field around your current choice, a liquid marker follows the pointer, and picking folds the list back into the field. It is a real select underneath, so it works with forms and without any script.",
    summary: "A list that unfolds from the field and folds back into your choice.",
    words: "select dropdown drop-down picker menu listbox combobox options choose country sort form field",
    demo: demos(DEF),
    barNote: `<p class="count">Click the field, or press on it, drag to an option and let go.<br>Arrow keys, Home, End and typing a letter all work.</p>`,
    setup({ stage }) { start(stage); },
    tune: {
        name: "select",
        plain: ["select.css", "select.js"],
        embed: true,
        content: [
            { key: "label", label: "Label", type: "text", def: DEF.label, max: 30 },
            { key: "items", label: "Options, one per line. Add a hint after |", type: "area", def: DEF.items, max: 1200 },
        ],
        options: [
            { key: "unfold", label: "How liquid the opening is", min: 0, max: 1.5, step: 0.1, def: 1 },
            { key: "attract", label: "Marker pull towards the cursor", min: 0, max: 1, step: 0.05, def: 0.25 },
        ],
        fill(next, { stage }) {
            content = { ...DEF, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v)) };
            const inner = stage.querySelector(".stage-in");
            if (inner)
                inner.innerHTML = demos(content);
            start(stage);
        },
        rebuild(opts, { stage }) { settings = { ...opts }; start(stage); },
        code({ variant, size, shape, opts }) {
            const items = parse(content.items);
            const obj = Object.entries(opts).map(([k, v]) => `${k}: ${v}`).join(", ");
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
            const html = `<div class="ui-select" ${attrs}>
  <label class="ui-select__label" for="choice">${esc(content.label)}</label>
  <select class="ui-select__native" id="choice" name="choice">
${optionsHTML(items, 0, "    ")}
  </select>
</div>

<script type="module">
  import { createSelect } from "./select.js";

  // The unfolding list and the liquid marker. Without this line it is still a working select.
  createSelect(document.querySelector("#choice"), {${obj ? ` ${obj},` : ""}
    onChange: (value) => console.log("Picked", value),
  });
</script>`;
            const props = [`variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`, obj && `motion={{ ${obj} }}`].filter(Boolean);
            const react = `"use client";

import { useState } from "react";
import { Select } from "@/components/ux/select/Select";

const options = [
${items.map((o) => `  { value: "${o.value}", label: "${o.name.replace(/"/g, '\\"')}"${o.hint ? `, hint: "${o.hint.replace(/"/g, '\\"')}"` : ""} },`).join("\n")}
];

export function ChoicePicker() {
  const [value, setValue] = useState(options[0].value);
  return (
    <Select
      label="${esc(content.label)}"
      name="choice"
      options={options}
      value={value}
      onChange={setValue}
      ${props.join("\n      ")}
    />
  );
}`;
            // The paste-anywhere version: same field, with its own ids so several can sit on one page.
            const markup = (extra = "") => {
                const id = ((extra.match(/id="([^"]+)"/) || [])[1] || "choice") + "-field";
                return `<div ${extra ? extra + " " : ""}class="ui-select" ${attrs}>
  <label class="ui-select__label" for="${id}">${esc(content.label)}</label>
  <select class="ui-select__native" id="${id}" name="choice">
${optionsHTML(items, 0, "    ")}
  </select>
</div>`;
            };
            return { html, react, markup, init: (el) => `createSelect(${el}.querySelector("select")${obj ? `, { ${obj} }` : ""});` };
        },
    },
    // The card: the list unfolds, the marker moves down, a pick folds it back. Then again from the new choice.
    preview(el, play) {
        el.innerHTML = `<div class="ui-select" data-variant="filled" style="width:210px"><select class="ui-select__native" aria-label="Show">` +
            ["Day", "Week", "Month"].map((n) => `<option>${n}</option>`).join("") + `</select></div>`;
        const s = (0, select_js_1.createSelect)(el.querySelector("select"), { inline: true });
        const sel = el.querySelector("select");
        let target = 1;
        play((i) => {
            const step = i % 4, now = sel.selectedIndex;
            if (step === 0) {
                target = (now + 1) % 3;
                s.open({ focus: false });
            }
            else if (step === 1)
                s.highlight(now === target ? now : now + Math.sign(target - now));
            else if (step === 2)
                s.highlight(target);
            else
                s.pick(target);
        }, 700);
    },
    notes: {
        problem: [
            "The browser's own dropdown looks different everywhere and can't match the rest of the page.",
            "Custom dropdowns often break the basics: arrow keys, typing to jump, Esc, and screen readers.",
            "The list opens far from the field, so your eye has to find your place again.",
            "On a long list you can't tell the list scrolls.",
        ],
        pattern: [
            "It starts as a real select: it submits with a form and works before any script runs.",
            "The list unfolds around your current choice, which stays exactly where it was, so your eye never moves.",
            "A liquid marker follows the pointer: its leading edge moves first and the rest catches up, and the words change colour exactly where it crosses them.",
            "Picking folds the list back into the field around the new choice.",
            "Press on the field, drag to an option and let go to pick in one movement.",
            "Keyboard: Enter, Space or arrows open it; arrows, Home, End and typing letters move; Enter picks; Esc cancels.",
            "Long lists scroll, with soft fades showing there is more above or below.",
            "Options can have a hint on the right, be grouped, or be unavailable.",
            "With reduced motion it simply fades in and out.",
        ],
        limits: [
            "Two to five short options. Use a segmented control.",
            "Hundreds of options, or searching. Use a search field with suggestions.",
            "Picking several things. Use checkboxes or chips.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/select/example.html" },
        { tab: "CSS", name: "select.css", path: "components/select/select.css" },
        { tab: "JavaScript", name: "select.js", path: "components/select/select.js" },
        { tab: "React", name: "Select.tsx", path: "components/select/Select.tsx" },
    ],
    codeNote: "No dependencies. It is a styled select with the CSS alone; the script adds the unfolding list and the marker. It also needs the shared tokens file.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "A white field that floats, or one drawn with a 1px line."],
        ["data-size", "<code>md</code>", "<code>sm</code>, <code>md</code> or <code>lg</code>."],
        ["data-shape", "<code>pill</code>", "<code>pill</code> or <code>rounded</code>."],
        ["data-block", "off", "Fills the width of its container."],
        ["data-hint", "none", "On an option: a short note shown on the right, such as a code or a price."],
        ["unfold", "<code>1</code>", "How liquid the opening is, from 0 (a plain fade) to 1.5."],
        ["attract", "<code>0.25</code>", "How far the marker reaches towards the cursor."],
        ["maxHeight", "<code>320</code>", "Tallest the list gets before it scrolls, in pixels."],
        ["onChange", "none", "Called with the new value. The select also fires a normal change event."],
    ],
    checklist: [
        [1, "Filled and Bordered variants, pill and rounded, three sizes."],
        [1, "Light and dark themes."],
        [1, "Keyboard: open, move, type to jump, pick, Esc and Tab."],
        [1, "Works as a plain select without the script, and submits with a form."],
        [1, "Reduced-motion version: a plain fade."],
        [0, "Screen reader pass with VoiceOver and NVDA."],
        [0, "Real phones and Safari. Not tested on devices here."],
    ],
};
exports.default = asset;

};
__defs["components/select/select.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createSelect = createSelect;
/**
 * Dropdown Select: pick one option from a list.
 *
 * It starts from a real <select>, so it works and submits with a form before any script runs.
 * The script turns it into a list that unfolds out of the field itself:
 *   - The list opens around your current choice, which stays exactly where it was, and the rest of
 *     the list pours out above and below it.
 *   - A liquid marker follows the pointer or the arrow keys. Its leading edge moves first and the
 *     trailing edge catches up, and the words change colour exactly where the marker crosses them.
 *   - Picking folds the list back into your choice, which slides into the field.
 *   - Press on the field, drag to an option and let go to pick in one movement.
 * Keyboard: Enter, Space or the arrow keys open it; arrows, Home, End and typing a letter move;
 * Enter or Space picks; Esc closes without changing anything; Tab closes and moves on.
 * People who ask for reduced motion get a plain fade.
 *
 * @param {HTMLSelectElement} select  The <select> inside a <div class="ui-select">.
 * @param {{
 *   unfold?: number, attract?: number, maxHeight?: number, inline?: boolean,
 *   onChange?: (value: string, details: { option: HTMLOptionElement, event?: Event }) => void,
 * }} [options]
 *   unfold     How liquid the opening and closing are, 0 (a plain fade) to 1.5. Default 1.
 *   attract    How far the marker reaches towards the pointer, 0 to 1. Default 0.25.
 *   maxHeight  Tallest the list gets before it scrolls, in pixels. Default 320.
 *   inline     Draw the list inside the component instead of above the page. Default false.
 *   onChange   Called after a new option is picked. A normal "change" event fires on the <select> too.
 * @returns {{ open: (o?: { focus?: boolean }) => void, close: () => void, set: (value: string) => void,
 *   highlight: (index: number) => void, pick: (index: number) => void, refresh: () => void, destroy: () => void }}
 */
function createSelect(select, options = {}) {
    const { unfold = 1, attract = 0.25, maxHeight = 320, inline = false, onChange } = options;
    const root = select.closest(".ui-select") || select.parentElement;
    const uid = "ui-sel-" + Math.random().toString(36).slice(2, 8);
    const label = root.querySelector(".ui-select__label");
    if (label && !label.id)
        label.id = uid + "-label";
    const NS = "http://www.w3.org/2000/svg";
    const CHEVRON = '<svg class="ui-select__chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.5L8 10l3.5-3.5"/></svg>';
    const CHECK = '<svg class="ui-select__check" viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>';
    // ---------- build ----------
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "ui-select__trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", uid + "-list");
    trigger.innerHTML = `<span class="ui-select__value" id="${uid}-value"></span>${CHEVRON}`;
    trigger.setAttribute("aria-labelledby", (label ? label.id + " " : "") + uid + "-value");
    if (select.disabled)
        trigger.disabled = true;
    const panel = document.createElement("div");
    panel.className = "ui-select__panel";
    const pop = !inline && typeof panel.showPopover === "function";
    if (pop)
        panel.setAttribute("popover", "manual");
    panel.innerHTML = `<div class="ui-select__skin"></div><div class="ui-select__scroll"><div class="ui-select__list" role="listbox" id="${uid}-list" tabindex="-1"${label ? ` aria-labelledby="${label.id}"` : ""}><span class="ui-select__marker" aria-hidden="true"></span><div class="ui-select__rows"></div><div class="ui-select__ink" aria-hidden="true"></div></div></div>`;
    const skin = panel.querySelector(".ui-select__skin"), scroll = panel.querySelector(".ui-select__scroll");
    const list = panel.querySelector(".ui-select__list"), rowsEl = panel.querySelector(".ui-select__rows");
    const marker = panel.querySelector(".ui-select__marker"), ink = panel.querySelector(".ui-select__ink");
    const valueEl = trigger.querySelector(".ui-select__value");
    select.after(trigger, panel);
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    root.setAttribute("data-live", "");
    if (inline)
        root.setAttribute("data-inline", "");
    let rows = []; // { el, opt, top, h }
    function refresh() {
        rows = [];
        const html = [], inkHtml = [];
        let n = 0;
        for (const node of select.children) {
            const group = node.tagName === "OPTGROUP" ? node : null;
            if (group) {
                html.push(`<div class="ui-select__group" role="presentation">${esc(group.label)}</div>`);
                inkHtml.push(`<div class="ui-select__group">${esc(group.label)}</div>`);
            }
            for (const opt of group ? group.children : [node]) {
                if (opt.tagName !== "OPTION" || opt.hidden)
                    continue;
                const hint = opt.dataset.hint ? `<span class="ui-select__hint">${esc(opt.dataset.hint)}</span>` : "";
                const dis = opt.disabled || group?.disabled;
                html.push(`<div class="ui-select__opt" role="option" id="${uid}-o${n}" data-i="${n}"${dis ? ' aria-disabled="true"' : ""}><span class="ui-select__text">${esc(opt.textContent)}</span>${hint}${CHECK}</div>`);
                inkHtml.push(`<div class="ui-select__opt"><span class="ui-select__text">${esc(opt.textContent)}</span>${hint}${CHECK}</div>`);
                rows.push({ opt, disabled: !!dis });
                n++;
            }
        }
        rowsEl.innerHTML = html.join("");
        ink.innerHTML = inkHtml.join("");
        rowsEl.querySelectorAll('[role="option"]').forEach((el, i) => { rows[i].el = el; });
        ink.querySelectorAll(".ui-select__opt").forEach((el, i) => { rows[i].inkEl = el; });
        mark();
    }
    // Shows the chosen option in the field, and ticks it in the list.
    function mark() {
        const i = picked();
        valueEl.textContent = select.selectedOptions[0]?.textContent || "";
        rows.forEach((r, k) => { r.el.setAttribute("aria-selected", String(k === i)); r.inkEl?.toggleAttribute("data-on", k === i); });
    }
    const picked = () => rows.findIndex((r) => r.opt === select.selectedOptions[0]);
    refresh();
    // ---------- motion ----------
    const still = () => unfold <= 0 || matchMedia("(prefers-reduced-motion: reduce)").matches || !!root.closest('[data-motion="reduce"]');
    const S = {
        t: spring(320, 0.82), b: spring(320, 0.82), l: spring(440, 0.9), r: spring(440, 0.9), rad: spring(440, 1), // the shape, as insets
        y: spring(300, 0.86), // the whole list, when it folds into a choice
        mt: spring(520, 0.9), mb: spring(520, 0.9), mo: spring(400, 1), // the marker's edges, and its opacity
    };
    let state = "closed", frame = 0, last = 0, geo = null, active = -1, pickAt = -1, keyboard = false, speed = 1;
    let press = null, typed = "", typedAt = 0, pointerY = null;
    function readSpeed() {
        const base = parseFloat(getComputedStyle(root).getPropertyValue("--ui-base")) || 220;
        speed = Math.max(0.4, Math.min(2.5, 220 / base));
    }
    // Where everything goes: the list is placed so the current choice sits exactly over the field.
    function place() {
        const T = trigger.getBoundingClientRect();
        panel.style.width = "auto";
        panel.style.height = "auto";
        scroll.style.maxHeight = "none";
        const vw = innerWidth, vh = innerHeight, m = 8;
        const content = list.offsetHeight, natural = list.scrollWidth + 2;
        const W = Math.min(vw - 2 * m, Math.max(T.width, natural));
        const H = Math.min(content, maxHeight, vh - 2 * m);
        const i = Math.max(0, picked());
        const row = rows[i]?.el;
        const rowMid = row ? row.offsetTop + row.offsetHeight / 2 : H / 2;
        let top = T.top + T.height / 2 - rowMid, st = 0;
        if (!inline && (top < m || top + H > vh - m)) {
            // Not enough room: keep the list on screen, and scroll it so the choice still sits on the field where it can.
            const t2 = Math.max(m, Math.min(vh - m - H, top));
            st = Math.max(0, Math.min(content - H, rowMid - (T.top + T.height / 2 - t2)));
            top = t2;
        }
        const left = Math.max(m, Math.min(vw - m - W, T.left));
        const R = root.getBoundingClientRect();
        const x = inline ? left - R.left : left, y = inline ? top - R.top : top;
        Object.assign(panel.style, { left: x + "px", top: y + "px", width: W + "px", height: H + "px" });
        scroll.style.maxHeight = H + "px";
        scroll.scrollTop = st;
        onScroll();
        const tr = parseFloat(getComputedStyle(trigger).borderTopLeftRadius) || 0;
        const pr = Math.min(parseFloat(getComputedStyle(skin).getPropertyValue("--ui-sel-r")) || 18, H / 2);
        geo = { W, H, top, left, T, tr: Math.min(tr, T.height / 2), pr, content };
    }
    // The shape that closes over the field: the field's own size and corners, inside the list's space.
    function fieldInsets(rowIndex) {
        const g = geo, T = g.T;
        let rowTop = T.top - g.top, rowH = T.height;
        if (rowIndex >= 0 && rows[rowIndex]) {
            const el = rows[rowIndex].el, mid = el.offsetTop + el.offsetHeight / 2 - scroll.scrollTop;
            rowTop = mid - T.height / 2;
        }
        return { t: rowTop, b: g.H - rowTop - rowH, l: T.left - g.left, r: g.left + g.W - T.right, rad: g.tr };
    }
    function draw() {
        const g = geo;
        const t = Math.max(0, S.t.value), b = Math.max(0, S.b.value), l = Math.max(0, S.l.value), r = Math.max(0, S.r.value);
        const rad = Math.max(0, S.rad.value);
        const h = Math.max(0, g.H - t - b), w = Math.max(0, g.W - l - r);
        Object.assign(skin.style, { top: t + "px", left: l + "px", width: w + "px", height: h + "px", borderRadius: Math.min(rad, h / 2, w / 2) + "px" });
        scroll.style.clipPath = `inset(${t}px ${r}px ${b}px ${l}px round ${Math.min(rad, h / 2, w / 2)}px)`;
        panel.style.translate = `0 ${S.y.value.toFixed(2)}px`;
        // The marker, and the words inside it.
        const mt = S.mt.value, mb = Math.max(mt, S.mb.value), mo = Math.max(0, Math.min(1, S.mo.value));
        Object.assign(marker.style, { top: mt + "px", height: mb - mt + "px", opacity: mo.toFixed(3) });
        ink.style.clipPath = mo < 0.02 ? "inset(100% 0 0 0)" : `inset(${mt}px 4px calc(100% - ${mb}px) 4px round var(--ui-sel-row-r))`;
        ink.style.opacity = mo.toFixed(3);
    }
    function tick(now) {
        frame = 0;
        let dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        let done = true;
        while (dt > 1e-6) {
            const h = Math.min(dt, 1 / 240);
            for (const s of Object.values(S))
                done = s.step(h * speed) && done;
            dt -= h;
        }
        draw();
        if (!done)
            frame = requestAnimationFrame(tick);
        else if (state === "closing")
            finish();
    }
    const run = () => { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } };
    // ---------- the marker ----------
    function moveMarker(i, { jump = false } = {}) {
        active = i;
        rows.forEach((r, k) => r.el.toggleAttribute("data-active", k === i));
        if (i < 0) {
            list.removeAttribute("aria-activedescendant");
            S.mo.set(0);
            run();
            return;
        }
        list.setAttribute("aria-activedescendant", rows[i].el.id);
        const el = rows[i].el;
        let top = el.offsetTop, bot = top + el.offsetHeight;
        // The marker leans towards the pointer between rows.
        if (pointerY !== null && attract > 0) {
            const mid = (top + bot) / 2, pull = Math.max(-1, Math.min(1, (pointerY - mid) / el.offsetHeight)) * attract * el.offsetHeight * 0.3;
            top += pull;
            bot += pull;
        }
        // The leading edge is quicker than the trailing one, so the marker stretches as it travels.
        const down = top > S.mt.target;
        S.mt.k = down ? 300 : 620;
        S.mb.k = down ? 620 : 300;
        if (jump || still() || S.mo.value < 0.05) {
            S.mt.jump(top);
            S.mb.jump(bot);
        }
        else {
            S.mt.set(top);
            S.mb.set(bot);
        }
        S.mo.set(1);
        if (still())
            S.mo.jump(1);
        // Keep it in view.
        if (el.offsetTop < scroll.scrollTop)
            scroll.scrollTop = el.offsetTop - 4;
        else if (bot > scroll.scrollTop + scroll.clientHeight)
            scroll.scrollTop = bot - scroll.clientHeight + 4;
        run();
    }
    const enabled = (i) => rows[i] && !rows[i].disabled;
    function step(from, dir) {
        for (let i = from + dir; i >= 0 && i < rows.length; i += dir)
            if (enabled(i))
                return i;
        return from;
    }
    const first = () => step(-1, 1), lastIdx = () => step(rows.length, -1);
    // ---------- open and close ----------
    function open({ viaKeyboard = false, focus = true } = {}) {
        if (state === "open" || state === "opening" || trigger.disabled)
            return;
        keyboard = viaKeyboard;
        readSpeed();
        cancelAnimationFrame(frame);
        frame = 0;
        if (pop)
            panel.showPopover();
        root.setAttribute("data-open", "");
        trigger.setAttribute("aria-expanded", "true");
        place();
        state = "opening";
        pickAt = -1;
        const f = fieldInsets(picked());
        S.y.jump(0);
        if (still()) {
            for (const k of ["t", "b", "l", "r"])
                S[k].jump(0);
            S.rad.jump(geo.pr);
            panel.style.opacity = "0";
            requestAnimationFrame(() => { panel.style.transition = "opacity var(--ui-fast) linear"; panel.style.opacity = "1"; });
        }
        else {
            panel.style.transition = "";
            panel.style.opacity = "";
            const u = Math.max(0, Math.min(1.5, unfold));
            for (const k of ["t", "b", "l", "r"]) {
                S[k].jump(f[k]);
                S[k].set(0);
            }
            S.rad.jump(f.rad);
            S.rad.set(geo.pr);
            // A more liquid opening is softer: it pours out more slowly and overshoots a little more.
            S.t.k = S.b.k = 230 / (0.6 + u * 0.4);
            S.t.z = S.b.z = 0.9 - u * 0.12;
        }
        pointerY = null;
        moveMarker(Math.max(picked(), first()), { jump: true });
        draw();
        run();
        state = "open";
        if (focus)
            list.focus({ preventScroll: true });
        document.addEventListener("pointerdown", onOutside, true);
        addEventListener("resize", onViewport);
        addEventListener("scroll", onViewport, true);
    }
    function close({ pick = -1, event } = {}) {
        if (state !== "open")
            return;
        const changed = pick >= 0 && rows[pick].opt !== select.selectedOptions[0];
        if (pick >= 0) {
            select.selectedIndex = [...select.options].indexOf(rows[pick].opt);
            mark();
        }
        state = "closing";
        pickAt = pick;
        trigger.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", onOutside, true);
        removeEventListener("resize", onViewport);
        removeEventListener("scroll", onViewport, true);
        if (list.contains(document.activeElement) || keyboard) {
            // After a mouse or touch pick, the field gets focus back without a focus ring.
            trigger.toggleAttribute("data-quiet", !keyboard);
            trigger.focus({ preventScroll: true });
        }
        if (changed) {
            select.dispatchEvent(new Event("input", { bubbles: true }));
            select.dispatchEvent(new Event("change", { bubbles: true }));
            onChange?.(select.value, { option: rows[pick].opt, event });
        }
        if (still()) {
            finish();
            return;
        }
        // Fold back into the field: around the new choice, which slides to where the field is.
        const i = pick >= 0 ? pick : picked();
        const f = fieldInsets(i);
        for (const k of ["t", "b", "l", "r"])
            S[k].set(f[k]);
        S.rad.set(f.rad);
        S.t.k = S.b.k = 360;
        S.t.z = S.b.z = 0.92;
        const el = rows[i]?.el;
        if (el) {
            const mid = el.offsetTop + el.offsetHeight / 2 - scroll.scrollTop;
            S.y.set(geo.T.top + geo.T.height / 2 - geo.top - mid);
        }
        if (pick < 0)
            S.mo.set(0);
        run();
    }
    function finish() {
        cancelAnimationFrame(frame);
        frame = 0;
        state = "closed";
        root.removeAttribute("data-open");
        if (pop && panel.matches(":popover-open"))
            panel.hidePopover();
        panel.style.translate = "";
        panel.style.transition = "";
        panel.style.opacity = "";
        moveMarker(-1);
    }
    // ---------- events ----------
    const rowAt = (e) => { const el = e.target.closest?.(".ui-select__opt[role='option']"); return el && rowsEl.contains(el) ? +el.dataset.i : -1; };
    const onTriggerDown = (e) => {
        if (e.button !== 0 || trigger.disabled)
            return;
        if (state === "open") {
            e.preventDefault();
            close({ event: e });
            return;
        }
        e.preventDefault();
        press = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false };
        open();
    };
    const onTriggerKey = (e) => {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
            e.preventDefault();
            open({ viaKeyboard: true });
        }
    };
    const onListMove = (e) => {
        if (state !== "open")
            return;
        const r = list.getBoundingClientRect();
        pointerY = e.clientY - r.top;
        if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4)
            press.moved = true;
        const i = rowAt(e);
        if (i >= 0 && enabled(i))
            moveMarker(i);
    };
    const onDocMove = (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 4)
        press.moved = true; };
    const onUp = (e) => {
        const p = press;
        press = null;
        if (state !== "open")
            return;
        const i = rowAt(e);
        // A press on the field, a drag to an option and a release picks it. A quick click just opens.
        if (p && !p.moved && performance.now() - p.at < 350)
            return;
        if (i >= 0 && enabled(i))
            close({ pick: i, event: e });
    };
    const onListKey = (e) => {
        if (state !== "open")
            return;
        let i = active;
        switch (e.key) {
            case "ArrowDown":
                i = active < 0 ? first() : step(active, 1);
                break;
            case "ArrowUp":
                i = active < 0 ? lastIdx() : step(active, -1);
                break;
            case "Home":
            case "PageUp":
                i = first();
                break;
            case "End":
            case "PageDown":
                i = lastIdx();
                break;
            case "Enter":
            case " ":
                e.preventDefault();
                if (enabled(active))
                    close({ pick: active, event: e });
                return;
            case "Escape":
                e.preventDefault();
                keyboard = true;
                close({ event: e });
                return;
            case "Tab":
                close({ event: e });
                return;
            default:
                if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
                    // Type a few letters to jump to an option that starts with them.
                    const now = performance.now();
                    typed = now - typedAt > 600 ? e.key.toLowerCase() : typed + e.key.toLowerCase();
                    typedAt = now;
                    const n = rows.length, start = typed.length === 1 ? active + 1 : active;
                    for (let k = 0; k < n; k++) {
                        const j = (start + k + n) % n;
                        if (enabled(j) && rows[j].opt.textContent.trim().toLowerCase().startsWith(typed)) {
                            i = j;
                            break;
                        }
                    }
                }
                else
                    return;
        }
        e.preventDefault();
        pointerY = null;
        keyboard = true;
        if (i !== active)
            moveMarker(i);
    };
    const onOutside = (e) => {
        if (panel.contains(e.target) || trigger.contains(e.target))
            return;
        close({ event: e });
    };
    const onViewport = (e) => {
        if (state !== "open" || (e.type === "scroll" && (e.target === scroll || scroll.contains(e.target))))
            return;
        close({ event: e });
    };
    const onLabel = (e) => { e.preventDefault(); trigger.focus(); };
    const onLoud = () => trigger.removeAttribute("data-quiet");
    // Soft fades at the top and bottom of a list that scrolls, so a cut-off row reads as "more here".
    const onScroll = () => {
        const more = scroll.scrollHeight - scroll.clientHeight;
        scroll.toggleAttribute("data-up", scroll.scrollTop > 2);
        scroll.toggleAttribute("data-down", scroll.scrollTop < more - 2);
    };
    const onNativeChange = (e) => { if (e.isTrusted)
        mark(); };
    trigger.addEventListener("pointerdown", onTriggerDown);
    trigger.addEventListener("keydown", onTriggerKey);
    trigger.addEventListener("keydown", onLoud);
    trigger.addEventListener("blur", onLoud);
    scroll.addEventListener("scroll", onScroll, { passive: true });
    trigger.addEventListener("click", (e) => { if (e.detail === 0 && state !== "open")
        open({ viaKeyboard: true }); });
    list.addEventListener("pointermove", onListMove);
    document.addEventListener("pointermove", onDocMove, { passive: true });
    document.addEventListener("pointerup", onUp, true);
    list.addEventListener("keydown", onListKey);
    label?.addEventListener("click", onLabel);
    select.addEventListener("change", onNativeChange);
    return {
        /** Opens the list. Pass { focus: false } to leave the keyboard focus where it is. */
        open: ({ focus = true } = {}) => open({ focus }),
        close: () => close(),
        /** Moves the marker to an option, by its position in the list. For demos and tests. */
        highlight(index) { if (state === "open" && enabled(index)) {
            pointerY = null;
            moveMarker(index);
        } },
        /** Picks an option by its position in the list, folding the list closed as a click would. */
        pick(index) { if (state === "open" && enabled(index))
            close({ pick: index }); },
        /** Picks an option by its value without the list opening. Fires no change event. */
        set(value) { select.value = value; mark(); },
        /** Call after adding, removing or renaming options. */
        refresh,
        destroy() {
            cancelAnimationFrame(frame);
            document.removeEventListener("pointerdown", onOutside, true);
            document.removeEventListener("pointermove", onDocMove);
            document.removeEventListener("pointerup", onUp, true);
            removeEventListener("resize", onViewport);
            removeEventListener("scroll", onViewport, true);
            label?.removeEventListener("click", onLabel);
            select.removeEventListener("change", onNativeChange);
            trigger.remove();
            panel.remove();
            select.removeAttribute("tabindex");
            select.removeAttribute("aria-hidden");
            root.removeAttribute("data-live");
            root.removeAttribute("data-open");
            root.removeAttribute("data-inline");
        },
    };
}
// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
    let x = 0, target = 0;
    const s = {
        k, z, v: 0,
        get value() { return x; },
        get target() { return target; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            const c = 2 * s.z * Math.sqrt(s.k);
            s.v += (-s.k * (x - target) - c * s.v) * dt;
            x += s.v * dt;
            const size = Math.max(1, Math.abs(target));
            if (Math.abs(s.v) < 0.01 * size && Math.abs(x - target) < 0.02) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

};
__defs["components/otp/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const otp_js_1 = require("./otp.js");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DEF = { label: "Enter the code we sent to your phone", note: "Try 123456. Any other code shakes." };
const RIGHT = "12345678"; // the right code on this page: its first 4 to 8 digits
let uid = 0;
const field = (variant, c, len = 6) => {
    const id = "otp-" + ++uid;
    return `<div class="ui-otp" data-demo data-variant="${variant}"><label class="ui-otp__label" for="${id}">${esc(c.label)}</label>` +
        `<input class="ui-otp__input" id="${id}" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${len}">` +
        (c.note ? `<p class="ui-otp__note">${esc(c.note)}</p>` : "") + `</div>`;
};
const demos = (c, len) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${field(v, c, len)}</div>`).join("");
// The settings as the library page holds them, turned into what otpInput() takes.
const toArgs = (opts) => {
    const { length = 6, group, ...rest } = opts;
    return { ...rest, ...(group ? { group: Math.ceil(length / 2) } : {}) };
};
let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
    (live.get(stage) || []).forEach((c) => c.destroy());
    live.set(stage, [...stage.querySelectorAll(".ui-otp__input")].map((el) => {
        const c = (0, otp_js_1.otpInput)(el, {
            ...toArgs(settings),
            onComplete: (code) => setTimeout(() => {
                if (code === RIGHT.slice(0, code.length)) {
                    c.success();
                    setTimeout(() => { c.reset(); c.clear(); }, 1800);
                }
                else
                    c.error();
            }, 260),
        });
        return c;
    }));
}
const asset = {
    id: "otp",
    num: "23",
    category: "Forms",
    name: "OTP Code Input",
    status: "New",
    lead: "The boxes for a one-time code. A liquid ring slides to the next box as you type, each number drops into place, and a wrong code shakes. It is one real input underneath, so codes from a text message fill in by themselves and pasting works.",
    summary: "Code boxes with a liquid ring that slides to the next box.",
    words: "otp one time code verification 2fa pin passcode sms login sign in boxes digits verify",
    demo: demos(DEF),
    barNote: `<p class="count">Type 123456, or paste it. Type anything else to see it shake.<br>Backspace goes back one box.</p>`,
    setup({ stage }) { start(stage); },
    tune: {
        name: "otp",
        plain: ["otp.css", "otp.js"],
        embed: true,
        content: [
            { key: "label", label: "Label", type: "text", def: DEF.label, max: 60 },
            { key: "note", label: "Note under the boxes", type: "text", def: DEF.note, max: 80 },
        ],
        options: [
            { key: "length", label: "Number of boxes", min: 4, max: 8, step: 1, def: 6 },
            { key: "group", label: "Split into two groups", toggle: true, def: false },
            { key: "stretch", label: "How far the ring stretches", min: 0, max: 1.5, step: 0.1, def: 1 },
        ],
        fill(next, { stage }) {
            content = { ...DEF, ...next };
            const inner = stage.querySelector(".stage-in");
            if (inner)
                inner.innerHTML = demos(content, settings.length || 6);
            start(stage);
        },
        rebuild(opts, { stage }) {
            settings = { ...opts };
            const inner = stage.querySelector(".stage-in");
            if (inner)
                inner.innerHTML = demos(content, settings.length || 6);
            start(stage);
        },
        code({ variant, size, shape, opts }) {
            const len = opts.length || 6;
            const args = toArgs(opts);
            delete args.length;
            const obj = Object.entries(args).map(([k, v]) => `${k}: ${v}`).join(", ");
            const attrs = `data-variant="${variant}"` + (size !== "md" ? ` data-size="${size}"` : "") + (shape !== "pill" ? ` data-shape="${shape}"` : "");
            const fieldHTML = (extra, id) => `<div ${extra ? extra + " " : ""}class="ui-otp" ${attrs}>
  <label class="ui-otp__label" for="${id}">${esc(content.label)}</label>
  <input class="ui-otp__input" id="${id}" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="${len}">${content.note ? `
  <p class="ui-otp__note">${esc(content.note)}</p>` : ""}
</div>`;
            const html = `${fieldHTML("", "code")}

<script type="module">
  import { otpInput } from "./otp.js";

  // The boxes and the liquid ring. Without this line it is still a working code field.
  const code = otpInput(document.querySelector("#code"), {${obj ? ` ${obj},` : ""}
    onComplete: async (value) => {
      const res = await fetch("/api/verify", { method: "POST", body: value });
      res.ok ? code.success() : code.error();
    },
  });
</script>`;
            const props = [`length={${len}}`, `variant="${variant}"`, size !== "md" && `size="${size}"`, shape !== "pill" && `shape="${shape}"`,
                args.group && `group={${args.group}}`, args.stretch !== undefined && args.stretch !== 1 && `stretch={${args.stretch}}`].filter(Boolean);
            const react = `"use client";

import { useRef } from "react";
import { OtpInput, type OtpHandle } from "@/components/ux/otp/OtpInput";

export function VerifyCode() {
  const code = useRef<OtpHandle>(null);

  async function verify(value: string) {
    const res = await fetch("/api/verify", { method: "POST", body: value });
    res.ok ? code.current?.success() : code.current?.error();
  }

  return (
    <OtpInput
      ref={code}
      label="${esc(content.label)}"
      onComplete={verify}
      ${props.join("\n      ")}
    />
  );
}`;
            const markup = (extra = "") => fieldHTML(extra, ((extra.match(/id="([^"]+)"/) || [])[1] || "code") + "-field");
            return { html, react, markup, init: (el) => `otpInput(${el}.querySelector("input")${obj ? `, { ${obj} }` : ""});` };
        },
    },
    // The card: a code is typed in, box by box, and accepted. Then again.
    preview(el, play) {
        el.innerHTML = `<div class="ui-otp" data-variant="filled" data-size="sm"><input class="ui-otp__input" aria-label="Code" maxlength="6"></div>`;
        const input = el.querySelector("input");
        const c = (0, otp_js_1.otpInput)(input);
        play((i) => {
            const step = i % 9;
            if (step < 6) {
                input.value += "418207"[step];
                input.dispatchEvent(new Event("input", { bubbles: true }));
            }
            else if (step === 6)
                c.success();
            else if (step === 8) {
                c.reset();
                c.clear();
            }
        }, 420);
    },
    notes: {
        problem: [
            "Six separate inputs break paste, autofill from a text message and password managers.",
            "It is hard to see which box the next number goes into.",
            "A wrong code often just clears the boxes with no sign of what happened.",
        ],
        pattern: [
            "One real input underneath, so autofill, paste and forms work, and it works without any script.",
            "A liquid ring shows the next box. Its leading edge moves first and the rest follows, so it stretches as it slides.",
            "Each number drops into its box. When the last one lands, the ring wraps the whole code for a moment.",
            "Paste a code anywhere and every box fills at once. Spaces and dashes are ignored.",
            "A wrong code shakes and clears, ready to try again. A right code fills the boxes in, one after another.",
            "Optional gap in the middle, as in 123 456. Digits only, or letters and digits.",
            "With reduced motion there is no stretch, drop or shake.",
        ],
        limits: [
            "Passwords or anything people choose themselves. Use a password field.",
            "Codes longer than about 8 characters. Use a normal text field.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/otp/example.html" },
        { tab: "CSS", name: "otp.css", path: "components/otp/otp.css" },
        { tab: "JavaScript", name: "otp.js", path: "components/otp/otp.js" },
        { tab: "React", name: "OtpInput.tsx", path: "components/otp/OtpInput.tsx" },
    ],
    codeNote: "No dependencies. Without the script it is one plain code field; the script adds the boxes and the ring. It also needs the shared tokens file.",
    options: [
        ["data-variant", "<code>filled</code> or <code>bordered</code>", "White boxes that float, or boxes drawn with a 1px line."],
        ["data-size", "<code>md</code>", "<code>sm</code>, <code>md</code> or <code>lg</code>."],
        ["maxlength", "<code>6</code>", "On the input: how many boxes."],
        ["chars", "<code>digits</code>", "<code>letters</code> allows letters and digits, shown in capitals."],
        ["group", "<code>0</code>", "Put a small gap after this many boxes, as in 123 456."],
        ["stretch", "<code>1</code>", "How much the ring stretches as it moves, from 0 to 1.5."],
        ["onComplete", "none", "Called once every box is filled. Call <code>success()</code> or <code>error()</code> on the result."],
    ],
    checklist: [
        [1, "Filled and Bordered variants, three sizes."],
        [1, "Light and dark themes."],
        [1, "Typing, Backspace, paste of a whole code, and a gap in the middle."],
        [1, "Works as a plain field without the script, and submits with a form."],
        [1, "Reduced-motion version."],
        [0, "Autofill from a text message on a real iPhone and Android phone."],
        [0, "Screen reader pass with VoiceOver and NVDA."],
    ],
};
exports.default = asset;

};
__defs["components/otp/otp.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.otpInput = otpInput;
/**
 * OTP Code Input: the boxes for a one-time code, for sign-in and checkout.
 *
 * It starts from one real <input>, so autofill from a text message, pasting and password managers
 * all work, and it submits with a form before any script runs.
 * The script draws one box per character over it:
 *   - A liquid ring shows where the next character goes. It slides from box to box: its leading
 *     edge moves first and the trailing edge catches up, so it stretches as it travels.
 *   - Each character drops into its box. When the last one lands, the ring stretches round the
 *     whole code for a moment, so it is clear the code is complete.
 *   - Paste a whole code anywhere and it fills every box at once. Spaces and dashes are ignored.
 *   - error() shakes the boxes and clears them; success() fills them in, one after another.
 * Keyboard: type, Backspace, and paste. People who ask for reduced motion get no stretch and no shake.
 *
 * @param {HTMLInputElement} input  The <input> inside a <div class="ui-otp">.
 * @param {{
 *   length?: number, chars?: "digits" | "letters", group?: number, stretch?: number,
 *   onChange?: (code: string) => void, onComplete?: (code: string) => void,
 * }} [options]
 *   length      How many characters. Default: the input's maxlength, or 6.
 *   chars       "digits" (default) or "letters" (letters and digits, shown in capitals).
 *   group       Put a small gap after this many boxes, as in 123 456. 0 for none. Default 0.
 *   stretch     How much the ring stretches as it moves, 0 to 1.5. Default 1.
 *   onChange    Called with the code after every change.
 *   onComplete  Called once every box is filled.
 * @returns {{ set: (code: string) => void, clear: () => void, focus: () => void,
 *   error: (o?: { clear?: boolean }) => void, success: () => void, reset: () => void, destroy: () => void }}
 */
function otpInput(input, options = {}) {
    const root = input.closest(".ui-otp") || input.parentElement;
    const length = Math.max(1, Math.min(12, options.length || +input.maxLength > 0 && +input.maxLength || 6));
    const letters = options.chars === "letters";
    const group = options.group || 0;
    const stretch = options.stretch ?? 1;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    // ---------- build ----------
    // Room for spaces and dashes in a pasted code; the script trims it to the right length.
    input.maxLength = length * 2 + 8;
    input.autocomplete = input.autocomplete || "one-time-code";
    if (!letters) {
        input.inputMode = "numeric";
        if (!input.pattern)
            input.pattern = "[0-9]*";
    }
    input.spellcheck = false;
    const field = document.createElement("div");
    field.className = "ui-otp__field";
    const boxes = document.createElement("div");
    boxes.className = "ui-otp__boxes";
    boxes.setAttribute("aria-hidden", "true");
    const cells = [];
    for (let i = 0; i < length; i++) {
        if (group && i && i % group === 0)
            boxes.insertAdjacentHTML("beforeend", '<span class="ui-otp__gap"></span>');
        const cell = document.createElement("span");
        cell.className = "ui-otp__box";
        cell.style.setProperty("--i", i);
        cell.innerHTML = '<span class="ui-otp__char"></span>';
        boxes.append(cell);
        cells.push(cell);
    }
    const ring = document.createElement("span");
    ring.className = "ui-otp__ring";
    boxes.append(ring);
    input.before(field);
    field.append(boxes, input);
    root.setAttribute("data-live", "");
    // ---------- the ring: two springs, one per edge ----------
    const L = spring(420, 0.9), R = spring(420, 0.9);
    let at = -1, frame = 0, last = 0, places = [];
    function measure() {
        places = cells.map((c) => [c.offsetLeft, c.offsetLeft + c.offsetWidth]);
        ring.style.height = cells[0].offsetHeight + "px";
    }
    function aim(from, to, jump) {
        if (!places.length)
            measure();
        const [l, r] = [places[from][0], places[to][1]];
        if (jump || calm.matches || !stretch) {
            L.jump(l);
            R.jump(r);
            draw();
            return;
        }
        // The edge in front moves first; the one behind follows more slowly.
        const right = l > L.value + 0.5 || r > R.value + 0.5;
        const lead = 700, tail = 700 / (1 + 1.4 * stretch);
        L.k = right ? tail : lead;
        R.k = right ? lead : tail;
        L.set(l);
        R.set(r);
        run();
    }
    function draw() { ring.style.transform = `translateX(${L.value}px)`; ring.style.width = Math.max(4, R.value - L.value) + "px"; }
    function tick(now) {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const a = L.step(dt), b = R.step(dt);
        draw();
        frame = a && b ? 0 : requestAnimationFrame(tick);
    }
    const run = () => { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } };
    // ---------- characters ----------
    let value = "", done = false, wrapTimer = 0;
    const clean = (text) => {
        let t = String(text || "");
        t = letters ? t.toUpperCase().replace(/[^A-Z0-9]/g, "") : t.replace(/\D/g, "");
        return t.slice(0, length);
    };
    function render(next, quiet) {
        const before = value;
        value = next;
        if (input.value !== value)
            input.value = value;
        cells.forEach((cell, i) => {
            const ch = value[i] || "";
            const span = cell.firstChild;
            if (span.textContent !== ch) {
                span.textContent = ch;
                if (ch && !quiet) {
                    cell.removeAttribute("data-new");
                    void cell.offsetWidth;
                    cell.setAttribute("data-new", "");
                }
            }
            cell.toggleAttribute("data-filled", !!ch);
        });
        root.toggleAttribute("data-full", value.length === length);
        if (value !== before) {
            if (root.dataset.state === "error")
                root.removeAttribute("data-state");
            options.onChange?.(value);
        }
        place(quiet);
        const full = value.length === length;
        if (full && !done) {
            done = true;
            // The ring wraps the whole code for a moment, then settles on the last box.
            clearTimeout(wrapTimer);
            aim(0, length - 1, quiet);
            wrapTimer = setTimeout(() => { if (value.length === length && root.dataset.state !== "ok")
                aim(length - 1, length - 1); }, 650);
            options.onComplete?.(value);
        }
        if (!full)
            done = false;
    }
    function place(jump) {
        const i = Math.min(value.length, length - 1);
        cells.forEach((c, n) => c.toggleAttribute("data-active", n === i));
        root.toggleAttribute("data-waiting", value.length < length);
        if (i !== at || jump) {
            at = i;
            aim(i, i, jump);
        }
        else if (!done)
            aim(i, i);
    }
    // Typing, pasting and autofill all arrive here. The caret always sits at the end.
    const onInput = () => render(clean(input.value));
    // A pasted code replaces what was there, wherever the caret was.
    const onPaste = (e) => {
        const text = e.clipboardData?.getData("text");
        if (!text)
            return;
        e.preventDefault();
        done = false;
        render(clean(text));
    };
    const toEnd = () => { const n = input.value.length; if (input.selectionStart !== n || input.selectionEnd !== n)
        input.setSelectionRange(n, n); };
    const onFocus = () => { root.setAttribute("data-focus", ""); toEnd(); place(); };
    const onBlur = () => root.removeAttribute("data-focus");
    const onKey = (e) => {
        // Left and right arrows would move an invisible caret, so they are ignored.
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "Home" || e.key === "End") {
            e.preventDefault();
            toEnd();
        }
    };
    const onSelect = () => { if (document.activeElement === input)
        toEnd(); };
    input.addEventListener("input", onInput);
    input.addEventListener("paste", onPaste);
    input.addEventListener("focus", onFocus);
    input.addEventListener("blur", onBlur);
    input.addEventListener("keydown", onKey);
    input.addEventListener("select", onSelect);
    input.addEventListener("pointerup", onSelect);
    document.addEventListener("selectionchange", onSelect);
    const ro = new ResizeObserver(() => { measure(); const i = Math.min(value.length, length - 1); aim(i, i, true); });
    ro.observe(boxes);
    measure();
    render(clean(input.value), true);
    if (document.activeElement === input)
        onFocus();
    let stateTimer = 0;
    return {
        set(code) { done = false; render(clean(code), true); },
        clear() { done = false; root.removeAttribute("data-state"); render(""); },
        focus() { input.focus(); },
        // Shakes the boxes, then clears them so the code can be typed again.
        error({ clear = true } = {}) {
            clearTimeout(stateTimer);
            root.removeAttribute("data-state");
            void root.offsetWidth;
            root.dataset.state = "error";
            if (clear)
                stateTimer = setTimeout(() => { done = false; render(""); root.dataset.state = "error"; input.focus(); }, calm.matches ? 0 : 420);
        },
        // Fills the boxes in, one after another.
        success() { clearTimeout(stateTimer); clearTimeout(wrapTimer); root.dataset.state = "ok"; input.blur(); },
        reset() { clearTimeout(stateTimer); root.removeAttribute("data-state"); },
        destroy() {
            cancelAnimationFrame(frame);
            clearTimeout(stateTimer);
            clearTimeout(wrapTimer);
            ro.disconnect();
            input.removeEventListener("input", onInput);
            input.removeEventListener("paste", onPaste);
            input.maxLength = length;
            input.removeEventListener("focus", onFocus);
            input.removeEventListener("blur", onBlur);
            input.removeEventListener("keydown", onKey);
            input.removeEventListener("select", onSelect);
            input.removeEventListener("pointerup", onSelect);
            document.removeEventListener("selectionchange", onSelect);
            field.before(input);
            field.remove();
            ["data-live", "data-focus", "data-full", "data-waiting", "data-state"].forEach((a) => root.removeAttribute(a));
        },
    };
}
// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
    let x = 0, target = 0;
    const s = {
        k, z, v: 0,
        get value() { return x; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            const c = 2 * s.z * Math.sqrt(s.k);
            s.v += (-s.k * (x - target) - c * s.v) * dt;
            x += s.v * dt;
            if (Math.abs(s.v) < 1 && Math.abs(x - target) < 0.05) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}

};
__defs["components/check/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const check_js_1 = require("./check.js");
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
const check = (attrs, name, { on = false, all = false, pad = "" } = {}) => `${pad}<label class="ui-check" ${attrs}${all ? " data-all" : ""}>\n${pad}  <input class="ui-check__input" type="checkbox"${all ? "" : ` name="${esc(slug(name))}"`}${on ? " checked" : ""}>\n` +
    `${pad}  <span class="ui-check__box">${SVG}</span>\n${pad}  <span class="ui-check__label">${esc(name)}</span>\n${pad}</label>`;
const radio = (group, { name, hint }, on, pad = "") => `${pad}<label class="ui-radio">\n${pad}  <input class="ui-radio__input" type="radio" name="${group}" value="${esc(slug(name))}"${on ? " checked" : ""}>\n` +
    `${pad}  <span class="ui-radio__ring"></span>\n${pad}  <span class="ui-radio__label">${esc(name)}${hint ? `<span class="ui-check__hint">${esc(hint)}</span>` : ""}</span>\n${pad}</label>`;
// The checkbox list: an "All" checkbox and one for each line.
const checkList = (attrs, c, pad = "", allLabel = "All toppings") => `${pad}<div class="ui-check-list">\n` + [check(attrs, allLabel, { all: true, pad: pad + "  " }), ...lines(c.checks).map((n, i) => check(attrs, n, { on: i === 1, pad: pad + "  " }))].join("\n") + `\n${pad}</div>`;
const radioList = (attrs, c, group, pad = "", extra = "") => `${pad}<fieldset ${extra ? extra + " " : ""}class="ui-radio-group" ${attrs}>\n${pad}  <legend>${esc(c.legend)}</legend>\n` +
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
        ...[...stage.querySelectorAll(".ui-check-list")].map((el) => (0, check_js_1.checkboxes)(el, { paint: settings.paint !== false })),
        ...[...stage.querySelectorAll(".ui-radio-group")].map((el) => (0, check_js_1.radioGroup)(el, { stretch: settings.stretch ?? 1 })),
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
            if (inner)
                inner.innerHTML = demos(content);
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
        (0, check_js_1.checkboxes)(el.querySelector(".ui-check-list"));
        const r = (0, check_js_1.radioGroup)(el.querySelector(".ui-radio-group"));
        const boxes = [...el.querySelectorAll(".ui-check__input")];
        play((i) => {
            const step = i % 8;
            if (step < 3)
                boxes[step].checked = true;
            else if (step === 3)
                r.set("large");
            else if (step === 4)
                r.set("medium");
            else if (step < 7)
                boxes.forEach((b) => (b.checked = false));
            else
                r.set("small");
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
exports.default = asset;

};
__defs["components/check/check.js"] = function (module, exports, require) {
"use strict";
/**
 * Checkbox and Radio: tick one or more things, or pick one of a few.
 *
 * Both start from real <input type="checkbox"> and <input type="radio">, so they work, submit with a
 * form and are read out properly before any script runs. With the CSS alone the tick draws itself in.
 * The script adds two things:
 *   - checkboxes(): press on a checkbox and drag across the others to tick (or untick) them all in one
 *     movement, as you would paint them.
 *   - radioGroup(): the dot flows from the old choice to the new one like a drop of liquid. Its front
 *     moves first and the back catches up, so it stretches on the way and settles into the new ring.
 * Keyboard: Space ticks; arrow keys move between radio options, as normal.
 * People who ask for reduced motion get no stretch: the dot simply moves.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkboxes = checkboxes;
exports.radioGroup = radioGroup;
/**
 * @param {HTMLElement} container  Holds one or more <label class="ui-check">. Can be a single label.
 * A checkbox with data-all on its label ticks or unticks every other one in the container, and shows
 * a dash when only some of them are ticked.
 * @param {{ paint?: boolean, onChange?: (input: HTMLInputElement, checked: boolean) => void }} [options]
 *   paint     Drag across checkboxes to tick them all. Default true.
 *   onChange  Called for every checkbox that changes, by a click, a drag or the keyboard.
 * @returns {{ destroy: () => void }}
 */
function checkboxes(container, options = {}) {
    const { paint = true, onChange } = options;
    const all = () => [...(container.matches(".ui-check") ? [container] : container.querySelectorAll(".ui-check"))];
    all().forEach((el) => el.setAttribute("data-live", ""));
    let state = null, touched = new Set(), quietClick = 0;
    const flip = (label, to) => {
        const input = label.querySelector("input");
        if (!input || input.disabled || touched.has(input))
            return;
        touched.add(input);
        if (input.checked === to && !input.indeterminate)
            return;
        input.indeterminate = false;
        input.checked = to;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const onDown = (e) => {
        const label = e.target.closest(".ui-check");
        if (!paint || !label || !container.contains(label) || e.button !== 0 || e.pointerType === "touch")
            return;
        const input = label.querySelector("input");
        if (!input || input.disabled)
            return;
        e.preventDefault(); // no text selection while dragging
        input.focus({ preventScroll: true });
        label.setAttribute("data-press", "");
        state = input.indeterminate ? true : !input.checked;
        touched = new Set();
        flip(label, state);
        quietClick = 1;
    };
    const onMove = (e) => {
        if (state === null)
            return;
        const label = document.elementFromPoint(e.clientX, e.clientY)?.closest(".ui-check");
        if (label && container.contains(label))
            flip(label, state);
    };
    const onUp = () => {
        if (state === null)
            return;
        state = null;
        all().forEach((el) => el.removeAttribute("data-press"));
        // The label's own click comes next; the drag already set the box, so that click is skipped.
        setTimeout(() => { quietClick = 0; }, 0);
    };
    const onClick = (e) => {
        if (quietClick && e.target.closest(".ui-check")) {
            e.preventDefault();
            quietClick = 0;
        }
    };
    // The "all" checkbox, if there is one, follows the others and leads them.
    const parent = () => all().find((el) => el.hasAttribute("data-all"))?.querySelector("input");
    const kids = () => all().filter((el) => !el.hasAttribute("data-all")).map((el) => el.querySelector("input")).filter((i) => i && !i.disabled);
    function sync() {
        const p = parent();
        if (!p)
            return;
        const on = kids().filter((i) => i.checked).length;
        p.checked = on > 0 && on === kids().length;
        p.indeterminate = on > 0 && on < kids().length;
    }
    const onChangeEvt = (e) => {
        const input = e.target;
        if (!input.matches?.(".ui-check input"))
            return;
        if (input === parent()) {
            kids().forEach((k) => { if (k.checked !== input.checked) {
                k.checked = input.checked;
                onChange?.(k, k.checked);
            } });
        }
        sync();
        onChange?.(input, input.checked);
    };
    sync();
    container.addEventListener("pointerdown", onDown);
    addEventListener("pointermove", onMove);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    container.addEventListener("click", onClick, true);
    container.addEventListener("change", onChangeEvt);
    return {
        destroy() {
            container.removeEventListener("pointerdown", onDown);
            removeEventListener("pointermove", onMove);
            removeEventListener("pointerup", onUp);
            removeEventListener("pointercancel", onUp);
            container.removeEventListener("click", onClick, true);
            container.removeEventListener("change", onChangeEvt);
            all().forEach((el) => el.removeAttribute("data-live"));
        },
    };
}
/**
 * @param {HTMLElement} group  The element that holds the <label class="ui-radio"> options, usually a
 *   <fieldset class="ui-radio-group">.
 * @param {{ stretch?: number, onChange?: (value: string, input: HTMLInputElement) => void }} [options]
 *   stretch   How far the dot stretches as it flows, from 0 to 1.5. Default 1.
 *   onChange  Called with the new value.
 * @returns {{ set: (value: string) => void, destroy: () => void }}
 */
function radioGroup(group, options = {}) {
    const { stretch = 1, onChange } = options;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const inputs = () => [...group.querySelectorAll(".ui-radio input[type=radio]")];
    const drop = document.createElement("span");
    drop.className = "ui-radio__drop";
    drop.setAttribute("aria-hidden", "true");
    // A point at the drop's own starting corner, so positions are measured from where it really sits
    // (a fieldset's legend, borders and padding all move it).
    const origin = document.createElement("span");
    origin.style.cssText = "position:absolute;left:0;top:0;width:0;height:0;pointer-events:none";
    origin.setAttribute("aria-hidden", "true");
    if (getComputedStyle(group).position === "static")
        group.style.position = "relative";
    group.append(origin, drop);
    group.setAttribute("data-live", "");
    // The front and back of the drop, each a point that springs towards the chosen ring.
    const front = [spring(700, 0.86), spring(700, 0.86)], back = [spring(300, 0.8), spring(300, 0.8)];
    let frame = 0, last = 0, size = 0, shown = false;
    const centre = (input) => {
        const ring = input.closest(".ui-radio").querySelector(".ui-radio__ring");
        const o = origin.getBoundingClientRect(), r = ring.getBoundingClientRect();
        size = r.width;
        return [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2];
    };
    function draw() {
        const [fx, fy] = [front[0].value, front[1].value], [bx, by] = [back[0].value, back[1].value];
        const dx = fx - bx, dy = fy - by, len = Math.hypot(dx, dy);
        const d = getComputedStyle(group).getPropertyValue("--ui-radio-dot").trim();
        const dot = parseFloat(d) || size * 0.4;
        // A capsule from the back to the front, thinning a little as it stretches.
        const thin = dot / (1 + len / (dot * 6));
        drop.style.width = len + dot + "px";
        drop.style.height = thin + "px";
        drop.style.transform = `translate(${bx}px, ${by}px) rotate(${Math.atan2(dy, dx)}rad) translate(${-dot / 2}px, ${-thin / 2}px)`;
    }
    function tick(now) {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const still = [...front, ...back].map((s) => s.step(dt)).every(Boolean);
        draw();
        frame = still ? 0 : requestAnimationFrame(tick);
    }
    const run = () => { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } };
    function go(jump) {
        const on = inputs().find((i) => i.checked);
        if (!on) {
            drop.removeAttribute("data-on");
            shown = false;
            return;
        }
        const [x, y] = centre(on);
        const first = !shown;
        shown = true;
        drop.setAttribute("data-on", "");
        if (jump || first || calm.matches || !stretch) {
            [front[0], back[0]].forEach((s) => s.jump(x));
            [front[1], back[1]].forEach((s) => s.jump(y));
            draw();
            return;
        }
        back.forEach((s) => { s.k = 700 / (1 + 1.6 * stretch); });
        front[0].set(x);
        front[1].set(y);
        back[0].set(x);
        back[1].set(y);
        run();
    }
    const onChangeEvt = (e) => {
        if (!e.target.matches?.(".ui-radio input[type=radio]"))
            return;
        go();
        onChange?.(e.target.value, e.target);
    };
    group.addEventListener("change", onChangeEvt);
    const ro = new ResizeObserver(() => go(true));
    ro.observe(group);
    go(true);
    return {
        set(value) {
            const input = inputs().find((i) => i.value === value);
            if (input && !input.checked) {
                input.checked = true;
                go();
            }
        },
        destroy() {
            cancelAnimationFrame(frame);
            ro.disconnect();
            group.removeEventListener("change", onChangeEvt);
            drop.remove();
            origin.remove();
            group.removeAttribute("data-live");
        },
    };
}
// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
    let x = 0, target = 0;
    const s = {
        k, z, v: 0,
        get value() { return x; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            const c = 2 * s.z * Math.sqrt(s.k);
            s.v += (-s.k * (x - target) - c * s.v) * dt;
            x += s.v * dt;
            if (Math.abs(s.v) < 1 && Math.abs(x - target) < 0.05) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}

};
__defs["components/command/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const command_js_1 = require("./command.js");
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
        if (l.startsWith("#"))
            groups.push({ name: l.replace(/^#+\s*/, ""), items: [] });
        else {
            if (!groups.length)
                groups.push({ name: "", items: [] });
            const [name, hint = ""] = l.split("|").map((p) => p.trim());
            groups.at(-1).items.push({ name, hint });
        }
    });
    return groups.filter((g) => g.items.length);
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const itemsHTML = (groups, pad = "") => groups.map((g, gi) => `${pad}<div class="ui-cmd__group">\n` + (g.name ? `${pad}  <p class="ui-cmd__heading">${esc(g.name)}</p>\n` : "") +
    g.items.map((it) => `${pad}  <button class="ui-cmd__item" type="button" data-value="${esc(slug(it.name))}">${ICONS[gi % ICONS.length]}<span class="ui-cmd__label">${esc(it.name)}</span>${it.hint ? `<span class="ui-cmd__hint">${esc(it.hint)}</span>` : ""}</button>`).join("\n") +
    `\n${pad}</div>`).join("\n");
const panel = (c, pad = "") => `${pad}<div class="ui-cmd__panel">\n${pad}  <label class="ui-cmd__bar">${SEARCH}<input class="ui-cmd__input" type="search" placeholder="${esc(c.placeholder)}" aria-label="${esc(c.placeholder)}"><kbd class="ui-cmd__key">Esc</kbd></label>\n` +
    `${pad}  <div class="ui-cmd__list">\n${itemsHTML(parse(c.items), pad + "    ")}\n${pad}  </div>\n` +
    `${pad}  <p class="ui-cmd__empty" hidden>No results for “<span class="ui-cmd__query"></span>”</p>\n${pad}</div>`;
const trigger = (attrs, id, pad = "") => `${pad}<button class="ui-cmd-trigger" type="button" ${attrs} commandfor="${id}" command="show-modal" data-cmd-open="${id}">${SEARCH}<span>Search</span><kbd>⌘K</kbd></button>`;
const demos = (c) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span><div class="ui-cmd" data-demo data-variant="${v}" style="width:300px;max-width:100%">${panel(c)}</div></div>`).join("") +
    `<dialog class="ui-cmd" id="cmd-demo" data-demo data-variant="filled" aria-label="Search">${panel(c)}</dialog>`;
let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
    (live.get(stage) || []).forEach((c) => c.destroy());
    live.set(stage, [...stage.querySelectorAll(".ui-cmd")].map((el) => (0, command_js_1.commandMenu)(el, {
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
            if (inner)
                inner.innerHTML = demos(content);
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
        const m = (0, command_js_1.commandMenu)(el.querySelector(".ui-cmd"), { maxHeight: 150, shortcut: false });
        const input = el.querySelector("input");
        const steps = ["", "p", "pr", "pri", "", "c", "co"];
        play((i) => {
            const s = i % 10;
            if (s < steps.length)
                m.search(steps[s]);
            else
                input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown" }));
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
exports.default = asset;

};
__defs["components/command/command.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandMenu = commandMenu;
/**
 * Search Command Menu: one search box to find a page or run an action, opened with ⌘K or Ctrl K.
 *
 * It is a real <dialog> full of normal links and buttons, so without any script it still opens from
 * its button (in browsers that support commandfor) and every item still works.
 * The script adds:
 *   - Typing filters the list as you go and marks the words that matched. Groups with nothing left
 *     disappear, and the panel grows and shrinks smoothly with the results.
 *   - A liquid marker follows the arrow keys or the pointer. Its leading edge moves first and the
 *     trailing edge catches up.
 *   - The panel rises in from the page and sinks back when it closes.
 * Keyboard: ⌘K or Ctrl K opens it; arrows, Home and End move; Enter picks; Esc clears the search,
 * then closes. People who ask for reduced motion get a plain fade and a marker that jumps.
 *
 * @param {HTMLElement} el  The <dialog class="ui-cmd">, or a <div class="ui-cmd"> to show it in place.
 * @param {{
 *   shortcut?: string | false, maxHeight?: number, attract?: number,
 *   onSelect?: (item: HTMLElement, value: string) => void | false,
 * }} [options]
 *   shortcut   The letter that opens it with ⌘ or Ctrl. Default "k". false for none.
 *   maxHeight  Tallest the list gets before it scrolls, in pixels. Default 360.
 *   attract    How far the marker reaches towards the pointer, 0 to 1. Default 0.2.
 *   onSelect   Called when an item is picked. Return false to keep the menu open.
 * @returns {{ open: () => void, close: () => void, search: (text: string) => void, refresh: () => void, destroy: () => void }}
 */
function commandMenu(el, options = {}) {
    const { shortcut = "k", maxHeight = 360, attract = 0.2, onSelect } = options;
    const modal = el.tagName === "DIALOG";
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const uid = "ui-cmd-" + Math.random().toString(36).slice(2, 8);
    const input = el.querySelector(".ui-cmd__input");
    const list = el.querySelector(".ui-cmd__list");
    const empty = el.querySelector(".ui-cmd__empty");
    // ---------- build ----------
    const rows = document.createElement("div");
    rows.className = "ui-cmd__rows";
    rows.append(...list.childNodes);
    const marker = document.createElement("span");
    marker.className = "ui-cmd__marker";
    marker.setAttribute("aria-hidden", "true");
    rows.prepend(marker);
    list.append(rows);
    list.id = list.id || uid + "-list";
    list.setAttribute("role", "listbox");
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-autocomplete", "list");
    input.autocomplete = "off";
    input.spellcheck = false;
    el.setAttribute("data-live", "");
    let items = [];
    function refresh() {
        items = [...rows.querySelectorAll(".ui-cmd__item")];
        items.forEach((item, i) => {
            item.id = item.id || `${uid}-${i}`;
            item.setAttribute("role", "option");
            item.tabIndex = -1;
            const label = item.querySelector(".ui-cmd__label") || item;
            if (!item.dataset.text)
                item.dataset.text = label.textContent.trim();
        });
        rows.querySelectorAll(".ui-cmd__group").forEach((g, i) => {
            g.setAttribute("role", "group");
            const h = g.querySelector(".ui-cmd__heading");
            if (h) {
                h.id = h.id || `${uid}-g${i}`;
                g.setAttribute("aria-labelledby", h.id);
            }
        });
        filter(input.value, true);
    }
    // ---------- springs: the list height and the marker's edges ----------
    const H = spring(380, 0.92), MT = spring(560, 0.9), MB = spring(560, 0.9), MO = spring(500, 1);
    let frame = 0, last = 0;
    function tick(now) {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const still = [H, MT, MB, MO].map((s) => s.step(dt)).every(Boolean);
        draw();
        frame = still ? 0 : requestAnimationFrame(tick);
    }
    const run = () => { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } };
    function draw() {
        list.style.height = Math.max(0, H.value) + "px";
        const t = Math.min(MT.value, MB.value), b = Math.max(MT.value, MB.value);
        marker.style.transform = `translateY(${t}px)`;
        marker.style.height = Math.max(0, b - t) + "px";
        marker.style.opacity = Math.max(0, Math.min(1, MO.value));
    }
    const jump = (s, v) => s.jump(v);
    function fit(instant) {
        const h = shown().length ? Math.min(rows.scrollHeight, maxHeight) : 0;
        if (instant || calm.matches) {
            jump(H, h);
            draw();
        }
        else {
            H.set(h);
            run();
        }
    }
    // ---------- filtering ----------
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const shown = () => items.filter((i) => !i.hidden);
    function mark(item, words) {
        const label = item.querySelector(".ui-cmd__label");
        if (!label)
            return;
        const text = item.dataset.text;
        if (!words.length) {
            if (label.querySelector("mark"))
                label.textContent = text;
            return;
        }
        const lower = text.toLowerCase(), spans = [];
        words.forEach((w) => { const at = lower.indexOf(w); if (at >= 0)
            spans.push([at, at + w.length]); });
        spans.sort((a, b) => a[0] - b[0]);
        let html = "", from = 0;
        for (const [a, b] of spans) {
            if (a < from)
                continue;
            html += esc(text.slice(from, a)) + "<mark>" + esc(text.slice(a, b)) + "</mark>";
            from = b;
        }
        label.innerHTML = html + esc(text.slice(from));
    }
    function filter(text, instant) {
        const words = text.toLowerCase().split(/\s+/).filter(Boolean);
        items.forEach((item) => {
            const hay = (item.dataset.text + " " + (item.dataset.words || "")).toLowerCase();
            item.hidden = !words.every((w) => hay.includes(w));
            mark(item, item.hidden ? [] : words);
        });
        rows.querySelectorAll(".ui-cmd__group").forEach((g) => { g.hidden = !g.querySelector(".ui-cmd__item:not([hidden])"); });
        const none = !shown().length;
        if (empty) {
            empty.hidden = !none;
            const q = empty.querySelector(".ui-cmd__query");
            if (q)
                q.textContent = text.trim();
        }
        el.toggleAttribute("data-empty", none);
        list.scrollTop = 0;
        fit(instant);
        activate(shown()[0] || null, instant || !words.length);
    }
    // ---------- the active item and the marker ----------
    let active = null;
    function activate(item, instant, reach = 0) {
        if (active && active !== item)
            active.removeAttribute("aria-selected");
        active = item;
        if (!item) {
            input.removeAttribute("aria-activedescendant");
            MO.set(0);
            run();
            return;
        }
        item.setAttribute("aria-selected", "true");
        input.setAttribute("aria-activedescendant", item.id);
        const top = item.offsetTop, bottom = top + item.offsetHeight;
        // Keep it in view inside the list.
        if (top < list.scrollTop)
            list.scrollTop = top - 4;
        else if (bottom > list.scrollTop + list.clientHeight)
            list.scrollTop = bottom - list.clientHeight + 4;
        const fresh = MO.value < 0.05;
        if (instant || fresh || calm.matches) {
            jump(MT, top);
            jump(MB, bottom);
            jump(MO, 1);
            draw();
            return;
        }
        // The edge in front moves first.
        const down = top > MT.value;
        MT.k = down ? 260 : 620;
        MB.k = down ? 620 : 260;
        MT.set(top - (reach < 0 ? -reach : 0));
        MB.set(bottom + (reach > 0 ? reach : 0));
        MO.set(1);
        run();
    }
    function move(by) {
        const list2 = shown();
        if (!list2.length)
            return;
        const i = list2.indexOf(active);
        activate(list2[(i + by + list2.length) % list2.length]);
    }
    // ---------- picking ----------
    function pick(item) {
        if (!item)
            return;
        item.click();
    }
    const onItemClick = (e) => {
        const item = e.target.closest(".ui-cmd__item");
        if (!item || !rows.contains(item))
            return;
        const keep = onSelect?.(item, item.dataset.value || item.dataset.text) === false;
        if (!keep && modal)
            close();
    };
    // ---------- open and close ----------
    let closing = 0;
    function open() {
        if (!modal || el.open)
            return input.focus();
        clearTimeout(closing);
        el.removeAttribute("data-closing");
        input.value = "";
        filter("", true);
        el.showModal();
        input.focus();
    }
    function close() {
        if (!modal || !el.open || el.hasAttribute("data-closing"))
            return;
        if (calm.matches)
            return el.close();
        el.setAttribute("data-closing", "");
        closing = setTimeout(() => { el.removeAttribute("data-closing"); el.close(); }, 170);
    }
    // ---------- events ----------
    const onInput = () => filter(input.value);
    const onKey = (e) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            move(1);
        }
        else if (e.key === "ArrowUp") {
            e.preventDefault();
            move(-1);
        }
        else if (e.key === "Home" && e.ctrlKey) {
            e.preventDefault();
            activate(shown()[0]);
        }
        else if (e.key === "End" && e.ctrlKey) {
            e.preventDefault();
            activate(shown().at(-1));
        }
        else if (e.key === "Enter" && !e.isComposing) {
            e.preventDefault();
            pick(active);
        }
        else if (e.key === "Escape" && input.value) {
            e.preventDefault();
            e.stopPropagation();
            input.value = "";
            filter("");
        }
    };
    let lastPoint = null;
    const onPointer = (e) => {
        // Only a real pointer movement moves the marker, not the list scrolling under a still pointer.
        if (lastPoint && lastPoint[0] === e.clientX && lastPoint[1] === e.clientY)
            return;
        lastPoint = [e.clientX, e.clientY];
        const item = e.target.closest(".ui-cmd__item");
        if (!item || item.hidden)
            return;
        if (item !== active)
            activate(item);
        else if (attract && !calm.matches) {
            // A little reach towards the pointer, above or below the item.
            const r = item.getBoundingClientRect(), off = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
            const reach = off * attract * 6;
            MT.set(item.offsetTop + Math.min(0, reach));
            MB.set(item.offsetTop + item.offsetHeight + Math.max(0, reach));
            run();
        }
    };
    const onLeave = () => { if (active)
        activate(active); };
    const onCancel = (e) => { e.preventDefault(); close(); };
    const onBackdrop = (e) => { if (e.target === el)
        close(); };
    const onShortcut = (e) => {
        if (!modal || !shortcut || e.key.toLowerCase() !== shortcut || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey)
            return;
        e.preventDefault();
        el.open ? close() : open();
    };
    // Buttons that open it: data-cmd-open="id", or commandfor="id" (which also works without the script).
    const onTrigger = (e) => {
        const t = e.target.closest?.(`[data-cmd-open="${el.id}"], [commandfor="${el.id}"]`);
        if (!t || !el.id)
            return;
        e.preventDefault();
        open();
    };
    input.addEventListener("input", onInput);
    input.addEventListener("keydown", onKey);
    rows.addEventListener("pointermove", onPointer);
    rows.addEventListener("pointerleave", onLeave);
    rows.addEventListener("click", onItemClick);
    if (modal) {
        el.addEventListener("cancel", onCancel);
        el.addEventListener("click", onBackdrop);
        addEventListener("keydown", onShortcut);
        document.addEventListener("click", onTrigger, true);
    }
    const ro = new ResizeObserver(() => { fit(true); if (active)
        activate(active, true); });
    ro.observe(rows);
    refresh();
    return {
        open, close, refresh,
        search(text) { input.value = text; filter(text); },
        destroy() {
            cancelAnimationFrame(frame);
            clearTimeout(closing);
            ro.disconnect();
            input.removeEventListener("input", onInput);
            input.removeEventListener("keydown", onKey);
            rows.removeEventListener("pointermove", onPointer);
            rows.removeEventListener("pointerleave", onLeave);
            rows.removeEventListener("click", onItemClick);
            el.removeEventListener("cancel", onCancel);
            el.removeEventListener("click", onBackdrop);
            removeEventListener("keydown", onShortcut);
            document.removeEventListener("click", onTrigger, true);
            items.forEach((i) => { i.hidden = false; mark(i, []); i.removeAttribute("aria-selected"); });
            rows.querySelectorAll(".ui-cmd__group").forEach((g) => { g.hidden = false; });
            if (empty)
                empty.hidden = true;
            marker.remove();
            list.append(...rows.childNodes);
            rows.remove();
            list.style.height = "";
            el.removeAttribute("data-live");
            el.removeAttribute("data-empty");
        },
    };
}
// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
    let x = 0, target = 0;
    const s = {
        k, z, v: 0,
        get value() { return x; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            const c = 2 * s.z * Math.sqrt(s.k);
            s.v += (-s.k * (x - target) - c * s.v) * dt;
            x += s.v * dt;
            if (Math.abs(s.v) < 0.5 && Math.abs(x - target) < 0.05) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}

};
__defs["components/tooltip/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const tooltip_js_1 = require("./tooltip.js");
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
const bar = (attrs, items, pad = "", extra = "") => `${pad}<div ${extra ? extra + " " : ""}class="ui-tips ui-tip-bar" ${attrs}>\n` + items.map((it, i) => (i === 3 ? `${pad}  <span class="ui-tip-sep"></span>\n` : "") +
    `${pad}  <button class="ui-tip-btn" type="button" data-tip="${esc(it.name)}"${it.key ? ` data-tip-key="${esc(it.key)}"` : ""}>${ICONS[i % ICONS.length]}</button>`).join("\n") + `\n${pad}</div>`;
const demos = (c) => ["filled", "bordered"].map((v) => `<div class="demo"><span class="tag">${cap(v)}</span>${bar(`data-demo data-variant="${v}"`, parse(c.items))}</div>`).join("");
let settings = {}, content = { ...DEF };
const live = new Map();
function start(stage) {
    (live.get(stage) || []).forEach((c) => c.destroy());
    live.set(stage, [...stage.querySelectorAll(".ui-tips")].map((el) => (0, tooltip_js_1.tooltips)(el, settings)));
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
            if (inner)
                inner.innerHTML = demos(content);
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
        const t = (0, tooltip_js_1.tooltips)(el.querySelector(".ui-tips"), { gap: 6 });
        const btns = [...el.querySelectorAll("[data-tip]")];
        play((i) => {
            const s = i % 7;
            if (s < 4)
                t.show(btns[s]);
            else if (s === 4)
                t.show(btns[1]);
            else if (s === 5)
                t.hide();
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
exports.default = asset;

};
__defs["components/tooltip/tooltip.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tooltips = tooltips;
/**
 * Tooltip: a short label for a button or icon, shown when you point at it or reach it with the keyboard.
 *
 * Give any element data-tip="Its label" (and data-tip-key="⌘B" for a shortcut), inside a container.
 * With the CSS alone a plain label appears on hover. The script replaces it with one shared tooltip:
 *   - It grows out of the element you point at, from the side nearest to it, and sharpens into focus.
 *   - Move to a neighbour while it is showing and it does not blink: it glides across to the new
 *     element, and its width and words change on the way.
 *   - It stays inside the window, and flips below when there is no room above.
 * Keyboard: it shows straight away on keyboard focus; Esc hides it. On touch screens it stays out of the way.
 * People who ask for reduced motion get a plain fade, and it jumps instead of gliding.
 *
 * @param {HTMLElement} container  Holds the elements with data-tip. Use document.body for the whole page.
 * @param {{ delay?: number, glide?: boolean, place?: "top" | "bottom", gap?: number }} [options]
 *   delay  How long to point before it shows, in milliseconds. Default 450.
 *   glide  Glide between neighbours instead of hiding and showing again. Default true.
 *   place  "top" (default) or "bottom". An element's own data-tip-place wins.
 *   gap    Space between the element and the tooltip, in pixels. Default 8.
 * @returns {{ show: (el: HTMLElement) => void, hide: () => void, refresh: () => void, destroy: () => void }}
 */
function tooltips(container, options = {}) {
    const { delay = 450, glide = true, place = "top", gap = 8 } = options;
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const uid = "ui-tip-" + Math.random().toString(36).slice(2, 8);
    // ---------- the one tooltip ----------
    const tip = document.createElement("div");
    tip.className = "ui-tip";
    tip.id = uid;
    tip.setAttribute("role", "tooltip");
    tip.innerHTML = '<span class="ui-tip__skin"></span><span class="ui-tip__arrow"></span><span class="ui-tip__body"></span>';
    const body = tip.querySelector(".ui-tip__body"), arrow = tip.querySelector(".ui-tip__arrow"), skin = tip.querySelector(".ui-tip__skin");
    const top = typeof tip.showPopover === "function";
    if (top)
        tip.setAttribute("popover", "manual");
    // The tooltip takes its look (variant, size, theme) from the container.
    for (const a of LOOK)
        if (container.hasAttribute(a))
            tip.setAttribute(a, container.getAttribute(a));
    (top ? document.body : container).append(tip);
    // A copy, out of sight, to measure the size of the next label before it is shown.
    const probe = document.createElement("div");
    probe.className = "ui-tip";
    probe.setAttribute("aria-hidden", "true");
    for (const a of LOOK)
        if (container.hasAttribute(a))
            probe.setAttribute(a, container.getAttribute(a));
    probe.innerHTML = '<span class="ui-tip__body"></span>';
    probe.style.cssText += ";position:fixed;inset:0 auto auto -9999px;visibility:hidden;pointer-events:none;opacity:0";
    container.append(probe);
    container.setAttribute("data-live", "");
    // If the container's look changes later, the tooltip follows.
    const copyLook = () => [tip, probe].forEach((t) => LOOK.slice(0, 4).forEach((a) => (container.hasAttribute(a) ? t.setAttribute(a, container.getAttribute(a)) : t.removeAttribute(a))));
    const mo = new MutationObserver(copyLook);
    mo.observe(container, { attributes: true, attributeFilter: LOOK.slice(0, 4) });
    const content = (el) => {
        const text = el.dataset.tip, key = el.dataset.tipKey;
        const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
        return `<span class="ui-tip__text">${esc(text)}</span>` + (key ? `<kbd class="ui-tip__key">${esc(key)}</kbd>` : "");
    };
    function refresh() {
        container.querySelectorAll("[data-tip]").forEach((el) => {
            // An icon button with no words of its own takes the tooltip as its name.
            if (!el.textContent.trim() && !el.hasAttribute("aria-label") && !el.hasAttribute("aria-labelledby"))
                el.setAttribute("aria-label", el.dataset.tip);
        });
    }
    // ---------- springs ----------
    const X = spring(420, 0.86), Y = spring(420, 0.86), W = spring(500, 0.9), H = spring(500, 0.9), S = spring(520, 0.78), A = spring(500, 0.9);
    const all = [X, Y, W, H, S, A];
    let frame = 0, last = 0, side = "top", target = null;
    function draw() {
        const w = Math.max(0, W.value), h = Math.max(0, H.value), s = Math.max(0, S.value);
        tip.style.width = w + "px";
        tip.style.height = h + "px";
        tip.style.translate = `${X.value - w / 2}px ${Y.value}px`;
        arrow.style.left = A.value + "px";
        tip.style.transformOrigin = `${A.value}px ${side === "top" ? "100%" : "0%"}`;
        tip.style.scale = calm.matches ? "1" : String(0.72 + 0.28 * Math.min(1.08, s));
        tip.style.opacity = String(Math.min(1, s));
        tip.style.filter = calm.matches || s > 0.9 ? "" : `blur(${(1 - s) * 3}px)`;
    }
    function tick(now) {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        const still = all.map((sp) => sp.step(dt)).every(Boolean);
        draw();
        if (still && S.value === 0) {
            if (top && tip.matches(":popover-open"))
                tip.hidePopover();
            tip.removeAttribute("data-open");
        }
        frame = still ? 0 : requestAnimationFrame(tick);
    }
    const run = () => { if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
    } };
    // Where the tooltip goes for an element: above it, or below if there is no room.
    function aimAt(el, jump) {
        probe.querySelector(".ui-tip__body").innerHTML = content(el);
        const w = probe.offsetWidth, h = probe.offsetHeight;
        const r = el.getBoundingClientRect(), vw = document.documentElement.clientWidth;
        const want = el.dataset.tipPlace || place;
        side = want === "bottom" ? (r.bottom + gap + h + 8 > innerHeight ? "top" : "bottom") : (r.top - gap - h - 8 < 0 ? "bottom" : "top");
        tip.dataset.side = side;
        const cx = r.left + r.width / 2;
        const x = Math.min(Math.max(cx, 8 + w / 2), vw - 8 - w / 2);
        const y = side === "top" ? r.top - gap - h : r.bottom + gap;
        const ax = Math.min(Math.max(cx - (x - w / 2), 12), w - 12);
        const pairs = [[X, x], [Y, y], [W, w], [H, h], [A, ax]];
        if (jump || calm.matches || !glide)
            pairs.forEach(([sp, v]) => sp.jump(v));
        else
            pairs.forEach(([sp, v]) => sp.set(v));
    }
    // ---------- show and hide ----------
    let showTimer = 0, hideTimer = 0, warmUntil = 0;
    // The tooltip sits at the top of the page, so it takes the light or dark theme of where it points.
    function matchTheme(el) {
        if (container.hasAttribute("data-theme"))
            return;
        const near = el.closest("[data-theme], .dark, .light");
        const theme = !near ? "" : near.dataset.theme || (near.classList.contains("dark") ? "dark" : "light");
        [tip, probe].forEach((t) => (theme ? t.setAttribute("data-theme", theme) : t.removeAttribute("data-theme")));
    }
    function show(el) {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
        if (!el?.dataset.tip)
            return;
        matchTheme(el);
        const was = target, visible = S.target > 0;
        if (was && was !== el)
            was.removeAttribute("aria-describedby");
        target = el;
        el.setAttribute("aria-describedby", uid);
        if (visible && was !== el) {
            // Already showing: glide across and change the words on the way.
            body.innerHTML = content(el);
            body.removeAttribute("data-swap");
            void body.offsetWidth;
            body.setAttribute("data-swap", "");
            aimAt(el, false);
        }
        else if (!visible) {
            body.innerHTML = content(el);
            aimAt(el, true);
            S.jump(Math.max(0, S.value));
            if (top && !tip.matches(":popover-open"))
                tip.showPopover();
            tip.setAttribute("data-open", "");
            S.set(1);
        }
        draw();
        run();
    }
    function hide(now) {
        clearTimeout(showTimer);
        clearTimeout(hideTimer);
        const go = () => {
            if (!target)
                return;
            target.removeAttribute("aria-describedby");
            target = null;
            S.set(0);
            run();
            warmUntil = performance.now() + 450;
        };
        now ? go() : (hideTimer = setTimeout(go, 90));
    }
    // Pointing at an element: wait a moment the first time, but not when moving between neighbours.
    function point(el) {
        clearTimeout(hideTimer);
        if (el === target && S.target > 0)
            return;
        const warm = S.target > 0 || performance.now() < warmUntil;
        clearTimeout(showTimer);
        if (warm)
            show(el);
        else
            showTimer = setTimeout(() => show(el), delay);
    }
    // ---------- events ----------
    const find = (e) => { const el = e.target.closest?.("[data-tip]"); return el && container.contains(el) ? el : null; };
    const onOver = (e) => {
        if (e.pointerType === "touch")
            return;
        const el = find(e);
        if (el)
            point(el);
        else if (target || showTimer)
            hide();
    };
    const onLeave = () => { clearTimeout(showTimer); showTimer = 0; hide(); };
    const onFocus = (e) => { const el = find(e); if (el && el.matches(":focus-visible"))
        show(el); };
    const onBlur = (e) => { if (find(e) === target)
        hide(true); };
    const onKey = (e) => { if (e.key === "Escape" && target)
        hide(true); };
    const onDown = (e) => { if (find(e)) {
        clearTimeout(showTimer);
        hide(true);
    } };
    const onScroll = () => { if (target)
        hide(true); };
    container.addEventListener("pointerover", onOver);
    container.addEventListener("pointerleave", onLeave);
    container.addEventListener("focusin", onFocus);
    container.addEventListener("focusout", onBlur);
    container.addEventListener("pointerdown", onDown);
    addEventListener("keydown", onKey);
    addEventListener("scroll", onScroll, true);
    refresh();
    return {
        show(el) { show(el); },
        hide() { hide(true); },
        refresh,
        destroy() {
            cancelAnimationFrame(frame);
            clearTimeout(showTimer);
            clearTimeout(hideTimer);
            container.removeEventListener("pointerover", onOver);
            container.removeEventListener("pointerleave", onLeave);
            container.removeEventListener("focusin", onFocus);
            container.removeEventListener("focusout", onBlur);
            container.removeEventListener("pointerdown", onDown);
            removeEventListener("keydown", onKey);
            removeEventListener("scroll", onScroll, true);
            target?.removeAttribute("aria-describedby");
            mo.disconnect();
            tip.remove();
            probe.remove();
            container.removeAttribute("data-live");
        },
    };
}
// The tooltip takes these from its container, so it matches wherever it is drawn.
const LOOK = ["data-variant", "data-size", "data-shape", "data-theme", "style"];
// A damped spring. k is stiffness, z is how quickly it stops bouncing (1 means no bounce).
function spring(k, z) {
    let x = 0, target = 0;
    const s = {
        k, z, v: 0,
        get value() { return x; },
        get target() { return target; },
        set(t) { target = t; },
        jump(t) { x = target = t; s.v = 0; },
        step(dt) {
            const c = 2 * s.z * Math.sqrt(s.k);
            s.v += (-s.k * (x - target) - c * s.v) * dt;
            x += s.v * dt;
            if (Math.abs(s.v) < 0.02 && Math.abs(x - target) < 0.002) {
                x = target;
                s.v = 0;
                return true;
            }
            return false;
        },
    };
    return s;
}

};
__defs["components/liquid-gallery/demo.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const liquid_gallery_js_1 = require("./liquid-gallery.js");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const HERE = "components/magnetic-smear/"; // the demo borrows the three photos already in the library
const DEF = [
    { src: HERE + "highland.jpg", title: "Highland Escape", text: "Scottish Highlands, Scotland" },
    { src: HERE + "alpine.jpg", title: "Alpine Morning", text: "Dolomites, Italy" },
    { src: HERE + "bali.jpg", title: "Island Calm", text: "Ubud, Bali" },
];
const RATIOS = { "1 / 1": "Square", "4 / 5": "Portrait", "16 / 10": "Wide" };
const OPTIONS = [
    { key: "liquid", label: "Thickness of the glass edge", min: 0, max: 2, step: 0.1, def: 1, unit: "×", group: "Glass" },
    { key: "split", label: "Colour split when moving fast", min: 0, max: 2, step: 0.1, def: 1, unit: "×", group: "Glass" },
    { key: "bounce", label: "Bounce when it settles", min: 0, max: 1, step: 0.05, def: 0.35, group: "Motion" },
    { key: "autoplay", label: "Plays by itself every", min: 0, max: 8, step: 0.5, def: 0, unit: "s", group: "Motion" },
    { key: "lens", label: "Glass drop under the pointer", toggle: true, def: true, group: "Pointer" },
    { key: "lensSize", label: "Size of the drop", min: 80, max: 260, step: 10, def: 150, unit: "px", group: "Pointer" },
];
const BASE = Object.fromEntries(OPTIONS.map((c) => [c.key, c.def]));
const look = { ratio: "1 / 1", radius: 28 };
// The pictures and words as the person has set them.
const mine = (c = {}) => DEF.map((d, i) => ({
    src: c[`pic${i + 1}`] || d.src, show: c[`pic${i + 1}Preview`] || c[`pic${i + 1}`] || d.src, file: c[`pic${i + 1}File`],
    title: c[`title${i + 1}`] ?? d.title, text: d.text,
}));
const figures = (items, key = "show", pad = "") => items.map((it) => `${pad}<figure class="ui-lg__slide">\n${pad}  <img src="${esc(it[key])}" alt="${esc(it.title)}">\n${pad}  <figcaption><b>${esc(it.title)}</b>${it.text ? `<span>${esc(it.text)}</span>` : ""}</figcaption>\n${pad}</figure>`).join("\n");
const gallery = (items, style = "") => `<div class="ui-lg" data-demo aria-label="Gallery"${style ? ` style="${style}"` : ""}><div class="ui-lg__track">${figures(items)}</div></div>`;
const styleOf = () => [look.ratio !== "1 / 1" && `--ui-lg-ratio: ${look.ratio}`, look.radius !== 28 && `--ui-lg-r: ${look.radius}px`].filter(Boolean).join("; ");
let content = {};
const asset = {
    id: "liquid-gallery",
    num: "28",
    category: "Media",
    name: "Liquid Gallery",
    status: "New",
    lead: "Pictures that pour into each other. Drag, and a thick edge of liquid glass sweeps across, bending both pictures and catching the light. Let go and it carries on with your speed, then settles like a weight on a spring. A drop of glass follows the pointer.",
    summary: "Pictures that pour into each other through an edge of liquid glass.",
    words: "gallery carousel slider images photos pictures liquid glass refraction webgl shader drag swipe portfolio product slideshow lens",
    demo: `<div class="demo" style="width:100%;justify-items:center">${gallery(mine())}</div>`,
    barNote: `<p class="count">Drag the picture sideways, slowly and then fast. Or use the arrows.</p>`,
    controls: [
        { key: "ratio", label: "Shape", options: Object.entries(RATIOS).map(([v, n], i) => [v, n, !i]) },
    ],
    onControl(key, v, ctx) {
        if (key === "ratio") {
            look.ratio = v;
            ctx.stage.querySelector(".ui-lg").style.setProperty("--ui-lg-ratio", v);
            ctx.stage.querySelector(".ui-lg").style.width = v === "16 / 10" ? "min(100%, 760px)" : v === "4 / 5" ? "min(100%, 440px)" : "";
        }
        ctx.sync();
    },
    setup({ stage }) {
        asset.start = () => { asset.live?.stop(); asset.live = (0, liquid_gallery_js_1.liquidGallery)(stage.querySelector(".ui-lg"), { ...BASE, ...asset.opts }); };
        asset.start();
    },
    tune: {
        name: "liquid-gallery",
        plain: ["liquid-gallery.css", "liquid-gallery.js"],
        embed: true,
        options: OPTIONS,
        vars: [{ key: "--ui-lg-r", label: "Rounded corners", min: 0, max: 48, step: 2, def: 28, unit: "px" }],
        contentHelp: "Use your own pictures: paste a link or choose a file.",
        content: DEF.flatMap((d, i) => [
            { key: `pic${i + 1}`, label: `Picture ${i + 1}`, type: "image" },
            { key: `title${i + 1}`, label: `Title ${i + 1}`, type: "text", def: d.title, max: 40 },
        ]),
        fill(next, { stage }) {
            content = next;
            const root = stage.querySelector(".ui-lg"), items = mine(content);
            asset.live?.stop();
            root.querySelector(".ui-lg__track").innerHTML = figures(items);
            asset.start();
        },
        // Settings change the running gallery. Nothing restarts.
        rebuild(opts) { asset.opts = opts; asset.live?.set({ ...BASE, ...opts }); },
        code({ opts, vars }) {
            if (vars && vars["--ui-lg-r"])
                look.radius = parseFloat(vars["--ui-lg-r"]);
            else
                look.radius = 28;
            const items = mine(content).map((it, i) => ({ ...it, out: it.file ? it.file : /^components\//.test(it.src) ? `photo-${i + 1}.jpg` : it.src }));
            const list = Object.entries(opts).filter(([k, v]) => v !== liquid_gallery_js_1.GALLERY_DEFAULTS[k]).map(([k, v]) => `${k}: ${v}`);
            const st = look.ratio !== "1 / 1" ? ` style="--ui-lg-ratio: ${look.ratio}"` : "";
            const html = `<!-- Put your own pictures in the src of each <img>. Add or remove <figure> blocks as you like. -->
<div class="ui-lg" aria-label="Gallery"${st}>
  <div class="ui-lg__track">
${figures(items, "out", "    ")}
  </div>
</div>

<script type="module">
  import { liquidGallery } from "./liquid-gallery.js";

  // The liquid glass. Without this line it is still a row of pictures you can swipe through.
  liquidGallery(document.querySelector(".ui-lg")${list.length ? `, { ${list.join(", ")} }` : ""});
</script>`;
            const react = `"use client";

import { LiquidGallery } from "@/components/ux/liquid-gallery/LiquidGallery";

const pictures = [
${items.map((it) => `  { src: "/${it.out.replace(/^\//, "")}", title: ${JSON.stringify(it.title)}, text: ${JSON.stringify(it.text)} },`).join("\n")}
];

export function Gallery() {
  return <LiquidGallery pictures={pictures}${look.ratio !== "1 / 1" ? ` ratio="${look.ratio}"` : ""}${list.length ? ` options={{ ${list.join(", ")} }}` : ""} />;
}`;
            // The paste-anywhere version. The demo photos are served from the library, so the block works as it is.
            const pasted = items.map((it) => ({ ...it, out: it.file ? it.file : /^components\//.test(it.src) ? "https://uipeak.github.io/ui/" + it.src : it.src }));
            const markup = (extra = "") => `<div ${extra ? extra + " " : ""}class="ui-lg" aria-label="Gallery"${st}>\n  <div class="ui-lg__track">\n${figures(pasted, "out", "    ")}\n  </div>\n</div>`;
            return { html, react, markup, init: (el) => `liquidGallery(${el}${list.length ? `, { ${list.join(", ")} }` : ""});` };
        },
    },
    // The card: the gallery pours from one picture to the next by itself, with the drop wandering over it.
    preview(el, play) {
        el.innerHTML = gallery(mine(), "width:min(78%,250px);--ui-lg-r:20px");
        const node = el.firstChild;
        const g = (0, liquid_gallery_js_1.liquidGallery)(node, { ...BASE, lensSize: 90, bounce: 0.5 });
        let t0 = performance.now(), over = false;
        node.addEventListener("pointerenter", () => { over = true; });
        node.addEventListener("pointerleave", () => { over = false; });
        const wander = () => {
            if (!node.isConnected)
                return;
            const t = (performance.now() - t0) / 1000;
            if (!over)
                g.point(0.5 + 0.3 * Math.sin(t * 0.9), 0.45 + 0.22 * Math.sin(t * 1.7));
            requestAnimationFrame(wander);
        };
        wander();
        play(() => { if (!over)
            g.next(); }, 2600);
    },
    notes: {
        problem: [
            "Most galleries slide flat rectangles past each other; nothing about them feels like a material.",
            "Carousels stop dead when you let go, or glide on with a speed you never gave them.",
            "Fancy WebGL galleries usually break the basics: keyboard, screen readers, and working without script.",
        ],
        pattern: [
            "Real pictures in a real swipeable row underneath: it works without the script and is read out properly.",
            "A ridge of liquid glass joins two pictures. It bends both as it passes and catches light along its crest.",
            "The edge wobbles more the faster you move, and fast movement splits colours slightly, like a real lens.",
            "Letting go keeps your speed: it travels as far as that speed would carry it, then settles on a spring with a small overshoot.",
            "A drop of glass follows the pointer on its own spring and magnifies what is under it.",
            "Arrows, dots, arrow keys and swiping. It loops. It can play by itself and waits while you point at it.",
            "With reduced motion it cuts between pictures, with no glass.",
        ],
        limits: [
            "Pictures hosted on another website that does not allow sharing (CORS). It then stays a plain swipeable row.",
            "Long lists of pictures. Each is loaded up front; keep it to about ten.",
        ],
    },
    files: [
        { tab: "HTML", name: "index.html", path: "components/liquid-gallery/example.html" },
        { tab: "CSS", name: "liquid-gallery.css", path: "components/liquid-gallery/liquid-gallery.css" },
        { tab: "JavaScript", name: "liquid-gallery.js", path: "components/liquid-gallery/liquid-gallery.js" },
        { tab: "React", name: "LiquidGallery.tsx", path: "components/liquid-gallery/LiquidGallery.tsx" },
    ],
    codeNote: "No dependencies. Drawn with WebGL 2; without it, it is a plain swipeable row of pictures.",
    options: Object.entries(liquid_gallery_js_1.GALLERY_DEFAULTS).filter(([k]) => k !== "onChange").map(([k, v]) => [k, `<code>${v}</code>`, ""]),
    checklist: [
        [1, "Drag with carried speed, arrows, dots, arrow keys, looping, autoplay."],
        [1, "Works as a plain swipeable row without the script."],
        [1, "Reduced-motion version: a cut."],
        [0, "Frame rate on real phones."],
        [0, "Safari and Firefox."],
    ],
};
exports.default = asset;

};
__defs["components/liquid-gallery/liquid-gallery.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GALLERY_DEFAULTS = void 0;
exports.liquidGallery = liquidGallery;
/**
 * Liquid Gallery: pictures that pour into each other.
 *
 * It starts as a plain row of pictures you can swipe through, so it works before any script runs.
 * The script draws them on one WebGL surface and joins them with a ridge of liquid glass:
 *   - Drag, and a thick glass edge sweeps across. It bends both pictures as it passes, catches the
 *     light along its crest, and wobbles more the faster you move.
 *   - Let go, and the gallery carries on with the speed you gave it, then settles on a picture like a
 *     weight on a spring, with a small overshoot.
 *   - Fast movement splits the colours slightly at the edges, the way a real lens does.
 *   - A drop of glass follows the pointer and magnifies what is under it.
 * Arrow buttons, dots, the keyboard's arrow keys and swiping all work, and it loops.
 * People who ask for reduced motion get a simple cut between pictures.
 *
 * @param {HTMLElement} root  The <div class="ui-lg"> that holds <figure class="ui-lg__slide"> items.
 * @param {Partial<typeof GALLERY_DEFAULTS>} [options]
 * @returns {{ go: (index: number) => void, next: () => void, prev: () => void, set: (o: object) => void, stop: () => void }}
 */
exports.GALLERY_DEFAULTS = {
    liquid: 1, // how thick and lively the glass edge is, 0 to 2
    split: 1, // how much fast movement splits the colours, 0 to 2
    bounce: 0.35, // how much it overshoots when it settles, 0 (none) to 1
    lens: true, // a drop of glass follows the pointer
    lensSize: 150, // its size, px
    autoplay: 0, // seconds between pictures; 0 for off
    onChange: null, // called with the new index
};
const VERT = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uA, uB;
uniform vec2 uFitA, uFitB;   // how each picture is cropped to cover the frame
uniform float uP;            // 0 = all the first picture, 1 = all the second
uniform float uVel;          // speed, pictures per second
uniform float uTime, uAspect, uLiquid, uSplit;
uniform vec4 uLens;          // x, y (0 to 1), strength, radius (in heights)
uniform float uPress;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
vec3 pic(sampler2D t, vec2 uv, vec2 fit, float ca){
  vec2 q = (uv - 0.5) * fit + 0.5; q.y = 1.0 - q.y;
  vec2 s = vec2(ca, 0.0);
  return vec3(texture(t, q - s).r, texture(t, q).g, texture(t, q + s).b);
}
void main(){
  vec2 uv = vUv;
  float speed = min(1.5, abs(uVel));
  // The drop of glass under the pointer: it magnifies, and its rim catches light.
  vec2 dl = (uv - uLens.xy) * vec2(uAspect, 1.0);
  float lr = length(dl), R = uLens.w * (1.0 + 0.25 * uPress);
  float k = clamp(1.0 - lr / R, 0.0, 1.0), dome = k * k * (3.0 - 2.0 * k);
  uv -= dl / vec2(uAspect, 1.0) * dome * (0.32 - 0.14 * uPress) * uLens.z;
  // The glass edge between the two pictures. It sits off screen at rest.
  float amp = sin(clamp(uP, 0.0, 1.0) * 3.14159);
  float sigma = 0.035 + 0.05 * uLiquid;
  float m = sigma * 3.2;
  float wob = ((noise(vec2(uv.y * 2.4, uTime * 0.5)) - 0.5) * (0.1 + 0.2 * speed) + sin(uv.y * 8.0 + uTime * 2.2) * 0.012 * speed) * uLiquid * amp;
  float front = 1.0 + m - uP * (1.0 + 2.0 * m) + wob;
  float d = uv.x - front;
  float ridge = exp(-d * d / (sigma * sigma)) * smoothstep(0.0, 0.08, amp);
  // Light bends towards the crest, so both pictures stretch as the edge passes over them.
  vec2 bend = vec2(-d * ridge * (0.9 + 0.5 * uLiquid), (noise(vec2(uv.y * 3.1 + 7.0, uTime * 0.4)) - 0.5) * ridge * 0.05 * uLiquid);
  float ca = (uVel * 0.006 + ridge * 0.008 * sign(d)) * uSplit + dome * 0.003 * uLens.z;
  // Each picture slides a little as it comes and goes, which gives the pair some depth.
  vec3 a = pic(uA, uv + bend + vec2(uP * 0.08, 0.0), uFitA, ca);
  vec3 b = pic(uB, uv + bend - vec2((1.0 - uP) * 0.08, 0.0), uFitB, ca);
  vec3 col = mix(a, b, smoothstep(-sigma * 0.3, sigma * 0.3, d));
  // The crest: a bright line on the side facing the light, a soft shade on the other.
  float hi = exp(-pow((d + sigma * 0.42) / (sigma * 0.3), 2.0));
  float lo = exp(-pow((d - sigma * 0.6) / (sigma * 0.45), 2.0));
  float live = smoothstep(0.0, 0.08, amp) * min(1.0, uLiquid * 2.0);
  col += hi * 0.2 * live; col *= 1.0 - lo * 0.16 * live;
  // The drop's rim and a small glint.
  float rim = smoothstep(R * 0.8, R * 0.97, lr) * smoothstep(R * 1.02, R * 0.97, lr);
  vec2 g = dl - vec2(-R * 0.38, R * 0.4);
  col += (rim * 0.12 + exp(-dot(g, g) / (R * R * 0.02)) * 0.16) * uLens.z;
  o = vec4(col, 1.0);
}`;
function liquidGallery(root, options = {}) {
    const opt = { ...exports.GALLERY_DEFAULTS, ...options };
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const track = root.querySelector(".ui-lg__track");
    const slides = [...root.querySelectorAll(".ui-lg__slide")];
    const n = slides.length;
    const uid = "ui-lg-" + Math.random().toString(36).slice(2, 7);
    const noop = { go() { }, next() { }, prev() { }, set() { }, stop() { } };
    if (!track || n < 2)
        return noop;
    const canvas = document.createElement("canvas");
    canvas.className = "ui-lg__canvas";
    canvas.setAttribute("aria-hidden", "true");
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: "high-performance" });
    if (!gl)
        return noop;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.warn("liquid gallery:", gl.getShaderInfoLog(s));
            return noop;
        }
        gl.attachShader(prog, s);
    }
    gl.bindAttribLocation(prog, 0, "aPos");
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const U = Object.fromEntries(["uA", "uB", "uFitA", "uFitB", "uP", "uVel", "uTime", "uAspect", "uLiquid", "uSplit", "uLens", "uPress"].map((k) => [k, gl.getUniformLocation(prog, k)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // ---------- pictures ----------
    // Each picture is loaded again in a way the graphics chip is allowed to read. Pictures from another
    // website need that website's permission (CORS); without it the gallery stays a plain swipeable row.
    const pics = slides.map(() => ({ tex: null, ratio: 1 }));
    let ready = 0, live = false, alive = true;
    function upload(i, img) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
        if (pics[i].tex)
            gl.deleteTexture(pics[i].tex);
        pics[i] = { tex, ratio: img.naturalWidth / img.naturalHeight };
    }
    function load(i) {
        let src = slides[i].querySelector("img")?.currentSrc || slides[i].querySelector("img")?.src;
        if (!src)
            return;
        // Local copy: from file:// a browser will not let WebGL read a picture file, so use the packed copy in local-files.js.
        if (location.protocol === "file:" && globalThis.LOCAL_FILES)
            src = globalThis.LOCAL_FILES[src.split("/").pop()] || src;
        const img = new Image();
        if (!/^(data|blob):/.test(src))
            img.crossOrigin = "anonymous";
        img.onload = () => { if (!alive)
            return; try {
            upload(i, img);
        }
        catch (e) {
            return;
        } if (++ready === n)
            start();
        else if (live)
            run(); };
        img.src = src;
    }
    // ---------- controls, built once the pictures are in ----------
    const ui = document.createElement("div");
    ui.className = "ui-lg__ui";
    const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>';
    ui.innerHTML = `<div class="ui-lg__cap" aria-live="polite"></div>` +
        `<button class="ui-lg__nav" data-dir="-1" type="button" aria-label="Previous picture" aria-controls="${uid}">${ARROW}</button>` +
        `<button class="ui-lg__nav" data-dir="1" type="button" aria-label="Next picture" aria-controls="${uid}">${ARROW}</button>` +
        `<div class="ui-lg__dots" role="group" aria-label="Choose a picture">${slides.map((_, i) => `<button type="button" data-i="${i}" aria-label="Picture ${i + 1} of ${n}"></button>`).join("")}</div>`;
    const cap = ui.querySelector(".ui-lg__cap"), dots = [...ui.querySelectorAll(".ui-lg__dots button")];
    // ---------- motion: a position in pictures, pulled to its target by a spring ----------
    let x = 0, v = 0, target = 0, frame = 0, last = 0, clock = 0, shown = -1, W = 0, H = 0, autoTimer = 0;
    const drag = { on: false, id: 0, sx: 0, sy: 0, x0: 0, lx: 0, lt: 0, v: 0, moved: false };
    const lens = { x: 0.5, y: 0.5, vx: 0, vy: 0, tx: 0.5, ty: 0.5, s: 0, on: false, press: 0 };
    const mod = (a) => ((a % n) + n) % n;
    function size() {
        const r = root.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
        W = Math.max(1, Math.round(r.width * dpr));
        H = Math.max(1, Math.round(r.height * dpr));
        if (canvas.width !== W || canvas.height !== H) {
            canvas.width = W;
            canvas.height = H;
        }
    }
    function announce() {
        const i = mod(Math.round(target));
        if (i === shown)
            return;
        shown = i;
        const fc = slides[i].querySelector("figcaption");
        cap.innerHTML = fc ? fc.innerHTML : "";
        cap.removeAttribute("data-in");
        void cap.offsetWidth;
        cap.setAttribute("data-in", "");
        dots.forEach((d, j) => d.setAttribute("aria-current", String(j === i)));
        slides.forEach((s, j) => s.toggleAttribute("data-active", j === i));
        opt.onChange?.(i);
    }
    const fit = (ratio, frameRatio) => [Math.min(1, frameRatio / ratio), Math.min(1, ratio / frameRatio)];
    function draw(now) {
        frame = 0;
        if (!alive || !live)
            return;
        const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000 || 0.016));
        last = now;
        clock += dt;
        if (!drag.on) {
            if (calm.matches) {
                x = target;
                v = 0;
            }
            else {
                // In small slices, so it feels the same at 60 and 120 frames a second.
                const kS = 95, c = 2 * (1 - 0.42 * Math.min(1, Math.max(0, opt.bounce))) * Math.sqrt(kS);
                for (let m = Math.ceil(dt / 0.004), h = dt / m, i = 0; i < m; i++) {
                    v += ((target - x) * kS - v * c) * h;
                    x += v * h;
                }
                if (Math.abs(target - x) < 0.0004 && Math.abs(v) < 0.002) {
                    x = target;
                    v = 0;
                }
            }
        }
        else {
            v += (drag.v - v) * Math.min(1, dt * 18);
            drag.v *= Math.exp(-dt * 10);
        }
        // The drop follows the pointer on its own spring.
        for (let m = Math.ceil(dt / 0.004), h = dt / m, i = 0; i < m; i++) {
            lens.vx += ((lens.tx - lens.x) * 170 - lens.vx * 19) * h;
            lens.vy += ((lens.ty - lens.y) * 170 - lens.vy * 19) * h;
            lens.x += lens.vx * h;
            lens.y += lens.vy * h;
        }
        const wantLens = lens.on && opt.lens && !calm.matches ? 1 : 0;
        lens.s += (wantLens - lens.s) * (1 - Math.exp(-dt * 7));
        lens.press += ((drag.on ? 1 : 0) - lens.press) * (1 - Math.exp(-dt * 10));
        const base = Math.floor(x), p = x - base, A = pics[mod(base)], B = pics[mod(base + 1)], ratio = W / H;
        gl.viewport(0, 0, W, H);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, A.tex);
        gl.uniform1i(U.uA, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, B.tex);
        gl.uniform1i(U.uB, 1);
        gl.uniform2f(U.uFitA, ...fit(A.ratio, ratio));
        gl.uniform2f(U.uFitB, ...fit(B.ratio, ratio));
        gl.uniform1f(U.uP, p);
        gl.uniform1f(U.uVel, v);
        gl.uniform1f(U.uTime, clock);
        gl.uniform1f(U.uAspect, ratio);
        gl.uniform1f(U.uLiquid, calm.matches ? 0 : Math.max(0, opt.liquid));
        gl.uniform1f(U.uSplit, calm.matches ? 0 : Math.max(0, opt.split));
        gl.uniform4f(U.uLens, lens.x, 1 - lens.y, lens.s, Math.max(40, opt.lensSize) / 2 / (H / Math.min(2, devicePixelRatio || 1)));
        gl.uniform1f(U.uPress, lens.press);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const moving = drag.on || x !== target || Math.abs(v) > 0.002 || Math.abs(lens.s - wantLens) > 0.004 || lens.s > 0.004 && (Math.abs(lens.vx) + Math.abs(lens.vy) > 0.002 || Math.abs(lens.tx - lens.x) + Math.abs(lens.ty - lens.y) > 0.0005) || lens.press > 0.004;
        if (moving)
            frame = requestAnimationFrame(draw);
    }
    const run = () => { if (!frame && alive && live) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
    } };
    function go(i, dir) {
        // The shortest way round, unless a direction is given.
        const cur = Math.round(target);
        let delta = mod(i) - mod(cur);
        if (dir) {
            if (dir > 0 && delta <= 0)
                delta += n;
            if (dir < 0 && delta >= 0)
                delta -= n;
        }
        else if (Math.abs(delta) > n / 2)
            delta -= Math.sign(delta) * n;
        target = cur + delta;
        announce();
        run();
        auto();
    }
    const step = (d) => { target = Math.round(target) + d; announce(); run(); auto(); };
    function auto() {
        clearTimeout(autoTimer);
        if (opt.autoplay > 0 && !calm.matches)
            autoTimer = setTimeout(() => { if (!drag.on && !root.matches(":hover, :focus-within") && root.isConnected)
                step(1);
            else
                auto(); }, opt.autoplay * 1000);
    }
    // ---------- pointer and keys ----------
    const rel = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width]; };
    const onDown = (e) => {
        if (e.button !== 0 || e.target.closest("button, a"))
            return;
        const [px] = rel(e);
        Object.assign(drag, { on: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, lx: px, lt: e.timeStamp, v: 0, moved: false });
        target = x;
        v = 0;
        root.setAttribute("data-dragging", "");
        run();
    };
    const onMove = (e) => {
        const [px, py, w] = rel(e);
        if (e.pointerType !== "touch") {
            lens.tx = px;
            lens.ty = py;
            if (!lens.on) {
                lens.x = px;
                lens.y = py;
                lens.vx = lens.vy = 0;
            }
            lens.on = px >= 0 && px <= 1 && py >= 0 && py <= 1;
        }
        if (drag.on && e.pointerId === drag.id) {
            const dx = e.clientX - drag.sx;
            if (!drag.moved && Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(e.clientY - drag.sy)) {
                drag.moved = true;
                try {
                    root.setPointerCapture(e.pointerId);
                }
                catch (err) { }
            }
            if (drag.moved) {
                x = drag.x0 - dx / w;
                const d = Math.max(4, e.timeStamp - drag.lt) / 1000;
                drag.v += (-(px - drag.lx) / d - drag.v) * 0.5;
                drag.lx = px;
                drag.lt = e.timeStamp;
            }
        }
        run();
    };
    const onUp = (e) => {
        if (!drag.on || e.pointerId !== drag.id)
            return;
        drag.on = false;
        root.removeAttribute("data-dragging");
        if (drag.moved) {
            // It carries on with the speed it was given, as far as that speed would take it, then settles.
            const carry = Math.max(-1, Math.min(1, drag.v * 0.2));
            v = Math.max(-6, Math.min(6, drag.v));
            target = Math.round(x + carry);
            announce();
            auto();
        }
        else
            target = Math.round(x);
        run();
    };
    const onLeave = () => { lens.on = false; run(); };
    const onClick = (e) => {
        const nav = e.target.closest(".ui-lg__nav"), dot = e.target.closest(".ui-lg__dots button");
        if (nav)
            step(+nav.dataset.dir);
        else if (dot)
            go(+dot.dataset.i);
    };
    const onKey = (e) => {
        if (e.key === "ArrowRight") {
            e.preventDefault();
            step(1);
        }
        else if (e.key === "ArrowLeft") {
            e.preventDefault();
            step(-1);
        }
    };
    const ro = new ResizeObserver(() => { size(); run(); });
    const lost = (e) => { e.preventDefault(); stop(); };
    function start() {
        live = true;
        root.id = root.id || uid;
        root.setAttribute("data-live", "");
        root.setAttribute("role", "region");
        root.setAttribute("aria-roledescription", "carousel");
        if (!root.hasAttribute("aria-label"))
            root.setAttribute("aria-label", "Gallery");
        root.tabIndex = 0;
        root.append(canvas, ui);
        root.addEventListener("pointerdown", onDown);
        root.addEventListener("pointermove", onMove);
        root.addEventListener("pointerup", onUp);
        root.addEventListener("pointercancel", onUp);
        root.addEventListener("pointerleave", onLeave);
        root.addEventListener("click", onClick);
        root.addEventListener("keydown", onKey);
        canvas.addEventListener("webglcontextlost", lost);
        ro.observe(root);
        // Start on the picture the plain row was showing.
        x = target = Math.max(0, Math.min(n - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
        size();
        announce();
        run();
        auto();
    }
    function stop() {
        if (!alive)
            return;
        alive = false;
        live = false;
        cancelAnimationFrame(frame);
        clearTimeout(autoTimer);
        ro.disconnect();
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerup", onUp);
        root.removeEventListener("pointercancel", onUp);
        root.removeEventListener("pointerleave", onLeave);
        root.removeEventListener("click", onClick);
        root.removeEventListener("keydown", onKey);
        canvas.remove();
        ui.remove();
        ["data-live", "data-dragging", "aria-roledescription"].forEach((a) => root.removeAttribute(a));
        slides.forEach((s) => s.removeAttribute("data-active"));
        pics.forEach((p) => p.tex && gl.deleteTexture(p.tex));
    }
    slides.forEach((_, i) => load(i));
    return {
        go: (i) => live && go(i), next: () => live && step(1), prev: () => live && step(-1),
        set(next) { Object.assign(opt, next); auto(); run(); },
        // Reads a picture again after its src has changed.
        reload(i) { if (i == null)
            slides.forEach((_, j) => load(j));
        else
            load(i); },
        // For demos: act as a pointer at a place in the frame (0 to 1), or null to leave.
        point(px, py) { if (px == null)
            lens.on = false;
        else {
            if (!lens.on) {
                lens.x = px;
                lens.y = py;
            }
            lens.tx = px;
            lens.ty = py;
            lens.on = true;
        } run(); },
        stop,
    };
}

};
__defs["layout.js"] = function (module, exports, require) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// UI Peak site layout: category filters, the result count, the clear button and Pro badges
// on the library's own page (uipeak.github.io/ui). Inside uipeak.io, embed.js does this instead.
const access_js_1 = require("./access.js");
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
if (!document.documentElement.dataset.embed)
    start();
function start() {
    const q = $("#q"), chips = $(".chips"), clearX = $(".search__x");
    const cards = $$("#grid .card");
    let category = "All";
    cards.forEach((card) => {
        const link = $("h3 a", card), id = link.hash.slice(1);
        card.dataset.id = id;
        card.dataset.category = $(".asset-cat", card).textContent.trim();
        if (access_js_1.UIPeakAccess.isPremium(id)) {
            const pro = Object.assign(document.createElement("span"), { className: "pro", textContent: "Pro", title: "Premium component" });
            $(".asset-body", card).append(pro);
        }
    });
    const categories = ["All", ...new Set(cards.map((c) => c.dataset.category))];
    function words() { return q.value.toLowerCase().trim().split(/\s+/).filter(Boolean); }
    function render() {
        const w = words();
        const matchesSearch = (c) => w.every((x) => c.dataset.words.includes(x));
        let shown = 0;
        cards.forEach((c) => {
            const hit = matchesSearch(c) && (category === "All" || c.dataset.category === category);
            c.hidden = !hit;
            if (hit)
                shown++;
        });
        $("#none").hidden = shown > 0;
        $("#shown").textContent = shown;
        clearX.hidden = !q.value;
        const counts = { All: 0 };
        cards.filter(matchesSearch).forEach((c) => { counts.All++; counts[c.dataset.category] = (counts[c.dataset.category] || 0) + 1; });
        chips.innerHTML = categories.map((c) => `<button type="button" role="radio" aria-checked="${c === category}" data-c="${c}">${c} <small>${counts[c] || 0}</small></button>`).join("");
    }
    q.addEventListener("input", () => setTimeout(render)); // after the library's own search
    q.addEventListener("keydown", (e) => { if (e.key === "Escape") {
        q.value = "";
        q.dispatchEvent(new Event("input"));
    } });
    chips.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-c]");
        if (!b)
            return;
        category = b.dataset.c;
        render();
        $(`button[data-c="${category}"]`, chips)?.focus();
    });
    chips.addEventListener("keydown", (e) => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (!d)
            return;
        e.preventDefault();
        category = categories[(categories.indexOf(category) + d + categories.length) % categories.length];
        render();
        $(`button[data-c="${category}"]`, chips)?.focus();
    });
    clearX.addEventListener("click", () => { q.value = ""; q.dispatchEvent(new Event("input")); q.focus(); });
    $("#clear").addEventListener("click", () => { category = "All"; setTimeout(render); });
    // Pro badge next to a premium component's name on its page.
    const mark = () => {
        const view = $$('[id^="view-"]').find((v) => !v.hidden && v.id !== "view-library");
        if (!view)
            return;
        const id = view.id.slice(5), h1 = $("h1", view);
        let badge = $(".play__bar .pro", view);
        const premium = access_js_1.UIPeakAccess.isPremium(id, view);
        if (premium && !badge)
            h1.after(Object.assign(document.createElement("span"), { className: "pro", textContent: "Pro", title: "Premium component" }));
        if (!premium && badge)
            badge.remove();
    };
    addEventListener("hashchange", () => setTimeout(mark));
    addEventListener("click", (e) => { if (e.target.closest(".ctrls"))
        setTimeout(mark); });
    // Premium Copy code: ask the access module, otherwise send people to early access on uipeak.io.
    addEventListener("click", async (e) => {
        const btn = e.target.closest?.(".copy-code");
        if (!btn || btn.dataset.allowed)
            return;
        const view = btn.closest('[id^="view-"]'), id = view.id.slice(5);
        if (!access_js_1.UIPeakAccess.isPremium(id, view))
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (await access_js_1.UIPeakAccess.canCopy(id)) {
            btn.dataset.allowed = "1";
            btn.click();
            delete btn.dataset.allowed;
        }
        else
            location.href = "https://uipeak.io/";
    }, true);
    render();
    mark();
}

};
try { __req("embed.js"); } catch (e) { console.error(e); }
try { __req("site.js"); } catch (e) { console.error(e); }
try { __req("layout.js"); } catch (e) { console.error(e); }
})();
