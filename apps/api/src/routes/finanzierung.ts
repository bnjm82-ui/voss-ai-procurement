/**
 * Reporting für Banken und Investoren: Endkosten- und Terminprognose, Baukredit mit Tranchen nach Baufortschritt,
 * Monatsberichte (Kennzahlen eingefroren) und Datenraum für Due Diligence.
 * Rechte: lesen alle mit Projektzugriff (auch „Nur lesen“ für Investoren und Banken); Kredit, Fortschritt und
 * Berichte pflegt, wer Projekte verwaltet; Tranchen bei der Bank beantragen und Auszahlungen verbuchen nur die
 * Geschäftsleitung. Jede Änderung und jeder Dokumentabruf steht im Prüfprotokoll bzw. im Zugriffsprotokoll.
 */
import {
  antragHindernis, berichtKennzahlen, DATENRAUM_IDS, DATENRAUM_ORDNER, kreditStand, KREDIT_NACHWEISE, prognose, PROGNOSE_REGELN, standardKredit,
  type Baukredit, type BerichtKennzahlen, type PrognoseNachtrag, type NachweisArt, type PrognoseRegeln
} from "@voss/core";
import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { ladePakete } from "../daten.js";
import type { Db } from "../db/index.js";

const Param = z.object({ pid: z.uuid() });
/** „Heute“ als Kalenderwoche: Demo-Mandant im Referenzszenario KW 6 (wie die Oberfläche), sonst ISO-Woche */
export function heuteKw(demo: boolean, d = new Date()): number {
  if (demo) return 6;
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const tag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - tag);
  return Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

const NACHWEIS_ARTEN = Object.keys(KREDIT_NACHWEISE) as [NachweisArt, ...NachweisArt[]];
const Datum = z.string().regex(/^\d{4}-\d{2}-\d{2}/).max(30);
const TrancheZ = z.object({
  nr: z.number().int().min(1).max(50),
  meilenstein: z.string().trim().min(1).max(200),
  fortschritt: z.number().min(0).max(100),
  betrag: z.number().min(0).max(1e10),
  nachweise: z.array(z.object({ art: z.enum(NACHWEIS_ARTEN), erfuellt: z.boolean(), dokument: z.string().max(200).nullish(), datum: Datum.nullish() })).max(20),
  beantragt_am: Datum.nullish(),
  ausbezahlt_am: Datum.nullish(),
  ausbezahlt: z.number().min(0).max(1e10).nullish()
});
const KreditZ = z.object({
  bank: z.string().trim().max(200),
  limite: z.number().min(0).max(1e10),
  eigenmittel: z.number().min(0).max(1e10),
  eigenmittelEinbezahlt: z.number().min(0).max(1e10),
  zinsProzent: z.number().min(0).max(20),
  tranchen: z.array(TrancheZ).min(1).max(30)
});
const RegelnZ = z.object({
  reserveOffen: z.number().min(0).max(30), reserveVergeben: z.number().min(0).max(30), nachtragAnteil: z.number().min(0).max(100),
  gelbAb: z.number().min(0).max(50), rotAb: z.number().min(0).max(50), terminGelbAb: z.number().int().min(0).max(52), terminRotAb: z.number().int().min(0).max(52)
}).refine(r => r.rotAb >= r.gelbAb && r.terminRotAb >= r.terminGelbAb, { message: "Rot muss mindestens so hoch sein wie Gelb" });

/**
 * Nachträge für die Prognose. Das Nachtragsmodul hat noch keine Server-Tabelle; sobald es eine gibt,
 * werden sie hier gelesen. Bis dahin fliessen nur Vergaben und Reserven ein.
 */
export async function ladeNachtraegeFuerPrognose(_db: Db, _mandantId: string, _projektId: string): Promise<PrognoseNachtrag[]> {
  return [];
}

interface Stand { kredit: Baukredit; eigenerKredit: boolean; regeln: PrognoseRegeln }

