// Older browsers (old Macs: Safari 15 on Catalina, Chrome and Firefox versions that no longer update).  Imported first by main.js.
// Adds the few functions they lack and, where WebP pictures are unknown (Safari 15 before macOS 11), decodes them here.  ?nowebp in the address forces that way for a test
import wasm from '@jsquash/webp/codec/dec/webp_dec.wasm'; import { init, default as decode } from '@jsquash/webp/decode.js';
import { MeshoptDecoder as MD } from 'three/addons/libs/meshopt_decoder.module.js'; import { MeshoptDecoder as slow } from './meshopt_reference.js';
// no WebAssembly (Lockdown Mode of macOS): the models are unpacked in plain JavaScript
if (!MD.supported) Object.assign(MD, slow, { supported: true, ready: Promise.resolve() });
const add = (o, k, f) => { if (!(k in o)) Object.defineProperty(o, k, { value: f, writable: true, configurable: true }); };
for (const P of [Array.prototype, String.prototype, Object.getPrototypeOf(Int8Array.prototype)]) add(P, 'at', function (i) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; });
add(Array.prototype, 'findLastIndex', function (f, t) { for (let i = this.length - 1; i >= 0; i--) if (f.call(t, this[i], i, this)) return i; return -1; }); add(Array.prototype, 'findLast', function (f, t) { const i = this.findLastIndex(f, t); return i < 0 ? undefined : this[i]; });
add(String.prototype, 'replaceAll', function (a, b) { return a instanceof RegExp ? this.replace(a, b) : this.split(a).join(typeof b === 'function' ? b(a) : b); }); add(Object, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k));
add(Element.prototype, 'replaceChildren', function (...a) { while (this.lastChild) this.lastChild.remove(); this.append(...a); });
if (!('inert' in HTMLElement.prototype)) Object.defineProperty(HTMLElement.prototype, 'inert', { configurable: true, get() { return this.hasAttribute('inert'); }, set(v) { this.toggleAttribute('inert', !!v); for (const b of [this, ...this.querySelectorAll('button')]) if (b.tagName === 'BUTTON') { if (v) b.tabIndex = -1; else b.removeAttribute('tabindex'); } } });
if (typeof PointerEvent === 'undefined') window.PointerEvent = MouseEvent;
let done = null; const TINY = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
// true once pictures can be loaded; url() gives an address every browser can show
const known = () => new Promise(r => { if (/[?&]nowebp/.test(location.search)) return r(false); const i = new Image(); i.onload = () => r(i.width === 1); i.onerror = () => r(false); i.src = TINY; });
const mapped = new Map(); let own = false;
async function png(url, blob) { const buf = blob ? await new Response(blob).arrayBuffer() : Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer, d = await decode(buf), c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d').putImageData(d, 0, 0); return new Promise((r, j) => c.toBlob(b => b ? r(URL.createObjectURL(b)) : j(new Error('picture')), 'image/png')); }
export function pictures() { return done ||= known().then(async ok => { if (ok) return; own = true; let no; const bad = new Promise((_, j) => { no = j; }); await Promise.race([bad, init({ locateFile: f => f, instantiateWasm: (im, cb) => { WebAssembly.instantiate(wasm, im).then(r => cb(r.instance), no); return {}; } }) || decode(new ArrayBuffer(0)).catch(() => {})]);
  const blobs = new Map(), make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL); URL.createObjectURL = b => { const u = make(b); if (b && b.type === 'image/webp') blobs.set(u, b); return u; }; URL.revokeObjectURL = u => { blobs.delete(u); drop(u); };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { configurable: true, enumerable: true, get() { return src.get.call(this); }, set(u) { const s = String(u), b = blobs.get(s); if (!b && !s.startsWith('data:image/webp')) return src.set.call(this, u); png(s, b).then(v => { this.addEventListener('load', () => drop(v), { once: true }); src.set.call(this, v); }, () => this.dispatchEvent(new Event('error'))); } });
  window.createImageBitmap = undefined; }); } // three.js then loads every picture through <img>
export const url = async u => { await pictures(); if (!own) return u; if (!mapped.has(u)) mapped.set(u, png(u)); return mapped.get(u); };
