/**
 * Projektabschluss im Cockpit: Ansichten „Nachhaltigkeit“ (#/co2) und „Übergabe“ (#/uebergabe).
 * installiere() läuft nach views.js und vor app.js (Navigation).
 */
import { tr } from "../i18n";
import { nachhaltigkeitView } from "./nachhaltigkeit";
import { uebergabeView } from "./uebergabe";

const SYMBOL: Record<string, string> = {
  co2: '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/><path d="M5 19c3-4 6-7 10-9"/>',
  uebergabe: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><circle cx="12" cy="14" r="2"/><path d="M12 16v3"/>'
};
const NAME: Record<string, string> = { nav_co2: "Nachhaltigkeit", nav_uebergabe: "Übergabe" };

export function installiere() {
  const w = window as any, V = w.VVIEWS, I = w.I18N;
  V.co2 = nachhaltigkeitView;
  V.uebergabe = uebergabeView;
  // Nach „KPI & Governance“, vor dem Trenner zu Daten und Verwaltung
  const neu = [["co2", "nav_co2"], ["uebergabe", "nav_uebergabe"]].filter(([k]) => !V.NAV.some((n: string[]) => n[0] === k));
  const pos = V.NAV.findIndex((n: string[]) => n[0] === "sep");
  V.NAV.splice(pos < 0 ? V.NAV.length : pos, 0, ...neu);
  const ico = V.ico;
  V.ico = (k: string) => (SYMBOL[k] ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SYMBOL[k]}</svg>` : ico(k));
  const t = I.t;
  I.t = (k: string) => (NAME[k] ? tr(NAME[k]!) : t(k));
}
