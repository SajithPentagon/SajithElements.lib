// UI Peak site layout: category filters, the result count, the clear button and Pro badges
// on the library's own page (uipeak.github.io/ui). Inside uipeak.io, embed.js does this instead.
import { UIPeakAccess } from "./access.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

if (!document.documentElement.dataset.embed) start();

function start() {
  const q = $("#q"), chips = $(".chips"), clearX = $(".search__x");
  const cards = $$("#grid .card");
  let category = "All";

  cards.forEach((card) => {
    const link = $("h3 a", card), id = link.hash.slice(1);
    card.dataset.id = id;
    card.dataset.category = $(".asset-cat", card).textContent.trim();
    if (UIPeakAccess.isPremium(id)) {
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
      if (hit) shown++;
    });
    $("#none").hidden = shown > 0;
    $("#shown").textContent = shown;
    clearX.hidden = !q.value;
    const counts = { All: 0 };
    cards.filter(matchesSearch).forEach((c) => { counts.All++; counts[c.dataset.category] = (counts[c.dataset.category] || 0) + 1; });
    chips.innerHTML = categories.map((c) =>
      `<button type="button" role="radio" aria-checked="${c === category}" data-c="${c}">${c} <small>${counts[c] || 0}</small></button>`).join("");
  }

  q.addEventListener("input", () => setTimeout(render));          // after the library's own search
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { q.value = ""; q.dispatchEvent(new Event("input")); } });
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-c]");
    if (!b) return;
    category = b.dataset.c;
    render();
    $(`button[data-c="${category}"]`, chips)?.focus();
  });
  chips.addEventListener("keydown", (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!d) return;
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
    if (!view) return;
    const id = view.id.slice(5), h1 = $("h1", view);
    let badge = $(".play__bar .pro", view);
    const premium = UIPeakAccess.isPremium(id, view);
    if (premium && !badge) h1.after(Object.assign(document.createElement("span"), { className: "pro", textContent: "Pro", title: "Premium component" }));
    if (!premium && badge) badge.remove();
  };
  addEventListener("hashchange", () => setTimeout(mark));
  addEventListener("click", (e) => { if (e.target.closest(".ctrls")) setTimeout(mark); });

  // Premium Copy code: ask the access module, otherwise send people to early access on uipeak.io.
  addEventListener("click", async (e) => {
    const btn = e.target.closest?.(".copy-code");
    if (!btn || btn.dataset.allowed) return;
    const view = btn.closest('[id^="view-"]'), id = view.id.slice(5);
    if (!UIPeakAccess.isPremium(id, view)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (await UIPeakAccess.canCopy(id)) { btn.dataset.allowed = "1"; btn.click(); delete btn.dataset.allowed; }
    else location.href = "https://uipeak.io/";
  }, true);

  render(); mark();
}
