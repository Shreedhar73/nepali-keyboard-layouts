import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// Dev and build use the library's source directly, so no separate build step
// is needed while working on both. `BASE` lets GitHub Pages serve it from a subpath.
export default defineConfig({
  base: process.env.BASE ?? "/",
  resolve: {
    alias: {
      // First match wins, so the longer name comes first.
      "nepali-keyboard-layouts/google": fileURLToPath(
        new URL("../../packages/nepali-keyboard-layouts/src/google/index.ts", import.meta.url),
      ),
      "nepali-keyboard-layouts": fileURLToPath(
        new URL("../../packages/nepali-keyboard-layouts/src/index.ts", import.meta.url),
      ),
    },
  },
});
