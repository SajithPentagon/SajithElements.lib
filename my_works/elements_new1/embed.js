// Lets the UI Peak website show this library inside its own layout.
//   ?embed=grid         the component grid only, in the site's card style
//   ?embed=page#<id>    one component page: preview, controls, Copy code
// Without ?embed the library works as before.
import { UIPeakAccess } from "./access.js";
import { loadCopies, copyMinimum, short } from "./copies.js";

const mode = new URLSearchParams(location.search).get("embed");
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const tell = (type, data = {}) => { if (parent !== window) parent.postMessage({ type: "uipeak:" + type, ...data }, "*"); };
const pro = () => Object.assign(document.createElement("span"), { className: "pro", textContent: "Pro", title: "Premium component" });
// A premium component that is free for a limited time gets a badge saying until when.
const free = (id, long) => Object.assign(document.createElement("span"), { className: "pro pro--free", textContent: long ? "Free for a limited time" : "Limited time", title: "Normally a Pro component. Free to copy for a limited time." });
const freeNow = (id) => !!(UIPeakAccess.freeNow && UIPeakAccess.freeNow(id));

// Like and share on each card.
// Likes are remembered in this browser. Every like, unlike and share is also reported to the website
// ("uipeak:track"), which can store it privately. Nothing is counted or shown publicly.
const SITE = "https://uipeak.io";
const LIKED = "uipeak:liked";
const liked = new Set((() => { try { return JSON.parse(localStorage.getItem(LIKED) || "[]"); } catch { return []; } })());
const saveLiked = () => { try { localStorage.setItem(LIKED, JSON.stringify([...liked])); } catch {} };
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
  for (const ev of ["click", "pointerdown"]) box.addEventListener(ev, (e) => e.stopPropagation());
  like.addEventListener("click", () => {
    const on = !liked.has(item.id);
    on ? liked.add(item.id) : liked.delete(item.id);
    saveLiked();
    like.setAttribute("aria-pressed", String(on));
    if (on) { like.classList.remove("pop"); void like.offsetWidth; like.classList.add("pop"); }
    tell("track", { event: on ? "like" : "unlike", id: item.id });
  });
  share.addEventListener("click", async () => {
    const url = shareUrl(item.id), title = `${item.name} · UI Peak`;
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title, url }); tell("track", { event: "share", id: item.id, via: "system" }); return; }
      catch (err) { if (err?.name === "AbortError") return; }   // cancelled, or not allowed here: fall back to copying
    }
    try { await navigator.clipboard.writeText(url); say("Link copied"); tell("track", { event: "share", id: item.id, via: "copy" }); }
    catch { tell("share", { id: item.id, url, title }); }    // the website copies it instead
  });
  $(".asset-prev", card).append(box);
}

// How many times each component has been copied, as a quiet line under its name.
// The numbers are real (see copies.js) and refresh every two minutes while the grid is on screen.
// A component below the minimum in waitlist.json shows no line yet, rather than a small number.
const COPY_ICON = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.25" y="5.25" width="8" height="8" rx="2"/><path d="M10.75 5.25V4.5a1.75 1.75 0 0 0-1.75-1.75H4.5A1.75 1.75 0 0 0 2.75 4.5V9a1.75 1.75 0 0 0 1.75 1.75h.75"/></svg>`;
const copyLines = new Map();   // kept apart from the items, which are posted to the website and must stay plain data
function copiesLine(card, item) {
  const line = document.createElement("p");
  line.className = "asset-copies";
  line.dataset.empty = "";
  line.innerHTML = `${COPY_ICON}<span></span>`;
  $(".asset-body", card).after(line);
  copyLines.set(item.id, line);
}
async function showCopies(items) {
  const min = await copyMinimum();
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0;
  const paint = (copies) => {
    // Once any card shows a count, every card keeps the line's space, so names stay level across a row.
    document.documentElement.toggleAttribute("data-copies", items.some((i) => (Number(copies[i.id]) || 0) >= min));
    for (const item of items) {
      const n = Math.max(0, Math.floor(Number(copies[item.id]) || 0)), line = copyLines.get(item.id), text = $("span", line);
      if (n < min) { line.dataset.empty = ""; continue; }
      const label = `${short(n)} ${n === 1 ? "copy" : "copies"}`;
      if (text.textContent === label) continue;
      const first = "empty" in line.dataset;
      text.textContent = label;
      delete line.dataset.empty;
      line.title = `Code copied ${n.toLocaleString("en-US")} ${n === 1 ? "time" : "times"}`;
      line.setAttribute("aria-label", line.title);
      if (!first && !calm.matches) { line.classList.remove("tick"); void line.offsetWidth; line.classList.add("tick"); }
    }
    tell("height", { height: Math.ceil($("#view-library").getBoundingClientRect().height) });
  };
  const load = async () => {
    clearTimeout(timer);
    if (!document.hidden) { const copies = await loadCopies(); if (copies) paint(copies); }
    timer = setTimeout(load, 120000);
  };
  addEventListener("visibilitychange", () => { if (!document.hidden) load(); });
  load();
}

