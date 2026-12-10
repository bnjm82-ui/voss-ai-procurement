import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { hashPasswort, passwortGenuegt, pruefePasswort } from "../auth/passwort.js";
import { ROLLEN_TEXT, darf } from "../auth/rollen.js";
import { neuesGeheimnis, otpauthUri, pruefeCode } from "../auth/totp.js";
import { beendeSitzung, COOKIE, DAUER_STUNDEN, neueSitzung, type Benutzer } from "../auth/sitzung.js";

// Für unbekannte E-Mails trotzdem einen Hash prüfen, damit die Antwortzeit nichts verrät
const DUMMY = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

export const ich = (b: Benutzer) => ({
  id: b.id, email: b.email, name: b.name, rolle: b.rolle, rolleText: ROLLEN_TEXT[b.rolle],
  mandant: { id: b.mandant_id, name: b.mandant_name, demo: b.mandant_demo },
  passwortWechsel: b.passwort_wechsel, zweiFaktor: b.totp_aktiv, zweiFaktorPflicht: b.zwei_faktor_pflicht,
  rechte: { importieren: darf(b.rolle, "daten.importieren"), projekte: darf(b.rolle, "projekte.verwalten"), regelwerk: darf(b.rolle, "regelwerk.aendern"), audit: darf(b.rolle, "audit.lesen"), benutzer: darf(b.rolle, "benutzer.verwalten") }
});