async function projekt(db: Db, mandantId: string, pid: string) {
  const [p] = await db.query<{ id: string; name: string }>("SELECT id, name FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
  if (!p) throw new Fehler(404, "Projekt nicht gefunden");
  return p;
}

async function ladeStand(db: Db, mandantId: string, pid: string, budget: number): Promise<Stand> {
  const [f] = await db.query<{ kredit: Baukredit | null; regeln: Partial<PrognoseRegeln> }>("SELECT kredit, regeln FROM finanzierung WHERE projekt_id = $1 AND mandant_id = $2", [pid, mandantId]);
  return { kredit: f?.kredit ?? standardKredit(budget), eigenerKredit: Boolean(f?.kredit), regeln: { ...PROGNOSE_REGELN, ...f?.regeln } };
}

async function speichereKredit(db: Db, mandantId: string, pid: string, k: Baukredit) {
  await db.query(`INSERT INTO finanzierung (projekt_id, mandant_id, kredit) VALUES ($1, $2, $3)
    ON CONFLICT (projekt_id) DO UPDATE SET kredit = EXCLUDED.kredit, geaendert_am = now()`, [pid, mandantId, JSON.stringify(k)]);
}

/** Prognose und Kreditstand aus den Serverdaten (gleiche Fachlogik wie Oberfläche und Bericht) */
export async function berechne(db: Db, mandantId: string, pid: string, demo: boolean, kw?: number) {
  const [P, E, N] = await Promise.all([
    ladePakete(db, mandantId, pid),
    db.query<{ bkp: string; betrag: number | null; angebot: number }>(
      `SELECT p.bkp, e.betrag, p.angebot FROM entscheid e JOIN paket p ON p.id = e.paket_id WHERE e.mandant_id = $1 AND p.projekt_id = $2 AND e.art = 'freigabe'`, [mandantId, pid]),
    ladeNachtraegeFuerPrognose(db, mandantId, pid)
  ]);
  const budget = P.reduce((a, p) => a + p.b, 0);
  const st = await ladeStand(db, mandantId, pid, budget);
  const vergeben = Object.fromEntries(E.map(e => [e.bkp, e.betrag ?? e.angebot]));
  const heute = kw ?? heuteKw(demo);
  const pr = prognose({ P, vergeben, nachtraege: N, heuteKW: heute, regeln: st.regeln });
  return { P, st, pr, nachtraege: N, heute, kredit: kreditStand(st.kredit, pr.summe.prognose, P) };
}

export async function finanzierungRouten(app: FastifyInstance) {
  const db = app.db;
  const Kw = z.object({ kw: z.coerce.number().int().min(1).max(53).optional() });

  app.get("/projekte/:pid/finanzierung", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = Param.parse(req.params);
    const { kw } = Kw.parse(req.query);
    await projekt(db, b.mandant_id, pid);
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo, kw);
    const berichte = await db.query(`SELECT r.id, r.monat, r.kennzahlen, r.kommentar, r.erstellt_am, u.name AS erstellt_von
      FROM investorenbericht r LEFT JOIN benutzer u ON u.id = r.erstellt_von WHERE r.mandant_id = $1 AND r.projekt_id = $2 ORDER BY r.monat DESC, r.erstellt_am DESC LIMIT 36`, [b.mandant_id, pid]);
    const gl = b.rolle === "geschaeftsleitung";
    const verwalten = ["geschaeftsleitung", "einkaufsleitung", "admin"].includes(b.rolle);
    return {
      heute_kw: x.heute, kredit: x.st.kredit, kredit_erfasst: x.st.eigenerKredit, regeln: x.st.regeln, nachtraege: x.nachtraege,
      prognose: x.pr, kreditstand: x.kredit, berichte,
      darf: { pflegen: verwalten, beantragen: gl, bericht: verwalten, hochladen: b.rolle !== "lesen", loeschen: verwalten }
    };
  });

  app.put("/projekte/:pid/finanzierung/kredit", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = Param.parse(req.params);
    const neu = KreditZ.parse(req.body);
    await projekt(db, b.mandant_id, pid);
    const P = await ladePakete(db, b.mandant_id, pid);
    const alt = (await ladeStand(db, b.mandant_id, pid, P.reduce((a, p) => a + p.b, 0))).kredit;
    // Status der Tranchen (beantragt/ausbezahlt) und Fortschrittsmeldungen ändern nur die eigenen Aktionen
    const tranchen = neu.tranchen.map(t => { const a = alt.tranchen.find(x => x.nr === t.nr); return { ...t, beantragt_am: a?.beantragt_am ?? null, ausbezahlt_am: a?.ausbezahlt_am ?? null, ausbezahlt: a?.ausbezahlt ?? null }; });
    for (const a of alt.tranchen) if ((a.beantragt_am || a.ausbezahlt_am) && !tranchen.some(t => t.nr === a.nr)) throw new Fehler(409, "Beantragte oder ausbezahlte Tranchen können nicht entfernt werden");
    const k: Baukredit = { ...neu, tranchen, fortschritt: alt.fortschritt };
    await db.tx(async t => {
      await speichereKredit(t, b.mandant_id, pid, k);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "baukredit.geaendert", objekt: neu.bank || "Baukredit", details: { projekt: pid, limite: neu.limite, eigenmittel: neu.eigenmittel, tranchen: neu.tranchen.length } });
    });
    return k;
  });

  app.put("/projekte/:pid/finanzierung/regeln", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = Param.parse(req.params);
    const r = RegelnZ.parse(req.body);
    await projekt(db, b.mandant_id, pid);
    await db.tx(async t => {
      await t.query(`INSERT INTO finanzierung (projekt_id, mandant_id, regeln) VALUES ($1, $2, $3)
        ON CONFLICT (projekt_id) DO UPDATE SET regeln = EXCLUDED.regeln, geaendert_am = now()`, [pid, b.mandant_id, JSON.stringify(r)]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "prognose.regeln", objekt: pid, details: r });
    });
    return r;
  });

  /** Baufortschritt bestätigen (Bauleitung bzw. Bauherrenvertretung) */
  app.post("/projekte/:pid/finanzierung/fortschritt", async (req, reply) => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = Param.parse(req.params);
    const m = z.object({ prozent: z.number().min(0).max(100), datum: Datum, notiz: z.string().trim().max(500).default("") }).parse(req.body);
    await projekt(db, b.mandant_id, pid);
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo);
    const k = x.st.kredit;
    k.fortschritt.push({ prozent: m.prozent, datum: m.datum.slice(0, 10), von: b.name, ...(m.notiz ? { notiz: m.notiz } : {}) });
    await db.tx(async t => {
      await speichereKredit(t, b.mandant_id, pid, k);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "baufortschritt.gemeldet", objekt: `${m.prozent} %`, details: { projekt: pid, datum: m.datum } });
    });
    return reply.code(201).send(kreditStand(k, x.pr.summe.prognose, x.P));
  });

  /** Nachweis einer Tranche abhaken bzw. mit einem Dokument aus dem Datenraum belegen */
  app.put("/projekte/:pid/finanzierung/tranchen/:nr/nachweise/:art", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, nr, art } = Param.extend({ nr: z.coerce.number().int(), art: z.enum(NACHWEIS_ARTEN) }).parse(req.params);
    const n = z.object({ erfuellt: z.boolean(), dokument: z.uuid().nullish() }).parse(req.body);
    await projekt(db, b.mandant_id, pid);
    if (n.dokument && !(await db.query("SELECT 1 FROM datenraum_dokument WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 AND geloescht_am IS NULL", [n.dokument, pid, b.mandant_id])).length)
      throw new Fehler(404, "Dokument nicht gefunden");
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo);
    const k = x.st.kredit, t = k.tranchen.find(t => t.nr === nr);
    if (!t) throw new Fehler(404, "Tranche nicht gefunden");
    if (t.beantragt_am || t.ausbezahlt_am) throw new Fehler(409, "Tranche ist bereits beantragt; Nachweise sind eingefroren");
    const nw = t.nachweise.find(x => x.art === art);
    if (!nw) throw new Fehler(404, "Dieser Nachweis gehört nicht zur Tranche");
    Object.assign(nw, { erfuellt: n.erfuellt, dokument: n.dokument ?? null, datum: n.erfuellt ? new Date().toISOString().slice(0, 10) : null });
    await db.tx(async q => {
      await speichereKredit(q, b.mandant_id, pid, k);
      await protokolliere(q, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "tranche.nachweis", objekt: `Tranche ${nr}`, details: { projekt: pid, art, erfuellt: n.erfuellt, dokument: n.dokument ?? null } });
    });
    return kreditStand(k, x.pr.summe.prognose, x.P);
  });

  /** Tranche bei der Bank beantragen (nur Geschäftsleitung, alle Nachweise vorhanden, Fortschritt erreicht) */
  app.post("/projekte/:pid/finanzierung/tranchen/:nr/antrag", async req => {
    const b = erfordere(req, "daten.lesen");
    if (b.rolle !== "geschaeftsleitung") throw new Fehler(403, "Tranchen beantragt nur die Geschäftsleitung");
    const { pid, nr } = Param.extend({ nr: z.coerce.number().int() }).parse(req.params);
    await projekt(db, b.mandant_id, pid);
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo);
    const k = x.st.kredit, t = k.tranchen.find(t => t.nr === nr);
    if (!t) throw new Fehler(404, "Tranche nicht gefunden");
    const grund = antragHindernis(t, x.kredit.fortschritt);
    if (grund) throw new Fehler(409, grund);
    t.beantragt_am = new Date().toISOString().slice(0, 10);
    await db.tx(async q => {
      await speichereKredit(q, b.mandant_id, pid, k);
      await protokolliere(q, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "tranche.beantragt", objekt: `Tranche ${nr}: ${t.meilenstein}`, details: { projekt: pid, betrag: t.betrag, fortschritt: x.kredit.fortschritt, bank: k.bank } });
    });
    return kreditStand(k, x.pr.summe.prognose, x.P);
  });

  /** Auszahlung der Bank verbuchen (nur Geschäftsleitung) */
  app.post("/projekte/:pid/finanzierung/tranchen/:nr/auszahlung", async req => {
    const b = erfordere(req, "daten.lesen");
    if (b.rolle !== "geschaeftsleitung") throw new Fehler(403, "Auszahlungen verbucht nur die Geschäftsleitung");
    const { pid, nr } = Param.extend({ nr: z.coerce.number().int() }).parse(req.params);
    const a = z.object({ betrag: z.number().min(0).max(1e10), datum: Datum }).parse(req.body);
    await projekt(db, b.mandant_id, pid);
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo);
    const k = x.st.kredit, t = k.tranchen.find(t => t.nr === nr);
    if (!t) throw new Fehler(404, "Tranche nicht gefunden");
    if (!t.beantragt_am) throw new Fehler(409, "Tranche ist noch nicht beantragt");
    if (t.ausbezahlt_am) throw new Fehler(409, "Tranche ist bereits ausbezahlt");
    Object.assign(t, { ausbezahlt_am: a.datum.slice(0, 10), ausbezahlt: a.betrag });
    await db.tx(async q => {
      await speichereKredit(q, b.mandant_id, pid, k);
      await protokolliere(q, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "tranche.ausbezahlt", objekt: `Tranche ${nr}: ${t.meilenstein}`, details: { projekt: pid, betrag: a.betrag, datum: a.datum } });
    });
    return kreditStand(k, x.pr.summe.prognose, x.P);
  });

  /* ---------- Monatsbericht ---------- */
  app.post("/projekte/:pid/berichte", async (req, reply) => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = Param.parse(req.params);
    const { monat, kommentar, kw } = z.object({ monat: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), kommentar: z.string().trim().max(4000).default(""), kw: z.number().int().min(1).max(53).optional() }).parse(req.body);
    await projekt(db, b.mandant_id, pid);
    const x = await berechne(db, b.mandant_id, pid, b.mandant_demo, kw);
    const kz: BerichtKennzahlen = berichtKennzahlen(monat, x.pr, x.kredit, x.st.kredit);
    const r = await db.tx(async t => {
      const [r] = await t.query<{ id: string; erstellt_am: string }>("INSERT INTO investorenbericht (mandant_id, projekt_id, monat, kennzahlen, kommentar, erstellt_von) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, erstellt_am",
        [b.mandant_id, pid, monat, JSON.stringify(kz), kommentar, b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "bericht.erstellt", objekt: `Monatsbericht ${monat}`, details: { projekt: pid, prognose: kz.prognose, ampel: kz.kostenAmpel } });
      return r!;
    });
    return reply.code(201).send({ id: r.id, monat, kennzahlen: kz, kommentar, erstellt_am: r.erstellt_am, erstellt_von: b.name });
  });

  /* ---------- Datenraum ---------- */
  app.get("/projekte/:pid/datenraum", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = Param.parse(req.params);
    await projekt(db, b.mandant_id, pid);
    const [dokumente, zugriffe] = await Promise.all([
      db.query(`SELECT d.id, d.ordner, d.name, d.typ, d.groesse, d.sha256, d.version, d.vertraulich, d.hochgeladen_am, u.name AS hochgeladen_von,
          (SELECT count(*)::int FROM datenraum_zugriff z WHERE z.dokument_id = d.id AND z.aktion = 'heruntergeladen') AS abrufe
        FROM datenraum_dokument d LEFT JOIN benutzer u ON u.id = d.hochgeladen_von
        WHERE d.mandant_id = $1 AND d.projekt_id = $2 AND d.geloescht_am IS NULL ORDER BY d.ordner, d.name, d.version DESC`, [b.mandant_id, pid]),
      db.query(`SELECT z.zeit, z.aktion, d.name AS dokument, d.version, u.name AS benutzer, u.rolle
        FROM datenraum_zugriff z LEFT JOIN datenraum_dokument d ON d.id = z.dokument_id LEFT JOIN benutzer u ON u.id = z.benutzer_id
        WHERE z.mandant_id = $1 AND z.projekt_id = $2 ORDER BY z.zeit DESC, z.id DESC LIMIT 100`, [b.mandant_id, pid])
    ]);
    return { ordner: DATENRAUM_ORDNER, dokumente, zugriffe };
  });

  app.post("/projekte/:pid/datenraum", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = Param.parse(req.params);
    const d = z.object({
      ordner: z.enum(DATENRAUM_IDS), name: z.string().trim().min(1).max(200), typ: z.string().max(120).default("application/octet-stream"),
      inhalt: z.base64().max(Math.ceil(4 * 1024 * 1024 / 3) * 4), vertraulich: z.boolean().default(false)
    }).parse(req.body);
    await projekt(db, b.mandant_id, pid);
    const bytes = Buffer.from(d.inhalt, "base64");
    if (!bytes.length) throw new Fehler(400, "Die Datei ist leer");
    const name = d.name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const dok = await db.tx(async t => {
      const [v] = await t.query<{ v: number }>("SELECT coalesce(max(version), 0)::int AS v FROM datenraum_dokument WHERE projekt_id = $1 AND ordner = $2 AND lower(name) = lower($3)", [pid, d.ordner, name]);
      const [r] = await t.query<{ id: string; version: number; hochgeladen_am: string }>(
        "INSERT INTO datenraum_dokument (mandant_id, projekt_id, ordner, name, typ, groesse, sha256, version, vertraulich, inhalt, hochgeladen_von) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id, version, hochgeladen_am",
        [b.mandant_id, pid, d.ordner, name, d.typ, bytes.length, sha256, (v?.v ?? 0) + 1, d.vertraulich, bytes, b.id]);
      await t.query("INSERT INTO datenraum_zugriff (mandant_id, projekt_id, dokument_id, benutzer_id, aktion) VALUES ($1, $2, $3, $4, 'hochgeladen')", [b.mandant_id, pid, r!.id, b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "datenraum.hochgeladen", objekt: name, details: { projekt: pid, ordner: d.ordner, version: r!.version, sha256, groesse: bytes.length } });
      return r!;
    });
    return reply.code(201).send({ id: dok.id, ordner: d.ordner, name, typ: d.typ, groesse: bytes.length, sha256, version: dok.version, vertraulich: d.vertraulich, hochgeladen_am: dok.hochgeladen_am, hochgeladen_von: b.name, abrufe: 0 });
  });

  app.get("/projekte/:pid/datenraum/:id/datei", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, id } = Param.extend({ id: z.uuid() }).parse(req.params);
    const [d] = await db.query<{ name: string; typ: string; inhalt: Uint8Array; sha256: string }>(
      "SELECT name, typ, inhalt, sha256 FROM datenraum_dokument WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 AND geloescht_am IS NULL", [id, pid, b.mandant_id]);
    if (!d) throw new Fehler(404, "Dokument nicht gefunden");
    await db.query("INSERT INTO datenraum_zugriff (mandant_id, projekt_id, dokument_id, benutzer_id, aktion) VALUES ($1, $2, $3, $4, 'heruntergeladen')", [b.mandant_id, pid, id, b.id]);
    const ascii = d.name.replace(/[^\w.\- ]+/g, "_");
    // Immer als Anhang ausliefern (kein Ausführen von HTML/SVG im Kontext der App)
    return reply.header("content-type", "application/octet-stream").header("x-content-type-options", "nosniff")
      .header("content-disposition", `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(d.name)}`)
      .header("x-sha256", d.sha256).header("cache-control", "no-store").send(Buffer.from(d.inhalt));
  });

  app.delete("/projekte/:pid/datenraum/:id", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, id } = Param.extend({ id: z.uuid() }).parse(req.params);
    await db.tx(async t => {
      const [d] = await t.query<{ name: string; version: number }>("UPDATE datenraum_dokument SET geloescht_am = now() WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 AND geloescht_am IS NULL RETURNING name, version", [id, pid, b.mandant_id]);
      if (!d) throw new Fehler(404, "Dokument nicht gefunden");
      await t.query("INSERT INTO datenraum_zugriff (mandant_id, projekt_id, dokument_id, benutzer_id, aktion) VALUES ($1, $2, $3, $4, 'geloescht')", [b.mandant_id, pid, id, b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "datenraum.entfernt", objekt: d.name, details: { projekt: pid, version: d.version } });
    });
    return { ok: true };
  });
}
