// Generates a subset of the procedural surface textures off the main thread and returns ImageBitmaps.
import { generateSurfaceCanvases } from "./texgen.js";

self.onmessage = (e) => {
  const sets = generateSurfaceCanvases(e.data);
  const out = {}, transfer = [];
  const bmp = (c) => { const b = c.transferToImageBitmap(); transfer.push(b); return b; };
  for (const [k, v] of Object.entries(sets)) out[k] = v.color ? Object.fromEntries(Object.entries(v).map(([kk, c]) => [kk, bmp(c)])) : bmp(v);
  self.postMessage(out, transfer);
};
