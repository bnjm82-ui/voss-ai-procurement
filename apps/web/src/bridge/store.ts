/**
 * Lokaler Datenspeicher (importierte Bieterlisten und LV) im Browser.
 * Nur im Offline-Demo-Modus ohne Server; im Normalbetrieb gilt der Server-Speicher (server-store.ts).
 */
import { bieterAusCsv, lvAusCsv, parseCsv, type Bieter, type CsvZeile, type LvZeile } from "@voss/core";

const KEY = "voss.cockpit.v2";
type Daten = { bieter?: Bieter[]; lv?: Record<string, LvZeile[]>; [k: string]: unknown };

export function createStore(storage: Storage | undefined = globalThis.localStorage) {
  let S: Daten = {};
  try { S = JSON.parse(storage?.getItem(KEY) || "{}"); } catch { S = {}; }
  // Ältere Importe (Cockpit 2.0) wurden ungeprüft gespeichert: beim Laden bereinigen
  if (Array.isArray(S.bieter)) S.bieter = bieterAusCsv(S.bieter.map(b => ({ firma: String(b.name ?? ""), ort: String(b.ort ?? ""), kanton: String(b.kt ?? ""), land: String(b.land ?? ""), bkp: (Array.isArray(b.bkp) ? b.bkp : []).join(" "), praeq: b.praeq ? "ja" : "nein", bewertung: String(b.rating ?? ""), iso: b.iso ? "ja" : "nein", nachh: String(b.nachh ?? ""), auftr: String(b.auftr ?? ""), neu: b.neu ? "ja" : "nein" })));
  const save = () => { try { storage?.setItem(KEY, JSON.stringify(S)); } catch { /* Speicher voll oder gesperrt */ } };
  return {
    csv: parseCsv,
    importBieter(rows: CsvZeile[]) { S.bieter = bieterAusCsv(rows); save(); return S.bieter.length; },
    importLV(rows: CsvZeile[]) { S.lv = lvAusCsv(rows); save(); return Object.keys(S.lv).length; },
    async importDatei(kind: "bieter" | "lv", text: string, _name?: string) { const rows = parseCsv(text); return kind === "bieter" ? this.importBieter(rows) : this.importLV(rows); },
    bieter: () => S.bieter ?? null,
    lv: (k: string) => S.lv?.[k] ?? null,
    info: () => ({ bieter: S.bieter?.length ?? 0, lv: S.lv ? Object.keys(S.lv).length : 0 }),
    reset() { S = {}; save(); },
    get: <T>(k: string, d: T): T => (k in S ? (S[k] as T) : d),
    set(k: string, v: unknown) { S[k] = v; save(); }
  };
}
export type Store = ReturnType<typeof createStore>;
