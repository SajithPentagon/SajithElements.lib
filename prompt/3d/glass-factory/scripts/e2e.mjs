// End-to-end test: opens the running app (npm run dev) in Chrome, checks for console errors,
// fast-forwards the simulation while auditing for overlapping / floating products, verifies every
// production stage advanced, exercises each camera mode and saves screenshots to test-output/.
//   node scripts/e2e.mjs [url]      (default http://localhost:5180/)
import puppeteer from "puppeteer-core";
import fs from "node:fs";
import path from "node:path";

const URL = process.argv[2] || "http://localhost:5180/";
const OUT = path.resolve("test-output");
fs.mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME_PATH || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => fs.existsSync(p));

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--window-size=1600,900"],
  defaultViewport: { width: 1600, height: 900 },
});
const page = await browser.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(String(e)));

const t0 = Date.now();
await page.goto(URL + (URL.includes("?") ? "&" : "?") + "capture&quality=high", { waitUntil: "load" });
await page.waitForFunction(() => window.__factory?.ready, { timeout: 180000 });
check("app loads and prewarms", true, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
await sleep(1500);
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, `${name}.png`) }); };
await shot("01-overview");

// ---- production stages (fast-forward in page, audit every simulated second)
const stage = await page.evaluate(() => {
  const { sim, stations } = window.__factory;
  const before = { ...sim.stats, formedLog: undefined };
  const issues = new Set();
  let maxLine = 0, sawHot = false, sawCool = false, sawLabel = false, sawRobotCarry = false, sawWrapping = false, sawForklift = false, sawTruckMove = false;
  const truckStates = new Set();
  for (let i = 0; i < 600; i++) {
    sim.prewarm(1, 1 / 30);
    for (const s of sim.audit()) issues.add(s);
    maxLine = Math.max(maxLine, sim.mainLine.items.length);
    for (const b of sim.mainLine.items) {
      if (b.heat > 0.9 && b.s < sim.paths.S.lehr0) sawHot = true;
      if (b.heat < 0.02 && b.s > sim.paths.S.lehr1) sawCool = true;
      if (b.label > 0.99) sawLabel = true;
    }
    if (stations.packing.robot.held.length === 3) sawRobotCarry = true;
    if (stations.palletising.palletLine.items.some((p) => p.wrapT > 0 && !p.wrapped)) sawWrapping = true;
    if (stations.shipping.carried) sawForklift = true;
    for (const t of stations.shipping.trucks) { truckStates.add(t.state); if (t.state === "leaving" || t.state === "arriving") sawTruckMove = true; }
  }
  const after = { ...sim.stats, formedLog: undefined };
  return { before, after, issues: [...issues].slice(0, 20), maxLine, sawHot, sawCool, sawLabel, sawRobotCarry, sawWrapping, sawForklift, sawTruckMove, truckStates: [...truckStates], active: sim.bottles.active.size };
});
const d = (k) => stage.after[k] - stage.before[k];
check("A/B furnace + IS forming produce bottles", d("formed") > 450, `${d("formed")} formed in 600 s (expected ≈514)`);
check("B hot orange bottles leave the moulds", stage.sawHot);
check("C lehr cools bottles to clear glass", stage.sawCool);
check("D inspection rejects defects to the cullet bin", d("rejected") > 10, `${d("rejected")} rejected`);
check("E labeller wraps a full label", stage.sawLabel);
check("F robot packs bottles into cartons", d("packed") > 400 && stage.sawRobotCarry, `${d("packed")} packed, ${d("cartons")} cartons sealed`);
check("G palletising + stretch wrapping", d("pallets") >= 5 && stage.sawWrapping, `${d("pallets")} pallets wrapped`);
check("H forklift loads trucks; trucks depart and arrive", stage.sawForklift && d("trucks") >= 1 && stage.sawTruckMove, `${d("trucks")} trucks shipped, states seen: ${stage.truckStates.join(", ")}`);
check("no overlapping / floating products", stage.issues.length === 0, stage.issues.join("; "));
check("bottle pool stays bounded", stage.active < 470, `${stage.active} active bottles`);

// ---- camera modes + section focus screenshots
const keys = ["furnace", "forming", "lehr", "inspection", "labeller", "packing", "palletising", "shipping"];
for (let i = 0; i < keys.length; i++) {
  await page.evaluate((k) => window.__factory.director.focus(k), keys[i]);
  await sleep(2600);
  await shot(`${String(i + 2).padStart(2, "0")}-${keys[i]}`);
}
await page.evaluate(() => window.__factory.ui.setMode("follow"));
await sleep(3500);
await shot("10-follow-bottle");
const follow = await page.evaluate(() => window.__factory.director.describeFollow());
check("follow camera tracks a bottle", /Bottle #\d+/.test(follow), follow);
await page.evaluate(() => window.__factory.ui.setMode("tour"));
await sleep(6000);
await shot("11-tour");
check("cinematic tour runs", await page.evaluate(() => window.__factory.director.tour?.isActive() === true));
await page.evaluate(() => window.__factory.ui.setMode("scroll"));
await sleep(1600);
await page.mouse.move(800, 450);
for (let i = 0; i < 12; i++) { await page.mouse.wheel({ deltaY: 400 }); await sleep(80); }
await sleep(1500);
await shot("12-scroll-journey");
check("scroll journey advances", await page.evaluate(() => window.__factory.director.journey.u > 0.3));
await page.evaluate(() => { document.getElementById("tg-roof").click(); document.getElementById("tg-walls").click(); window.__factory.ui.setMode("overview"); });
await sleep(2600);
await shot("13-overview-roof");
await page.evaluate(() => { document.getElementById("tg-roof").click(); document.getElementById("tg-walls").click(); });
await page.select("#quality", "low");
await sleep(1500);
await shot("14-low-quality");
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
check("renders frames (low quality)", fps > 5, `${fps.toFixed(0)} fps headless`);
await page.select("#quality", "high");
await page.evaluate(() => document.getElementById("btn-play").click());
const paused = await page.evaluate(async () => { const t = window.__factory.sim.time; await new Promise((r) => setTimeout(r, 500)); return window.__factory.sim.time === t; });
check("pause stops the simulation", paused);
await page.evaluate(() => document.getElementById("btn-play").click());

check("no console errors", errors.length === 0, errors.slice(0, 5).join(" | "));
await browser.close();
fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ results, stage }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed. Screenshots: ${OUT}`);
process.exit(failed ? 1 : 0);
