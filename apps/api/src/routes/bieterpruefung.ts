/** Bieterprüfung: Bonitätsauskünfte einholen, abgeschlossene Aufträge bewerten, Scorecards lesen. */
import { scorecard, scorecards, type Auftragsbewertung, type Bieter, type Bonitaet, type BieterPruefung } from "@voss/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { ladeBieter } from "../daten.js";
import type { Db } from "../db/index.js";
import { BonitaetsFehler } from "../schnittstellen/bonitaet.js";

const key = (s: string) => s.trim().toLowerCase();

interface BonitaetZeile { bieter_name: string; quelle: Bonitaet["quelle"]; stand: string | Date; score: number; ampel: Bonitaet["ampel"]; daten: Partial<Bonitaet>; erstellt_am: string; benutzer: string | null; }
interface BewertungZeile { id: string; bieter_name: string; projekt: string; bkp: string; abgeschlossen: string | Date; auftragswert_chf: number; termintreue: number; qualitaet: number; kostentreue: number; nachtraege_prozent: number; maengel: number; kommentar: string; benutzer: string | null; erstellt_am: string; }

const datum = (d: string | Date) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
const alsBonitaet = (r: BonitaetZeile, nr: string): Bonitaet => ({
  uid: null, gruendungsjahr: null, limite_chf: null, betreibungen: 0, zahlungsverhalten: "unbekannt", hr_status: "unbekannt", hinweise: [],
  ...r.daten, bieter: nr, quelle: r.quelle, stand: datum(r.stand), score: r.score, ampel: r.ampel
});
const alsBewertung = (r: BewertungZeile, nr: string): Auftragsbewertung => ({
  id: r.id, bieter: nr, projekt: r.projekt, bkp: r.bkp, abgeschlossen: datum(r.abgeschlossen), auftragswert_chf: r.auftragswert_chf,
  termintreue: r.termintreue, qualitaet: r.qualitaet, kostentreue: r.kostentreue, nachtraege_prozent: r.nachtraege_prozent, maengel: r.maengel,
  kommentar: r.kommentar, ...(r.benutzer ? { bewertet_von: r.benutzer } : {})
});

const ladeBewertungen = (db: Db, mandantId: string, name?: string) => db.query<BewertungZeile>(
  `SELECT a.id, a.bieter_name, a.projekt, a.bkp, a.abgeschlossen, a.auftragswert_chf, a.termintreue, a.qualitaet, a.kostentreue, a.nachtraege_prozent, a.maengel, a.kommentar, u.name AS benutzer, a.erstellt_am
     FROM auftragsbewertung a LEFT JOIN benutzer u ON u.id = a.benutzer_id
    WHERE a.mandant_id = $1 ${name ? "AND lower(a.bieter_name) = lower($2)" : ""} ORDER BY a.abgeschlossen, a.erstellt_am`, name ? [mandantId, name] : [mandantId]);

/** Neueste Bonität und Scorecard je Bieter der aktuellen Liste (Zuordnung über den Firmennamen). */
export async function ladePruefung(db: Db, mandantId: string, bieter: Bieter[]): Promise<BieterPruefung> {
  const [B, A] = await Promise.all([
    db.query<BonitaetZeile>(
      `SELECT DISTINCT ON (lower(bieter_name)) bieter_name, quelle, stand, score, ampel, daten, erstellt_am, NULL AS benutzer
         FROM bonitaet WHERE mandant_id = $1 ORDER BY lower(bieter_name), erstellt_am DESC`, [mandantId]),
    ladeBewertungen(db, mandantId)
  ]);
  const nr = new Map(bieter.map(b => [key(b.name), b.id]));
  const bonitaet: Record<string, Bonitaet> = {};
  for (const r of B) { const id = nr.get(key(r.bieter_name)); if (id) bonitaet[id] = alsBonitaet(r, id); }
  const bew = A.flatMap(r => { const id = nr.get(key(r.bieter_name)); return id ? [alsBewertung(r, id)] : []; });
  return { bonitaet, performance: scorecards(bew) };
}

const NrParam = z.object({ nr: z.string().min(1).max(20) });
const BewertungBody = z.object({
  projekt: z.string().trim().min(1).max(200),
  bkp: z.string().trim().max(10).default(""),
  abgeschlossen: z.iso.date(),
  auftragswert_chf: z.number().min(0).max(1e10),
  termintreue: z.number().int().min(1).max(5),
  qualitaet: z.number().int().min(1).max(5),
  kostentreue: z.number().int().min(1).max(5),
  nachtraege_prozent: z.number().min(0).max(500),
  maengel: z.number().int().min(0).max(10_000),
  kommentar: z.string().trim().max(2000).default("")
});

