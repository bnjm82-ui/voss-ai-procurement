/** Strukturierte Ausgaben der KI-Agenten (werden von der Claude-API gegen dieses Schema erzwungen). */
import { z } from "zod";

export const AngebotExtrakt = z.object({
  bieter: z.string().describe("Firmenname des Anbieters, wie im Angebot angegeben"),
  angebotsdatum: z.string().nullable().describe("Datum des Angebots im Format JJJJ-MM-TT, falls erkennbar"),
  gueltig_bis: z.string().nullable().describe("Gültigkeit des Angebots im Format JJJJ-MM-TT, falls angegeben"),
  positionen: z.array(z.object({
    lv_nr: z.string().nullable().describe("Positionsnummer aus dem Leistungsverzeichnis, z. B. 281.010, falls im Angebot genannt"),
    text: z.string().describe("Kurzbeschrieb der Position"),
    menge: z.number().nullable(),
    einheit: z.string().nullable(),
    einheitspreis: z.number().nullable().describe("Einheitspreis netto in CHF ohne MWST"),
    gesamt: z.number().nullable().describe("Positionstotal netto in CHF ohne MWST")
  })),
  total_netto: z.number().nullable().describe("Angebotssumme netto in CHF ohne MWST, nach Rabatt, vor Skonto"),
  rabatt_prozent: z.number().nullable(),
  skonto_prozent: z.number().nullable(),
  mwst_prozent: z.number().nullable(),
  lieferfrist_wo: z.number().nullable().describe("Liefer- oder Ausführungsfrist in Wochen ab Bestellung, falls angegeben"),
  vorbehalte: z.array(z.string()).describe("Vorbehalte, Ausschlüsse, Zusatzbedingungen, Teuerungsklauseln des Anbieters")
});
export type AngebotExtrakt = z.infer<typeof AngebotExtrakt>;

export const Analyse = z.object({
  zusammenfassung: z.string().describe("Zwei bis vier Sätze für die entscheidende Person"),
  empfehlung: z.object({
    bieter: z.string().describe("Name des empfohlenen Bieters, exakt wie im Preisspiegel"),
    begruendung: z.string()
  }),
  risiken: z.array(z.object({
    titel: z.string(),
    beschreibung: z.string(),
    schwere: z.enum(["hoch", "mittel", "gering"]),
    bieter: z.string().nullable()
  })),
  verhandlung: z.array(z.string()).describe("Konkrete Verhandlungsargumente oder -ziele mit Zahlen"),
  rueckfragen: z.array(z.object({ bieter: z.string(), frage: z.string() })).describe("Fragen zur Klärung an einzelne Bieter vor der Vergabe")
});
export type Analyse = z.infer<typeof Analyse>;
