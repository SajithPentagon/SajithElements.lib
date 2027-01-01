// npm i three esbuild @jsquash/webp   then   node bundle.mjs   → writes ../index.html, ../app.js, ../rooms.js and ../car.js
import { build, transform } from 'esbuild'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createHash } from 'crypto';
const d = path.dirname(fileURLToPath(import.meta.url)), mod = process.env.MODULES || path.join(d, 'node_modules');
const make = (entry, define = {}) => build({ entryPoints: [path.join(d, entry)], define, bundle: true, minify: true, format: 'iife', target: ['safari15', 'chrome87', 'firefox78'], supported: { destructuring: true }, logOverride: { 'empty-import-meta': 'silent' }, loader: { '.glb': 'binary', '.bin': 'binary', '.wasm': 'binary', '.webp': 'dataurl' }, nodePaths: [mod], write: false, legalComments: 'none' });
// rooms and supercar in files of their own, loaded after the city (later.js); the number in their address changes with their content
const OUT = process.env.OUT || path.join(d, '../index.html'), parts = {}; for (const n of ['rooms', 'car']) { const t = (await make(`part_${n}.js`)).outputFiles[0].text; parts[n] = createHash('sha1').update(t).digest('hex').slice(0, 8); fs.writeFileSync(path.join(path.dirname(OUT), n + '.js'), t); console.log(n + '.js', (t.length / 1e6).toFixed(2), 'MB'); }
const r = await make('main.js', { __PARTS__: JSON.stringify(parts) });
const js = r.outputFiles[0].text, put = (n, t) => fs.writeFileSync(path.join(path.dirname(OUT), n), t); put('app.js', js); console.log('app.js', (js.length / 1e6).toFixed(2), 'MB');
let page = fs.readFileSync(path.join(d, 'template.html'), 'utf8'); const css = page.match(/<style>([\s\S]*?)<\/style>/)[1], out = await transform(css, { loader: 'css', target: ['safari15', 'chrome87', 'firefox78'] }); page = page.replace(css, () => out.code);
fs.writeFileSync(OUT, page.replace('__HASH__', createHash('sha1').update(js).digest('hex').slice(0, 8)).replace('__SIZE__', Buffer.byteLength(js))); console.log('index.html');
