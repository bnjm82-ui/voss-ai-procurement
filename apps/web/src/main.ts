import "./styles/app.css";
import "@fontsource-variable/inter";
import "./styles/produkt.css";
import "./styles/design.css";
import "./styles/kundenalltag.css";
import "./styles/handy.css";
import "./styles/pruefung.css";
import "./styles/abschluss.css";
import "./styles/finanzierung.css";
import "./styles/planung.css";
import { starte } from "./start";
import { istDesktop } from "./desktop";
import { dez, loc, setzeSprache, sprache, tr, trText, type Sprache } from "./i18n";

// Sprache für alle Teile der App, auch die älteren Ansichten (legacy/*.js)
Object.assign(window, { VT: tr, VTX: trText, VLOC: loc, VDEZ: dez, VSPRACHE: sprache, VSETZE: (s: Sprache) => setzeSprache(s) });
document.documentElement.lang = sprache();
document.querySelectorAll<HTMLElement>("[data-tr]").forEach(e => { e.textContent = tr(e.textContent!.trim()); });
document.querySelectorAll<HTMLElement>("[data-tr-title]").forEach(e => { e.title = tr(e.title); });
document.querySelector("#lang")?.setAttribute("aria-label", tr("Sprache"));
// Sprachumschalter überall (Seitenkopf, Landingpage, Anmeldung, Desktop-Start)
document.addEventListener("click", e => {
  const b = (e.target as Element).closest?.<HTMLElement>(".langsw [data-l], #lang [data-l]");
  if (b && b.dataset.l !== sprache()) { e.preventDefault(); e.stopPropagation(); setzeSprache(b.dataset.l as Sprache); }
}, true);

starte().catch(e => {
  console.error(e);
  const v = document.querySelector("#view");
  if (v) v.innerHTML = `<div class="card"><h3>${tr("Die Anwendung konnte nicht starten")}</h3><p class="sub">${tr("Bitte Seite neu laden. Besteht das Problem weiter, die Administration informieren.")}</p></div>`;
});

// Handy-App (PWA): Service Worker für Installation und Offline-Start; nicht in der Desktop-App und nicht im Entwicklungsmodus
if (import.meta.env.PROD && "serviceWorker" in navigator && !istDesktop() && window.isSecureContext)
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(e => console.warn("Service Worker nicht registriert", e)));
