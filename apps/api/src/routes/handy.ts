/**
 * Freigaben per Handy: offene Freigaben für die mobile Ansicht, Passkeys (Face ID, Fingerabdruck)
 * und Push-Mitteilungen. Entschieden wird über dieselbe Schnittstelle wie im Cockpit
 * (POST /projekte/:pid/pakete/:bkp/entscheide), damit Stufen A/B/C und Prüfprotokoll identisch gelten.
 */
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { bestellKW, bewertung, bieterFuer, freigabestufe, mitBieterpruefung, preisspiegelAusAngeboten, REGELN, simulierePreisspiegel, STUFE } from "@voss/core";
import { ladePruefung } from "./bieterpruefung.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { verfahrenVon } from "../auth/bestaetigung.js";
import { passkeysVon, registriere, registrierOptionen } from "../auth/passkey.js";
import { pruefePasswort } from "../auth/passwort.js";
import { darfEntscheiden, wer } from "../auth/rollen.js";
import { ladeBieter, ladeLv, ladePakete, ladeRegelwerk } from "../daten.js";
import { benachrichtige } from "../push.js";
import { t } from "../sprache.js";
import { ladeAngebote } from "./ki.js";

/** Push-Dienste der grossen Browser; andere Ziele lehnt der Server ab (kein Weiterleiten an interne Adressen) */
const PUSH_HOSTS = (process.env.PUSH_HOSTS ?? "fcm.googleapis.com,.push.apple.com,updates.push.services.mozilla.com,.notify.windows.com,.push.services.mozilla.com")
  .split(",").map(h => h.trim().toLowerCase()).filter(Boolean);
export const erlaubterPushDienst = (endpoint: string) => {
  try {
    const u = new URL(endpoint);
    const h = u.hostname.toLowerCase();
    return u.protocol === "https:" && PUSH_HOSTS.some(x => (x.startsWith(".") ? h.endsWith(x) : h === x));
  } catch { return false; }
};

const ART_TEXT = { freigabe: "Freigegeben", verhandeln: "Zurück an Verhandlung", ablehnen: "Abgelehnt, Neuausschreibung" } as const;

