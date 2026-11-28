// Builds the finances mock into one script and one stylesheet a page can load straight off the disk:
//   npm install --no-save recharts                           (the charts; not yet one of the app's own dependencies)
//   node design/mock/finance/prep.mjs [deals.json]           (data.js, from the records)
//   npx vite build -c design/mock/finance/vite.config.mjs    (out/)
// then open design/mock/finance/finance.html#club, #registry, #deal or #log.
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(new URL(".", import.meta.url));
export default defineConfig({
  root: HERE, plugins: [react()], publicDir: false,
  define: { "process.env.NODE_ENV": '"production"' },
  build: { outDir: "out", emptyOutDir: true, cssCodeSplit: false, minify: false,
    lib: { entry: "mock.tsx", formats: ["iife"], name: "FinMock", fileName: () => "mock.js" } },
});
