/**
 * Kundenalltag in der App: Hilfe-Center, Support-Anfrage, Status, Produkt-Tour und (im Firmenbetrieb) die geführte Einrichtung.
 * installiere() läuft nach views.js und vor app.js (Navigation), verbinde() nach der Anmeldung.
 */
import type { Ich } from "../api";
import { einrichtungHinweis, einrichtungView } from "./einrichtung";
import { hilfeView, statusView, supportView } from "./hilfe";
import { starteTour, tourHinweis } from "./tour";

const TEXTE: Record<string, Record<string, string>> = {
  de: { nav_hilfe: "Hilfe & Support" },
  en: { nav_hilfe: "Help & support" }
};
const SYMBOL = '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.4-2.6 4"/><path d="M12 17.3h.01"/>';

export function installiere() {
  const w = window as any, V = w.VVIEWS, I = w.I18N;
  V.hilfe = hilfeView;
  V.support = supportView;
  V.status = statusView;
  if (!V.NAV.some((n: string[]) => n[0] === "hilfe")) V.NAV.push(["hilfe", "nav_hilfe"]);
  // Fehlende Übersetzungen ergänzen, vorhandene (z. B. aus einer Sprachdatei) haben Vorrang
  const t0 = I.t.bind(I);
  I.t = (k: string) => { const r = t0(k); return r === k ? (TEXTE[I.lang]?.[k] ?? TEXTE.de![k] ?? r) : r; };
  const ico0 = V.ico;
  V.ico = (k: string) => k === "hilfe" ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SYMBOL}</svg>` : ico0(k);
  // Zuletzt geöffnete Ansicht merken (geht auf Wunsch mit der Support-Anfrage mit)
  const merke = () => { const h = location.hash; if (h && !/^#\/?(hilfe|support|status)/.test(h)) sessionStorage.setItem("voss.letzteAnsicht", h.slice(0, 200)); };
  merke(); addEventListener("hashchange", merke);
  // Tastenkürzel: ? öffnet die Hilfe
  addEventListener("keydown", e => {
    if (e.key !== "?" || e.metaKey || e.ctrlKey || (e.target as Element).matches?.("input,select,textarea,[contenteditable]")) return;
    location.hash = "#/hilfe";
  });
  w.VTOUR = starteTour;
  setTimeout(tourHinweis, 1200);
}

export function verbinde(ich: Ich) {
  const V = (window as any).VVIEWS;
  if (ich.rechte.benutzer || ich.rechte.projekte) V.start = einrichtungView(ich);
  einrichtungHinweis(ich);
  addEventListener("hashchange", () => { if (/^#\/?(home|start)?$/.test(location.hash.split("?")[0]!)) einrichtungHinweis(ich); });
}
