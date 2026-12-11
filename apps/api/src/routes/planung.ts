/**
 * Planfreigaben, Planänderungen mit Kostenfolge und Kostenschätzungen nach eBKP-H.
 * Freigaben folgen dem Vier-Augen-Prinzip; die Bauherrschaft entscheidet nach Freigabestufe der Kostenfolge.
 * Jede Revision, jede Freigabe und jede gespeicherte Schätzung steht im Prüfprotokoll.
 */
import {
  DISZIPLIN, FREIGABE_FEHLER, GRUND, PHASEN, STUFE, ZUSCHLAEGE_STANDARD, demoPlaene, kostenfolge, naechsterIndex, planStufe,
  pruefeFreigabe, summiere, type Plan, type PlanFreigabe, type PlanRevision, type SchaetzPosition
} from "@voss/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { darfEntscheiden, ROLLEN_TEXT, wer } from "../auth/rollen.js";
import { ladeRegelwerk } from "../daten.js";
import type { Db } from "../db/index.js";

const ProjektParam = z.object({ pid: z.uuid() });
const IdParam = z.object({ id: z.uuid() });
const datum = (d: string | Date) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));

async function projektPruefen(db: Db, mandantId: string, pid: string) {
  const [p] = await db.query<{ id: string; name: string }>("SELECT id, name FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
  if (!p) throw new Fehler(404, "Projekt nicht gefunden");
  return p;
}

interface PlanZeile { id: string; nr: string; titel: string; disziplin: Plan["disziplin"]; geschoss: string; massstab: string; }
interface RevZeile { id: string; plan_id: string; idx: string; datum: string | Date; verfasser: string; beschreibung: string; aenderung: PlanRevision["aenderung"]; benutzer_id: string | null; erfasst_von: string; }
interface FreigabeZeile { revision_id: string; rolle: PlanFreigabe["rolle"]; entscheid: PlanFreigabe["entscheid"]; benutzer_id: string | null; name: string; funktion: string; kommentar: string; erstellt_am: string | Date; }

export async function ladePlaene(db: Db, mandantId: string, pid: string, planId?: string): Promise<Plan[]> {
  const P = await db.query<PlanZeile>(`SELECT id, nr, titel, disziplin, geschoss, massstab FROM plan WHERE mandant_id = $1 AND projekt_id = $2 ${planId ? "AND id = $3" : ""} ORDER BY nr`, planId ? [mandantId, pid, planId] : [mandantId, pid]);
  if (!P.length) return [];
  const ids = P.map(p => p.id);
  const R = await db.query<RevZeile>("SELECT id, plan_id, idx, datum, verfasser, beschreibung, aenderung, benutzer_id, erfasst_von FROM plan_revision WHERE mandant_id = $1 AND plan_id = ANY($2::uuid[]) ORDER BY datum, idx", [mandantId, ids]);
  const F = R.length ? await db.query<FreigabeZeile>("SELECT revision_id, rolle, entscheid, benutzer_id, name, funktion, kommentar, erstellt_am FROM plan_freigabe WHERE mandant_id = $1 AND revision_id = ANY($2::uuid[]) ORDER BY erstellt_am", [mandantId, R.map(r => r.id)]) : [];
  return P.map(p => ({
    ...p,
    revisionen: R.filter(r => r.plan_id === p.id).map(r => ({
      id: r.id, index: r.idx, datum: datum(r.datum), verfasser: r.verfasser, beschreibung: r.beschreibung, aenderung: r.aenderung,
      erfasst_von: r.erfasst_von, ...(r.benutzer_id ? { erfasst_von_id: r.benutzer_id } : {}),
      freigaben: F.filter(f => f.revision_id === r.id).map(f => ({
        rolle: f.rolle, entscheid: f.entscheid, name: f.name, funktion: f.funktion, kommentar: f.kommentar, datum: datum(f.erstellt_am),
        ...(f.benutzer_id ? { benutzer_id: f.benutzer_id } : {})
      }))
    }))
  }));
}

const DISZIPLINEN = Object.keys(DISZIPLIN) as [Plan["disziplin"], ...Plan["disziplin"][]];
const GRUENDE = Object.keys(GRUND) as [keyof typeof GRUND, ...(keyof typeof GRUND)[]];
const PlanBody = z.object({
  nr: z.string().trim().min(1).max(40),
  titel: z.string().trim().min(1).max(200),
  disziplin: z.enum(DISZIPLINEN),
  geschoss: z.string().trim().max(60).default(""),
  massstab: z.string().trim().max(20).default("")
});
const AenderungBody = z.object({
  grund: z.enum(GRUENDE),
  termin_tage: z.number().int().min(0).max(1000).default(0),
  kosten: z.array(z.object({
    bkp: z.string().trim().regex(/^\d{1,3}(\.\d{1,3})?$/),
    ebkp: z.string().trim().regex(/^[A-JVWYZ]\d{2}$/).optional(),
    betrag: z.number().min(-1e9).max(1e9),
    text: z.string().trim().max(200).optional()
  })).max(50)
});
const RevisionBody = z.object({
  datum: z.iso.date().optional(),
  verfasser: z.string().trim().max(200).default(""),
  beschreibung: z.string().trim().min(1).max(2000),
  aenderung: AenderungBody.nullable().default(null)
});
const FreigabeBody = z.object({
  rolle: z.enum(["planung", "bauherr"]),
  entscheid: z.enum(["freigegeben", "zurueckgewiesen"]),
  kommentar: z.string().trim().max(2000).default("")
}).refine(x => x.entscheid === "freigegeben" || x.kommentar.length >= 3, { message: "Eine Zurückweisung braucht eine Begründung", path: ["kommentar"] });

const Position = z.object({
  id: z.string().max(40), code: z.string().regex(/^[A-JVWYZ]\d{2}$/), text: z.string().max(200),
  einheit: z.enum(["m²", "m³", "m", "Stk", "m² GF"]), menge: z.number().min(0).max(1e8), kennwert: z.number().min(0).max(1e7),
  bauteile: z.number().int().min(0).max(1e7).default(0), ohneMenge: z.number().int().min(0).max(1e7).default(0),
  quelle: z.enum(["modell", "klassifikation", "flaeche"]).default("modell")
});
const SchaetzungBody = z.object({
  bezeichnung: z.string().trim().min(1).max(200),
  modell: z.string().trim().max(200).default(""),
  phase: z.enum(["grob", "schaetzung", "voranschlag"]),
  gf: z.number().min(0).max(1e7),
  zuschlaege: z.object({ B: z.number().min(0).max(100), V: z.number().min(0).max(100), W: z.number().min(0).max(100), Y: z.number().min(0).max(100), Z: z.number().min(0).max(100) }).default(ZUSCHLAEGE_STANDARD),
  positionen: z.array(Position).min(1).max(500),
  nichtZugeordnet: z.array(z.object({ typ: z.string().max(100), anzahl: z.number().int().min(0) })).max(200).default([])
});

/** Wer in der Planung prüft: alle Fachrollen; die Administration und „Nur lesen“ nicht */
const PLANUNG_ROLLEN = new Set(["einkauf", "einkaufsleitung", "geschaeftsleitung"]);

export async function planungRouten(app: FastifyInstance) {
  const db = app.db;

  app.get("/projekte/:pid/planung", async req => {
    const u = erfordere(req, "daten.lesen");
    const { pid } = ProjektParam.parse(req.params);
    await projektPruefen(db, u.mandant_id, pid);
    const [plaene, rw, schaetzungen] = await Promise.all([
      ladePlaene(db, u.mandant_id, pid), ladeRegelwerk(db, u.mandant_id),
      db.query(`SELECT k.id, k.bezeichnung, k.modell, k.phase, k.total, k.erstellt_am, b.name AS benutzer FROM kostenschaetzung k LEFT JOIN benutzer b ON b.id = k.benutzer_id
                 WHERE k.mandant_id = $1 AND k.projekt_id = $2 ORDER BY k.erstellt_am DESC LIMIT 50`, [u.mandant_id, pid])
    ]);
    return { plaene, schwellen: { A: rw.A, B: rw.B }, schaetzungen, ich: { id: u.id, name: u.name, rolle: u.rolle } };
  });

  app.post("/projekte/:pid/plaene", async (req, reply) => {
    const u = erfordere(req, "daten.importieren");
    const { pid } = ProjektParam.parse(req.params);
    const x = PlanBody.parse(req.body);
    await projektPruefen(db, u.mandant_id, pid);
    const id = await db.tx(async t => {
      const [d] = await t.query("SELECT 1 FROM plan WHERE projekt_id = $1 AND lower(nr) = lower($2)", [pid, x.nr]);
      if (d) throw new Fehler(409, "Diese Plannummer gibt es im Projekt schon");
      const [r] = await t.query<{ id: string }>("INSERT INTO plan (mandant_id, projekt_id, nr, titel, disziplin, geschoss, massstab) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
        [u.mandant_id, pid, x.nr, x.titel, x.disziplin, x.geschoss, x.massstab]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: "plan.angelegt", objekt: x.nr, details: { titel: x.titel, disziplin: x.disziplin } });
      return r!.id;
    });
    return reply.code(201).send((await ladePlaene(db, u.mandant_id, pid, id))[0]);
  });

  /** Neue Revision (Planausgabe oder Änderung mit Kostenfolge) */
  app.post("/plaene/:id/revisionen", async (req, reply) => {
    const u = erfordere(req, "daten.importieren");
    const { id } = IdParam.parse(req.params);
    const x = RevisionBody.parse(req.body);
    const [p] = await db.query<{ projekt_id: string; nr: string }>("SELECT projekt_id, nr FROM plan WHERE id = $1 AND mandant_id = $2", [id, u.mandant_id]);
    if (!p) throw new Fehler(404, "Plan nicht gefunden");
    const rid = await db.tx(async t => {
      await t.query("SELECT pg_advisory_xact_lock(hashtext($1))", [id]);
      const [plan] = await ladePlaene(t, u.mandant_id, p.projekt_id, id);
      const idx = naechsterIndex(plan!);
      const [r] = await t.query<{ id: string }>(
        "INSERT INTO plan_revision (mandant_id, plan_id, idx, datum, verfasser, beschreibung, aenderung, benutzer_id, erfasst_von) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id",
        [u.mandant_id, id, idx, x.datum ?? new Date().toISOString().slice(0, 10), x.verfasser, x.beschreibung, x.aenderung ? JSON.stringify(x.aenderung) : null, u.id, u.name]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: "plan.revision", objekt: `${p.nr} ${idx}`, details: { beschreibung: x.beschreibung, kostenfolge: kostenfolge(x), grund: x.aenderung?.grund ?? null, termin_tage: x.aenderung?.termin_tage ?? 0 } });
      return r!.id;
    });
    const [plan] = await ladePlaene(db, u.mandant_id, p.projekt_id, id);
    return reply.code(201).send(plan!.revisionen.find(r => r.id === rid));
  });

  /** Freigabe oder Zurückweisung einer Revision durch Planung oder Bauherrschaft */
  app.post("/planrevisionen/:id/freigabe", async (req, reply) => {
    const u = erfordere(req, "daten.lesen");
    const { id } = IdParam.parse(req.params);
    const x = FreigabeBody.parse(req.body);
    const [rz] = await db.query<{ plan_id: string; projekt_id: string; nr: string; idx: string }>(
      "SELECT r.plan_id, p.projekt_id, p.nr, r.idx FROM plan_revision r JOIN plan p ON p.id = r.plan_id WHERE r.id = $1 AND r.mandant_id = $2", [id, u.mandant_id]);
    if (!rz) throw new Fehler(404, "Revision nicht gefunden");
    const rw = await ladeRegelwerk(db, u.mandant_id);
    const ergebnis = await db.tx(async t => {
      await t.query("SELECT pg_advisory_xact_lock(hashtext($1))", [id]);
      const [plan] = await ladePlaene(t, u.mandant_id, rz.projekt_id, rz.plan_id);
      const rev = plan!.revisionen.find(r => r.id === id)!;
      const stufe = planStufe(rev, rw);
      if (x.rolle === "planung" && !PLANUNG_ROLLEN.has(u.rolle)) throw new Fehler(403, "Für diese Aktion fehlt die Berechtigung");
      if (x.rolle === "bauherr" && !darfEntscheiden(u.rolle, stufe)) throw new Fehler(403, `Stufe ${STUFE[stufe]}: Entscheid nur durch ${wer(stufe)} oder höher`);
      const fehler = pruefeFreigabe(rev, x.rolle, u.id);
      if (fehler) throw new Fehler(409, FREIGABE_FEHLER[fehler]);
      await t.query("INSERT INTO plan_freigabe (mandant_id, revision_id, rolle, entscheid, benutzer_id, name, funktion, stufe, kommentar) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [u.mandant_id, id, x.rolle, x.entscheid, u.id, u.name, ROLLEN_TEXT[u.rolle], x.rolle === "bauherr" ? stufe : null, x.kommentar]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: x.entscheid === "freigegeben" ? "plan.freigegeben" : "plan.zurueckgewiesen", objekt: `${rz.nr} ${rz.idx}`, details: { rolle: x.rolle, stufe: x.rolle === "bauherr" ? STUFE[stufe] : null, kostenfolge: kostenfolge(rev), kommentar: x.kommentar } });
      return (await ladePlaene(t, u.mandant_id, rz.projekt_id, rz.plan_id))[0]!;
    });
    return reply.code(201).send(ergebnis);
  });

  /* ---------- Kostenschätzung nach eBKP-H ---------- */
  app.get("/kostenschaetzungen/:id", async req => {
    const u = erfordere(req, "daten.lesen");
    const { id } = IdParam.parse(req.params);
    const [k] = await db.query(`SELECT k.id, k.projekt_id, k.bezeichnung, k.modell, k.phase, k.total, k.daten, k.erstellt_am, b.name AS benutzer
      FROM kostenschaetzung k LEFT JOIN benutzer b ON b.id = k.benutzer_id WHERE k.id = $1 AND k.mandant_id = $2`, [id, u.mandant_id]);
    if (!k) throw new Fehler(404, "Kostenschätzung nicht gefunden");
    return k;
  });

  /** Stand speichern: der Server rechnet Beträge und Total aus Mengen und Kennwerten selbst nach */
  app.post("/projekte/:pid/kostenschaetzungen", async (req, reply) => {
    const u = erfordere(req, "daten.importieren");
    const { pid } = ProjektParam.parse(req.params);
    const x = SchaetzungBody.parse(req.body);
    await projektPruefen(db, u.mandant_id, pid);
    const s = summiere(x.positionen.map(p => ({ ...p, betrag: 0 })) as SchaetzPosition[], { phase: x.phase, gf: x.gf, zuschlaege: x.zuschlaege }, x.nichtZugeordnet);
    const id = await db.tx(async t => {
      const [r] = await t.query<{ id: string }>("INSERT INTO kostenschaetzung (mandant_id, projekt_id, bezeichnung, modell, phase, total, daten, benutzer_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
        [u.mandant_id, pid, x.bezeichnung, x.modell, x.phase, s.total, JSON.stringify(s), u.id]);
      await protokolliere(t, { mandant_id: u.mandant_id, benutzer_id: u.id, aktion: "kostenschaetzung.gespeichert", objekt: x.bezeichnung, details: { modell: x.modell, phase: PHASEN[x.phase].text, total: s.total, bauwerk: s.bauwerk } });
      return r!.id;
    });
    return reply.code(201).send({ id, schaetzung: s });
  });
}

