import { defineConfig } from "vite";
// base "./": der Build läuft auch aus einem Unterordner oder als Datei (z. B. später in der Desktop-Hülle)
export default defineConfig({ base: "./", build: { target: "es2022", chunkSizeWarningLimit: 900 } });
