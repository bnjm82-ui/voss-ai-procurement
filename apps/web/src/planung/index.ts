/**
 * Ansicht „Planung“ (#/planung): Planfreigaben und Planänderungen mit Kostenfolge,
 * Kostenschätzung nach eBKP-H aus dem BIM-Modell (#/planung?pt=kosten).
 * installiere() läuft nach views.js und vor app.js (Navigation).
 */
import type { Ich } from "../api";
import { tr, trText } from "../i18n";
import { esc } from "../ui";
import { bindeKosten, kostenHtml } from "./kosten";
import { bindePlaene, plaeneHtml } from "./plaene";
import { quelle, setzeQuelle, type PlanDaten } from "./quelle";

const g = () => window as any;
const ICON = '<path d="M4 4h11l5 5v11H4z"/><path d="M15 4v5h5"/><path d="M8 13h8M8 17h5"/><path d="M8 9h3"/>';
type Reiter = "plaene" | "kosten";
const reiter = (): Reiter => (/[?&]pt=kosten/.test(location.hash) ? "kosten" : "plaene");

let daten: PlanDaten | null = null;

function ansicht() {
  const r = reiter();
  return {
    title: tr("Planung"),
    crumb: tr("Planfreigaben, Änderungen und Kosten nach eBKP-H"),
    html: `<div class="pl-kopf"><div class="seg" role="tablist" id="pltabs">
        <button role="tab" data-pt="plaene" class="${r === "plaene" ? "on" : ""}" aria-selected="${r === "plaene"}">${tr("Planfreigaben")}</button>
        <button role="tab" data-pt="kosten" class="${r === "kosten" ? "on" : ""}" aria-selected="${r === "kosten"}">${tr("Kostenschätzung eBKP-H")}</button></div></div>
      <div id="plhost" class="pl-host"><p class="muted">${tr("Wird geladen …")}</p></div>`,
    mount() {
      const host = document.querySelector<HTMLElement>("#plhost")!;
      let aktiv = true;
      const zeichne = () => {
        if (!aktiv || !daten) return;
        if (reiter() === "kosten") { host.innerHTML = kostenHtml(daten); host.onclick = null; bindeKosten(host, zeichne, laden); }
        else { host.innerHTML = plaeneHtml(daten); bindePlaene(host, daten, laden); }
      };
      const laden = () => quelle().laden().then(d => { daten = d; zeichne(); }).catch(e => { if (aktiv) host.innerHTML = `<p class="rechte-hinweis">${esc(trText((e as Error).message))}</p>`; });
      document.querySelector("#pltabs")?.addEventListener("click", e => {
        const b = (e.target as Element).closest<HTMLElement>("[data-pt]");
        if (b) location.hash = b.dataset.pt === "kosten" ? "#/planung?pt=kosten" : "#/planung";
      });
      if (daten) zeichne();
      laden();
      return () => { aktiv = false; };
    }
  };
}

export function installiere(ich?: Ich) {
  const V = g().VVIEWS;
  setzeQuelle(ich);
  V.planung = ansicht;
  if (!V.NAV.some((n: string[]) => n[0] === "planung")) V.NAV.splice(V.NAV.findIndex((n: string[]) => n[0] === "bim") + 1, 0, ["planung", "nav_planung"]);
  const ico = V.ico;
  V.ico = (k: string) => (k === "planung" ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON}</svg>` : ico(k));
  const t = g().I18N.t;
  g().I18N.t = (k: string) => (k === "nav_planung" ? tr("Planung") : t(k));
}
