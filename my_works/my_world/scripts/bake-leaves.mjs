// The boughs drawn by blender/leaves.py (blender/bough_*.png) -> assets/textures/bough_*.webp, square, with every channel kept.
import sharp from "sharp";
for (const n of ["bough_leaf", "bough_needle"]) {
  const { data, info } = await sharp(`blender/${n}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(1024, 1024, { fit: "fill" }).webp({ quality: 88, alphaQuality: 95, effort: 6 }).toFile(`assets/textures/${n}.webp`);
  console.log(n, Math.round(i.size / 1024), "KB");
}
