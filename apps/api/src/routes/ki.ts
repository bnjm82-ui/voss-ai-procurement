/** Angebote einlesen, KI-Analyse, KI-Protokoll und Budget. */
import { ART, bewertung, bieterFuer, freigabestufe, mitBieterpruefung, MUSTER, portfolio, preisspiegelAusAngeboten, REGELN, simulierePreisspiegel, STUFE, STUFE_WER, type EingelesenesAngebot, type Preisspiegel } from "@voss/core";
import { ladePruefung } from "./bieterpruefung.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { darfEntscheiden } from "../auth/rollen.js";
import { ladeBieter, ladeLv, ladePaket, ladePakete, ladeRegelwerk, type PaketMitId } from "../daten.js";
import type { Db } from "../db/index.js";
import { sprache, t } from "../sprache.js";
import { KiFehler, type KiErgebnis } from "../ki/dienst.js";
import { neueFreigabe } from "../push.js";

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

/** Preisspiegel eines Pakets: aus eingelesenen Angeboten, sonst simuliert (Referenzszenario); mit Bonität und Bieter-Performance. */
export async function preisspiegelFuer(db: Db, mandantId: string, pid: string, p: PaketMitId): Promise<Preisspiegel> {
  const [lv, bieter, ang] = await Promise.all([ladeLv(db, mandantId, pid), ladeBieter(db, mandantId), ladeAngebote(db, mandantId, pid, p.id)]);
  const m = ang.length
    ? preisspiegelAusAngeboten(p, lv[p.k] ?? [], ang.map(a => ({ ...a.daten, bieter: a.bieter_name })), bieter)
    : simulierePreisspiegel(p, lv[p.k] ?? [], bieterFuer(p.k, bieter, bieter));
  return mitBieterpruefung(m, await ladePruefung(db, mandantId, bieter));
}

async function pruefeBudget(db: Db, mandantId: string) {
  const [r] = await db.query<{ budget: number | null; verbraucht: number }>(
    `SELECT m.ki_budget_usd AS budget, COALESCE((SELECT sum(kosten_usd) FROM ki_lauf WHERE mandant_id = m.id AND erstellt_am >= date_trunc('month', now())), 0)::float AS verbraucht
       FROM mandant m WHERE m.id = $1`, [mandantId]);
  if (r?.budget != null && r.verbraucht >= r.budget) throw new Fehler(429, `Das monatliche KI-Budget von USD ${r.budget} ist aufgebraucht.`);
}

type LaufArt = "angebot_lesen" | "analyse" | "frage";