/** Demo-Mandant: fiktive Pläne zum Referenzprojekt (Freigaben ohne Benutzerbezug, nur mit Namen) */
export async function seedPlanung(db: Db, mandantId: string, projektId: string): Promise<void> {
  await db.tx(async t => {
    for (const p of demoPlaene()) {
      const [pl] = await t.query<{ id: string }>("INSERT INTO plan (mandant_id, projekt_id, nr, titel, disziplin, geschoss, massstab) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
        [mandantId, projektId, p.nr, p.titel, p.disziplin, p.geschoss, p.massstab]);
      for (const r of p.revisionen) {
        const [rv] = await t.query<{ id: string }>("INSERT INTO plan_revision (mandant_id, plan_id, idx, datum, verfasser, beschreibung, aenderung, erfasst_von, erstellt_am) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id",
          [mandantId, pl!.id, r.index, r.datum, r.verfasser, r.beschreibung, r.aenderung ? JSON.stringify(r.aenderung) : null, r.erfasst_von ?? "", r.datum]);
        for (const f of r.freigaben)
          await t.query("INSERT INTO plan_freigabe (mandant_id, revision_id, rolle, entscheid, name, funktion, kommentar, erstellt_am) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
            [mandantId, rv!.id, f.rolle, f.entscheid, f.name, f.funktion ?? "", f.kommentar, f.datum]);
      }
    }
  });
}
