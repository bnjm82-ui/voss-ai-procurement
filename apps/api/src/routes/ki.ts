/** Angebote einlesen, KI-Analyse, KI-Protokoll und Budget. */
import { bewertung, bieterFuer, freigabestufe, preisspiegelAusAngeboten, simulierePreisspiegel, STUFE, type EingelesenesAngebot, type Preisspiegel } from "@voss/core";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { ladeBieter, ladeLv, ladePaket, ladeRegelwerk, type PaketMitId } from "../daten.js";
import type { Db } from "../db/index.js";
import { KiFehler, type KiErgebnis } from "../ki/dienst.js";

const Params = z.object({ pid: z.uuid(), bkp: z.string().max(10) });

export interface AngebotZeile { id: string; bkp: string; bieter_name: string; dateiname: string; daten: EingelesenesAngebot & Record<string, unknown>; erstellt_am: string; benutzer: string; }

export const ladeAngebote = (db: Db, mandantId: string, pid: string, paketId?: string) => db.query<AngebotZeile>(
  `SELECT a.id, p.bkp, a.bieter_name, a.dateiname, a.daten, a.erstellt_am, b.name AS benutzer
     FROM angebot a JOIN paket p ON p.id = a.paket_id JOIN benutzer b ON b.id = a.benutzer_id
    WHERE a.mandant_id = $1 AND p.projekt_id = $2 ${paketId ? "AND a.paket_id = $3" : ""} ORDER BY a.erstellt_am`, paketId ? [mandantId, pid, paketId] : [mandantId, pid]);

export const ladeAnalysen = (db: Db, mandantId: string, pid: string) => db.query<{ bkp: string; ergebnis: unknown; modell: string; simuliert: boolean; erstellt_am: string }>(
  `SELECT DISTINCT ON (k.paket_id) p.bkp, k.ergebnis, k.modell, k.simuliert, k.erstellt_am
     FROM ki_lauf k JOIN paket p ON p.id = k.paket_id
    WHERE k.mandant_id = $1 AND p.projekt_id = $2 AND k.art = 'analyse' AND k.status = 'ok'
    ORDER BY k.paket_id, k.erstellt_am DESC`, [mandantId, pid]);

/** Setzt das Bestangebot des Pakets nach eingelesenen Angeboten (Vergleichspreis des bestplatzierten Bieters), damit die Freigabestufe dem echten Wert folgt. */
export async function aktualisiereBestangebot(db: Db, mandantId: string, pid: string, p: PaketMitId): Promise<number> {
  const m = await preisspiegelFuer(db, mandantId, pid, p);
  if (m.quelle !== "angebote" || !m.bid.length) return p.o;
  const best = bewertung(m)[0]!;
  const wert = Math.round(m.bid[best.i]!.total * 100) / 100;
  await db.query("UPDATE paket SET angebot = $1 WHERE id = $2", [wert, p.id]);
  return wert;
}

/** Preisspiegel eines Pakets: aus eingelesenen Angeboten, sonst simuliert (Referenzszenario). */
export async function preisspiegelFuer(db: Db, mandantId: string, pid: string, p: PaketMitId): Promise<Preisspiegel> {
  const [lv, bieter, ang] = await Promise.all([ladeLv(db, mandantId, pid), ladeBieter(db, mandantId), ladeAngebote(db, mandantId, pid, p.id)]);
  return ang.length
    ? preisspiegelAusAngeboten(p, lv[p.k] ?? [], ang.map(a => ({ ...a.daten, bieter: a.bieter_name })), bieter)
    : simulierePreisspiegel(p, lv[p.k] ?? [], bieterFuer(p.k, bieter, bieter));
}

async function pruefeBudget(db: Db, mandantId: string) {
  const [r] = await db.query<{ budget: number | null; verbraucht: number }>(
    `SELECT m.ki_budget_usd AS budget, COALESCE((SELECT sum(kosten_usd) FROM ki_lauf WHERE mandant_id = m.id AND erstellt_am >= date_trunc('month', now())), 0)::float AS verbraucht
       FROM mandant m WHERE m.id = $1`, [mandantId]);
  if (r?.budget != null && r.verbraucht >= r.budget) throw new Fehler(429, `Das monatliche KI-Budget von USD ${r.budget} ist aufgebraucht.`);
}

