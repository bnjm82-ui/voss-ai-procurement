/**
 * Export freigegebener Vergaben als Bestellungen für Abacus und SAP.
 *
 * - Abacus: CSV (Semikolon, UTF-8 mit BOM) mit einer Zeile je Bestellung. Die Spalten werden einmalig
 *   im Importprofil von Abacus (AbaConnect / Auftragsbearbeitung) zugeordnet.
 * - SAP: CSV mit den Feldnamen der Bestelltabellen EKKO/EKPO (z. B. für das Migrationscockpit oder LSMW)
 *   und XML im IDoc-Format ORDERS05 (Nachrichtentyp ORDERS), eine IDoc je Bestellung.
 *
 * Buchungskreis, Einkaufsorganisation, Werk usw. sind je Mandant einstellbar (ErpEinstellungen).
 * Die Kreditorennummer ist die Bieternummer aus der Bieterliste, sofern nicht anders zugeordnet.
 */
import { z } from "zod";

export const ErpEinstellungen = z.object({
  mwst_satz: z.number().min(0).max(30).default(8.1),
  abacus: z.object({
    mandant_nr: z.string().trim().max(20).default(""),
    mwst_code: z.string().trim().max(10).default(""),
    kostenstelle: z.string().trim().max(30).default("")
  }).prefault({}),
  sap: z.object({
    buchungskreis: z.string().trim().max(4).default("1000"),
    einkaufsorg: z.string().trim().max(4).default("1000"),
    einkaufsgruppe: z.string().trim().max(3).default("001"),
    werk: z.string().trim().max(4).default("1000"),
    belegart: z.string().trim().max(4).default("NB"),
    warengruppe: z.string().trim().max(9).default(""),
    kontierung: z.string().trim().max(1).default("P"),
    psp_element: z.string().trim().max(24).default(""),
    mengeneinheit: z.string().trim().max(3).default("LE"),
    mengeneinheit_iso: z.string().trim().max(3).default("LS"),
    sender: z.string().trim().max(10).default("VOSS"),
    empfaenger: z.string().trim().max(10).default("")
  }).prefault({}),
  /** Abweichende Kreditorennummern je Bieter (Name → Nummer im ERP) */
  kreditoren: z.record(z.string().max(200), z.string().trim().max(20)).default({})
});
export type ErpEinstellungen = z.infer<typeof ErpEinstellungen>;
export const erpStandard = (): ErpEinstellungen => ErpEinstellungen.parse({});

