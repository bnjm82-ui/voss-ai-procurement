/**
 * Bonitätsprüfung von Bietern: eine Schnittstelle, mehrere Anbieter.
 *
 * - demo: fiktive, reproduzierbare Auskünfte (Standard, Vorführung und Tests)
 * - zefix: Handelsregister über die öffentliche REST-Schnittstelle des Bundes (ZefixPublicREST).
 *   Liefert Status (aktiv, in Liquidation, gelöscht) und UID, aber keinen Bonitätsindex.
 *   Zugangsdaten beim Eidg. Amt für das Handelsregister beantragen (kostenlos): ZEFIX_BENUTZER, ZEFIX_PASSWORT.
 * - creditreform, crif, moneyhouse: kostenpflichtige Auskunfteien. Zugang, Endpunkte und Feldbelegung
 *   stehen im Vertrag und in der Schnittstellendokumentation des Anbieters und sind nicht öffentlich.
 *   Der Anschluss erfolgt hier, sobald Vertrag und Dokumentation vorliegen (Klasse Auskunftei unten).
 *
 * Auswahl über BONITAET=demo|zefix|creditreform|crif|moneyhouse. Für Auskunfteien zusätzlich
 * BONITAET_URL und BONITAET_SCHLUESSEL (nie im Code oder Chat, nur als Umgebungsvariable beim Hosting).
 *
 * Datenschutz: Bonitätsauskünfte betreffen Firmen, bei Einzelunternehmen aber auch Personen (DSG).
 * Abgefragt wird nur für konkrete Vergaben (berechtigtes Interesse), jede Abfrage steht im Prüfprotokoll.
 */
import { bonitaetsAmpel, demoBonitaet, type Bieter, type Bonitaet, type BonitaetsQuelle, type HrStatus } from "@voss/core";

export interface BonitaetsAnbieter {
  readonly quelle: BonitaetsQuelle;
  /** true, wenn echte Daten abgefragt werden */
  readonly live: boolean;
  pruefe(b: Bieter): Promise<Bonitaet>;
}

export class BonitaetsFehler extends Error {}

const heute = () => new Date().toISOString().slice(0, 10);

/** Fiktive Auskünfte, Stand heute */
export const demoAnbieter = (): BonitaetsAnbieter => ({
  quelle: "demo", live: false,
  async pruefe(b) { return { ...demoBonitaet(b), stand: heute() }; }
});

/**
 * Handelsregister (Zefix). Ohne Bonitätsindex: aktive Firmen erhalten einen neutralen Wert (Gelb, „nur Handelsregister geprüft“),
 * damit nie der Eindruck einer vollständigen Bonitätsprüfung entsteht.
 * Ungetestet gegen den Live-Dienst (in der Entwicklungsumgebung gesperrt): vor dem Einsatz mit echten Zugangsdaten prüfen.
 */
export function zefixAnbieter(benutzer: string, passwort: string, basis = "https://www.zefix.admin.ch/ZefixPublicREST/api/v1", f: typeof fetch = fetch): BonitaetsAnbieter {
  const auth = "Basic " + Buffer.from(`${benutzer}:${passwort}`).toString("base64");
  const hole = async (pfad: string, init: RequestInit = {}) => {
    const r = await f(basis + pfad, { ...init, headers: { authorization: auth, accept: "application/json", "content-type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(15_000) });
    if (r.status === 404) return null;
    if (!r.ok) throw new BonitaetsFehler(`Handelsregister nicht erreichbar (${r.status})`);
    return r.json() as Promise<unknown>;
  };
  return {
    quelle: "zefix", live: true,
    async pruefe(b) {
      const uidNr = b.uid?.replace(/\D/g, "");
      const treffer = uidNr ? await hole(`/company/uid/CHE${uidNr}`) : await hole("/company/search", { method: "POST", body: JSON.stringify({ name: b.name, activeOnly: false }) });
      const liste = (Array.isArray(treffer) ? treffer : treffer ? [treffer] : []) as Record<string, unknown>[];
      const firma = liste.find(x => String(x.name ?? "").toLowerCase() === b.name.toLowerCase()) ?? liste[0];
      const st = String(firma?.status ?? "").toUpperCase();
      const hr_status: HrStatus = !firma ? "unbekannt" : st === "ACTIVE" || st === "EXISTIEREND" ? "aktiv" : st === "BEING_CANCELLED" || st === "IN_LIQUIDATION" ? "liquidation" : st === "CANCELLED" || st === "GELOESCHT" ? "geloescht" : "unbekannt";
      const uidRoh = String(firma?.uid ?? "").replace(/\D/g, "");
      const o = {
        bieter: b.id, uid: uidRoh.length === 9 ? `CHE-${uidRoh.slice(0, 3)}.${uidRoh.slice(3, 6)}.${uidRoh.slice(6)}` : b.uid ?? null, quelle: "zefix" as const, stand: heute(),
        score: hr_status === "aktiv" ? 60 : hr_status === "unbekannt" ? 50 : 10, hr_status, betreibungen: 0, zahlungsverhalten: "unbekannt" as const,
        gruendungsjahr: null, limite_chf: null,
        hinweise: [firma ? "Nur Handelsregister geprüft, keine Bonitätsauskunft" : "Firma im Handelsregister nicht gefunden"]
      };
      return { ...o, ampel: bonitaetsAmpel(o) };
    }
  };
}

/**
 * Kostenpflichtige Auskunftei (Creditreform, CRIF, Moneyhouse). Die Zuordnung der Antwortfelder hängt vom
 * gebuchten Produkt ab und wird mit der Dokumentation des Anbieters ergänzt. Bis dahin meldet die Abfrage klar,
 * dass der Anschluss fehlt, statt Werte zu erfinden.
 */
export function auskunftei(quelle: "creditreform" | "crif" | "moneyhouse", url?: string, schluessel?: string): BonitaetsAnbieter {
  const NAME = { creditreform: "Creditreform", crif: "CRIF", moneyhouse: "Moneyhouse" }[quelle];
  return {
    quelle, live: true,
    async pruefe() {
      if (!url || !schluessel) throw new BonitaetsFehler(`${NAME}: Zugang fehlt (BONITAET_URL, BONITAET_SCHLUESSEL)`);
      throw new BonitaetsFehler(`${NAME}: Anschluss noch nicht eingerichtet. Er wird mit der Schnittstellendokumentation aus dem Vertrag ergänzt.`);
    }
  };
}

export function bonitaetAusUmgebung(env: NodeJS.ProcessEnv = process.env): BonitaetsAnbieter {
  const q = (env.BONITAET ?? "demo").toLowerCase();
  if (q === "zefix") {
    if (!env.ZEFIX_BENUTZER || !env.ZEFIX_PASSWORT) throw new Error("BONITAET=zefix braucht ZEFIX_BENUTZER und ZEFIX_PASSWORT");
    return zefixAnbieter(env.ZEFIX_BENUTZER, env.ZEFIX_PASSWORT, env.ZEFIX_URL);
  }
  if (q === "creditreform" || q === "crif" || q === "moneyhouse") return auskunftei(q, env.BONITAET_URL, env.BONITAET_SCHLUESSEL);
  return demoAnbieter();
}
