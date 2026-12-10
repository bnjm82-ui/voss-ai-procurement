import type { Stufe } from "@voss/core";

export const ROLLEN = ["admin", "geschaeftsleitung", "einkaufsleitung", "einkauf", "lesen"] as const;
export type Rolle = (typeof ROLLEN)[number];

export const ROLLEN_TEXT: Record<Rolle, string> = {
  admin: "Administration",
  geschaeftsleitung: "Geschäftsleitung",
  einkaufsleitung: "Einkaufsleitung",
  einkauf: "Einkauf",
  lesen: "Nur lesen"
};

export type Recht = "daten.lesen" | "daten.importieren" | "projekte.verwalten" | "regelwerk.aendern" | "audit.lesen" | "benutzer.verwalten";

const RECHTE: Record<Rolle, Recht[]> = {
  admin: ["daten.lesen", "daten.importieren", "projekte.verwalten", "regelwerk.aendern", "audit.lesen", "benutzer.verwalten"],
  geschaeftsleitung: ["daten.lesen", "daten.importieren", "projekte.verwalten", "regelwerk.aendern", "audit.lesen"],
  einkaufsleitung: ["daten.lesen", "daten.importieren", "projekte.verwalten", "audit.lesen"],
  einkauf: ["daten.lesen", "daten.importieren"],
  lesen: ["daten.lesen"]
};

export const darf = (r: Rolle, recht: Recht) => RECHTE[r].includes(recht);

/**
 * Wer darf auf welcher Freigabestufe entscheiden.
 * Stufe A: Einkauf löst die autonome Vergabe aus (protokolliert). Stufe B: Einkaufsleitung. Stufe C: Geschäftsleitung.
 * Höhere Stufen dürfen immer auch tiefere entscheiden. Die Administration entscheidet nie über Vergaben.
 */
const MIN_STUFE_ROLLE: Record<Stufe, Rolle[]> = {
  0: ["einkauf", "einkaufsleitung", "geschaeftsleitung"],
  1: ["einkaufsleitung", "geschaeftsleitung"],
  2: ["geschaeftsleitung"]
};
export const darfEntscheiden = (r: Rolle, stufe: Stufe) => MIN_STUFE_ROLLE[stufe].includes(r);
export const wer = (stufe: Stufe) => ["Einkauf", "Einkaufsleitung", "Geschäftsleitung"][stufe]!;
