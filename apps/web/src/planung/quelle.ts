/**
 * Datenquelle der Ansicht „Planung“: im Serverbetrieb die API (gespeichert, protokolliert),
 * in der Offline-Demo fiktive Pläne; eigene Eingaben bleiben dann auf dem Gerät.
 */
import {
  demoPlaene, FREIGABE_FEHLER, naechsterIndex, pruefeFreigabe, summiere,
  type Aenderung, type FreigabeEntscheid, type FreigabeRolle, type Plan, type Schaetzung, type Schwellen, type Stufe
} from "@voss/core";
import { api, type Ich } from "../api";

export interface SchaetzKurz { id: string; bezeichnung: string; modell: string; phase: Schaetzung["phase"]; total: number; erstellt_am: string; benutzer: string | null; }
export interface PlanDaten { plaene: Plan[]; schwellen: Schwellen; schaetzungen: SchaetzKurz[]; }
export interface Person { id: string; name: string; funktion: string; }
export interface NeuerPlan { nr: string; titel: string; disziplin: Plan["disziplin"]; geschoss: string; massstab: string; }
export interface NeueRevision { verfasser: string; beschreibung: string; aenderung: Aenderung | null; }

export interface PlanQuelle {
  demo: boolean;
  laden(): Promise<PlanDaten>;
  person(): Person;
  darfErfassen(): boolean;
  darfPlanung(): boolean;
  darfBauherr(stufe: Stufe): boolean;
  neuerPlan(x: NeuerPlan): Promise<void>;
  neueRevision(planId: string, x: NeueRevision): Promise<void>;
  freigabe(revId: string, rolle: FreigabeRolle, entscheid: FreigabeEntscheid, kommentar: string): Promise<void>;
  speichere(s: Schaetzung, bezeichnung: string, modell: string): Promise<void>;
  schaetzung(id: string): Promise<Schaetzung>;
}

const g = () => window as any;

/* ---------- Offline-Demo ---------- */

/** Fiktive Personen, als die man in der Demo unterschreibt. rang: höchste Freigabestufe der Bauherrschaft (-1 = nur Planung) */
export const DEMO_PERSONEN: (Person & { rang: number })[] = [
  { id: "nb", name: "Nadia Brunner", funktion: "Gesamtleitung Planung", rang: -1 },
  { id: "ek", name: "Eva Kaufmann", funktion: "Einkauf", rang: 0 },
  { id: "el", name: "Elias Lang", funktion: "Einkaufsleitung", rang: 1 },
  { id: "gl", name: "Gabriela Leitner", funktion: "Geschäftsleitung", rang: 2 }
];
const PERSON_KEY = "voss.planung.person";

function demoQuelle(): PlanQuelle {
  const S = () => g().VSTORE;
  const plaene = (): Plan[] => S().get("planung.plaene", null) ?? demoPlaene();
  const speichern = (P: Plan[]) => S().set("planung.plaene", P);
  const schaetzungen = (): (SchaetzKurz & { daten: Schaetzung })[] => S().get("planung.schaetzungen", []);
  const ich = () => DEMO_PERSONEN.find(p => p.id === (sessionStorage.getItem(PERSON_KEY) ?? "el")) ?? DEMO_PERSONEN[2]!;
  const heute = () => new Date().toISOString().slice(0, 10);
  return {
    demo: true,
    async laden() { return { plaene: plaene(), schwellen: { A: g().VE?.state?.A ?? 25000, B: g().VE?.state?.B ?? 150000 }, schaetzungen: schaetzungen().map(({ daten: _d, ...k }) => k) }; },
    person: () => ich(),
    darfErfassen: () => true,
    darfPlanung: () => true,
    darfBauherr: stufe => ich().rang >= stufe,
    async neuerPlan(x) {
      const P = plaene();
      if (P.some(p => p.nr.toLowerCase() === x.nr.toLowerCase())) throw new Error("Diese Plannummer gibt es im Projekt schon");
      speichern([...P, { id: "p" + Date.now().toString(36), ...x, revisionen: [] }]);
    },
    async neueRevision(planId, x) {
      const P = plaene(), p = P.find(q => q.id === planId)!;
      p.revisionen.push({ id: "r" + Date.now().toString(36), index: naechsterIndex(p), datum: heute(), ...x, freigaben: [], erfasst_von: ich().name });
      speichern(P);
    },
    async freigabe(revId, rolle, entscheid, kommentar) {
      const P = plaene(), r = P.flatMap(p => p.revisionen).find(x => x.id === revId)!;
      const f = pruefeFreigabe(r, rolle, ich().name);
      if (f) throw new Error(FREIGABE_FEHLER[f]);
      r.freigaben.push({ rolle, entscheid, name: ich().name, funktion: ich().funktion, datum: heute(), kommentar });
      speichern(P);
    },
    async speichere(s, bezeichnung, modell) {
      S().set("planung.schaetzungen", [{ id: "k" + Date.now().toString(36), bezeichnung, modell, phase: s.phase, total: s.total, erstellt_am: new Date().toISOString(), benutzer: ich().name, daten: s }, ...schaetzungen()].slice(0, 30));
    },
    async schaetzung(id) { const k = schaetzungen().find(x => x.id === id); if (!k) throw new Error("Kostenschätzung nicht gefunden"); return k.daten; }
  };
}

export const waehlePerson = (id: string) => sessionStorage.setItem(PERSON_KEY, id);

/* ---------- Serverbetrieb ---------- */

const RANG: Record<string, number> = { einkauf: 0, einkaufsleitung: 1, geschaeftsleitung: 2 };

function serverQuelle(ich: Ich): PlanQuelle {
  const pid = () => g().VPROJEKT as string;
  return {
    demo: false,
    async laden() { return api<PlanDaten>("GET", `/api/projekte/${pid()}/planung`); },
    person: () => ({ id: ich.id, name: ich.name, funktion: ich.rolleText }),
    darfErfassen: () => ich.rechte.importieren,
    darfPlanung: () => ich.rolle in RANG,
    darfBauherr: stufe => (RANG[ich.rolle] ?? -1) >= stufe,
    async neuerPlan(x) { await api("POST", `/api/projekte/${pid()}/plaene`, x); },
    async neueRevision(planId, x) { await api("POST", `/api/plaene/${planId}/revisionen`, x); },
    async freigabe(revId, rolle, entscheid, kommentar) { await api("POST", `/api/planrevisionen/${revId}/freigabe`, { rolle, entscheid, kommentar }); },
    async speichere(s, bezeichnung, modell) {
      await api("POST", `/api/projekte/${pid()}/kostenschaetzungen`, { bezeichnung, modell, phase: s.phase, gf: s.gf, zuschlaege: Object.fromEntries(s.zuschlaege.map(z => [z.code, z.prozent])), positionen: s.positionen, nichtZugeordnet: s.nichtZugeordnet });
    },
    async schaetzung(id) {
      const k = await api<{ daten: Schaetzung }>("GET", `/api/kostenschaetzungen/${id}`);
      const d = k.daten;
      return summiere(d.positionen, { phase: d.phase, gf: d.gf, zuschlaege: Object.fromEntries(d.zuschlaege.map(z => [z.code, z.prozent])) as never }, d.nichtZugeordnet);
    }
  };
}

let aktuell: PlanQuelle | null = null;
export const setzeQuelle = (ich?: Ich) => { aktuell = ich ? serverQuelle(ich) : demoQuelle(); };
export const quelle = (): PlanQuelle => (aktuell ??= demoQuelle());
