import { defineConfig } from "vite";
import { rmSync } from "node:fs";
import { resolve } from "node:path";

// the downloaded aircraft and birds are sources: scripts/build-aircraft.mjs and build-birds.mjs make the light copies the app loads
const SOURCES = ["md_500", "animated_civilian_helicopter", "afrc_douglas_aircraft_dc-8", "pilatus_pc-24_super_versatile_jet", "rafale_c_air-to-air_2__french_af_warno_mod", "birds", "school_of_herring"];
let out = "dist";
const dropSources = { name: "drop-model-sources", apply: "build", configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle() { for (const n of SOURCES) rmSync(resolve(out, "models", `${n}.glb`), { force: true }); } };

// assets/ is served as the public root, so assets/models/furnace.glb -> /models/furnace.glb
export default defineConfig({
  publicDir: "assets",
  plugins: [dropSources],
  server: { port: 5180, open: false },
  // relative base: the build works from any sub-folder (the static Vercel site serves it from /my_works/my_world/live/)
  base: "./",
  build: { outDir: "dist", chunkSizeWarningLimit: 1500 },
});
