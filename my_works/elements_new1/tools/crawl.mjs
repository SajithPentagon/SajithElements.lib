// Mirror https://uipeak.github.io/ui/ (files reachable from index.html) into an output folder.
import fs from "node:fs";
import path from "node:path";

const BASE = "https://uipeak.github.io/ui/";
const OUT = process.argv[2];
const SKIP = new Set(process.argv[3] ? process.argv[3].split(",") : []); // component ids to skip
const seen = new Set();
const queue = ["index.html", "LICENSE", "README.md"];
const failed = [];
const EXT = /\.(js|mjs|css|json|png|jpe?g|webp|avif|gif|svg|woff2?|ttf|otf|glb|gltf|mp4|webm|mp3|wav|hdr|ktx2|bin|txt|md|html)$/i;

function skipped(rel) {
  const m = rel.match(/^components\/([^/]+)\//);
  return m && SKIP.has(m[1]);
}

function add(ref, fromRel) {
  if (!ref || /^(data:|blob:|mailto:|#|javascript:)/.test(ref)) return;
  if (/^https?:\/\//.test(ref) && !ref.startsWith(BASE)) return;
  let u;
  try { u = new URL(ref, BASE + fromRel); } catch { return; }
  if (!u.href.startsWith(BASE)) return;
  const rel = decodeURIComponent(u.pathname.slice(new URL(BASE).pathname.length));
  if (!rel || rel.endsWith("/")) return;
  if (!EXT.test(rel)) return;
  if (skipped(rel)) return;
  if (!seen.has(rel)) queue.push(rel);
}

function refs(text, rel) {
  const out = [];
  const ext = rel.split(".").pop().toLowerCase();
  if (ext === "html") for (const m of text.matchAll(/(?:href|src|srcset)\s*=\s*"([^"]+)"/g)) out.push(m[1]);
  if (ext === "css" || ext === "html") for (const m of text.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) out.push(m[1]);
  if (ext === "css") for (const m of text.matchAll(/@import\s+['"]([^'"]+)['"]/g)) out.push(m[1]);
  if (ext === "js" || ext === "mjs" || ext === "html") {
    // every string literal that looks like a file path
    for (const m of text.matchAll(/["'`]([^"'`\s<>${}]+\.[a-z0-9]{2,5})["'`]/gi)) out.push(m[1]);
  }
  return out;
}

while (queue.length) {
  const rel = queue.shift();
  if (seen.has(rel)) continue;
  seen.add(rel);
  const res = await fetch(BASE + rel).catch(() => null);
  if (!res || !res.ok) { failed.push(rel + " " + (res ? res.status : "ERR")); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  const dest = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  if (/\.(html|css|js|mjs)$/i.test(rel)) {
    const text = buf.toString("utf8");
    for (const r of refs(text, rel)) {
      add(r, rel);
      // bare paths like "components/x.css" are also tried from the site root
      if (!/^(\.|\/|https?:)/.test(r)) add(r, "index.html");
    }
  }
}
console.log("saved", seen.size - failed.length, "files");
console.log("not found (expected for guessed paths):\n" + failed.join("\n"));
