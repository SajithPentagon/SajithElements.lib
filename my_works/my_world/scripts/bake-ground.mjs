// The tiles photographed by blender/ground.py (blender/ground_*.png) -> assets/textures/ground_*.webp: colour, and height (red) with roughness (green).
import sharp from "sharp";
const MEAN = { meadow: 0.11, floor: 0.058 }, SAT = { meadow: 0.88, floor: 0.66 };
for (const n of ["meadow", "floor"]) {
  // bring the mean to the brightness such ground has in daylight (green, linear)
  const src = await sharp(`blender/ground_${n}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }), lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
  let g = 0; for (let i = 1; i < src.data.length; i += 3) g += lin(src.data[i]);
  const gain = MEAN[n] / (g / (src.data.length / 3)), lut = Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, Math.round(srgb(Math.min(1, lin(v) * gain))))); src.data.forEach((v, i) => { src.data[i] = lut[v]; });
  for (let i = 0; i < src.data.length; i += 3) { const l = src.data[i] * 0.3 + src.data[i + 1] * 0.59 + src.data[i + 2] * 0.11; for (let k = 0; k < 3; k++) src.data[i + k] = l + (src.data[i + k] - l) * SAT[n]; }
  const a = await sharp(src.data, { raw: src.info }).webp({ quality: 66, effort: 6 }).toFile(`assets/textures/ground_${n}.webp`);
  const { data, info } = await sharp(`blender/ground_${n}_h.png`).toColourspace("srgb").removeAlpha().raw().toBuffer({ resolveWithObject: true }), k = info.channels, out = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < info.width * info.height; i++) { const h = data[i * k]; out[i * 3] = h; out[i * 3 + 1] = Math.round(245 - h * 0.16); out[i * 3 + 2] = h; }        // the tips are a little smoother than the shade between them
  const b = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 72, effort: 6 }).toFile(`assets/textures/ground_${n}_h.webp`);
  console.log(n, "gain", gain.toFixed(2), Math.round(a.size / 1024), "KB +", Math.round(b.size / 1024), "KB");
}
