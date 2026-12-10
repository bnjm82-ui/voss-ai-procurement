import { defineConfig } from "vite";
// base "./": der Build läuft auch aus einem Unterordner oder als Datei (z. B. später in der Desktop-Hülle)
// Im Entwicklungsmodus gehen /api-Aufrufe an den lokalen Server (npm run dev -w @voss/api)
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  server: { proxy: { "/api": "http://localhost:3000" } },
  // Die Vorschau ist die statische Offline-Demo: ohne Weiterleitung an einen Server
  preview: { proxy: {} }
});
