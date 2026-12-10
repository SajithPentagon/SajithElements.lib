import { defineConfig } from "vite";

// assets/ is served as the public root, so assets/models/furnace.glb -> /models/furnace.glb
export default defineConfig({
  publicDir: "assets",
  server: { port: 5180, open: false },
  build: { outDir: "dist", chunkSizeWarningLimit: 1500 },
});