/** Eine freigegebene Vergabe, wie sie exportiert wird */
export interface Bestellung {
  projekt: string;         // Kurzname des Projekts
  projektName: string;
  bkp: string;
  bezeichnung: string;
  bieter: string;
  bieterNr: string | null; // Nummer aus der Bieterliste
  bieterOrt: string;
  bieterLand: string;
  betrag: number;          // netto CHF
  budget: number;
  datum: Date;
  freigabeDurch: string;
  stufe: string;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const betrag = (n: number) => r2(n).toFixed(2);
const datumCh = (d: Date) => `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
const datumSap = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
/** Belegnummer, stabil je Projekt und Paket: V-<Projekt>-<BKP> */
export const belegNr = (b: Bestellung) => `V-${b.projekt.replace(/[^\w-]+/g, "").slice(0, 12).toUpperCase()}-${b.bkp.replace(/\W+/g, "")}`;
const kreditor = (b: Bestellung, e: ErpEinstellungen) => e.kreditoren[b.bieter] ?? b.bieterNr ?? "";

/** CSV-Zelle: Trenner und Anführungszeichen maskieren, Formeln entschärfen (CSV-Injection in Excel) */
export const zelle = (v: unknown) => {
  let s = v == null ? "" : typeof v === "number" ? String(r2(v)) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const csv = (kopf: string[], zeilen: unknown[][]) => "﻿" + [kopf, ...zeilen].map(z => z.map(zelle).join(";")).join("\r\n") + "\r\n";

export function abacusCsv(L: Bestellung[], e: ErpEinstellungen): string {
  return csv(
    ["Mandant", "Belegnummer", "Belegdatum", "Kreditor-Nr", "Kreditor", "Ort", "Land", "Projekt", "Kostenstelle", "Kostenart (BKP)", "Text",
      "Betrag netto", "MWST-Code", "MWST-Satz %", "MWST-Betrag", "Betrag brutto", "Währung", "Freigabestufe", "Freigegeben durch"],
    L.map(b => {
      const mwst = r2(b.betrag * e.mwst_satz / 100);
      return [e.abacus.mandant_nr, belegNr(b), datumCh(b.datum), kreditor(b, e), b.bieter, b.bieterOrt, b.bieterLand, b.projekt, e.abacus.kostenstelle, b.bkp,
        `BKP ${b.bkp} ${b.bezeichnung}`, betrag(b.betrag), e.abacus.mwst_code, e.mwst_satz.toFixed(1), betrag(mwst), betrag(b.betrag + mwst), "CHF", b.stufe, b.freigabeDurch];
    }));
}

/** SAP: eine Zeile je Bestellposition, Spaltennamen wie in EKKO/EKPO */
export function sapCsv(L: Bestellung[], e: ErpEinstellungen): string {
  const s = e.sap;
  return csv(
    ["IHREZ", "BSART", "BUKRS", "EKORG", "EKGRP", "LIFNR", "BEDAT", "WAERS", "EBELP", "TXZ01", "MATKL", "WERKS", "MENGE", "MEINS", "NETPR", "PEINH", "KNTTP", "PS_PSP_PNR", "BKP"],
    L.map(b => [belegNr(b), s.belegart, s.buchungskreis, s.einkaufsorg, s.einkaufsgruppe, kreditor(b, e), datumSap(b.datum), "CHF", "00010",
      `BKP ${b.bkp} ${b.bezeichnung}`.slice(0, 40), s.warengruppe, s.werk, "1", s.mengeneinheit, betrag(b.betrag), "1", s.kontierung, s.psp_element, b.bkp]));
}

const xml = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
const feld = (name: string, wert: unknown) => (wert === "" || wert == null ? "" : `<${name}>${xml(wert)}</${name}>`);

/** SAP-IDoc ORDERS05 als XML, eine IDoc je Bestellung */
export function sapIdocXml(L: Bestellung[], e: ErpEinstellungen, erstellt = new Date()): string {
  const s = e.sap;
  const idocs = L.map((b, i) => {
    const text = `BKP ${b.bkp} ${b.bezeichnung}`;
    return `<IDOC BEGIN="1">
<EDI_DC40 SEGMENT="1"><TABNAM>EDI_DC40</TABNAM><DOCNUM>${String(i + 1).padStart(16, "0")}</DOCNUM><DIRECT>2</DIRECT><IDOCTYP>ORDERS05</IDOCTYP><MESTYP>ORDERS</MESTYP><SNDPOR>VOSS</SNDPOR><SNDPRT>LS</SNDPRT>${feld("SNDPRN", s.sender)}<RCVPRT>LS</RCVPRT>${feld("RCVPRN", s.empfaenger)}<CREDAT>${datumSap(erstellt)}</CREDAT></EDI_DC40>
<E1EDK01 SEGMENT="1"><CURCY>CHF</CURCY>${feld("BSART", s.belegart)}<BELNR>${xml(belegNr(b))}</BELNR>${feld("RECIPNT_NO", kreditor(b, e))}</E1EDK01>
<E1EDK14 SEGMENT="1"><QUALF>011</QUALF>${feld("ORGID", s.buchungskreis)}</E1EDK14>
<E1EDK14 SEGMENT="1"><QUALF>014</QUALF>${feld("ORGID", s.einkaufsorg)}</E1EDK14>
<E1EDK14 SEGMENT="1"><QUALF>009</QUALF>${feld("ORGID", s.einkaufsgruppe)}</E1EDK14>
<E1EDK14 SEGMENT="1"><QUALF>013</QUALF>${feld("ORGID", s.belegart)}</E1EDK14>
<E1EDK03 SEGMENT="1"><IDDAT>012</IDDAT><DATUM>${datumSap(b.datum)}</DATUM></E1EDK03>
<E1EDKA1 SEGMENT="1"><PARVW>LF</PARVW>${feld("PARTN", kreditor(b, e))}<NAME1>${xml(b.bieter.slice(0, 35))}</NAME1>${feld("ORT01", b.bieterOrt)}${feld("LAND1", b.bieterLand)}</E1EDKA1>
<E1EDK02 SEGMENT="1"><QUALF>001</QUALF><BELNR>${xml(belegNr(b))}</BELNR><DATUM>${datumSap(b.datum)}</DATUM></E1EDK02>
<E1EDP01 SEGMENT="1"><POSEX>000010</POSEX><MENGE>1</MENGE>${feld("MENEE", s.mengeneinheit_iso)}<VPREI>${betrag(b.betrag)}</VPREI><PEINH>1</PEINH><NETWR>${betrag(b.betrag)}</NETWR>${feld("MATKL", s.warengruppe)}${feld("WERKS", s.werk)}
<E1EDP19 SEGMENT="1"><QUALF>001</QUALF><KTEXT>${xml(text.slice(0, 40))}</KTEXT></E1EDP19>
</E1EDP01>
<E1EDS01 SEGMENT="1"><SUMID>002</SUMID><SUMME>${betrag(b.betrag)}</SUMME><SUNIT>CHF</SUNIT></E1EDS01>
</IDOC>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Voss AI Procurement: freigegebene Vergaben als SAP-Bestellungen (IDoc ORDERS05). Erstellt ${erstellt.toISOString()} -->\n<ORDERS05>\n${idocs.join("\n")}\n</ORDERS05>\n`;
}
