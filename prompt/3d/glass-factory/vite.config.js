import { defineConfig } from "vite";

// assets/ is served as the public root, so assets/models/furnace.glb -> /models/furnace.glb
export default defineConfig({
  publicDir: "assets",
  server: { port: 5180, open: false },
  // relative base: the build works from any sub-folder (the static Vercel site serves it from /prompt/3d/glass-factory/live/)
  base: "./",
  build: { outDir: "dist", chunkSizeWarningLimit: 1500 },
});
