import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  base: "./",
  plugins: [viteSingleFile()],
  build: {
    outDir: "dist-single",
    emptyOutDir: true,
    assetsInlineLimit: 20_000_000,
    cssCodeSplit: false,
  },
});