// The website's theme. It arrives in the address (?theme=dark) and again whenever someone flips it ("uipeak:theme").
function setTheme(v) {
  v = v === "dark" ? "dark" : "light";
  document.documentElement.dataset.site = v;
  document.documentElement.style.colorScheme = v;
  const btn = $(`[data-ctl="site"] button[data-v="${v}"]`);
  if (btn) btn.click(); else document.body.dataset.theme = v;
}

if (mode) {
  document.documentElement.dataset.embed = mode;
  const first = new URLSearchParams(location.search).get("theme");
  addEventListener("message", (e) => { const m = e.data || {}; if (m.type === "uipeak:theme") setTheme(m.theme); });
  addEventListener("load", () => { if (first) setTheme(first); (mode === "page" ? page : grid)(); });
}

function grid() {
  const cards = $$("#grid .card");
  const items = cards.map((card) => {
    const link = $("h3 a", card), id = link.hash.slice(1), premium = UIPeakAccess.isPremium(id);
    card.dataset.id = id;
    card.dataset.category = $(".asset-cat", card).textContent.trim();
    if (premium) $(".asset-body", card).append(pro()); else if (freeNow(id)) $(".asset-body", card).append(free(id));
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
    q.dispatchEvent(new Event("input"));                    // the library's own search does the matching
    let shown = 0;
    cards.forEach((c) => {
      if (category !== "All" && c.dataset.category !== category) c.hidden = true;
      if (!c.hidden) shown++;
    });
    $("#none").hidden = shown > 0;
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const counts = { All: 0 };
    cards.forEach((c) => {
      if (!words.every((w) => c.dataset.words.includes(w))) return;
      counts.All++; counts[c.dataset.category] = (counts[c.dataset.category] || 0) + 1;
    });
    tell("count", { shown, total: cards.length, counts });
  }
  addEventListener("message", (e) => {
    const m = e.data || {};
    if (m.type === "uipeak:search") { query = String(m.query || ""); category = m.category || "All"; filter(); }
  });
  $("#clear")?.addEventListener("click", () => { query = ""; category = "All"; tell("clear"); filter(); });

  // A card opens its page on the website, not inside this frame.
  addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (!ids.has(id)) return;
    tell("open", { id });
    history.replaceState(null, "", location.pathname + location.search);
    dispatchEvent(new HashChangeEvent("hashchange"));       // lets the library go back to its grid
  });
  addEventListener("keydown", (e) => {
    if (e.key === "/" && !e.target.closest("input, textarea, [contenteditable]")) { e.preventDefault(); e.stopImmediatePropagation(); tell("focus-search"); }
  }, true);

  const size = () => tell("height", { height: Math.ceil($("#view-library").getBoundingClientRect().height) });
  new ResizeObserver(size).observe($("#view-library"));
  tell("ready", { items });
  filter(); size();
}

function page() {
  const id = location.hash.slice(1);
  const view = document.getElementById("view-" + id);
  if (!view) { tell("missing", { id }); return; }
  const title = $("h1", view), badge = pro();
  const mark = () => { const p = UIPeakAccess.isPremium(id, view); if (p && !badge.isConnected) title.after(badge); if (!p) badge.remove(); return p; };
  mark();
  if (freeNow(id)) title.after(free(id, true));
  view.addEventListener("click", () => setTimeout(mark), true);

  // Premium: Copy code asks the access module first. Free: nothing changes.
  let allowed = false;
  view.addEventListener("click", async (e) => {
    const btn = e.target.closest?.(".copy-code");
    if (!btn || allowed || !UIPeakAccess.isPremium(id, view)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (await UIPeakAccess.canCopy(id)) { allowed = true; btn.click(); allowed = false; }
    else tell("premium", { id, name: title.textContent.trim() });
  }, true);

  // "Back" returns to the website's library.
  addEventListener("hashchange", () => {
    if (location.hash.slice(1) === id) return;
    tell("back");
    history.replaceState(null, "", location.pathname + location.search + "#" + id);
    dispatchEvent(new HashChangeEvent("hashchange"));
  });
  tell("ready", { id, name: title.textContent.trim(), premium: mark() });
}
