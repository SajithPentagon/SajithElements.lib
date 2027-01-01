// Parts of the model that are not needed for the first picture: rooms.js and car.js beside index.html.  Script tags, not fetch, so that the page also runs when it is opened from disk
/* global __PARTS__ */
const at = location.pathname, base = new URL(/(\/|\.html?)$/i.test(at) ? '.' : at.split('/').pop() + '/', location.href); // the address may lack its last slash
// gives the data once it is here; without a connection it tries again every 3 seconds
export const part = name => new Promise(ok => { const go = () => { const s = document.createElement('script'), again = () => { s.remove(); setTimeout(go, 3000); }; s.async = true; s.src = new URL(`${name}.js?v=${__PARTS__[name]}`, base).href; s.onerror = again; s.onload = () => { const d = window.__medore?.[name]; if (!d) return again(); delete window.__medore[name]; s.remove(); ok(d); }; document.head.append(s); }; go(); });
// long work in small pieces, so that the picture keeps moving: const b = breath(); … await b() waits for the next frame once 8 ms are used up
const rest_ = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r, 0); }); }); // no frames come in a hidden tab
export const breath = () => { let t = performance.now(); return async () => { if (performance.now() - t < 8) return; await rest_(); t = performance.now(); }; };
