import type { Kraljic, Paket, Schwellen, Vertragsart } from "./types.js";

export const MUSTER: Record<Kraljic, string> = { Routine: "M1 Katalog", Hebel: "M2 Wettbewerb", Engpass: "M3 Versorgung", Strategisch: "M4 Partner" };
export const ART: Record<Vertragsart, string> = { L: "Lieferung", W: "Werkleistung", LW: "Lieferung mit Montage" };

export type RegelId = "budget" | "neu" | "kraljic" | "werk";
export const REGELN: { id: RegelId; t: string; kurz: string }[] = [
  { id: "budget", t: "Angebot mehr als 10 % über Budget", kurz: "über Budget" },
  { id: "neu", t: "Neuer, nicht präqualifizierter Lieferant", kurz: "neuer Lieferant" },
  { id: "kraljic", t: "Engpass- oder strategisches Gut (Kraljic)", kurz: "Engpass/strategisch" },
  { id: "werk", t: "Werkvertrag (Haftung, SIA 118)", kurz: "Werkvertrag" }
];

/** Freigabestufe: 0 = A (Agent autonom), 1 = B (Einkaufsleitung), 2 = C (Geschäftsleitung) */
export type Stufe = 0 | 1 | 2;
export const STUFE = ["A", "B", "C"] as const;
export const STUFE_TXT = ["Agent vergibt autonom", "Einkaufsleitung gibt frei", "Geschäftsleitung gibt frei"] as const;
export const STUFE_WER = ["Agent (mit Protokoll)", "Einkaufsleitung", "Geschäftsleitung"] as const;
/** Aufwand in Arbeitstagen je Stufe, manuell und mit Agenten (Annahmen Referenzszenario) */
export const MAN = [12, 21, 30] as const;
export const AGT = [1.5, 4, 7] as const;

export interface Regelwerk extends Schwellen {
  regeln: Record<RegelId, boolean>;
}

export function regelwerk(s: Schwellen): Regelwerk {
  return { regeln: { budget: true, neu: true, kraljic: true, werk: true }, A: s.A, B: s.B };
}

export interface Freigabe {
  l: Stufe;
  /** ausgelöste Eskalationsregeln */
  f: RegelId[];
}

/** Bestimmt die Freigabestufe eines Pakets aus Wertgrenzen und Eskalationsregeln. */
export function freigabestufe(p: Paket, rw: Regelwerk): Freigabe {
  let l: Stufe = p.o <= rw.A ? 0 : p.o <= rw.B ? 1 : 2;
  const f: RegelId[] = [];
  const eskaliere = (id: RegelId) => { f.push(id); if (l < 1) l = 1; };
  if (rw.regeln.budget && p.o > p.b * 1.1) eskaliere("budget");
  if (rw.regeln.neu && p.nw) eskaliere("neu");
  if (rw.regeln.kraljic && (p.kr === "Engpass" || p.kr === "Strategisch")) eskaliere("kraljic");
  if (rw.regeln.werk && p.a === "W") eskaliere("werk");
  return { l, f };
}

/** Späteste Bestell-KW: Montage-KW minus Lieferzeit minus 2 Wochen Reserve. */
export const bestellKW = (p: Pick<Paket, "mk" | "lz">): number => p.mk - p.lz - 2;
