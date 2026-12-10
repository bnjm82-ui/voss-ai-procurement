/** Schnittstellen: ERP-Export (Abacus, SAP), E-Mail-Benachrichtigungen, Ausschreibungen von simap.ch. */
import { STUFE } from "@voss/core";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { t, type Sprache } from "../sprache.js";
import { abacusCsv, ErpEinstellungen, sapCsv, sapIdocXml, type Bestellung } from "../schnittstellen/erp.js";
import { simapDemo, type Ausschreibung } from "../schnittstellen/simap.js";

const ProjektParam = z.object({ pid: z.uuid() });

const sende = (reply: FastifyReply, name: string, typ: string, inhalt: string) =>
  reply.header("content-type", `${typ}; charset=utf-8`).header("content-disposition", `attachment; filename="${name.replace(/[^\w.-]+/g, "_")}"`).send(inhalt);

export async function schnittstellenRouten(app: FastifyInstance) {
  const db = app.db;

  const ladeErp = async (mandantId: string) => {
    const [m] = await db.query<{ schnittstellen: { erp?: unknown } }>("SELECT schnittstellen FROM mandant WHERE id = $1", [mandantId]);
    return ErpEinstellungen.parse(m?.schnittstellen?.erp ?? {});
  };

  /** Überblick für die Verwaltung */
  app.get("/schnittstellen", async req => {
    const b = erfordere(req, "daten.lesen");
    const [u] = await db.query<{ mail_benachrichtigung: boolean }>("SELECT mail_benachrichtigung FROM benutzer WHERE id = $1", [b.id]);
    return {
      erp: await ladeErp(b.mandant_id),
      mail: { server: app.mail.versand.aktiv, absender: app.mail.versand.absender, demo: b.mandant_demo, ich: u?.mail_benachrichtigung ?? true },
      simap: { modus: app.simap.modus }
    };
  });

  /* ---------- ERP-Export ---------- */
  app.put("/schnittstellen/erp", async req => {
    const b = erfordere(req, "regelwerk.aendern");
    const neu = ErpEinstellungen.parse(req.body);
    await db.tx(async t => {
      await t.query("UPDATE mandant SET schnittstellen = jsonb_set(schnittstellen, '{erp}', $2::jsonb) WHERE id = $1", [b.mandant_id, JSON.stringify(neu)]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "schnittstellen.erp", objekt: "ERP-Export", details: { sap: neu.sap, mwst_satz: neu.mwst_satz, abacus: neu.abacus, kreditoren: Object.keys(neu.kreditoren).length } });
    });
    return neu;
  });

  async function bestellungen(mandantId: string, pid: string): Promise<{ kurz: string; L: Bestellung[] }> {
    const [pr] = await db.query<{ kurz: string; name: string }>("SELECT kurz, name FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
    if (!pr) throw new Fehler(404, "Projekt nicht gefunden");
    const rows = await db.query<{ bkp: string; bezeichnung: string; budget: number; bieter_name: string | null; betrag: number | null; stufe: number; benutzer: string; erstellt_am: Date; nr: string | null; ort: string | null; land: string | null }>(
      `SELECT p.bkp, p.bezeichnung, p.budget, e.bieter_name, e.betrag, e.stufe, u.name AS benutzer, e.erstellt_am, bi.nr, bi.ort, bi.land
         FROM entscheid e JOIN paket p ON p.id = e.paket_id JOIN benutzer u ON u.id = e.benutzer_id
         LEFT JOIN LATERAL (SELECT nr, ort, land FROM bieter WHERE mandant_id = e.mandant_id AND name = e.bieter_name ORDER BY nr LIMIT 1) bi ON true
        WHERE e.mandant_id = $1 AND p.projekt_id = $2 AND e.art = 'freigabe' AND e.betrag IS NOT NULL ORDER BY p.bkp`, [mandantId, pid]);
    return {
      kurz: pr.kurz,
      L: rows.map(r => ({ projekt: pr.kurz, projektName: pr.name, bkp: r.bkp, bezeichnung: r.bezeichnung, bieter: r.bieter_name ?? "", bieterNr: r.nr, bieterOrt: r.ort ?? "", bieterLand: r.land ?? "CH", betrag: r.betrag!, budget: r.budget, datum: new Date(r.erstellt_am), freigabeDurch: r.benutzer, stufe: STUFE[r.stufe as 0 | 1 | 2] }))
    };
  }

  const FORMATE = {
    "abacus.csv": { typ: "text/csv", name: "Abacus", bau: abacusCsv },
    "sap.csv": { typ: "text/csv", name: "SAP", bau: sapCsv },
    "sap-orders05.xml": { typ: "application/xml", name: "SAP_IDoc_ORDERS05", bau: sapIdocXml }
  } as const;

  app.get("/projekte/:pid/export/erp/:format", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, format } = ProjektParam.extend({ format: z.enum(Object.keys(FORMATE) as [keyof typeof FORMATE]) }).parse(req.params);
    const { kurz, L } = await bestellungen(b.mandant_id, pid);
    const f = FORMATE[format], e = await ladeErp(b.mandant_id);
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "export.erp", objekt: kurz, details: { projekt: pid, format, bestellungen: L.length } }));
    return sende(reply, `Bestellungen_${f.name}_${kurz}.${format.split(".").pop()}`, f.typ, f.bau(L, e));
  });

  /* ---------- E-Mail ---------- */
  app.put("/mail/ich", async req => {
    const b = erfordere(req);
    const { an } = z.object({ an: z.boolean() }).parse(req.body);
    await db.query("UPDATE benutzer SET mail_benachrichtigung = $1 WHERE id = $2", [an, b.id]);
    return { an };
  });

  app.get("/mail/ausgang", async req => {
    const b = erfordere(req, "audit.lesen");
    return db.query("SELECT id, an, betreff, text, anlass, status, fehler, erstellt_am FROM mail_ausgang WHERE mandant_id = $1 ORDER BY erstellt_am DESC LIMIT 100", [b.mandant_id]);
  });

  app.post("/mail/test", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async req => {
    const b = erfordere(req, "benutzer.verwalten");
    const [ich0] = await db.query<{ sprache: Sprache }>("SELECT sprache FROM benutzer WHERE id = $1", [b.id]);
    const s = ich0?.sprache ?? "de";
    await app.mail.melde(b.mandant_id, [{ email: b.email, name: b.name, sprache: s }], "test", `Voss AI Procurement: ${t(s, "Test-Nachricht")}`,
      () => `${t(s, "Guten Tag {n}", { n: b.name })}\n\n${t(s, "Diese Test-Nachricht bestätigt, dass Benachrichtigungen aus Voss AI Procurement ankommen.")}`);
    const [z0] = await db.query<{ status: string }>("SELECT status FROM mail_ausgang WHERE mandant_id = $1 AND anlass = 'test' ORDER BY erstellt_am DESC LIMIT 1", [b.mandant_id]);
    return { status: z0?.status ?? "demo", server: app.mail.versand.aktiv };
  });

  /* ---------- simap.ch ---------- */
  app.get("/simap/suche", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async req => {
    erfordere(req, "daten.lesen");
    const s = z.object({ q: z.string().trim().max(200).default(""), kanton: z.string().trim().regex(/^[A-Z]{2}$/).optional().or(z.literal("").transform(() => undefined)), weiter: z.string().max(200).optional(), demo: z.enum(["0", "1"]).default("0") }).parse(req.query);
    const quelle = s.demo === "1" ? simapDemo() : app.simap;
    try { return await quelle.suche(s); }
    catch (e) {
      req.log.warn({ err: e }, "simap nicht erreichbar");
      throw new Fehler(502, "simap.ch ist im Moment nicht erreichbar. Sie können die Demo-Beispiele ansehen oder es später nochmals versuchen.");
    }
  });

  const AusschreibungBody = z.object({
    quelle: z.enum(["simap", "simap-demo"]), id: z.string().trim().min(1).max(100), titel: z.string().trim().min(1).max(500),
    auftraggeber: z.string().max(300).default(""), ort: z.string().max(120).default(""), kanton: z.string().max(10).default(""),
    art: z.string().max(80).default(""), verfahren: z.string().max(80).default(""),
    publiziert: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null), frist: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
    url: z.string().max(500).refine(u => u === "" || u.startsWith("https://www.simap.ch/"), "Nur Links auf simap.ch").default(""),
    bkp: z.array(z.string().max(20)).max(50).default([]), cpv: z.array(z.string().max(20)).max(50).default([])
  });
  const SPALTEN = "id, quelle, extern_id, titel, auftraggeber, ort, kanton, art, verfahren, to_char(publiziert, 'YYYY-MM-DD') AS publiziert, to_char(frist, 'YYYY-MM-DD') AS frist, url, bkp, cpv, projekt_id, erstellt_am";

  app.get("/ausschreibungen", async req => {
    const b = erfordere(req, "daten.lesen");
    return db.query(`SELECT ${SPALTEN} FROM ausschreibung WHERE mandant_id = $1 ORDER BY frist NULLS LAST, erstellt_am DESC`, [b.mandant_id]);
  });

  app.post("/ausschreibungen", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const a: Ausschreibung = AusschreibungBody.parse(req.body);
    const zeile = await db.tx(async t => {
      const [z1] = await t.query(`INSERT INTO ausschreibung (mandant_id, quelle, extern_id, titel, auftraggeber, ort, kanton, art, verfahren, publiziert, frist, url, bkp, cpv, benutzer_id)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
          ON CONFLICT (mandant_id, quelle, extern_id) DO UPDATE SET titel = $4, frist = $11 RETURNING ${SPALTEN}`,
        [b.mandant_id, a.quelle, a.id, a.titel, a.auftraggeber, a.ort, a.kanton, a.art, a.verfahren, a.publiziert, a.frist, a.url, a.bkp, a.cpv, b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ausschreibung.gemerkt", objekt: a.titel.slice(0, 200), details: { quelle: a.quelle, id: a.id, frist: a.frist } });
      return z1;
    });
    return reply.code(201).send(zeile);
  });

  app.delete("/ausschreibungen/:id", async req => {
    const b = erfordere(req, "daten.importieren");
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    return db.tx(async t => {
      const [a] = await t.query<{ titel: string }>("DELETE FROM ausschreibung WHERE id = $1 AND mandant_id = $2 RETURNING titel", [id, b.mandant_id]);
      if (!a) throw new Fehler(404, "Ausschreibung nicht gefunden");
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ausschreibung.entfernt", objekt: a.titel.slice(0, 200), details: {} });
      return { ok: true };
    });
  });

  /** Aus einer Ausschreibung ein Projekt machen (Kalkulation und Einkauf der Unterakkordanten) */
  app.post("/ausschreibungen/:id/projekt", async (req, reply) => {
    const b = erfordere(req, "projekte.verwalten");
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const pr = await db.tx(async t => {
      const [a] = await t.query<{ titel: string; auftraggeber: string; ort: string; url: string; frist: string | null; extern_id: string; quelle: string; bkp: string[]; projekt_id: string | null }>(
        "SELECT titel, auftraggeber, ort, url, to_char(frist, 'YYYY-MM-DD') AS frist, extern_id, quelle, bkp, projekt_id FROM ausschreibung WHERE id = $1 AND mandant_id = $2 FOR UPDATE", [id, b.mandant_id]);
      if (!a) throw new Fehler(404, "Ausschreibung nicht gefunden");
      if (a.projekt_id) throw new Fehler(409, "Für diese Ausschreibung gibt es bereits ein Projekt");
      const name = a.titel.slice(0, 200), kurz = (a.titel.split(/[:,(–-]/)[0] ?? a.titel).trim().slice(0, 60) || "Ausschreibung";
      const [p] = await t.query<{ id: string }>("INSERT INTO projekt (mandant_id, name, kurz, ort, daten) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [b.mandant_id, name, kurz, a.ort.slice(0, 120), JSON.stringify({ waehrung: "CHF", ausschreibung: { quelle: a.quelle, id: a.extern_id, url: a.url, auftraggeber: a.auftraggeber, frist: a.frist, bkp: a.bkp } })]);
      await t.query("UPDATE ausschreibung SET projekt_id = $1 WHERE id = $2", [p!.id, id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "projekt.angelegt", objekt: name, details: { aus_ausschreibung: a.extern_id } });
      return { id: p!.id, name, kurz, ort: a.ort };
    });
    return reply.code(201).send(pr);
  });
}
