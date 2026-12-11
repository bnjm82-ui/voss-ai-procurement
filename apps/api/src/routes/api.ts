import {
  bewertung, bieterAusCsv, freigabestufe, lvAusCsv, parseCsv, REGELN, STUFE,
  type RegelId, type Stufe
} from "@voss/core";
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere, pruefeKette } from "../audit.js";
import { hashPasswort, passwortGenuegt } from "../auth/passwort.js";
import { darfEntscheiden, ROLLEN, wer } from "../auth/rollen.js";
import { ersetzeBieter, ersetzeLv, ladeBieter, ladeLv, ladePaket, ladePakete, ladeRegelwerk } from "../daten.js";
import type { Db } from "../db/index.js";
import { ich } from "./auth.js";
import { sprache, t, type Sprache } from "../sprache.js";
import { BestaetigungBody, verlangeBestaetigung } from "../auth/bestaetigung.js";
import { ladeAnalysen, ladeAngebote, preisspiegelFuer } from "./ki.js";
import { ladePruefung } from "./bieterpruefung.js";

const ART_TEXT = { freigabe: "Freigegeben", verhandeln: "Zurück an Verhandlung", ablehnen: "Abgelehnt, Neuausschreibung" } as const;
const ProjektParam = z.object({ pid: z.uuid() });

interface EntscheidZeile { id: string; bkp: string; art: keyof typeof ART_TEXT; stufe: Stufe; regeln: string[]; begruendung: string; bieter_name: string | null; betrag: number | null; benutzer: string; rolle: string; erstellt_am: string; bestaetigt: "passkey" | "code" | null; quelle: "cockpit" | "handy"; }

