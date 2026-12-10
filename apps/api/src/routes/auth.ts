import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { hashPasswort, passwortGenuegt, pruefePasswort } from "../auth/passwort.js";
import { ROLLEN_TEXT, darf } from "../auth/rollen.js";
import { beendeSitzung, COOKIE, DAUER_STUNDEN, neueSitzung, type Benutzer } from "../auth/sitzung.js";

// Für unbekannte E-Mails trotzdem einen Hash prüfen, damit die Antwortzeit nichts verrät
const DUMMY = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";

export const ich = (b: Benutzer) => ({
  id: b.id, email: b.email, name: b.name, rolle: b.rolle, rolleText: ROLLEN_TEXT[b.rolle],
  mandant: { id: b.mandant_id, name: b.mandant_name, demo: b.mandant_demo },
  rechte: { importieren: darf(b.rolle, "daten.importieren"), projekte: darf(b.rolle, "projekte.verwalten"), regelwerk: darf(b.rolle, "regelwerk.aendern"), audit: darf(b.rolle, "audit.lesen"), benutzer: darf(b.rolle, "benutzer.verwalten") }
});

export async function authRouten(app: FastifyInstance) {
  const db = app.db;
  const cookieOpt = { path: "/", httpOnly: true, sameSite: "strict" as const, secure: app.konfig.sicheresCookie, maxAge: DAUER_STUNDEN * 3600 };

  app.post("/auth/login", { config: { rateLimit: { max: app.konfig.loginLimit ?? 10, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { email, passwort } = z.object({ email: z.string().trim().max(200), passwort: z.string().max(200) }).parse(req.body);
    const [b] = await db.query<{ id: string; mandant_id: string; passwort_hash: string; aktiv: boolean }>(
      "SELECT id, mandant_id, passwort_hash, aktiv FROM benutzer WHERE lower(email) = lower($1)", [email]);
    const ok = await pruefePasswort(passwort, b?.passwort_hash ?? DUMMY);
    if (!b || !ok || !b.aktiv) {
      if (b) await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "login.fehlgeschlagen", objekt: email, details: { ip: req.ip } }));
      throw new Fehler(401, "E-Mail oder Passwort falsch");
    }
    const token = await neueSitzung(db, b.id);
    await db.tx(t => protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "login", objekt: email, details: { ip: req.ip } }));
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
      await t.query("UPDATE benutzer SET passwort_hash = $1 WHERE id = $2", [await hashPasswort(neu), b.id]);
      // Andere Sitzungen beenden
      await t.query("DELETE FROM sitzung WHERE benutzer_id = $1 AND token_hash <> encode(sha256(convert_to($2, 'UTF8')), 'hex')", [b.id, req.cookies[COOKIE] ?? ""]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "passwort.geaendert", objekt: b.email, details: {} });
    });
    return { ok: true };
  });
}
