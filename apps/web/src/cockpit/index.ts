/**
 * Neue Oberfläche über den bestehenden Cockpit-Ansichten: Executive-Übersicht mit Rollen,
 * "Frag das Projekt", Landingpage, Vertrauenssignale. Wird nach views.js und vor app.js geladen.
 */
import { installiereUebersicht, uebersicht } from "./dashboard";
import { installiereFrage } from "./frag";
import { ch, ico } from "./icons";
import { zeigeLanding } from "./landing";
import { tr } from "../i18n";
import { installiere as installiereKundenalltag } from "../kundenalltag";
import { installiere as installiereFinanzen } from "../finanzierung";

export function installiere() {
  const w = window as any, V = w.VVIEWS;
  V.home = uebersicht;
  V.landing = () => ({ title: "Voss AI", html: "", mount: () => zeigeLanding() });
  installiereUebersicht();
  installiereFrage();
  installiereKundenalltag();
  installiereFinanzen();
  // Vertrauenssignale in der Seitenleiste
  const foot = document.querySelector(".side .foot");
  if (foot && !document.querySelector(".side .trust")) {
    const t = document.createElement("div");
    t.className = "trust";
    t.innerHTML = `<div>${ch()}${tr("Datenhaltung Schweiz")}</div><div>${ico("law")}${tr("ausgelegt auf revDSG")}</div><div>${ico("audit")}${tr("Prüfprotokoll SHA-256")}</div><div>${ico("layers")}${tr("BKP · SIA 118")}</div>`;
    foot.after(t);
  }
  // Modell im Gebäudemodell-Reiter: Legende über ein Paket fahren lässt es aufleuchten
  let tm: ReturnType<typeof setTimeout> | undefined;
  const hl = (k: string | null) => {
    const VB = w.VB; if (!VB || VB.st.hl === k) return;
    VB.st.hl = k;
    const svg = document.querySelector<SVGSVGElement>("#plansvg");
    if (svg) svg.innerHTML = VB.planSVG(VB.st.floor);
    else if (document.querySelector("#m3d") && VB.R3) { VB.build3d(); VB.place3d(); }
  };
  document.addEventListener("mouseover", e => { const c = (e.target as Element).closest?.<HTMLElement>(".legend .chip[data-open]"); if (c && document.querySelector("#btab")) { clearTimeout(tm); hl(c.dataset.open!); } });
  document.addEventListener("mouseout", e => { if ((e.target as Element).closest?.(".legend .chip[data-open]") && document.querySelector("#btab")) { clearTimeout(tm); tm = setTimeout(() => hl(null), 150); } });
  window.addEventListener("hashchange", () => { if (w.VB) w.VB.st.hl = null; });
}
