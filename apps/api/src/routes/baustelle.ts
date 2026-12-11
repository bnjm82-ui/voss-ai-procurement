/**
 * Baustelle: Bautagebuch mit Fotos vom Handy, Baufortschritt, Mängel, Werkverträge (Termine, Konventionalstrafe,
 * Abnahme, Bürgschaft) und Termine. Die Fristen rechnet @voss/core; Erinnerungen per Push und E-Mail
 * verschickt meldeFristen() (stündlich aus server.ts, einmal je Frist und Tag).
 * Rechte: lesen = daten.lesen; Tagebuch, Mängel, Fotos, Termine = daten.importieren;
 * Werkverträge, Vollendung, Abnahme und das Abschliessen von Mängeln = projekte.verwalten.
 */
import {
  baufortschritt, baustellenLage, fristen, MANGEL_STATUS, pruefeTagebuch, WETTER,
  type Baustelle, type Frist, type Mangel, type Tagebucheintrag, type Termin, type Werkvertrag
} from "@voss/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import type { Rolle } from "../auth/rollen.js";
import type { Db } from "../db/index.js";
import { benachrichtige, type PushDienst } from "../push.js";
import type { Benachrichtigung } from "../schnittstellen/mail.js";
import { t } from "../sprache.js";
import "../sprache-baustelle.js";