export async function bieterpruefungRouten(app: FastifyInstance) {
  const db = app.db;

  const bieterVon = async (mandantId: string, nr: string) => {
    const b = (await ladeBieter(db, mandantId)).find(x => x.id === nr);
    if (!b) throw new Fehler(404, "Bieter nicht gefunden");
    return b;
  };

  /** Neueste Bonität und Scorecard aller Bieter */
  app.get("/bieter/pruefung", async req => {
    const b = erfordere(req, "daten.lesen");
    const p = await ladePruefung(db, b.mandant_id, await ladeBieter(db, b.mandant_id));
    return { ...p, anbieter: { quelle: app.bonitaet.quelle, live: app.bonitaet.live } };
  });

  /** Details eines Bieters: Bonitätsverlauf, Bewertungen, Scorecard */
  app.get("/bieter/:nr/pruefung", async req => {
    const u = erfordere(req, "daten.lesen");
    const { nr } = NrParam.parse(req.params);
    const b = await bieterVon(u.mandant_id, nr);
    const [verlauf, bew] = await Promise.all([
      db.query<BonitaetZeile>(`SELECT k.bieter_name, k.quelle, k.stand, k.score, k.ampel, k.daten, k.erstellt_am, x.name AS benutzer
                                 FROM bonitaet k LEFT JOIN benutzer x ON x.id = k.benutzer_id
                                WHERE k.mandant_id = $1 AND lower(k.bieter_name) = lower($2) ORDER BY k.erstellt_am DESC LIMIT 20`, [u.mandant_id, b.name]),
      ladeBewertungen(db, u.mandant_id, b.name)
    ]);
    const bewertungen = bew.map(r => alsBewertung(r, nr));
    return { bieter: b, bonitaet: verlauf[0] ? alsBonitaet(verlauf[0], nr) : null, verlauf: verlauf.map(r => ({ ...alsBonitaet(r, nr), abgefragt_am: r.erstellt_am, abgefragt_von: r.benutzer })), bewertungen, scorecard: scorecard(nr, bewertungen) };
  });

  /** Bonitätsauskunft beim eingestellten Anbieter einholen (wird gespeichert und protokolliert) */
  app.post("/bieter/:nr/bonitaet", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const u = erfordere(req, "daten.importieren");
    const { nr } = NrParam.parse(req.params);
    const b = await bieterVon(u.mandant_id, nr);
    let x: Bonitaet;
    try { x = await app.bonitaet.pruefe(b); }
    catch (e) { if (e instanceof BonitaetsFehler) throw new Fehler(502, e.message); throw e; }
    await db.tx(async t => {
      await t.query("INSERT INTO bonitaet (mandant_id, bieter_name, quelle, stand, score, ampel, daten, benutzer_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [u.mandant_id, b.name, x.quelle, x.stand, Math.round(x.score), x.ampel, JSON.stringify(x), u.id]);
      if (x.uid && !b.uid) await t.query("UPDATE bieter SET uid = $1 WHERE mandant_id = $2 AND nr = $3", [x.uid, u.mandant_id, nr]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: "bonitaet.geprueft", objekt: b.name, details: { quelle: x.quelle, ampel: x.ampel, score: x.score, stand: x.stand } });
    });
    return reply.code(201).send(x);
  });

  /** Abgeschlossenen Auftrag bewerten (nach der Abnahme) */
  app.post("/bieter/:nr/bewertungen", async (req, reply) => {
    const u = erfordere(req, "daten.importieren");
    const { nr } = NrParam.parse(req.params);
    const x = BewertungBody.parse(req.body);
    const b = await bieterVon(u.mandant_id, nr);
    const id = await db.tx(async t => {
      const [r] = await t.query<{ id: string }>(
        `INSERT INTO auftragsbewertung (mandant_id, bieter_name, projekt, bkp, abgeschlossen, auftragswert_chf, termintreue, qualitaet, kostentreue, nachtraege_prozent, maengel, kommentar, benutzer_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
        [u.mandant_id, b.name, x.projekt, x.bkp, x.abgeschlossen, x.auftragswert_chf, x.termintreue, x.qualitaet, x.kostentreue, x.nachtraege_prozent, x.maengel, x.kommentar, u.id]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: "bieter.bewertet", objekt: b.name, details: { projekt: x.projekt, bkp: x.bkp, termintreue: x.termintreue, qualitaet: x.qualitaet, kostentreue: x.kostentreue, nachtraege_prozent: x.nachtraege_prozent, maengel: x.maengel } });
      return r!.id;
    });
    const alle = (await ladeBewertungen(db, u.mandant_id, b.name)).map(r => alsBewertung(r, nr));
    return reply.code(201).send({ id, scorecard: scorecard(nr, alle) });
  });
}