export async function handyRouten(app: FastifyInstance) {
  const db = app.db;

  /* ---------- Offene Freigaben (alle Projekte des Mandanten) ---------- */
  app.get("/freigaben", async req => {
    const b = erfordere(req, "daten.lesen");
    const [projekte, rw, bieter, verfahren] = await Promise.all([
      db.query<{ id: string; name: string; kurz: string }>("SELECT id, name, kurz FROM projekt WHERE mandant_id = $1 ORDER BY erstellt_am", [b.mandant_id]),
      ladeRegelwerk(db, b.mandant_id), ladeBieter(db, b.mandant_id), verfahrenVon(app, b)
    ]);
    const entscheide = await db.query<{ projekt_id: string; bkp: string; art: keyof typeof ART_TEXT; begruendung: string; benutzer: string; erstellt_am: string; bieter_name: string | null; betrag: number | null; stufe: number; bestaetigt: string | null; quelle: string }>(
      `SELECT p.projekt_id, p.bkp, e.art, e.begruendung, u.name AS benutzer, e.erstellt_am, e.bieter_name, e.betrag, e.stufe, e.bestaetigt, e.quelle
         FROM entscheid e JOIN paket p ON p.id = e.paket_id JOIN benutzer u ON u.id = e.benutzer_id
        WHERE e.mandant_id = $1 ORDER BY e.erstellt_am`, [b.mandant_id]);
    const pruefung = await ladePruefung(db, b.mandant_id, bieter);
    const offen = [];
    for (const pr of projekte) {
      const [pakete, lv, angebote] = await Promise.all([ladePakete(db, b.mandant_id, pr.id), ladeLv(db, b.mandant_id, pr.id), ladeAngebote(db, b.mandant_id, pr.id)]);
      for (const p of pakete) {
        const E = entscheide.filter(e => e.projekt_id === pr.id && e.bkp === p.k);
        if (E.some(e => e.art === "freigabe")) continue;
        const A = angebote.filter(a => a.bkp === p.k);
        const m = mitBieterpruefung(A.length ? preisspiegelAusAngeboten(p, lv[p.k] ?? [], A.map(a => ({ ...a.daten, bieter: a.bieter_name })), bieter) : simulierePreisspiegel(p, lv[p.k] ?? [], bieterFuer(p.k, bieter, bieter)), pruefung);
        const R = m.bid.length ? bewertung(m) : [];
        const w = R.length ? m.bid[R[0]!.i]! : null;
        const f = freigabestufe(p, rw);
        offen.push({
          projekt: pr, bkp: p.k, bezeichnung: p.n, menge: p.q, kraljic: p.kr, budget: p.b, angebot: p.o, bestellKW: bestellKW(p),
          stufe: f.l, stufeText: STUFE[f.l], wer: wer(f.l), regeln: f.f.map(id => REGELN.find(r => r.id === id)!.t),
          darf: darfEntscheiden(b.rolle, f.l), quelle: m.quelle, angebote: m.bid.length,
          bestbieter: w ? { name: w.name, ort: w.b.ort, total: Math.round(w.total * 100) / 100, punkte: Math.round(R[0]!.s * 100) / 100, bewertung: w.b.rating, praeq: w.b.praeq, auffaelligkeiten: w.flags.length, bonitaet: w.boniAmpel ?? null, performance: w.perf ? { note: w.perf.gesamt, anzahl: w.perf.anzahl } : null } : null,
          verlauf: E.map(e => ({ art: e.art, text: ART_TEXT[e.art], begruendung: e.begruendung, benutzer: e.benutzer, erstellt_am: e.erstellt_am }))
        });
      }
    }
    offen.sort((a, b) => Number(b.darf) - Number(a.darf) || a.bestellKW - b.bestellKW || b.stufe - a.stufe);
    const erledigt = entscheide.filter(e => e.art === "freigabe").slice(-20).reverse()
      .map(e => ({ projekt: projekte.find(p => p.id === e.projekt_id) ?? null, bkp: e.bkp, benutzer: e.benutzer, erstellt_am: e.erstellt_am, bieter: e.bieter_name, betrag: e.betrag, stufeText: STUFE[e.stufe as 0 | 1 | 2], bestaetigt: e.bestaetigt, quelle: e.quelle }));
    return { offen, erledigt, bestaetigung: verfahren };
  });

  /* ---------- Passkeys ---------- */
  const pruefePw = async (b: { id: string }, passwort: string) => {
    const [r] = await db.query<{ passwort_hash: string }>("SELECT passwort_hash FROM benutzer WHERE id = $1", [b.id]);
    if (!r || !(await pruefePasswort(passwort, r.passwort_hash))) throw new Fehler(400, "Passwort falsch");
  };

  app.get("/passkeys", async req => {
    const b = erfordere(req);
    return (await passkeysVon(db, b.id)).map(p => ({ id: p.id, name: p.name, erstellt_am: p.erstellt_am, zuletzt_am: p.zuletzt_am }));
  });

  // Einrichten nur mit Passwort: sonst könnte, wer eine offene Sitzung findet, sich selbst einen Passkey anlegen
  app.post("/passkeys/optionen", { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } }, async req => {
    const b = erfordere(req);
    const { passwort } = z.object({ passwort: z.string().max(200) }).parse(req.body);
    await pruefePw(b, passwort);
    return registrierOptionen(db, b, req, app.konfig.appUrl);
  });

  app.post("/passkeys", async (req, reply) => {
    const b = erfordere(req);
    const { antwort, name } = z.object({ antwort: z.looseObject({ id: z.string().max(1000), response: z.looseObject({}) }), name: z.string().trim().max(80).default("") }).parse(req.body);
    const id = await registriere(db, b, req, antwort as unknown as RegistrationResponseJSON, name || "Passkey", app.konfig.appUrl);
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "passkey.eingerichtet", objekt: b.email, details: { name: name || "Passkey" } }));
    return reply.code(201).send({ id, name: name || "Passkey" });
  });

  app.delete("/passkeys/:id", async req => {
    const b = erfordere(req);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { passwort } = z.object({ passwort: z.string().max(200) }).parse(req.body ?? {});
    await pruefePw(b, passwort);
    const [p] = await db.query<{ name: string }>("DELETE FROM passkey WHERE id = $1 AND benutzer_id = $2 RETURNING name", [id, b.id]);
    if (!p) throw new Fehler(404, "Passkey nicht gefunden");
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "passkey.entfernt", objekt: b.email, details: { name: p.name } }));
    return { ok: true };
  });

  /* ---------- Push-Mitteilungen ---------- */
  app.get("/push/schluessel", async req => { erfordere(req); return { schluessel: await app.push.schluessel() }; });

  app.post("/push/abo", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const a = z.object({ endpoint: z.url().max(1000), keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }), geraet: z.string().trim().max(120).default("") }).parse(req.body);
    if (!erlaubterPushDienst(a.endpoint)) throw new Fehler(400, "Unbekannter Push-Dienst");
    await db.query(`INSERT INTO push_abo (mandant_id, benutzer_id, endpoint, p256dh, auth, geraet) VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (endpoint) DO UPDATE SET mandant_id = $1, benutzer_id = $2, p256dh = $4, auth = $5, geraet = $6`, [b.mandant_id, b.id, a.endpoint, a.keys.p256dh, a.keys.auth, a.geraet]);
    return reply.code(201).send({ ok: true });
  });

  app.delete("/push/abo", async req => {
    const b = erfordere(req);
    const { endpoint } = z.object({ endpoint: z.string().max(1000) }).parse(req.body ?? {});
    await db.query("DELETE FROM push_abo WHERE endpoint = $1 AND benutzer_id = $2", [endpoint, b.id]);
    return { ok: true };
  });

  app.post("/push/test", { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } }, async req => {
    const b = erfordere(req);
    const n = await benachrichtige(db, app.push, { mandantId: b.mandant_id, fuer: x => x.id === b.id, nachricht: s => ({ titel: t(s, "Voss AI: Mitteilungen aktiv"), text: t(s, "So erfahren Sie sofort, wenn eine Freigabe auf Sie wartet."), url: "#/freigaben", tag: "test" }) });
    return { gesendet: n };
  });
}
