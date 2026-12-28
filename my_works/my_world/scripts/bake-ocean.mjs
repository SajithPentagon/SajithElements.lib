// The sea worked out by blender/coast.py (blender/ocean.png) -> assets/textures/ocean.webp
import sharp from "sharp";
const i = await sharp("blender/ocean.png").webp({ quality: 90, smartSubsample: true, effort: 6 }).toFile("assets/textures/ocean.webp");
console.log("ocean", Math.round(i.size / 1024), "KB");