async function projektVon(db: Db, mandantId: string, pid: string) {
  const [p] = await db.query<{ id: string; name: string; kurz: string; ort: string; daten: Record<string, unknown> }>(
    "SELECT id, name, kurz, ort, daten FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
  if (!p) throw new Fehler(404, "Projekt nicht gefunden");
  return p;
}

const entscheide = (db: Db, mandantId: string, pid: string) => db.query<EntscheidZeile>(
  `SELECT e.id, p.bkp, e.art, e.stufe, e.regeln, e.begruendung, e.bieter_name, e.betrag, b.name AS benutzer, b.rolle, e.erstellt_am, e.bestaetigt, e.quelle
     FROM entscheid e JOIN paket p ON p.id = e.paket_id JOIN benutzer b ON b.id = e.benutzer_id
    WHERE e.mandant_id = $1 AND p.projekt_id = $2 ORDER BY e.erstellt_am, e.id`, [mandantId, pid]);

export async function apiRouten(app: FastifyInstance) {
  const db = app.db;

  /* ---------- Projekte ---------- */
  app.get("/projekte", async req => {
    const b = erfordere(req, "daten.lesen");
    return db.query("SELECT id, name, kurz, ort FROM projekt WHERE mandant_id = $1 ORDER BY erstellt_am", [b.mandant_id]);
  });

  /** Alles, was das Cockpit zum Start eines Projekts braucht */
  app.get("/projekte/:pid/cockpit", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = ProjektParam.parse(req.params);
    const p = await projektVon(db, b.mandant_id, pid);
    const [P, LV, BIETER, rw, E, A, AN] = await Promise.all([ladePakete(db, b.mandant_id, pid), ladeLv(db, b.mandant_id, pid), ladeBieter(db, b.mandant_id), ladeRegelwerk(db, b.mandant_id), entscheide(db, b.mandant_id, pid), ladeAngebote(db, b.mandant_id, pid), ladeAnalysen(db, b.mandant_id, pid)]);
    const pruefung = await ladePruefung(db, b.mandant_id, BIETER);
    return {
      ich: ich(b),
      projekt: { id: p.id, name: p.name, kurz: p.kurz, ort: p.ort, ...p.daten },
      regelwerk: rw,
      P: P.map(({ id: _id, ...rest }) => rest),
      LV, BIETER, entscheide: E, angebote: A, analysen: AN, ki: { aktiv: app.ki.aktiv },
      pruefung: { ...pruefung, anbieter: { quelle: app.bonitaet.quelle, live: app.bonitaet.live } }
    };
  });

  /** Paket mit Freigabestufe, Preisspiegel und Bewertung */
  app.get("/projekte/:pid/pakete/:bkp", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid, bkp } = ProjektParam.extend({ bkp: z.string().max(10) }).parse(req.params);
    await projektVon(db, b.mandant_id, pid);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    const [rw, m] = await Promise.all([ladeRegelwerk(db, b.mandant_id), preisspiegelFuer(db, b.mandant_id, pid, p)]);
    const f = freigabestufe(p, rw);
    return { paket: p, freigabe: { stufe: STUFE[f.l], wer: wer(f.l), regeln: f.f }, preisspiegel: { quelle: m.quelle, pos: m.pos, angebote: m.bid.map(x => ({ bieter: x.name, total: x.total, ep: x.ep, auffaelligkeiten: x.flags, fehlend: x.missing, bonitaet: x.boni ? { ampel: x.boniAmpel, score: x.boni.score, stand: x.boni.stand, quelle: x.boni.quelle } : null, performance: x.perf ?? null })) }, rangliste: bewertung(m) };
  });

  /* ---------- Freigaben ---------- */
  app.get("/projekte/:pid/entscheide", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = ProjektParam.parse(req.params);
    await projektVon(db, b.mandant_id, pid);
    return entscheide(db, b.mandant_id, pid);
  });

  app.post("/projekte/:pid/pakete/:bkp/entscheide", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, bkp } = ProjektParam.extend({ bkp: z.string().max(10) }).parse(req.params);
    const { art, begruendung, bestaetigung, quelle } = z.object({
      art: z.enum(["freigabe", "verhandeln", "ablehnen"]), begruendung: z.string().trim().max(2000).default(""),
      bestaetigung: BestaetigungBody, quelle: z.enum(["cockpit", "handy"]).default("cockpit")
    }).parse(req.body);
    await projektVon(db, b.mandant_id, pid);
    /** Stufe, Berechtigung und Vergabestand; läuft vor der Bestätigung und nochmals gesperrt in der Transaktion */
    const pruefe = async (t: Db) => {
      const p = await ladePaket(t, b.mandant_id, pid, bkp);
      if (!p) throw new Fehler(404, "Paket nicht gefunden");
      const f = freigabestufe(p, await ladeRegelwerk(t, b.mandant_id));
      if (!darfEntscheiden(b.rolle, f.l))
        throw new Fehler(403, `Stufe ${STUFE[f.l]}: Entscheid nur durch ${wer(f.l)}${f.l < 2 ? " oder höher" : ""}`);
      if ((await t.query("SELECT 1 FROM entscheid WHERE paket_id = $1 AND art = 'freigabe'", [p.id])).length)
        throw new Fehler(409, "Dieses Paket ist bereits vergeben");
      if (art !== "freigabe" && !begruendung) throw new Fehler(400, "Bitte eine Begründung angeben");
      return { p, f };
    };
    await pruefe(db);
    // Zweiter Faktor (Passkey oder Code), gebunden an genau dieses Paket und diesen Entscheid
    const bestaetigt = await verlangeBestaetigung(app, req, b, `entscheid:${pid}:${bkp}:${art}`, bestaetigung);
    const erg = await db.tx(async t => {
      // Sperrt das Paket, damit zwei gleichzeitige Freigaben nicht beide durchgehen
      const vorab = await ladePaket(t, b.mandant_id, pid, bkp);
      if (vorab) await t.query("SELECT id FROM paket WHERE id = $1 FOR UPDATE", [vorab.id]);
      const { p, f } = await pruefe(t);
      const m = await preisspiegelFuer(t, b.mandant_id, pid, p);
      const R0 = m.bid.length ? bewertung(m)[0]! : null, best = R0 ? m.bid[R0.i]! : null;
      // Bonität rot (alle Bieter kritisch): Freigabe nur mit Begründung im Prüfprotokoll
      if (art === "freigabe" && R0?.gesperrt && !begruendung) throw new Fehler(400, "Bonität des Bieters kritisch: Freigabe nur mit Begründung");
      const [ana] = await t.query<{ bieter: string | null }>("SELECT ergebnis->'empfehlung'->>'bieter' AS bieter FROM ki_lauf WHERE paket_id = $1 AND art = 'analyse' AND status = 'ok' ORDER BY erstellt_am DESC LIMIT 1", [p.id]);
      const [e] = await t.query<{ id: string; erstellt_am: string }>(
        `INSERT INTO entscheid (mandant_id, paket_id, art, stufe, regeln, begruendung, bieter_name, betrag, benutzer_id, bestaetigt, quelle)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id, erstellt_am`,
        [b.mandant_id, p.id, art, f.l, f.f, begruendung, best?.name ?? null, best?.total ?? null, b.id, bestaetigt, quelle]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: `entscheid.${art}`, objekt: `BKP ${bkp}`,
        details: { projekt: pid, stufe: STUFE[f.l], regeln: f.f, bieter: best?.name ?? null, betrag: best ? Math.round(best.total * 100) / 100 : null, begruendung, preisspiegel: m.quelle, ki_empfehlung: ana?.bieter ?? null, bestaetigt, quelle,
          bonitaet: best?.boni ? { ampel: best.boniAmpel, score: best.boni.score, stand: best.boni.stand, quelle: best.boni.quelle } : null, performance: best?.perf ? { note: best.perf.gesamt, auftraege: best.perf.anzahl } : null } });
      return { id: e!.id, bkp, art, stufe: f.l, regeln: f.f, begruendung, bieter_name: best?.name ?? null, betrag: best?.total ?? null, benutzer: b.name, rolle: b.rolle, erstellt_am: e!.erstellt_am, text: ART_TEXT[art], bestaetigt, quelle };
    });
    // Einkauf und Einkaufsleitung erfahren per E-Mail vom Entscheid (Bestellung auslösen bzw. neu verhandeln)
    try {
      const an = await app.mail.empfaenger(b.mandant_id, ["einkauf", "einkaufsleitung"], b.id);
      const [pk] = await db.query<{ bezeichnung: string; name: string }>("SELECT p.bezeichnung, pr.name FROM paket p JOIN projekt pr ON pr.id = p.projekt_id WHERE p.projekt_id = $1 AND p.bkp = $2", [pid, bkp]);
      const was = (s: Sprache) => t(s, erg.text) + (art === "freigabe" && erg.bieter_name ? ` ${t(s, "an {b}", { b: erg.bieter_name })}${erg.betrag != null ? `, CHF ${Math.round(erg.betrag).toLocaleString("de-CH")}` : ""}` : "");
      await app.mail.melde(b.mandant_id, an, `entscheid.${art}`, e => `${t(e.sprache, "BKP")} ${bkp} ${pk?.bezeichnung ?? ""}: ${t(e.sprache, erg.text)}`,
        e => `${t(e.sprache, "Guten Tag {n}", { n: e.name })}\n\n${pk?.name ?? t(e.sprache, "Projekt")}, ${t(e.sprache, "BKP")} ${bkp} ${pk?.bezeichnung ?? ""}\n${was(e.sprache)}\n${t(e.sprache, "Stufe {s}, entschieden von {p}.", { s: STUFE[erg.stufe], p: b.name })}${begruendung ? `\n${t(e.sprache, "Begründung")}: ${begruendung}` : ""}${art === "freigabe" ? `\n\n${t(e.sprache, "Die Bestellung kann jetzt ausgelöst werden (Export für Abacus/SAP in der Verwaltung).")}` : ""}`);
    } catch (e) { req.log.warn({ err: e }, "Benachrichtigung fehlgeschlagen"); }
    return reply.code(201).send(erg);
  });

  /* ---------- Regelwerk ---------- */
  app.get("/regelwerk", async req => ladeRegelwerk(db, erfordere(req, "daten.lesen").mandant_id));

  app.put("/regelwerk", async req => {
    const b = erfordere(req, "regelwerk.aendern");
    const ids = REGELN.map(r => r.id) as [RegelId, ...RegelId[]];
    const neu = z.object({ A: z.number().min(0).max(1e9), B: z.number().min(0).max(1e9), regeln: z.partialRecord(z.enum(ids), z.boolean()) }).parse(req.body);
    if (neu.B < neu.A) throw new Fehler(400, "Schwelle B muss mindestens so hoch sein wie Schwelle A");
    return db.tx(async t => {
      const alt = await ladeRegelwerk(t, b.mandant_id);
      const regeln = { ...alt.regeln, ...neu.regeln };
      await t.query(`INSERT INTO regelwerk (mandant_id, schwelle_a, schwelle_b, regeln, geaendert_am) VALUES ($1, $2, $3, $4, now())
        ON CONFLICT (mandant_id) DO UPDATE SET schwelle_a = $2, schwelle_b = $3, regeln = $4, geaendert_am = now()`, [b.mandant_id, neu.A, neu.B, JSON.stringify(regeln)]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "regelwerk.geaendert", objekt: "Regelwerk", details: { vorher: alt, nachher: { A: neu.A, B: neu.B, regeln } } });
      return { A: neu.A, B: neu.B, regeln };
    });
  });

  /* ---------- Importe ---------- */
  const CsvBody = z.object({ csv: z.string().min(1).max(4 * 1024 * 1024), dateiname: z.string().max(200).default("") });

  app.post("/bieter/import", async req => {
    const b = erfordere(req, "daten.importieren");
    const { csv, dateiname } = CsvBody.parse(req.body);
    const liste = bieterAusCsv(parseCsv(csv));
    if (!liste.length) throw new Fehler(400, "Keine Bieter in der Datei gefunden");
    await db.tx(async t => {
      await ersetzeBieter(t, b.mandant_id, liste);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "bieter.importiert", objekt: dateiname || "CSV", details: { anzahl: liste.length } });
    });
    return { anzahl: liste.length, bieter: liste };
  });

  app.post("/projekte/:pid/lv/import", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = ProjektParam.parse(req.params);
    const { csv, dateiname } = CsvBody.parse(req.body);
    await projektVon(db, b.mandant_id, pid);
    const lv = lvAusCsv(parseCsv(csv));
    if (!Object.keys(lv).length) throw new Fehler(400, "Keine LV-Positionen mit BKP-Nummer in der Datei gefunden");
    await db.tx(async t => {
      await ersetzeLv(t, b.mandant_id, pid, lv);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "lv.importiert", objekt: dateiname || "CSV", details: { projekt: pid, bkp: Object.keys(lv) } });
    });
    return { anzahl: Object.keys(lv).length, lv };
  });

  /* ---------- Prüfprotokoll ---------- */
  app.get("/audit", async req => {
    const b = erfordere(req, "audit.lesen");
    const { limit } = z.object({ limit: z.coerce.number().int().min(1).max(1000).default(200) }).parse(req.query);
    const [eintraege, kette] = await Promise.all([
      db.query(`SELECT a.id, a.zeit, a.aktion, a.objekt, a.details, a.hash, u.name AS benutzer
                  FROM audit_log a LEFT JOIN benutzer u ON u.id = a.benutzer_id WHERE a.mandant_id = $1 ORDER BY a.id DESC LIMIT $2`, [b.mandant_id, limit]),
      pruefeKette(db, b.mandant_id)
    ]);
    return { kette, eintraege };
  });

  app.get("/audit/export.csv", async (req, reply) => {
    const b = erfordere(req, "audit.lesen");
    const rows = await db.query<{ id: number; zeit: Date; aktion: string; objekt: string; details: unknown; benutzer: string | null; hash: string; prev_hash: string }>(
      `SELECT a.id, a.zeit, a.aktion, a.objekt, a.details, a.hash, a.prev_hash, u.name AS benutzer
         FROM audit_log a LEFT JOIN benutzer u ON u.id = a.benutzer_id WHERE a.mandant_id = $1 ORDER BY a.id`, [b.mandant_id]);
    const z = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const sp = sprache((req.query as Record<string, unknown> | undefined)?.sprache ?? req.headers["accept-language"]), x = (s: string) => t(sp, s);
    const csv = "\uFEFF" + [["Nr", "Zeit (UTC)", "Person", "Aktion", "Objekt", "Details", "Hash", "Vorgänger-Hash"].map(x), ...rows.map(r => [r.id, new Date(r.zeit).toISOString(), r.benutzer ?? x("System"), r.aktion, r.objekt, JSON.stringify(r.details), r.hash, r.prev_hash])]
      .map(r => r.map(z).join(";")).join("\r\n") + "\r\n";
    return reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", `attachment; filename="${x("Pruefprotokoll")}.csv"`).send(csv);
  });

  /* ---------- Mandant: Einstellungen und Datenexport ---------- */
  app.put("/mandant", async req => {
    const b = erfordere(req, "benutzer.verwalten");
    const { zwei_faktor_pflicht } = z.object({ zwei_faktor_pflicht: z.boolean() }).parse(req.body);
    if (zwei_faktor_pflicht && !b.totp_aktiv) throw new Fehler(400, "Richten Sie zuerst für Ihr eigenes Konto die Zwei-Faktor-Anmeldung ein");
    await db.tx(async t => {
      await t.query("UPDATE mandant SET zwei_faktor_pflicht = $1 WHERE id = $2", [zwei_faktor_pflicht, b.mandant_id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "mandant.geaendert", objekt: b.mandant_name, details: { zwei_faktor_pflicht } });
    });
    return { zwei_faktor_pflicht };
  });

  /** Vollständiger Export aller Daten des Mandanten (Datenportabilität, Auszug vor Kündigung) */
  app.get("/mandant/export", async (req, reply) => {
    const b = erfordere(req, "benutzer.verwalten");
    const m = [b.mandant_id];
    const [mandant, benutzer, regelwerk, projekte, pakete, lv, bieter, entscheide, angebote, ki_laeufe, audit, support, ausschreibungen, mails, bonitaet, auftragsbewertungen] = await Promise.all([
      db.query("SELECT id, name, demo, erstellt_am, ki_budget_usd, zwei_faktor_pflicht, stammdaten, schnittstellen FROM mandant WHERE id = $1", m),
      db.query("SELECT id, email, name, rolle, aktiv, totp_aktiv, mail_benachrichtigung, erstellt_am FROM benutzer WHERE mandant_id = $1 ORDER BY email", m),
      db.query("SELECT * FROM regelwerk WHERE mandant_id = $1", m),
      db.query("SELECT * FROM projekt WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM paket WHERE mandant_id = $1 ORDER BY projekt_id, bkp", m),
      db.query("SELECT * FROM lv_position WHERE mandant_id = $1 ORDER BY projekt_id, bkp, pos", m),
      db.query("SELECT * FROM bieter WHERE mandant_id = $1 ORDER BY name", m),
      db.query("SELECT * FROM entscheid WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM angebot WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM ki_lauf WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM audit_log WHERE mandant_id = $1 ORDER BY id", m),
      db.query("SELECT * FROM support_ticket WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM ausschreibung WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM mail_ausgang WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM bonitaet WHERE mandant_id = $1 ORDER BY erstellt_am", m),
      db.query("SELECT * FROM auftragsbewertung WHERE mandant_id = $1 ORDER BY abgeschlossen", m)
    ]);
    // Baustelle: Werkverträge, Bautagebuch, Mängel, Termine, Fotos (Base64)
    const [werkvertraege, bautagebuch, maengel, bautermine, baufotos] = await Promise.all(["werkvertrag", "bautagebuch", "mangel", "bautermin"].map(t => db.query(`SELECT * FROM ${t} WHERE mandant_id = $1`, m))
      .concat(db.query("SELECT id, projekt_id, titel, bkp, mime, groesse, erstellt_am, encode(daten, 'base64') AS daten_base64 FROM baufoto WHERE mandant_id = $1 ORDER BY erstellt_am", m)));
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "mandant.exportiert", objekt: b.mandant_name, details: {} }));
    const datum = new Date().toISOString().slice(0, 10);
    return reply.header("content-disposition", `attachment; filename="voss-export-${datum}.json"`)
      .send({ format: "voss-export/1", erstellt_am: new Date().toISOString(), mandant: mandant[0], benutzer, regelwerk: regelwerk[0], projekte, pakete, lv, bieter, entscheide, angebote, ki_laeufe, audit, support, ausschreibungen, mails, bonitaet, auftragsbewertungen, baustelle: { werkvertraege, bautagebuch, maengel, bautermine, baufotos } });
  });

  /* ---------- Benutzerverwaltung ---------- */
  app.get("/benutzer", async req => {
    const b = erfordere(req, "benutzer.verwalten");
    return db.query("SELECT id, email, name, rolle, aktiv, totp_aktiv, passwort_wechsel, erstellt_am FROM benutzer WHERE mandant_id = $1 ORDER BY name", [b.mandant_id]);
  });

  app.post("/benutzer", async (req, reply) => {
    const b = erfordere(req, "benutzer.verwalten");
    const neu = z.object({ email: z.email().max(200), name: z.string().trim().min(1).max(120), rolle: z.enum(ROLLEN), passwort: z.string().max(200) }).parse(req.body);
    if (!passwortGenuegt(neu.passwort)) throw new Fehler(400, "Das Passwort braucht mindestens 10 Zeichen");
    if ((await db.query("SELECT 1 FROM benutzer WHERE lower(email) = lower($1)", [neu.email])).length) throw new Fehler(409, "Diese E-Mail ist bereits vergeben");
    const u = await db.tx(async t => {
      const [u] = await t.query<{ id: string }>("INSERT INTO benutzer (mandant_id, email, name, rolle, passwort_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [b.mandant_id, neu.email, neu.name, neu.rolle, await hashPasswort(neu.passwort)]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "benutzer.angelegt", objekt: neu.email, details: { rolle: neu.rolle } });
      return u!;
    });
    return reply.code(201).send({ id: u.id, email: neu.email, name: neu.name, rolle: neu.rolle, aktiv: true });
  });

  app.patch("/benutzer/:id", async req => {
    const b = erfordere(req, "benutzer.verwalten");
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const neu = z.object({ rolle: z.enum(ROLLEN).optional(), aktiv: z.boolean().optional(), passwort_zuruecksetzen: z.literal(true).optional(), zwei_faktor_zuruecksetzen: z.literal(true).optional() }).parse(req.body);
    if (id === b.id) throw new Fehler(400, "Die eigene Rolle und das eigene Konto lassen sich nicht ändern");
    return db.tx(async t => {
      const [u] = await t.query<{ email: string; rolle: string; aktiv: boolean }>("SELECT email, rolle, aktiv FROM benutzer WHERE id = $1 AND mandant_id = $2", [id, b.mandant_id]);
      if (!u) throw new Fehler(404, "Benutzer nicht gefunden");
      if (neu.passwort_zuruecksetzen) {
        // Einmal-Passwort: nur in dieser Antwort sichtbar, muss bei der nächsten Anmeldung ersetzt werden
        const startpasswort = randomBytes(12).toString("base64url").replace(/[-_]/g, "x").slice(0, 14);
        await t.query("UPDATE benutzer SET passwort_hash = $1, passwort_wechsel = true WHERE id = $2", [await hashPasswort(startpasswort), id]);
        await t.query("DELETE FROM sitzung WHERE benutzer_id = $1", [id]);
        await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "passwort.zurueckgesetzt", objekt: u.email, details: {} });
        return { id, startpasswort };
      }
      if (neu.zwei_faktor_zuruecksetzen) {
        await t.query("UPDATE benutzer SET totp_aktiv = false, totp_secret = NULL WHERE id = $1", [id]);
        await t.query("DELETE FROM sitzung WHERE benutzer_id = $1", [id]);
        await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "2fa.zurueckgesetzt", objekt: u.email, details: {} });
        return { id, zweiFaktor: false };
      }
      const rolle = neu.rolle ?? u.rolle, aktiv = neu.aktiv ?? u.aktiv;
      await t.query("UPDATE benutzer SET rolle = $1, aktiv = $2 WHERE id = $3", [rolle, aktiv, id]);
      if (!aktiv) await t.query("DELETE FROM sitzung WHERE benutzer_id = $1", [id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "benutzer.geaendert", objekt: u.email, details: { vorher: { rolle: u.rolle, aktiv: u.aktiv }, nachher: { rolle, aktiv } } });
      return { id, rolle, aktiv };
    });
  });
}
