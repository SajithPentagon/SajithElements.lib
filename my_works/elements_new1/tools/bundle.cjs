// Bundle ES modules into one classic script so the page also runs from file://.
// usage: node bundle.cjs <typescript.js> <root dir> <out file> <entry1> [entry2 ...]
const fs = require("fs");
const path = require("path");
const [tsPath, root, outFile, ...entries] = process.argv.slice(2);
const ts = require(tsPath);

const mods = new Map(); // id (posix path relative to root) -> code
function load(id) {
  if (mods.has(id)) return;
  const src = fs.readFileSync(path.join(root, id), "utf8");
  const out = ts.transpileModule(src, {
    fileName: id,
    reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, allowJs: true, ignoreDeprecations: "6.0" },
  });
  if (out.diagnostics && out.diagnostics.length) {
    for (const d of out.diagnostics) console.warn(id + ": " + ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  }
  // A plain script (no import/export, e.g. a UMD build) must not see `module`, or it exports there instead of setting its window global.
  const esm = out.outputText.includes("__esModule");
  mods.set(id, esm ? out.outputText : "var module = undefined;\n" + out.outputText);
  for (const m of out.outputText.matchAll(/require\("([^"]+)"\)/g)) load(resolve(id, m[1]));
}
function resolve(from, spec) {
  return path.posix.normalize(path.posix.join(path.posix.dirname(from), spec));
}

entries.forEach(load);

let js = "(() => {\n\"use strict\";\nconst __defs = {}, __cache = {};\n" +
  "function __req(id) { if (__cache[id]) return __cache[id].exports; const module = __cache[id] = { exports: {} }; __defs[id](module, module.exports, (s) => __req(__res(id, s))); return module.exports; }\n" +
  "function __res(from, spec) { const parts = from.split('/'); parts.pop(); for (const p of spec.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); } return parts.join('/'); }\n";
for (const [id, code] of mods) {
  js += `__defs[${JSON.stringify(id)}] = function (module, exports, require) {\n${code}\n};\n`;
}
js += entries.map((e) => `try { __req(${JSON.stringify(e)}); } catch (e) { console.error(e); }`).join("\n") + "\n})();\n";
fs.writeFileSync(outFile, js);
console.log("bundled", mods.size, "modules ->", outFile, (js.length / 1024).toFixed(0) + " KB");
