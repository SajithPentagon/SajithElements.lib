import { liquidGallery, GALLERY_DEFAULTS } from "./liquid-gallery.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const HERE = "components/magnetic-smear/";   // the demo borrows the three photos already in the library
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
const figures = (items, key = "show", pad = "") => items.map((it) =>
  `${pad}<figure class="ui-lg__slide">\n${pad}  <img src="${esc(it[key])}" alt="${esc(it.title)}">\n${pad}  <figcaption><b>${esc(it.title)}</b>${it.text ? `<span>${esc(it.text)}</span>` : ""}</figcaption>\n${pad}</figure>`).join("\n");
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
    if (key === "ratio") { look.ratio = v; ctx.stage.querySelector(".ui-lg").style.setProperty("--ui-lg-ratio", v); ctx.stage.querySelector(".ui-lg").style.width = v === "16 / 10" ? "min(100%, 760px)" : v === "4 / 5" ? "min(100%, 440px)" : ""; }
    ctx.sync();
  },
  setup({ stage }) {
    asset.start = () => { asset.live?.stop(); asset.live = liquidGallery(stage.querySelector(".ui-lg"), { ...BASE, ...asset.opts }); };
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
      if (vars && vars["--ui-lg-r"]) look.radius = parseFloat(vars["--ui-lg-r"]); else look.radius = 28;
      const items = mine(content).map((it, i) => ({ ...it, out: it.file ? it.file : /^components\//.test(it.src) ? `photo-${i + 1}.jpg` : it.src }));
      const list = Object.entries(opts).filter(([k, v]) => v !== GALLERY_DEFAULTS[k]).map(([k, v]) => `${k}: ${v}`);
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
    const g = liquidGallery(node, { ...BASE, lensSize: 90, bounce: 0.5 });
    let t0 = performance.now(), over = false;
    node.addEventListener("pointerenter", () => { over = true; });
    node.addEventListener("pointerleave", () => { over = false; });
    const wander = () => {
      if (!node.isConnected) return;
      const t = (performance.now() - t0) / 1000;
      if (!over) g.point(0.5 + 0.3 * Math.sin(t * 0.9), 0.45 + 0.22 * Math.sin(t * 1.7));
      requestAnimationFrame(wander);
    };
    wander();
    play(() => { if (!over) g.next(); }, 2600);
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
  options: Object.entries(GALLERY_DEFAULTS).filter(([k]) => k !== "onChange").map(([k, v]) => [k, `<code>${v}</code>`, ""]),
  checklist: [
    [1, "Drag with carried speed, arrows, dots, arrow keys, looping, autoplay."],
    [1, "Works as a plain swipeable row without the script."],
    [1, "Reduced-motion version: a cut."],
    [0, "Frame rate on real phones."],
    [0, "Safari and Firefox."],
  ],
};
export default asset;
