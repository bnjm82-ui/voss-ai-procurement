import "./styles/app.css";
import "@fontsource-variable/inter";
import "./styles/produkt.css";
import "./styles/design.css";
import "./styles/kundenalltag.css";
import "./styles/handy.css";
import { starte } from "./start";
import { istDesktop } from "./desktop";

starte().catch(e => {
  console.error(e);
  const v = document.querySelector("#view");
  if (v) v.innerHTML = `<div class="card"><h3>Die Anwendung konnte nicht starten</h3><p class="sub">Bitte Seite neu laden. Besteht das Problem weiter, die Administration informieren.</p></div>`;
});

// Handy-App (PWA): Service Worker für Installation und Offline-Start; nicht in der Desktop-App und nicht im Entwicklungsmodus
if (import.meta.env.PROD && "serviceWorker" in navigator && !istDesktop() && window.isSecureContext)
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(e => console.warn("Service Worker nicht registriert", e)));