/** Heute in der Schweiz (Kalendertag) */
export const heuteCh = (jetzt = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" }).format(jetzt);

const datum = z.iso.date();
const datumOpt = z.union([z.iso.date(), z.literal("").transform(() => null), z.null()]).optional();
const pidParam = z.object({ pid: z.uuid() });
const MAX_FOTO = 3 * 1024 * 1024;
const fotoRef = z.object({ id: z.string().min(1).max(80), titel: z.string().trim().max(200).default(""), bkp: z.string().trim().max(20).optional() });

type Zeile = Record<string, unknown>;
const zahl = (v: unknown) => (v == null ? undefined : Number(v));
const text = (v: unknown) => (v == null ? undefined : String(v));

function alsVertrag(r: Zeile): Werkvertrag {
  return {
    bkp: String(r.bkp), bezeichnung: String(r.bezeichnung), unternehmer: String(r.unternehmer), werkpreis: Number(r.werkpreis),
    beginn: String(r.beginn), ende: String(r.ende), strafeProTag: zahl(r.strafe_pro_tag), strafeMaxProzent: zahl(r.strafe_max_prozent),
    vollendungAm: text(r.vollendung_am), abnahmeAm: text(r.abnahme_am), abnahmeNotiz: String(r.abnahme_notiz ?? "") || undefined,
    buergschaftBetrag: zahl(r.buergschaft_betrag), buergschaftBis: text(r.buergschaft_bis)
  };
}
const ohneLeere = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Lädt alle Baustellendaten eines Projekts (geprüft gegen den Mandanten) */
export async function ladeBaustelle(db: Db, mandantId: string, projektId: string): Promise<Baustelle & { projekt: { id: string; name: string; kurz: string } }> {
  const [pr] = await db.query<{ id: string; name: string; kurz: string; stichtag: string | null }>(
    "SELECT id, name, kurz, daten->>'baustelle_stichtag' AS stichtag FROM projekt WHERE id = $1 AND mandant_id = $2", [projektId, mandantId]);
  if (!pr) throw new Fehler(404, "Projekt nicht gefunden");
  const [v, tb, m, te] = await Promise.all([
    db.query<Zeile>(`SELECT bkp, bezeichnung, unternehmer, werkpreis, beginn::text, ende::text, strafe_pro_tag, strafe_max_prozent, vollendung_am::text, abnahme_am::text, abnahme_notiz,
      buergschaft_betrag, buergschaft_bis::text FROM werkvertrag WHERE projekt_id = $1 ORDER BY beginn, bkp`, [projektId]),
    db.query<Zeile>("SELECT id, datum::text, daten, nachtraege, verfasser_name, erstellt_am FROM bautagebuch WHERE projekt_id = $1 ORDER BY datum DESC", [projektId]),
    db.query<Zeile>(`SELECT id, nr, bkp, titel, beschreibung, ort, quelle, schwere, entdeckt_am::text, frist::text, geruegt_am::text, status, behoben_am::text, erledigt_am::text, fotos, verlauf
      FROM mangel WHERE projekt_id = $1 ORDER BY nr DESC`, [projektId]),
    db.query<Zeile>("SELECT id, titel, datum::text, art, bkp, erledigt, notiz FROM bautermin WHERE projekt_id = $1 ORDER BY datum", [projektId])
  ]);
  return {
    projekt: { id: pr.id, name: pr.name, kurz: pr.kurz },
    stichtag: pr.stichtag && /^\d{4}-\d{2}-\d{2}$/.test(pr.stichtag) ? pr.stichtag : heuteCh(),
    vertraege: v.map(alsVertrag).map(ohneLeere),
    tagebuch: tb.map(r => ({ ...(r.daten as object), id: String(r.id), datum: String(r.datum), nachtraege: r.nachtraege, verfasser: String(r.verfasser_name), erstellt_am: new Date(r.erstellt_am as string).toISOString() }) as Tagebucheintrag),
    maengel: m.map(r => ohneLeere({ ...r, nr: Number(r.nr), geruegt_am: text(r.geruegt_am), behoben_am: text(r.behoben_am), erledigt_am: text(r.erledigt_am) }) as unknown as Mangel),
    termine: te.map(r => ohneLeere({ ...r, bkp: text(r.bkp) }) as unknown as Termin)
  };
}

/** Schreibt eine ganze Baustelle (Demo-Mandant, Datenübernahme). Foto-Verweise der Demo bleiben Platzhalter. */
export async function schreibeBaustelle(db: Db, mandantId: string, projektId: string, b: Baustelle) {
  for (const v of b.vertraege)
    await db.query(`INSERT INTO werkvertrag (mandant_id, projekt_id, bkp, bezeichnung, unternehmer, werkpreis, beginn, ende, strafe_pro_tag, strafe_max_prozent, vollendung_am, abnahme_am, abnahme_notiz, buergschaft_betrag, buergschaft_bis)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [mandantId, projektId, v.bkp, v.bezeichnung, v.unternehmer, v.werkpreis, v.beginn, v.ende, v.strafeProTag ?? null, v.strafeMaxProzent ?? null, v.vollendungAm ?? null, v.abnahmeAm ?? null, v.abnahmeNotiz ?? "", v.buergschaftBetrag ?? null, v.buergschaftBis ?? null]);
  for (const e of b.tagebuch) {
    const { id: _i, datum: d, verfasser, erstellt_am, nachtraege, ...daten } = e;
    await db.query("INSERT INTO bautagebuch (mandant_id, projekt_id, datum, daten, nachtraege, verfasser_name, erstellt_am) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [mandantId, projektId, d, JSON.stringify(daten), JSON.stringify(nachtraege), verfasser, erstellt_am]);
  }
  for (const m of b.maengel)
    await db.query(`INSERT INTO mangel (mandant_id, projekt_id, nr, bkp, titel, beschreibung, ort, quelle, schwere, entdeckt_am, frist, geruegt_am, status, behoben_am, erledigt_am, fotos, verlauf)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
      [mandantId, projektId, m.nr, m.bkp, m.titel, m.beschreibung, m.ort, m.quelle, m.schwere, m.entdeckt_am, m.frist, m.geruegt_am ?? null, m.status, m.behoben_am ?? null, m.erledigt_am ?? null, JSON.stringify(m.fotos), JSON.stringify(m.verlauf)]);
  for (const x of b.termine)
    await db.query("INSERT INTO bautermin (mandant_id, projekt_id, titel, datum, art, bkp, erledigt, notiz) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
      [mandantId, projektId, x.titel, x.datum, x.art, x.bkp ?? null, x.erledigt, x.notiz]);
  await db.query("UPDATE projekt SET daten = daten || $2::jsonb WHERE id = $1", [projektId, JSON.stringify({ baustelle_stichtag: b.stichtag })]);
}

/* ---------- Fristen-Erinnerungen ---------- */
const MELDE_ROLLEN: Rolle[] = ["geschaeftsleitung", "einkaufsleitung"];
const fristZeile = (s: Parameters<typeof t>[0], f: Frist) =>
  `${f.stufe === "ueberfaellig" ? t(s, "Überfällig") : t(s, "In {n} Tagen", { n: f.tage })} · ${f.bkp ? `${t(s, "BKP {k}", { k: f.bkp })} · ` : ""}${t(s, f.titel)}${f.unternehmer ? ` (${f.unternehmer})` : ""} · ${f.datum.split("-").reverse().join(".")}`;

/**
 * Meldet überfällige und in 7 Tagen fällige Fristen per Push und E-Mail an Geschäftsleitung und Einkaufsleitung.
 * Jede Frist höchstens einmal am Tag. Demo-Mandanten nur auf ausdrücklichen Aufruf (projektId), da ihr Stichtag fest ist.
 */
export async function meldeFristen(db: Db, push: PushDienst, mail: Benachrichtigung, x: { heute?: string; projektId?: string; mandantId?: string } = {}): Promise<{ projekte: number; fristen: number; push: number; mails: number }> {
  const heute = x.heute ?? heuteCh();
  const projekte = await db.query<{ id: string; mandant_id: string }>(
    `SELECT p.id, p.mandant_id FROM projekt p JOIN mandant m ON m.id = p.mandant_id
      WHERE ($1::uuid IS NULL OR p.id = $1) AND ($2::uuid IS NULL OR p.mandant_id = $2) AND ($1::uuid IS NOT NULL OR NOT m.demo)
        AND (EXISTS (SELECT 1 FROM werkvertrag w WHERE w.projekt_id = p.id) OR EXISTS (SELECT 1 FROM mangel g WHERE g.projekt_id = p.id) OR EXISTS (SELECT 1 FROM bautermin b WHERE b.projekt_id = p.id))`,
    [x.projektId ?? null, x.mandantId ?? null]);
  const erg = { projekte: 0, fristen: 0, push: 0, mails: 0 };
  for (const p of projekte) {
    const b = await ladeBaustelle(db, p.mandant_id, p.id);
    const tag = x.projektId ? b.stichtag : heute;
    const faellig = fristen(b).filter(f => f.stufe === "ueberfaellig" || f.stufe === "dringend");
    const neu: Frist[] = [];
    for (const f of faellig) {
      const r = await db.query("INSERT INTO frist_meldung (projekt_id, frist_id, tag) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING 1", [p.id, f.id, tag]);
      if (r.length) neu.push(f);
    }
    if (!neu.length) continue;
    erg.projekte++; erg.fristen += neu.length;
    const ue = neu.filter(f => f.stufe === "ueberfaellig").length;
    erg.push += await benachrichtige(db, push, {
      mandantId: p.mandant_id, fuer: bn => MELDE_ROLLEN.includes(bn.rolle),
      nachricht: s => ({
        titel: ue ? t(s, "{n} Fristen überfällig · {p}", { n: ue, p: b.projekt.kurz }) : t(s, "{n} Fristen diese Woche · {p}", { n: neu.length, p: b.projekt.kurz }),
        text: fristZeile(s, neu[0]!) + (neu.length > 1 ? ` (+${neu.length - 1})` : ""), url: "#/baustelle?tab=fristen", tag: `fristen-${p.id}`
      })
    });
    const an = await mail.empfaenger(p.mandant_id, MELDE_ROLLEN);
    erg.mails += await mail.melde(p.mandant_id, an, "baustelle.fristen",
      e => t(e.sprache, "Fristen auf der Baustelle: {p}", { p: b.projekt.name }),
      e => `${t(e.sprache, "Diese Fristen sind überfällig oder in den nächsten 7 Tagen fällig:")}\n\n${neu.map(f => "• " + fristZeile(e.sprache, f)).join("\n")}\n\n${t(e.sprache, "Details und Rechtsgrundlagen in der App unter Baustelle → Fristen.")}`);
  }
  return erg;
}

export async function baustelleRouten(app: FastifyInstance) {
  const db = app.db;
  const projekt = async (mandantId: string, pid: string) => {
    const [p] = await db.query<{ id: string }>("SELECT id FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
    if (!p) throw new Fehler(404, "Projekt nicht gefunden");
  };

  app.get("/projekte/:pid/baustelle", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = pidParam.parse(req.params);
    return ladeBaustelle(db, b.mandant_id, pid);
  });

  /** Fertig gerechnete Lage (für Berichte an Banken und Investoren, Übersicht, Handy) */
  app.get("/projekte/:pid/baustelle/lage", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = pidParam.parse(req.params);
    const s = await ladeBaustelle(db, b.mandant_id, pid);
    return { projekt: s.projekt, stichtag: s.stichtag, ...baustellenLage(s) };
  });

  app.get("/projekte/:pid/baustelle/fortschritt", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = pidParam.parse(req.params);
    return baufortschritt(await ladeBaustelle(db, b.mandant_id, pid));
  });

  /* Fotos: vom Handy verkleinert als JPEG/PNG/WebP (Base64), höchstens 3 MB */
  app.post("/projekte/:pid/baustelle/fotos", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = pidParam.parse(req.params);
    const x = z.object({ titel: z.string().trim().max(200).default(""), bkp: z.string().trim().max(20).optional(), mime: z.enum(["image/jpeg", "image/png", "image/webp"]), daten: z.string().min(10).max(Math.ceil(MAX_FOTO * 1.37)) }).parse(req.body);
    await projekt(b.mandant_id, pid);
    const bytes = Buffer.from(x.daten.replace(/^data:[^,]+,/, ""), "base64");
    if (bytes.length > MAX_FOTO) throw new Fehler(413, "Foto zu gross (höchstens 3 MB)");
    const kopf = bytes.subarray(0, 12).toString("hex");
    const echt = x.mime === "image/jpeg" ? kopf.startsWith("ffd8ff") : x.mime === "image/png" ? kopf.startsWith("89504e47") : kopf.startsWith("52494646") && kopf.slice(16, 24) === "57454250";
    if (!echt) throw new Fehler(400, "Datei ist kein gültiges Bild");
    const [f] = await db.query<{ id: string }>("INSERT INTO baufoto (mandant_id, projekt_id, titel, bkp, mime, daten, groesse, erstellt_von) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
      [b.mandant_id, pid, x.titel, x.bkp ?? null, x.mime, bytes, bytes.length, b.id]);
    return reply.code(201).send({ id: f!.id, titel: x.titel, bkp: x.bkp });
  });

  app.get("/projekte/:pid/baustelle/fotos/:fid", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, fid } = z.object({ pid: z.uuid(), fid: z.uuid() }).parse(req.params);
    const [f] = await db.query<{ mime: string; daten: Uint8Array }>("SELECT mime, daten FROM baufoto WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3", [fid, pid, b.mandant_id]);
    if (!f) throw new Fehler(404, "Foto nicht gefunden");
    return reply.header("content-type", f.mime).header("cache-control", "private, max-age=86400").header("x-content-type-options", "nosniff").send(Buffer.from(f.daten));
  });

  /* Bautagebuch: ein Eintrag je Tag; danach nur Nachträge (Beweissicherung) */
  app.post("/projekte/:pid/baustelle/tagebuch", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = pidParam.parse(req.params);
    const e = z.object({
      datum, wetter: z.enum(WETTER as [string, ...string[]]), tmin: z.number().min(-40).max(50), tmax: z.number().min(-40).max(50),
      personal: z.array(z.object({ firma: z.string().trim().min(1).max(200), bkp: z.string().trim().max(20).optional(), anzahl: z.number().int().min(0).max(999) })).max(60).default([]),
      arbeiten: z.string().trim().max(5000), besonderes: z.string().trim().max(5000).default(""), behinderung: z.string().trim().max(2000).default(""),
      fortschritt: z.array(z.object({ bkp: z.string().trim().min(1).max(20), prozent: z.number().min(0).max(100) })).max(60).default([]),
      fotos: z.array(fotoRef).max(30).default([])
    }).parse(req.body);
    const s = await ladeBaustelle(db, b.mandant_id, pid);
    const f = pruefeTagebuch(e, s.stichtag);
    if (f.length) throw new Fehler(400, f[0]!);
    const fremd = e.fortschritt.find(x => !s.vertraege.some(v => v.bkp === x.bkp));
    if (fremd) throw new Fehler(400, `BKP ${fremd.bkp}: kein Werkvertrag erfasst`);
    if (e.fotos.length) {
      const ok = await db.query<{ id: string }>("SELECT id::text FROM baufoto WHERE projekt_id = $1 AND id::text = ANY($2)", [pid, e.fotos.map(x => x.id)]);
      if (ok.length !== e.fotos.length) throw new Fehler(400, "Foto nicht gefunden");
    }
    const { datum: d, ...daten } = e;
    const r = await db.tx(async tx => {
      const [z0] = await tx.query<{ id: string }>("INSERT INTO bautagebuch (mandant_id, projekt_id, datum, daten, verfasser_id, verfasser_name) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (projekt_id, datum) DO NOTHING RETURNING id",
        [b.mandant_id, pid, d, JSON.stringify(daten), b.id, b.name]);
      if (!z0) throw new Fehler(409, "Für diesen Tag gibt es schon einen Eintrag. Bitte als Nachtrag ergänzen.");
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "bautagebuch.eintrag", objekt: d, details: { projekt: pid, fotos: e.fotos.length, fortschritt: e.fortschritt, behinderung: !!e.behinderung } });
      return z0;
    });
    return reply.code(201).send({ id: r.id });
  });

  app.post("/projekte/:pid/baustelle/tagebuch/:id/nachtrag", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, id } = z.object({ pid: z.uuid(), id: z.uuid() }).parse(req.params);
    const { text: tx0 } = z.object({ text: z.string().trim().min(2).max(3000) }).parse(req.body);
    const n = { text: tx0, verfasser: b.name, zeit: new Date().toISOString() };
    return db.tx(async tx => {
      const r = await tx.query<{ datum: string }>("UPDATE bautagebuch SET nachtraege = nachtraege || $4::jsonb WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 RETURNING datum::text", [id, pid, b.mandant_id, JSON.stringify([n])]);
      if (!r.length) throw new Fehler(404, "Eintrag nicht gefunden");
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "bautagebuch.nachtrag", objekt: r[0]!.datum, details: { projekt: pid } });
      return n;
    });
  });

  /* Werkverträge */
  app.put("/projekte/:pid/baustelle/vertraege/:bkp", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, bkp } = z.object({ pid: z.uuid(), bkp: z.string().trim().min(1).max(20) }).parse(req.params);
    const v = z.object({
      bezeichnung: z.string().trim().min(1).max(200), unternehmer: z.string().trim().min(1).max(200), werkpreis: z.number().min(0).max(1e12),
      beginn: datum, ende: datum, strafeProTag: z.number().min(0).max(1e8).nullable().optional(), strafeMaxProzent: z.number().min(0).max(100).nullable().optional(),
      buergschaftBetrag: z.number().min(0).max(1e12).nullable().optional(), buergschaftBis: datumOpt
    }).parse(req.body);
    if (v.ende < v.beginn) throw new Fehler(400, "Vertragstermin liegt vor dem Beginn");
    await projekt(b.mandant_id, pid);
    await db.tx(async tx => {
      await tx.query(`INSERT INTO werkvertrag (mandant_id, projekt_id, bkp, bezeichnung, unternehmer, werkpreis, beginn, ende, strafe_pro_tag, strafe_max_prozent, buergschaft_betrag, buergschaft_bis)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        ON CONFLICT (projekt_id, bkp) DO UPDATE SET bezeichnung = EXCLUDED.bezeichnung, unternehmer = EXCLUDED.unternehmer, werkpreis = EXCLUDED.werkpreis, beginn = EXCLUDED.beginn, ende = EXCLUDED.ende,
          strafe_pro_tag = EXCLUDED.strafe_pro_tag, strafe_max_prozent = EXCLUDED.strafe_max_prozent, buergschaft_betrag = EXCLUDED.buergschaft_betrag, buergschaft_bis = EXCLUDED.buergschaft_bis, geaendert_am = now()`,
        [b.mandant_id, pid, bkp, v.bezeichnung, v.unternehmer, v.werkpreis, v.beginn, v.ende, v.strafeProTag ?? null, v.strafeMaxProzent ?? null, v.buergschaftBetrag ?? null, v.buergschaftBis ?? null]);
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "werkvertrag.gespeichert", objekt: `BKP ${bkp}`, details: { projekt: pid, ...v } });
    });
    return { ok: true };
  });

  app.post("/projekte/:pid/baustelle/vertraege/:bkp/vollendung", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, bkp } = z.object({ pid: z.uuid(), bkp: z.string().max(20) }).parse(req.params);
    const { datum: d } = z.object({ datum }).parse(req.body);
    return db.tx(async tx => {
      const r = await tx.query("UPDATE werkvertrag SET vollendung_am = $4, geaendert_am = now() WHERE projekt_id = $1 AND bkp = $2 AND mandant_id = $3 AND abnahme_am IS NULL RETURNING 1", [pid, bkp, b.mandant_id, d]);
      if (!r.length) throw new Fehler(404, "Werkvertrag nicht gefunden oder schon abgenommen");
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "werkvertrag.vollendung", objekt: `BKP ${bkp}`, details: { projekt: pid, datum: d } });
      return { ok: true };
    });
  });

  /** Abnahme mit Protokollnotiz; Mängel aus der Abnahme werden separat erfasst (Quelle „abnahme“) */
  app.post("/projekte/:pid/baustelle/vertraege/:bkp/abnahme", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, bkp } = z.object({ pid: z.uuid(), bkp: z.string().max(20) }).parse(req.params);
    const x = z.object({ datum, notiz: z.string().trim().max(3000).default(""), vorbehaltStrafe: z.boolean().default(false) }).parse(req.body);
    const notiz = x.vorbehaltStrafe ? `${x.notiz}${x.notiz ? " · " : ""}Vorbehalt Konventionalstrafe angebracht.` : x.notiz;
    return db.tx(async tx => {
      const r = await tx.query("UPDATE werkvertrag SET abnahme_am = $4, abnahme_notiz = $5, vollendung_am = coalesce(vollendung_am, $4), geaendert_am = now() WHERE projekt_id = $1 AND bkp = $2 AND mandant_id = $3 AND abnahme_am IS NULL RETURNING 1",
        [pid, bkp, b.mandant_id, x.datum, notiz]);
      if (!r.length) throw new Fehler(404, "Werkvertrag nicht gefunden oder schon abgenommen");
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "werkvertrag.abnahme", objekt: `BKP ${bkp}`, details: { projekt: pid, datum: x.datum, vorbehaltStrafe: x.vorbehaltStrafe } });
      return { ok: true };
    });
  });

  /* Mängel */
  app.post("/projekte/:pid/baustelle/maengel", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = pidParam.parse(req.params);
    const m = z.object({
      bkp: z.string().trim().min(1).max(20), titel: z.string().trim().min(2).max(200), beschreibung: z.string().trim().max(3000).default(""), ort: z.string().trim().max(200).default(""),
      quelle: z.enum(["abnahme", "begehung", "garantie"]), schwere: z.enum(["gering", "erheblich", "wesentlich"]), entdeckt_am: datum, frist: datum, geruegt_am: datumOpt,
      fotos: z.array(fotoRef).max(20).default([])
    }).parse(req.body);
    if (m.frist < m.entdeckt_am) throw new Fehler(400, "Frist liegt vor der Entdeckung");
    await projekt(b.mandant_id, pid);
    const r = await db.tx(async tx => {
      await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`mangel-${pid}`]);
      const [{ nr }] = (await tx.query<{ nr: number }>("SELECT coalesce(max(nr), 0)::int + 1 AS nr FROM mangel WHERE projekt_id = $1", [pid])) as [{ nr: number }];
      const [z0] = await tx.query<{ id: string }>(`INSERT INTO mangel (mandant_id, projekt_id, nr, bkp, titel, beschreibung, ort, quelle, schwere, entdeckt_am, frist, geruegt_am, fotos, verlauf)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`,
        [b.mandant_id, pid, nr, m.bkp, m.titel, m.beschreibung, m.ort, m.quelle, m.schwere, m.entdeckt_am, m.frist, m.geruegt_am ?? null, JSON.stringify(m.fotos), JSON.stringify([{ text: "Erfasst", verfasser: b.name, zeit: new Date().toISOString() }])]);
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "mangel.erfasst", objekt: `Mangel ${nr}`, details: { projekt: pid, bkp: m.bkp, schwere: m.schwere, frist: m.frist } });
      return { id: z0!.id, nr };
    });
    return reply.code(201).send(r);
  });

  app.patch("/projekte/:pid/baustelle/maengel/:id", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, id } = z.object({ pid: z.uuid(), id: z.uuid() }).parse(req.params);
    const x = z.object({ status: z.enum(MANGEL_STATUS as [string, ...string[]]).optional(), frist: datum.optional(), geruegt_am: datumOpt, notiz: z.string().trim().max(2000).default(""), am: datum.optional() }).parse(req.body);
    if (x.status === "erledigt") erfordere(req, "projekte.verwalten");
    return db.tx(async tx => {
      const [alt] = await tx.query<{ nr: number; status: string }>("SELECT nr, status FROM mangel WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 FOR UPDATE", [id, pid, b.mandant_id]);
      if (!alt) throw new Fehler(404, "Mangel nicht gefunden");
      const [pr] = await tx.query<{ s: string | null }>("SELECT daten->>'baustelle_stichtag' AS s FROM projekt WHERE id = $1", [pid]);
      const am = x.am ?? pr?.s ?? heuteCh();
      const teile: string[] = [];
      if (x.status && x.status !== alt.status) teile.push(`Status: ${x.status}`);
      if (x.frist) teile.push(`Neue Frist: ${x.frist}`);
      if (x.geruegt_am) teile.push(`Gerügt am ${x.geruegt_am}`);
      if (x.notiz) teile.push(x.notiz);
      if (!teile.length) throw new Fehler(400, "Keine Änderung");
      await tx.query(`UPDATE mangel SET status = coalesce($4, status), frist = coalesce($5, frist), geruegt_am = coalesce($6, geruegt_am),
          behoben_am = CASE WHEN $4 = 'behoben' THEN $7::date WHEN $4 = 'offen' THEN NULL ELSE behoben_am END,
          erledigt_am = CASE WHEN $4 = 'erledigt' THEN $7::date WHEN $4 IS NOT NULL THEN NULL ELSE erledigt_am END,
          verlauf = verlauf || $8::jsonb WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3`,
        [id, pid, b.mandant_id, x.status ?? null, x.frist ?? null, x.geruegt_am ?? null, am, JSON.stringify([{ text: teile.join(" · "), verfasser: b.name, zeit: new Date().toISOString() }])]);
      await protokolliere(tx, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "mangel.geaendert", objekt: `Mangel ${alt.nr}`, details: { projekt: pid, ...x } });
      return { ok: true };
    });
  });

  /* Termine */
  app.post("/projekte/:pid/baustelle/termine", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = pidParam.parse(req.params);
    const x = z.object({ titel: z.string().trim().min(2).max(200), datum, art: z.enum(["termin", "frist", "abnahme", "sitzung"]), bkp: z.string().trim().max(20).optional(), notiz: z.string().trim().max(1000).default("") }).parse(req.body);
    await projekt(b.mandant_id, pid);
    const [r] = await db.query<{ id: string }>("INSERT INTO bautermin (mandant_id, projekt_id, titel, datum, art, bkp, notiz) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id", [b.mandant_id, pid, x.titel, x.datum, x.art, x.bkp || null, x.notiz]);
    return reply.code(201).send({ id: r!.id });
  });

  app.patch("/projekte/:pid/baustelle/termine/:id", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, id } = z.object({ pid: z.uuid(), id: z.uuid() }).parse(req.params);
    const { erledigt } = z.object({ erledigt: z.boolean() }).parse(req.body);
    const r = await db.query("UPDATE bautermin SET erledigt = $4 WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 RETURNING 1", [id, pid, b.mandant_id, erledigt]);
    if (!r.length) throw new Fehler(404, "Termin nicht gefunden");
    return { ok: true };
  });

  /** Erinnerung sofort auslösen (z. B. zum Ausprobieren); sonst stündlich automatisch */
  app.post("/projekte/:pid/baustelle/fristen/erinnern", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid } = pidParam.parse(req.params);
    await projekt(b.mandant_id, pid);
    return meldeFristen(db, app.push, app.mail, { projektId: pid, mandantId: b.mandant_id });
  });
}