export async function authRouten(app: FastifyInstance) {
  const db = app.db;
  const cookieOpt = { path: "/", httpOnly: true, sameSite: "strict" as const, secure: app.konfig.sicheresCookie, maxAge: DAUER_STUNDEN * 3600 };

  app.post("/auth/login", { config: { rateLimit: { max: app.konfig.loginLimit ?? 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { email, passwort, code } = z.object({ email: z.string().trim().max(200), passwort: z.string().max(200), code: z.string().max(20).optional() }).parse(req.body);
    const [b] = await db.query<{ id: string; mandant_id: string; passwort_hash: string; aktiv: boolean; totp_aktiv: boolean; totp_secret: string | null; totp_letzter_schritt: string | number }>(
      "SELECT id, mandant_id, passwort_hash, aktiv, totp_aktiv, totp_secret, totp_letzter_schritt FROM benutzer WHERE lower(email) = lower($1)", [email]);
    const ok = await pruefePasswort(passwort, b?.passwort_hash ?? DUMMY);
    if (!b || !ok || !b.aktiv) {
      if (b) await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "login.fehlgeschlagen", objekt: email, details: { ip: req.ip } }));
      throw new Fehler(401, "E-Mail oder Passwort falsch");
    }
    if (b.totp_aktiv && b.totp_secret) {
      if (!code) return reply.code(401).send({ fehler: "Bitte den Code aus der Authenticator-App eingeben", zweiFaktor: true });
      const schritt = pruefeCode(b.totp_secret, code, Number(b.totp_letzter_schritt));
      if (schritt === null) {
        await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "login.fehlgeschlagen", objekt: email, details: { ip: req.ip, grund: "Zwei-Faktor-Code" } }));
        return reply.code(401).send({ fehler: "Code ungültig oder bereits verwendet", zweiFaktor: true });
      }
      await db.query("UPDATE benutzer SET totp_letzter_schritt = $1 WHERE id = $2", [schritt, b.id]);
    }
    const token = await neueSitzung(db, b.id);
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "login", objekt: email, details: { ip: req.ip, zweiFaktor: b.totp_aktiv } }));
    reply.setCookie(COOKIE, token, cookieOpt);
    return { ok: true };
  });

  app.post("/auth/logout", async (req, reply) => {
    await beendeSitzung(db, req.cookies[COOKIE]);
    reply.clearCookie(COOKIE, { path: "/" });
    return { ok: true };
  });

  app.get("/auth/me", async req => ich(erfordere(req)));

  app.post("/auth/passwort", async req => {
    const b = erfordere(req);
    const { alt, neu } = z.object({ alt: z.string().max(200), neu: z.string().max(200) }).parse(req.body);
    if (!passwortGenuegt(neu)) throw new Fehler(400, "Das neue Passwort braucht mindestens 10 Zeichen");
    const [r] = await db.query<{ passwort_hash: string }>("SELECT passwort_hash FROM benutzer WHERE id = $1", [b.id]);
    if (!r || !(await pruefePasswort(alt, r.passwort_hash))) throw new Fehler(400, "Bisheriges Passwort falsch");
    await db.tx(async t => {
      if (alt === neu) throw new Fehler(400, "Das neue Passwort muss sich vom bisherigen unterscheiden");
      await t.query("UPDATE benutzer SET passwort_hash = $1, passwort_wechsel = false WHERE id = $2", [await hashPasswort(neu), b.id]);
      // Andere Sitzungen beenden
      await t.query("DELETE FROM sitzung WHERE benutzer_id = $1 AND token_hash <> encode(sha256(convert_to($2, 'UTF8')), 'hex')", [b.id, req.cookies[COOKIE] ?? ""]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "passwort.geaendert", objekt: b.email, details: {} });
    });
    return { ok: true };
  });

  // Sprache der Person (für E-Mail-Benachrichtigungen); die App meldet sie nach der Anmeldung und beim Umschalten
  app.put("/auth/sprache", async req => {
    const b = erfordere(req);
    const { sprache } = z.object({ sprache: z.enum(["de", "fr", "it", "en"]) }).parse(req.body);
    await db.query("UPDATE benutzer SET sprache = $1 WHERE id = $2", [sprache, b.id]);
    return { ok: true };
  });

  /* ---------- Zwei-Faktor-Anmeldung (TOTP) ---------- */
  app.post("/auth/2fa/einrichten", async req => {
    const b = erfordere(req);
    if (b.totp_aktiv) throw new Fehler(409, "Die Zwei-Faktor-Anmeldung ist bereits eingerichtet");
    const geheimnis = neuesGeheimnis();
    await db.query("UPDATE benutzer SET totp_secret = $1 WHERE id = $2", [geheimnis, b.id]);
    return { geheimnis, uri: otpauthUri(geheimnis, b.email) };
  });

  app.post("/auth/2fa/aktivieren", async req => {
    const b = erfordere(req);
    const { code } = z.object({ code: z.string().max(20) }).parse(req.body);
    const [r] = await db.query<{ totp_secret: string | null; totp_letzter_schritt: string | number }>("SELECT totp_secret, totp_letzter_schritt FROM benutzer WHERE id = $1", [b.id]);
    if (!r?.totp_secret) throw new Fehler(400, "Zuerst die Einrichtung starten");
    const schritt = pruefeCode(r.totp_secret, code, Number(r.totp_letzter_schritt));
    if (schritt === null) throw new Fehler(400, "Code ungültig. Uhrzeit des Telefons prüfen und den aktuellen Code eingeben.");
    await db.tx(async t => {
      await t.query("UPDATE benutzer SET totp_aktiv = true, totp_letzter_schritt = $1 WHERE id = $2", [schritt, b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "2fa.aktiviert", objekt: b.email, details: {} });
    });
    return { ok: true };
  });

  app.post("/auth/2fa/deaktivieren", async req => {
    const b = erfordere(req);
    const { passwort } = z.object({ passwort: z.string().max(200) }).parse(req.body);
    if (b.zwei_faktor_pflicht) throw new Fehler(403, "In diesem Mandanten ist die Zwei-Faktor-Anmeldung Pflicht");
    const [r] = await db.query<{ passwort_hash: string }>("SELECT passwort_hash FROM benutzer WHERE id = $1", [b.id]);
    if (!r || !(await pruefePasswort(passwort, r.passwort_hash))) throw new Fehler(400, "Passwort falsch");
    await db.tx(async t => {
      await t.query("UPDATE benutzer SET totp_aktiv = false, totp_secret = NULL WHERE id = $1", [b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "2fa.deaktiviert", objekt: b.email, details: {} });
    });
    return { ok: true };
  });
}