async function protokolliereLauf(db: Db, x: { mandant: string; paket: string; benutzer: string; art: "angebot_lesen" | "analyse"; erg?: Omit<KiErgebnis<unknown>, "daten">; daten?: unknown; status: "ok" | "fehler" | "abgelehnt"; fehler?: string }) {
  const e = x.erg ?? { modell: "", simuliert: false, tokensEin: 0, tokensAus: 0, kostenUsd: 0, dauerMs: 0 };
  const [r] = await db.query<{ id: string }>(
    `INSERT INTO ki_lauf (mandant_id, paket_id, art, modell, simuliert, status, tokens_ein, tokens_aus, kosten_usd, dauer_ms, ergebnis, fehler, benutzer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [x.mandant, x.paket, x.art, e.modell || "unbekannt", e.simuliert, x.status, e.tokensEin, e.tokensAus, e.kostenUsd, e.dauerMs, x.daten === undefined ? null : JSON.stringify(x.daten), x.fehler ?? null, x.benutzer]);
  return r!.id;
}

/** Führt einen KI-Aufruf aus und protokolliert ihn auch bei Fehlern. */
async function mitProtokoll<T>(db: Db, x: { mandant: string; paket: string; benutzer: string; art: "angebot_lesen" | "analyse" }, lauf: () => Promise<KiErgebnis<T>>) {
  try {
    const erg = await lauf();
    const id = await protokolliereLauf(db, { ...x, erg, daten: erg.daten, status: "ok" });
    return { id, erg };
  } catch (e) {
    if (!(e instanceof KiFehler)) throw e;
    await protokolliereLauf(db, { ...x, erg: (e as KiFehler & { basis?: KiErgebnis<unknown> }).basis, status: e.art === "abgelehnt" ? "abgelehnt" : "fehler", fehler: e.message });
    throw new Fehler(e.art === "nicht_verfuegbar" ? 503 : 502, e.message);
  }
}

export async function kiRouten(app: FastifyInstance) {
  const db = app.db, ki = app.ki;

  app.get("/ki/status", async req => {
    const b = erfordere(req, "daten.lesen");
    const [r] = await db.query<{ budget: number | null; verbraucht: number; laeufe: number }>(
      `SELECT m.ki_budget_usd AS budget,
              COALESCE((SELECT sum(kosten_usd) FROM ki_lauf WHERE mandant_id = m.id AND erstellt_am >= date_trunc('month', now())), 0)::float AS verbraucht,
              (SELECT count(*)::int FROM ki_lauf WHERE mandant_id = m.id AND erstellt_am >= date_trunc('month', now())) AS laeufe
         FROM mandant m WHERE m.id = $1`, [b.mandant_id]);
    return { aktiv: ki.aktiv, modell: ki.aktiv ? "Claude" : "Simulation", monat: { kosten_usd: r?.verbraucht ?? 0, laeufe: r?.laeufe ?? 0, budget_usd: r?.budget ?? null } };
  });

  app.get("/ki/laeufe", async req => {
    const b = erfordere(req, "audit.lesen");
    return db.query(`SELECT k.id, p.bkp, k.art, k.modell, k.simuliert, k.status, k.tokens_ein, k.tokens_aus, k.kosten_usd, k.dauer_ms, k.fehler, k.erstellt_am, u.name AS benutzer
                       FROM ki_lauf k LEFT JOIN paket p ON p.id = k.paket_id LEFT JOIN benutzer u ON u.id = k.benutzer_id
                      WHERE k.mandant_id = $1 ORDER BY k.erstellt_am DESC LIMIT 200`, [b.mandant_id]);
  });

  app.put("/ki/budget", async req => {
    const b = erfordere(req, "regelwerk.aendern");
    const { budget_usd } = z.object({ budget_usd: z.number().min(0).max(1e6).nullable() }).parse(req.body);
    await db.tx(async t => {
      await t.query("UPDATE mandant SET ki_budget_usd = $1 WHERE id = $2", [budget_usd, b.mandant_id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ki.budget", objekt: "KI-Budget", details: { budget_usd } });
    });
    return { budget_usd };
  });

  /* ---------- Angebote ---------- */
  app.get("/projekte/:pid/pakete/:bkp/angebote", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid, bkp } = Params.parse(req.params);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    return ladeAngebote(db, b.mandant_id, pid, p.id);
  });

  app.post("/projekte/:pid/pakete/:bkp/angebote", { bodyLimit: 15 * 1024 * 1024 }, async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid, bkp } = Params.parse(req.params);
    const { dateiname, mime, inhalt_base64 } = z.object({ dateiname: z.string().min(1).max(200), mime: z.string().max(100), inhalt_base64: z.string().min(1).max(14 * 1024 * 1024) }).parse(req.body);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    const daten = Buffer.from(inhalt_base64, "base64");
    if (daten.length > 10 * 1024 * 1024) throw new Fehler(413, "Datei ist grösser als 10 MB");
    const istPdf = daten.subarray(0, 5).toString() === "%PDF-";
    if (/pdf/i.test(mime) && !istPdf) throw new Fehler(400, "Die Datei ist kein gültiges PDF");
    if (!istPdf && daten.includes(0)) throw new Fehler(400, "Nur PDF-, CSV- oder Textdateien werden unterstützt");
    await pruefeBudget(db, b.mandant_id);
    const lv = (await ladeLv(db, b.mandant_id, pid))[bkp] ?? [];
    const pos = simulierePreisspiegel(p, lv, []).pos;
    const { id: laufId, erg } = await mitProtokoll(db, { mandant: b.mandant_id, paket: p.id, benutzer: b.id, art: "angebot_lesen" },
      () => ki.leseAngebot({ name: dateiname, mime: istPdf ? "application/pdf" : mime, daten }, { bkp, paket: p.n, lv: pos.map(x => ({ nr: x.nr, text: x.t, menge: x.q, einheit: x.u })) }));
    const a = await db.tx(async t => {
      const [a] = await t.query<{ id: string; erstellt_am: string; paket_angebot?: number }>(
        "INSERT INTO angebot (mandant_id, paket_id, bieter_name, dateiname, daten, ki_lauf_id, benutzer_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, erstellt_am",
        [b.mandant_id, p.id, erg.daten.bieter.slice(0, 200), dateiname, JSON.stringify(erg.daten), laufId, b.id]);
      a!.paket_angebot = await aktualisiereBestangebot(t, b.mandant_id, pid, p);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "angebot.eingelesen", objekt: `BKP ${bkp}`, details: { bieter: erg.daten.bieter, dateiname, positionen: erg.daten.positionen.length, ki: erg.simuliert ? "regelbasiert" : erg.modell } });
      return a!;
    });
    return reply.code(201).send({ id: a.id, bkp, bieter_name: erg.daten.bieter, dateiname, daten: erg.daten, erstellt_am: a.erstellt_am, benutzer: b.name, paket_angebot: a.paket_angebot, ki: { modell: erg.modell, simuliert: erg.simuliert, kosten_usd: erg.kostenUsd } });
  });

  app.delete("/projekte/:pid/pakete/:bkp/angebote/:id", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, bkp, id } = Params.extend({ id: z.uuid() }).parse(req.params);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    return db.tx(async t => {
      if ((await t.query("SELECT 1 FROM entscheid WHERE paket_id = $1 AND art = 'freigabe'", [p.id])).length) throw new Fehler(409, "Das Paket ist vergeben; Angebote bleiben als Beleg erhalten");
      const [a] = await t.query<{ bieter_name: string }>("DELETE FROM angebot WHERE id = $1 AND paket_id = $2 AND mandant_id = $3 RETURNING bieter_name", [id, p.id, b.mandant_id]);
      if (!a) throw new Fehler(404, "Angebot nicht gefunden");
      const paket_angebot = await aktualisiereBestangebot(t, b.mandant_id, pid, p);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "angebot.entfernt", objekt: `BKP ${bkp}`, details: { bieter: a.bieter_name } });
      return { ok: true, paket_angebot };
    });
  });

  /* ---------- Analyse ---------- */
  app.post("/projekte/:pid/pakete/:bkp/analyse", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, bkp } = Params.parse(req.params);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    await pruefeBudget(db, b.mandant_id);
    const [m, rw] = await Promise.all([preisspiegelFuer(db, b.mandant_id, pid, p), ladeRegelwerk(db, b.mandant_id)]);
    if (!m.bid.length) throw new Fehler(400, "Für dieses Paket liegen keine Angebote vor");
    const f = freigabestufe(p, rw);
    const info = Object.fromEntries(m.bid.map(x => [x.name, `${x.b.ort || "Ort unbekannt"}, Bewertung ${x.b.rating}/5, ${x.b.praeq ? "präqualifiziert" : "nicht präqualifiziert"}${x.b.neu ? ", neuer Lieferant" : ""}`]));
    const { erg } = await mitProtokoll(db, { mandant: b.mandant_id, paket: p.id, benutzer: b.id, art: "analyse" }, () => ki.analysiere(m, { stufe: STUFE[f.l], regeln: f.f, bieterInfo: info }));
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ki.analyse", objekt: `BKP ${bkp}`, details: { empfehlung: erg.daten.empfehlung.bieter, quelle: m.quelle, ki: erg.simuliert ? "regelbasiert" : erg.modell, kosten_usd: Math.round(erg.kostenUsd * 10000) / 10000 } }));
    return { bkp, ergebnis: erg.daten, modell: erg.modell, simuliert: erg.simuliert, erstellt_am: new Date().toISOString(), quelle: m.quelle };
  });
}
