import { defineConfig } from "vite";
// assets/ is the public root; relative base, so the build works from any sub-folder of the site
export default defineConfig({ publicDir: "assets", base: "./", server: { port: 5200 }, build: { chunkSizeWarningLimit: 1500 } });
