import { defineConfig, type Plugin } from "vite";
import { createHash } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** Alle Dateien in public/ (relativ), damit die Handy-App sie für den Offline-Betrieb mitspeichert */
function oeffentlicheDateien(ordner: string, basis = ordner): string[] {
  return readdirSync(ordner).flatMap(n => {
    const p = join(ordner, n);
    return statSync(p).isDirectory() ? oeffentlicheDateien(p, basis) : [relative(basis, p).split("\\").join("/")];
  });
}

/**
 * Service Worker für die installierbare Handy-App (PWA): speichert beim ersten Aufruf alle Dateien der App,
 * damit die Offline-Demo danach auch ohne Netz startet. Der Dateiname mit Hash im Build sorgt dafür,
 * dass nach jedem Update automatisch die neue Version geladen wird.
 */
function serviceWorker(): Plugin {
  return {
    name: "voss-service-worker",
    apply: "build",
    generateBundle(_opts, bundle) {
      const dateien = ["./", ...Object.keys(bundle), ...oeffentlicheDateien(fileURLToPath(new URL("./public", import.meta.url)))]
        // IFC-Viewer (WebAssembly) und Beispielmodell erst bei Gebrauch speichern, damit die Installation leicht bleibt
        .filter(f => !f.endsWith(".map") && f !== "sw.js" && !/\.(wasm|ifc)$|(^|\/)viewer-[^/]*\.js$/.test(f));
      const inhalt = Object.values(bundle).map(b => ("code" in b ? b.code : String(b.source))).join("");
      const version = createHash("sha256").update(dateien.join("\n") + inhalt).digest("hex").slice(0, 12);
      this.emitFile({ type: "asset", fileName: "sw.js", source: swQuelle(version, dateien) });
    }
  };
}

const swQuelle = (version: string, dateien: string[]) => `// Automatisch erzeugt beim Build (vite.config.ts), nicht von Hand ändern
const CACHE = "voss-${version}";
const DATEIEN = ${JSON.stringify(dateien)};
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith("voss-") && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
// Push-Mitteilungen (Serverbetrieb): neue Freigabe wartet. Antippen öffnet die Freigabe in der App.
self.addEventListener("push", e => {
  let n = {};
  try { n = e.data ? e.data.json() : {}; } catch { n = { text: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(n.titel || "Voss AI", {
    body: n.text || "Eine Freigabe wartet auf Sie.", tag: n.tag, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
    data: { url: n.url || "#/freigaben" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const ziel = new URL("./" + ((e.notification.data && e.notification.data.url) || "#/freigaben"), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(fenster => {
    const f = fenster.find(c => c.url.startsWith(self.registration.scope));
    if (f) { f.postMessage({ typ: "oeffne", url: ziel }); return f.focus(); }
    return self.clients.openWindow(ziel);
  }));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  // Server-Schnittstelle und fremde Adressen nie aus dem Speicher bedienen (Anmeldung, Projektdaten)
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.includes("/api/")) return;
  if (r.mode === "navigate") {
    // Seiten: zuerst aus dem Netz (immer aktuell), ohne Netz die gespeicherte App
    e.respondWith(fetch(r).catch(() => caches.match("./", { ignoreSearch: true, ignoreVary: true })));
    return;
  }
  e.respondWith(caches.match(r, { ignoreSearch: true, ignoreVary: true }).then(t => t || fetch(r).then(a => {
    if (a.ok) { const k = a.clone(); caches.open(CACHE).then(c => c.put(r, k)); }
    return a;
  })));
});
`;

// base "./": der Build läuft auch aus einem Unterordner oder als Datei (z. B. später in der Desktop-Hülle)
// Im Entwicklungsmodus gehen /api-Aufrufe an den lokalen Server (npm run dev -w @voss/api)
export default defineConfig({
  base: "./",
  plugins: [serviceWorker()],
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
  server: { proxy: { "/api": "http://localhost:3000" } },
  // Die Vorschau ist die statische Offline-Demo: ohne Weiterleitung an einen Server
  preview: { proxy: {} }
});
