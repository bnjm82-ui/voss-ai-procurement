/**
 * Kundenalltag: geführte Einrichtung (Firma, Team, erstes Projekt, Rollen), Support-Anfragen (Ticket-Eingang),
 * Kontaktangaben des Supports und Betriebsstatus. Kontaktdaten kommen aus Umgebungsvariablen; ohne sie zeigt
 * die Oberfläche Platzhalter. Es werden keine E-Mails verschickt: neue Anfragen landen in der Datenbank und im
 * Server-Log; das Betriebsteam bearbeitet sie mit der Kommandozeile (siehe docs/SUPPORT.md).
 */
import type { FastifyInstance } from "fastify";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { hashPasswort } from "../auth/passwort.js";
import { darf, ROLLEN } from "../auth/rollen.js";

export const KATEGORIEN = ["frage", "fehler", "wunsch", "zugang", "daten"] as const;
export const DRINGLICHKEITEN = ["niedrig", "normal", "hoch", "kritisch"] as const;
export const TICKET_STATUS = ["offen", "in_bearbeitung", "beantwortet", "erledigt"] as const;

const VERSION = (() => {
  try { return JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).version as string; }
  catch { return "unbekannt"; }
})();
const GESTARTET = new Date().toISOString();

/** Kontaktangaben des Supports (Betreiber). Leer = noch nicht festgelegt, die Oberfläche zeigt Platzhalter. */
export function supportKontakt(env: NodeJS.ProcessEnv = process.env) {
  const s = (k: string) => (env[k] ?? "").trim() || null;
  return { email: s("SUPPORT_EMAIL"), telefon: s("SUPPORT_TELEFON"), zeiten: s("SUPPORT_ZEITEN"), status_url: s("STATUS_URL") };
}

const Stammdaten = z.object({
  firma: z.string().trim().min(2).max(200),
  adresse: z.string().trim().max(200).default(""),
  plz_ort: z.string().trim().max(120).default(""),
  uid: z.string().trim().max(40).default(""),
  kontakt_name: z.string().trim().max(120).default(""),
  kontakt_email: z.union([z.literal(""), z.email().max(200)]).default(""),
  telefon: z.string().trim().max(40).default("")
});

export const startpasswort = () => randomBytes(12).toString("base64url").replace(/[-_]/g, "x").slice(0, 14);

