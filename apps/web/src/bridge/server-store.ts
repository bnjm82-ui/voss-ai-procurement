/**
 * Datenspeicher im Serverbetrieb: gleiche Schnittstelle wie der lokale Speicher (window.VSTORE),
 * Importe gehen an die API, das Ergebnis ersetzt die geladenen Projektdaten.
 */
import { parseCsv, type BieterPruefung, type EingelesenesAngebot, type Szenario } from "@voss/core";
import { api, type Ich } from "../api";

const PREFS = "voss.prefs";

/** Prüfdaten vom Server (Bonität, Performance) mit dem eingestellten Bonitätsanbieter */
export type ServerPruefung = BieterPruefung & { anbieter: { quelle: string; live: boolean } };

export function createServerStore(VD: Szenario, ich: Ich, projektId: string, angebote: Record<string, EingelesenesAngebot[]> = {}, pruefung: ServerPruefung = { bonitaet: {}, performance: {}, anbieter: { quelle: "demo", live: false } }) {
  let prefs: Record<string, unknown> = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS) || "{}"); } catch { prefs = {}; }
  // Im Demo-Mandanten zeigen die Ansichten die Bieter als "Platzhalter", bis eine eigene Liste importiert ist
  let eigeneBieter = !ich.mandant.demo, eigenesLv = !ich.mandant.demo;
  return {
    csv: parseCsv,
    async importDatei(kind: "bieter" | "lv", text: string, dateiname = "") {
      if (!ich.rechte.importieren) throw new Error("Ihre Rolle darf keine Daten importieren");
      if (kind === "bieter") {
        const r = await api<{ anzahl: number; bieter: Szenario["BIETER"] }>("POST", "/api/bieter/import", { csv: text, dateiname });
        VD.BIETER.splice(0, VD.BIETER.length, ...r.bieter);
        eigeneBieter = true;
        // Neue Bieternummern: Bonität und Bewertungen (über den Firmennamen zugeordnet) neu laden
        try { Object.assign(pruefung, await api<ServerPruefung>("GET", "/api/bieter/pruefung")); } catch { /* bleibt beim alten Stand */ }
        return r.anzahl;
      }
      const r = await api<{ anzahl: number; lv: Szenario["LV"] }>("POST", `/api/projekte/${projektId}/lv/import`, { csv: text, dateiname });
      Object.assign(VD.LV, r.lv);
      eigenesLv = true;
      return r.anzahl;
    },
    bieter: () => (eigeneBieter ? VD.BIETER : null),
    lv: (_k: string) => null,
    angebote: (k: string) => angebote[k],
    angeboteAlle: angebote,
    pruefung: () => pruefung,
    pruefungServer: pruefung,
    info: () => ({ bieter: eigeneBieter ? VD.BIETER.length : 0, lv: eigenesLv ? Object.keys(VD.LV).length : 0 }),
    /** Zurücksetzen gibt es im Serverbetrieb nicht: Importe sind protokolliert */
    reset: undefined,
    get: <T>(k: string, d: T): T => (k in prefs ? (prefs[k] as T) : d),
    set(k: string, v: unknown) { prefs[k] = v; try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* egal */ } }
  };
}
