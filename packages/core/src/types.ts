/** Vertragsart: L Lieferung, W Werkleistung, LW Lieferung mit Montage */
export type Vertragsart = "L" | "W" | "LW";
/** Kraljic-Quadrant eines Beschaffungspakets */
export type Kraljic = "Routine" | "Hebel" | "Engpass" | "Strategisch";
export type Nachhaltigkeit = "A" | "B" | "C";

/** Beschaffungspaket je BKP-Arbeitsgattung (SN 506 500) */
export interface Paket {
  /** BKP-Nummer */
  k: string;
  /** Bezeichnung */
  n: string;
  /** Menge (Freitext) */
  q: string;
  a: Vertragsart;
  /** Budget (Kostenvoranschlag) in CHF netto */
  b: number;
  /** Bestes Angebot in CHF netto */
  o: number;
  kr: Kraljic;
  /** Neuer, nicht präqualifizierter Lieferant */
  nw: boolean;
  /** Lieferzeit in Wochen */
  lz: number;
  /** Montage-Kalenderwoche */
  mk: number;
  /** Quelle der Menge (BIM-Element, Plan) */
  src: string;
  /** Sparpotenzial */
  sp: string;
}

export interface Bieter {
  id: string;
  name: string;
  ort: string;
  kt: string;
  land: string;
  bkp: string[];
  praeq: boolean;
  /** Bewertung 1 bis 5 */
  rating: number;
  iso: boolean;
  nachh: Nachhaltigkeit;
  /** Reaktionszeit in Tagen */
  reakt: number;
  auftr: number;
  neu: boolean;
  /** Unternehmens-Identifikationsnummer (CHE-123.456.789), falls bekannt */
  uid?: string | null;
}

/** LV-Position: [Text, Menge, Einheit, Kostengewicht] */
export type LvZeile = [text: string, menge: number, einheit: string, gewicht: number];

export interface Projekt {
  name: string;
  kurz: string;
  ort: string;
  gf: number;
  whg: number;
  waehrung: string;
  start: string;
  fiktiv: boolean;
}

export interface Schwellen {
  /** bis hier vergibt der Agent autonom (Stufe A) */
  A: number;
  /** bis hier gibt die Einkaufsleitung frei (Stufe B), darüber die Geschäftsleitung (Stufe C) */
  B: number;
}

export interface Szenario {
  projekt: Projekt;
  schwellen: Schwellen;
  P: Paket[];
  LV: Record<string, LvZeile[]>;
  BIETER: Bieter[];
  [weitere: string]: unknown;
}
