// npm i three esbuild @jsquash/webp   then   node bundle.mjs   → writes ../index.html
import { build, transform } from 'esbuild'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const d = path.dirname(fileURLToPath(import.meta.url)), mod = process.env.MODULES || path.join(d, 'node_modules');
const r = await build({ entryPoints: [path.join(d, 'main.js')], bundle: true, minify: true, format: 'iife', target: ['safari15', 'chrome87', 'firefox78'], supported: { destructuring: true }, logOverride: { 'empty-import-meta': 'silent' }, loader: { '.glb': 'binary', '.bin': 'binary', '.wasm': 'binary', '.webp': 'dataurl' }, nodePaths: [mod], write: false, legalComments: 'none' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let page = fs.readFileSync(path.join(d, 'template.html'), 'utf8'); const css = page.match(/<style>([\s\S]*?)<\/style>/)[1], out = await transform(css, { loader: 'css', target: ['safari15', 'chrome87', 'firefox78'] }); page = page.replace(css, () => out.code);
fs.writeFileSync(process.env.OUT || path.join(d, '../index.html'), page.replace('/*APP*/', () => js)); console.log('index.html', (js.length / 1e6).toFixed(2), 'MB');