async function protokolliereLauf(db: Db, x: { mandant: string; paket: string | null; benutzer: string; art: LaufArt; erg?: Omit<KiErgebnis<unknown>, "daten">; daten?: unknown; status: "ok" | "fehler" | "abgelehnt"; fehler?: string }) {
  const e = x.erg ?? { modell: "", simuliert: false, tokensEin: 0, tokensAus: 0, kostenUsd: 0, dauerMs: 0 };
  const [r] = await db.query<{ id: string }>(
    `INSERT INTO ki_lauf (mandant_id, paket_id, art, modell, simuliert, status, tokens_ein, tokens_aus, kosten_usd, dauer_ms, ergebnis, fehler, benutzer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [x.mandant, x.paket, x.art, e.modell || "unbekannt", e.simuliert, x.status, e.tokensEin, e.tokensAus, e.kostenUsd, e.dauerMs, x.daten === undefined ? null : JSON.stringify(x.daten), x.fehler ?? null, x.benutzer]);
  return r!.id;
}

/** Führt einen KI-Aufruf aus und protokolliert ihn auch bei Fehlern. */
async function mitProtokoll<T>(db: Db, x: { mandant: string; paket: string | null; benutzer: string; art: LaufArt }, lauf: () => Promise<KiErgebnis<T>>) {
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

/** Projektdaten für „Frag das Projekt“: kompakt, nur was eine Antwort mit Zahlen braucht. */
export async function projektKontext(db: Db, mandantId: string, pid: string, heuteKw?: number) {
  const [pr] = await db.query<{ name: string; kurz: string; ort: string; daten: Record<string, unknown> }>("SELECT name, kurz, ort, daten FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
  if (!pr) throw new Fehler(404, "Projekt nicht gefunden");
  const [P, rw, E, AN] = await Promise.all([
    ladePakete(db, mandantId, pid), ladeRegelwerk(db, mandantId),
    db.query<{ bkp: string; art: string; stufe: number; bieter_name: string | null; betrag: number | null; begruendung: string; rolle: string; erstellt_am: string }>(
      `SELECT p.bkp, e.art, e.stufe, e.bieter_name, e.betrag, e.begruendung, b.rolle, e.erstellt_am FROM entscheid e JOIN paket p ON p.id = e.paket_id JOIN benutzer b ON b.id = e.benutzer_id
        WHERE e.mandant_id = $1 AND p.projekt_id = $2 ORDER BY e.erstellt_am`, [mandantId, pid]),
    ladeAnalysen(db, mandantId, pid)
  ]);
  const pf = portfolio(P, rw);
  const r0 = (v: number) => Math.round(v);
  const pakete = await Promise.all(P.map(async p => {
    const f = freigabestufe(p, rw), m = await preisspiegelFuer(db, mandantId, pid, p);
    const R = m.bid.length ? bewertung(m) : [];
    const ana = AN.find(a => a.bkp === p.k)?.ergebnis as { empfehlung?: { bieter?: string } } | undefined;
    const ent = E.filter(e => e.bkp === p.k).at(-1);
    return {
      bkp: p.k, bezeichnung: p.n, menge: p.q, vertragsart: ART[p.a], kraljic: p.kr, beschaffungsmuster: MUSTER[p.kr],
      budget_chf: r0(p.b), bestangebot_chf: r0(p.o), abweichung_prozent: Math.round((p.o / p.b - 1) * 1000) / 10,
      freigabestufe: STUFE[f.l], freigabe_durch: STUFE_WER[f.l], ausgeloeste_regeln: f.f.map(id => REGELN.find(r => r.id === id)?.t ?? id),
      neuer_lieferant: p.nw, lieferzeit_wochen: p.lz, montage_kw: p.mk, bestell_kw_spaetestens: p.mk - p.lz, mengenquelle: p.src, sparpotenzial: p.sp || null,
      angebote: { quelle: m.quelle === "angebote" ? "eingelesen" : "simuliert", anzahl: m.bid.length,
        rangliste: R.slice(0, 3).map(r => { const x = m.bid[r.i]!; return { bieter: x.name, vergleichspreis_chf: r0(r.cmp), punkte: Math.round(r.s * 100) / 100, auffaelligkeiten: x.flags.length, bonitaet: x.boni ? x.boniAmpel : "nicht geprüft", performance_note: x.perf?.gesamt ?? null, bewertete_auftraege: x.perf?.anzahl ?? 0 }; }) },
      ki_empfehlung: ana?.empfehlung?.bieter ?? null,
      status: ent ? { freigabe: "vergeben", verhandeln: "zurück in Verhandlung", ablehnen: "abgelehnt, Neuausschreibung" }[ent.art] ?? ent.art : "offen",
      entscheid: ent ? { art: ent.art, bieter: ent.bieter_name, betrag_chf: ent.betrag, rolle: ent.rolle, datum: ent.erstellt_am, begruendung: ent.begruendung.slice(0, 300) } : null
    };
  }));
  return {
    projekt: { name: pr.name, kurz: pr.kurz, ort: pr.ort, ...pr.daten },
    stand: { heute_kw: heuteKw ?? null, waehrung: "CHF netto ohne MWST" },
    regelwerk: { stufe_a_bis_chf: rw.A, stufe_b_bis_chf: rw.B, stufen: { A: "Agent vergibt autonom (mit Protokoll)", B: "Einkaufsleitung gibt frei", C: "Geschäftsleitung gibt frei" },
      eskalationsregeln: REGELN.filter(r => rw.regeln[r.id]).map(r => r.t) },
    portfolio: { pakete: pf.n, budget_chf: r0(pf.tb), angebote_chf: r0(pf.to), abweichung_prozent: Math.round(pf.abw * 10) / 10,
      je_stufe: pf.st.map((x, i) => ({ stufe: STUFE[i], pakete: x.n, volumen_chf: r0(x.v) })),
      durchlaufzeit_tage: { manuell: Math.round(pf.dm * 10) / 10, mit_agenten: Math.round(pf.da * 10) / 10 } },
    annahmen_mittelabfluss: "Lieferungen: 30 % bei Bestellung, Rest gleichmässig über 4 Wochen ab Montage-KW. Werkleistungen: gleichmässig über 6 Wochen ab Montage-KW. Basis Bestangebot, sonst Budget.",
    pakete
  };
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

  /* ---------- Frag das Projekt ---------- */
  app.post("/projekte/:pid/frage", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = z.object({ pid: z.uuid() }).parse(req.params);
    const { frage, heute_kw, sprache: sp } = z.object({ frage: z.string().trim().min(2).max(500), heute_kw: z.number().int().min(1).max(53).optional(), sprache: z.enum(["de", "fr", "it", "en"]).optional() }).parse(req.body);
    if (!ki.aktiv) throw new Fehler(503, "Für freie Fragen ist kein KI-Zugang eingerichtet.");
    await pruefeBudget(db, b.mandant_id);
    const kontext = await projektKontext(db, b.mandant_id, pid, heute_kw);
    const { erg } = await mitProtokoll(db, { mandant: b.mandant_id, paket: null, benutzer: b.id, art: "frage" }, () => ki.frageProjekt(frage, kontext, sp ?? sprache(req.headers["accept-language"])));
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ki.frage", objekt: "Frag das Projekt", details: { frage: frage.slice(0, 200), ki: erg.modell, kosten_usd: Math.round(erg.kostenUsd * 10000) / 10000 } }));
    const bekannt = new Set(kontext.pakete.map(p => p.bkp));
    return { ...erg.daten, sicherheit: Math.max(0, Math.min(100, Math.round(erg.daten.sicherheit))), quellen: erg.daten.quellen.map(q => ({ ...q, bkp: q.bkp && bekannt.has(q.bkp) ? q.bkp : null })), modell: erg.modell, simuliert: erg.simuliert };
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
    const sp = z.object({ sprache: z.enum(["de", "fr", "it", "en"]).optional() }).optional().parse(req.body ?? undefined)?.sprache ?? sprache(req.headers["accept-language"]);
    const p = await ladePaket(db, b.mandant_id, pid, bkp);
    if (!p) throw new Fehler(404, "Paket nicht gefunden");
    await pruefeBudget(db, b.mandant_id);
    const [m, rw] = await Promise.all([preisspiegelFuer(db, b.mandant_id, pid, p), ladeRegelwerk(db, b.mandant_id)]);
    if (!m.bid.length) throw new Fehler(400, "Für dieses Paket liegen keine Angebote vor");
    const f = freigabestufe(p, rw);
    const info = Object.fromEntries(m.bid.map(x => [x.name, `${x.b.ort || "Ort unbekannt"}, Bewertung ${x.b.rating}/5, ${x.b.praeq ? "präqualifiziert" : "nicht präqualifiziert"}${x.b.neu ? ", neuer Lieferant" : ""}`]));
    const { erg } = await mitProtokoll(db, { mandant: b.mandant_id, paket: p.id, benutzer: b.id, art: "analyse" }, () => ki.analysiere(m, { stufe: STUFE[f.l], regeln: f.f, bieterInfo: info, sprache: sp }));
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "ki.analyse", objekt: `BKP ${bkp}`, details: { empfehlung: erg.daten.empfehlung.bieter, quelle: m.quelle, ki: erg.simuliert ? "regelbasiert" : erg.modell, kosten_usd: Math.round(erg.kostenUsd * 10000) / 10000 } }));
    // Empfehlung liegt vor: wer auf dieser Stufe entscheiden darf, bekommt eine Push-Mitteilung (läuft im Hintergrund)
    const vergeben = (await db.query("SELECT 1 FROM entscheid WHERE paket_id = $1 AND art = 'freigabe'", [p.id])).length > 0;
    if (!vergeben) neueFreigabe(db, app.push, { mandantId: b.mandant_id, ausser: b.id, bkp, bezeichnung: p.n, stufe: f.l, projektId: pid })
      .catch(e => req.log.warn({ err: e }, "Push-Mitteilung fehlgeschlagen"));
    // Wer auf dieser Stufe entscheidet, erfährt per E-Mail, dass eine Freigabe wartet
    try {
      const rollen = (["einkauf", "einkaufsleitung", "geschaeftsleitung"] as const).filter(r => darfEntscheiden(r, f.l)).slice(0, 1);
      const an = await app.mail.empfaenger(b.mandant_id, [...rollen], b.id);
      const [pr] = await db.query<{ name: string }>("SELECT name FROM projekt WHERE id = $1", [pid]);
      await app.mail.melde(b.mandant_id, an, "freigabe.wartet", e => t(e.sprache, "Freigabe wartet: BKP {k} {n} (Stufe {s})", { k: bkp, n: p.n, s: STUFE[f.l] }),
        e => `${t(e.sprache, "Guten Tag {n}", { n: e.name })}\n\n${t(e.sprache, "{p}: Für BKP {k} {n} liegt die Analyse vor.", { p: pr?.name ?? t(e.sprache, "Projekt"), k: bkp, n: p.n })}\n${t(e.sprache, "Empfehlung")}: ${erg.daten.empfehlung.bieter}\n${t(e.sprache, "Freigabestufe {s}", { s: STUFE[f.l] })}${f.f.length ? `, ${t(e.sprache, "ausgelöste Regeln")}: ${f.f.join(", ")}` : ""}.\n\n${t(e.sprache, "Bitte im Cockpit prüfen und entscheiden.")}${app.mail.appUrl ? `\n${app.mail.appUrl}` : ""}`);
    } catch (e) { req.log.warn({ err: e }, "Benachrichtigung fehlgeschlagen"); }
    return { bkp, ergebnis: erg.daten, modell: erg.modell, simuliert: erg.simuliert, erstellt_am: new Date().toISOString(), quelle: m.quelle };
  });
}
