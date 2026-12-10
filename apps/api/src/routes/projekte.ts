/** Projekte anlegen, BKP-Pakete importieren, Exporte (CSV). */
import { bewertung, fehlendePositionen, paketeAusCsv, parseCsv, STUFE } from "@voss/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { ladePaket } from "../daten.js";
import { sprache, t } from "../sprache.js";

/** Sprache eines Exports: ?sprache=fr, sonst Accept-Language des Browsers */
const spracheAus = (req: { query: unknown; headers: Record<string, unknown> }) => sprache((req.query as Record<string, unknown> | undefined)?.sprache ?? req.headers["accept-language"]);
import { preisspiegelFuer } from "./ki.js";

/** CSV-Zelle: Trenner und Anführungszeichen maskieren, Formeln entschärfen (CSV-Injection in Excel) */
const zelle = (v: unknown) => {
  let s = v == null ? "" : typeof v === "number" ? String(Math.round(v * 100) / 100) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = "'" + s;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (kopf: string[], zeilen: unknown[][]) => "﻿" + [kopf, ...zeilen].map(z => z.map(zelle).join(";")).join("\r\n") + "\r\n";
const sende = (reply: FastifyReply, name: string, inhalt: string) =>
  reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", `attachment; filename="${name.replace(/[^\w.-]+/g, "_")}"`).send(inhalt);

export async function projektRouten(app: FastifyInstance) {
  const db = app.db;

  app.post("/projekte", async (req, reply) => {
    const b = erfordere(req, "projekte.verwalten");
    const p = z.object({ name: z.string().trim().min(2).max(200), kurz: z.string().trim().min(1).max(60), ort: z.string().trim().max(120).default(""), start: z.string().trim().max(40).default("") }).parse(req.body);
    const pr = await db.tx(async t => {
      const [pr] = await t.query<{ id: string }>("INSERT INTO projekt (mandant_id, name, kurz, ort, daten) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [b.mandant_id, p.name, p.kurz, p.ort, JSON.stringify({ start: p.start, waehrung: "CHF" })]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "projekt.angelegt", objekt: p.name, details: {} });
      return pr!;
    });
    return reply.code(201).send({ id: pr.id, ...p });
  });

  app.post("/projekte/:pid/pakete/import", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = z.object({ pid: z.uuid() }).parse(req.params);
    const { csv: text, dateiname } = z.object({ csv: z.string().min(1).max(4 * 1024 * 1024), dateiname: z.string().max(200).default("") }).parse(req.body);
    const [pr] = await db.query("SELECT id FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, b.mandant_id]);
    if (!pr) throw new Fehler(404, "Projekt nicht gefunden");
    const { pakete, fehler } = paketeAusCsv(parseCsv(text));
    if (!pakete.length) throw Object.assign(new Fehler(400, "Keine gültigen BKP-Pakete in der Datei"), { fehler });
    const erg = await db.tx(async t => {
      let neu = 0, aktualisiert = 0;
      const uebersprungen: string[] = [];
      for (const k of pakete) {
        const [alt] = await t.query<{ id: string; vergeben: boolean }>(
          "SELECT p.id, EXISTS (SELECT 1 FROM entscheid e WHERE e.paket_id = p.id AND e.art = 'freigabe') AS vergeben FROM paket p WHERE p.projekt_id = $1 AND p.bkp = $2", [pid, k.k]);
        if (alt?.vergeben) { uebersprungen.push(k.k); continue; }
        const werte = [k.n, k.q, k.a, k.b, k.o, k.kr, k.nw, k.lz, k.mk, k.src, k.sp];
        if (alt) { await t.query("UPDATE paket SET bezeichnung = $2, menge = $3, art = $4, budget = $5, angebot = $6, kraljic = $7, neuer_lieferant = $8, lieferzeit_wo = $9, montage_kw = $10, quelle = $11, sparpotenzial = $12 WHERE id = $1", [alt.id, ...werte]); aktualisiert++; }
        else { await t.query("INSERT INTO paket (mandant_id, projekt_id, bkp, bezeichnung, menge, art, budget, angebot, kraljic, neuer_lieferant, lieferzeit_wo, montage_kw, quelle, sparpotenzial) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)", [b.mandant_id, pid, k.k, ...werte]); neu++; }
      }
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "pakete.importiert", objekt: dateiname || "CSV", details: { projekt: pid, neu, aktualisiert, uebersprungen, fehler: fehler.length } });
      return { neu, aktualisiert, uebersprungen };
    });
    return { ...erg, fehler };
  });

  app.get("/projekte/:pid/export/vergaben.csv", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = z.object({ pid: z.uuid() }).parse(req.params);
    const [pr] = await db.query<{ kurz: string }>("SELECT kurz FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, b.mandant_id]);
    if (!pr) throw new Fehler(404, "Projekt nicht gefunden");
    const rows = await db.query<{ bkp: string; bezeichnung: string; budget: number; art: string; stufe: number; regeln: string[]; bieter_name: string | null; betrag: number | null; begruendung: string; benutzer: string; rolle: string; erstellt_am: Date }>(
      `SELECT p.bkp, p.bezeichnung, p.budget, e.art, e.stufe, e.regeln, e.bieter_name, e.betrag, e.begruendung, u.name AS benutzer, u.rolle, e.erstellt_am
         FROM entscheid e JOIN paket p ON p.id = e.paket_id JOIN benutzer u ON u.id = e.benutzer_id
        WHERE e.mandant_id = $1 AND p.projekt_id = $2 ORDER BY p.bkp, e.erstellt_am`, [b.mandant_id, pid]);
    const sp = spracheAus(req), x = (s: string) => t(sp, s);
    return sende(reply, `${x("Vergaben")}_${pr.kurz}.csv`, csv(
      ["BKP", "Bezeichnung", "Budget CHF", "Entscheid", "Stufe", "Ausgelöste Regeln", "Bieter", "Betrag CHF", "Abweichung zum Budget %", "Begründung", "Person", "Rolle", "Zeitpunkt"].map(x),
      rows.map(r => [r.bkp, r.bezeichnung, r.budget, x(r.art), STUFE[r.stufe], r.regeln.join(", "), r.bieter_name, r.betrag, r.betrag != null ? Math.round((r.betrag / r.budget - 1) * 1000) / 10 : null, r.begruendung, r.benutzer, x(r.rolle), new Date(r.erstellt_am).toISOString()])));
  });

  app.get("/projekte/:pid/pakete/:bkp/export/preisspiegel.csv", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, bkp } = z.object({ pid: z.uuid(), bkp: z.string().max(10) }).parse(req.params);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    const m = await preisspiegelFuer(db, b.mandant_id, pid, p), R = bewertung(m);
    const fehlt = (i: number, j: number) => fehlendePositionen(m.bid[i]!).includes(j);
    const sp = spracheAus(req), tx = (s: string) => t(sp, s);
    const zeilen: unknown[][] = m.pos.map((x, j) => [x.nr, x.t, x.q, x.u, x.kv, ...m.bid.map((bb, i) => (fehlt(i, j) ? tx("fehlt") : bb.ep[j]))]);
    zeilen.push(["", tx("Total netto"), "", "", m.kv, ...m.bid.map(bb => bb.total)]);
    zeilen.push(["", tx("Vergleichspreis inkl. fehlender Positionen"), "", "", "", ...m.bid.map((_, i) => R.find(r => r.i === i)!.cmp)]);
    zeilen.push(["", tx("Punkte (Preis 60, Termin 20, Qualität 15, Nachhaltigkeit 5)"), "", "", "", ...m.bid.map((_, i) => Math.round(R.find(r => r.i === i)!.s * 100) / 100)]);
    zeilen.push(["", tx("Rang"), "", "", "", ...m.bid.map((_, i) => R.findIndex(r => r.i === i) + 1)]);
    zeilen.push(["", m.quelle === "angebote" ? tx("Quelle: eingelesene Angebote") : tx("Quelle: simulierte Angebote (Referenzszenario)")]);
    return sende(reply, `${tx("Preisspiegel")}_${tx("BKP")}_${bkp}.csv`, csv(["Pos.", "Beschrieb", "Menge", "Einheit", "KV EP"].map(tx).concat(m.bid.map(bb => bb.name)), zeilen));
  });
}