export async function kundenalltagRouten(app: FastifyInstance) {
  const db = app.db;

  /* ---------- Öffentlich: Status und Kontakt ---------- */
  // Für Uptime-Überwachung und die Statusseite in der App. Verrät keine Mandanten- oder Benutzerdaten.
  app.get("/status", async (_req, reply) => {
    let datenbank = true;
    try { await db.query("SELECT 1"); } catch { datenbank = false; }
    reply.header("cache-control", "no-store");
    return {
      ok: datenbank, zeit: new Date().toISOString(), version: VERSION, gestartet_am: GESTARTET,
      komponenten: [
        { id: "api", name: "Server und Anmeldung", zustand: "betrieb" },
        { id: "datenbank", name: "Datenbank", zustand: datenbank ? "betrieb" : "stoerung" },
        { id: "ki", name: "KI-Agenten (Claude)", zustand: app.ki.aktiv ? "betrieb" : "regelbasiert" }
      ],
      status_url: supportKontakt().status_url
    };
  });

  app.get("/support/kontakt", async () => supportKontakt());

  /* ---------- Einrichtung (Onboarding) ---------- */
  app.get("/einrichtung", async req => {
    const b = erfordere(req, "daten.lesen");
    const [m] = await db.query<{ stammdaten: Record<string, string>; einrichtung: Record<string, unknown>; benutzer: number; projekte: number; pakete: number; regel_aenderungen: number }>(
      `SELECT m.stammdaten, m.einrichtung,
              (SELECT count(*)::int FROM benutzer WHERE mandant_id = m.id AND aktiv) AS benutzer,
              (SELECT count(*)::int FROM projekt WHERE mandant_id = m.id) AS projekte,
              (SELECT count(*)::int FROM paket WHERE mandant_id = m.id) AS pakete,
              (SELECT count(*)::int FROM audit_log WHERE mandant_id = m.id AND aktion = 'regelwerk.geaendert') AS regel_aenderungen
         FROM mandant m WHERE m.id = $1`, [b.mandant_id]);
    if (!m) throw new Fehler(404, "Mandant nicht gefunden");
    const schritte = {
      firma: Boolean(m.stammdaten.firma && m.stammdaten.adresse),
      team: m.benutzer > 1,
      projekt: m.pakete > 0,
      rollen: Boolean(m.einrichtung.rollen_geprueft) || m.regel_aenderungen > 0
    };
    return {
      firma: { name: b.mandant_name, ...m.stammdaten },
      zahlen: { benutzer: m.benutzer, projekte: m.projekte, pakete: m.pakete },
      schritte,
      erledigt: Object.values(schritte).filter(Boolean).length,
      gesamt: Object.keys(schritte).length,
      darf: { firma: darf(b.rolle, "benutzer.verwalten"), team: darf(b.rolle, "benutzer.verwalten"), projekt: darf(b.rolle, "projekte.verwalten"), rollen: darf(b.rolle, "benutzer.verwalten") || darf(b.rolle, "regelwerk.aendern") }
    };
  });

  app.put("/einrichtung/firma", async req => {
    const b = erfordere(req, "benutzer.verwalten");
    const s = Stammdaten.parse(req.body);
    await db.tx(async t => {
      await t.query("UPDATE mandant SET name = $1, stammdaten = $2 WHERE id = $3", [s.firma, JSON.stringify(s), b.mandant_id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "mandant.stammdaten", objekt: s.firma, details: { vorher: b.mandant_name } });
    });
    return s;
  });

  /** Person einladen: Konto mit Einmal-Passwort, das bei der ersten Anmeldung ersetzt werden muss. */
  app.post("/einrichtung/einladen", async (req, reply) => {
    const b = erfordere(req, "benutzer.verwalten");
    const neu = z.object({ email: z.email().max(200), name: z.string().trim().min(1).max(120), rolle: z.enum(ROLLEN) }).parse(req.body);
    if ((await db.query("SELECT 1 FROM benutzer WHERE lower(email) = lower($1)", [neu.email])).length) throw new Fehler(409, "Diese E-Mail ist bereits vergeben");
    const pw = startpasswort();
    const u = await db.tx(async t => {
      const [u] = await t.query<{ id: string }>("INSERT INTO benutzer (mandant_id, email, name, rolle, passwort_hash, passwort_wechsel) VALUES ($1, $2, $3, $4, $5, true) RETURNING id",
        [b.mandant_id, neu.email, neu.name, neu.rolle, await hashPasswort(pw)]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "benutzer.angelegt", objekt: neu.email, details: { rolle: neu.rolle, eingeladen: true } });
      return u!;
    });
    return reply.code(201).send({ id: u.id, email: neu.email, name: neu.name, rolle: neu.rolle, startpasswort: pw });
  });

  app.post("/einrichtung/rollen-geprueft", async req => {
    const b = erfordere(req, "daten.lesen");
    if (!darf(b.rolle, "benutzer.verwalten") && !darf(b.rolle, "regelwerk.aendern")) throw new Fehler(403, "Für diese Aktion fehlt die Berechtigung");
    await db.tx(async t => {
      await t.query("UPDATE mandant SET einrichtung = einrichtung || $1::jsonb WHERE id = $2", [JSON.stringify({ rollen_geprueft: new Date().toISOString() }), b.mandant_id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "einrichtung.rollen", objekt: b.mandant_name, details: {} });
    });
    return { ok: true };
  });

  /* ---------- Support-Anfragen ---------- */
  app.post("/support/tickets", { config: { rateLimit: { max: 10, timeWindow: "1 hour" } } }, async (req, reply) => {
    // Auch mit offenem Pflichtschritt (Passwort, Zwei-Faktor) darf man sich melden
    const b = erfordere(req);
    const t = z.object({
      kategorie: z.enum(KATEGORIEN), dringlichkeit: z.enum(DRINGLICHKEITEN).default("normal"),
      betreff: z.string().trim().min(3).max(200), text: z.string().trim().min(10).max(5000),
      kontext: z.object({ ansicht: z.string().max(200).optional(), app: z.string().max(40).optional(), browser: z.string().max(300).optional(), projekt: z.string().max(200).optional() }).default({})
    }).parse(req.body);
    const neu = await db.tx(async q => {
      const [n] = await q.query<{ id: string; nummer: number; erstellt_am: string }>(
        "INSERT INTO support_ticket (mandant_id, benutzer_id, kategorie, dringlichkeit, betreff, text, kontext) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, nummer::int AS nummer, erstellt_am",
        [b.mandant_id, b.id, t.kategorie, t.dringlichkeit, t.betreff, t.text, JSON.stringify(t.kontext)]);
      await protokolliere(q, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "support.anfrage", objekt: `#${n!.nummer}`, details: { kategorie: t.kategorie, dringlichkeit: t.dringlichkeit } });
      return n!;
    });
    req.log.info({ ticket: neu.nummer, mandant: b.mandant_name, kategorie: t.kategorie, dringlichkeit: t.dringlichkeit }, "Neue Support-Anfrage");
    return reply.code(201).send({ ...neu, status: "offen" });
  });

  /** Eigene Anfragen; die Administration sieht alle Anfragen ihrer Firma. */
  app.get("/support/tickets", async req => {
    const b = erfordere(req);
    const alle = darf(b.rolle, "benutzer.verwalten");
    return db.query(
      `SELECT t.id, t.nummer::int AS nummer, t.kategorie, t.dringlichkeit, t.betreff, t.text, t.status, t.antwort, t.erstellt_am, t.geaendert_am, u.name AS benutzer
         FROM support_ticket t LEFT JOIN benutzer u ON u.id = t.benutzer_id
        WHERE t.mandant_id = $1 ${alle ? "" : "AND t.benutzer_id = $2"} ORDER BY t.erstellt_am DESC LIMIT 200`,
      alle ? [b.mandant_id] : [b.mandant_id, b.id]);
  });

  /** Eigene Anfrage als erledigt markieren (z. B. Problem hat sich gelöst). */
  app.post("/support/tickets/:id/erledigt", async req => {
    const b = erfordere(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const r = await db.query<{ nummer: number }>(
      `UPDATE support_ticket SET status = 'erledigt', geaendert_am = now() WHERE id = $1 AND mandant_id = $2 ${darf(b.rolle, "benutzer.verwalten") ? "" : "AND benutzer_id = $3"} RETURNING nummer::int AS nummer`,
      darf(b.rolle, "benutzer.verwalten") ? [id, b.mandant_id] : [id, b.mandant_id, b.id]);
    if (!r.length) throw new Fehler(404, "Anfrage nicht gefunden");
    return { id, status: "erledigt" };
  });
}
