import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const frontendRoot = fileURLToPath(new URL("./desktop-ui/", import.meta.url));

export default defineConfig({
  root: frontendRoot,
  base: "./",
  server: { host: process.env.TAURI_DEV_HOST || "0.0.0.0", port: 1420, strictPort: true },
  build: { outDir: "dist", emptyOutDir: true },
});
