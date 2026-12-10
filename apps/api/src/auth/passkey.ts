/**
 * Passkeys (WebAuthn): Bestätigung mit Face ID, Fingerabdruck, Windows Hello oder Sicherheitsschlüssel.
 * Der private Schlüssel verlässt das Gerät nie; der Server speichert nur den öffentlichen Schlüssel.
 * Jede Bestätigung braucht eine frische, einmalige Herausforderung, die an einen Zweck gebunden ist
 * (z. B. „Freigabe von BKP 281 in Projekt X“) und nach 5 Minuten verfällt.
 */
import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type AuthenticatorTransportFuture, type RegistrationResponseJSON
} from "@simplewebauthn/server";
import type { FastifyRequest } from "fastify";
import { Fehler } from "../app.js";
import type { Db } from "../db/index.js";
import type { Benutzer } from "./sitzung.js";

const GUELTIG_MIN = 5;

/** Relying Party: aus APP_URL (empfohlen), sonst aus der Anfrage abgeleitet */
export function rp(req: FastifyRequest, appUrl?: string): { rpID: string; origin: string[] } {
  if (appUrl) { const u = new URL(appUrl); return { rpID: u.hostname, origin: [u.origin] }; }
  const host = req.host, rpID = req.hostname;
  return { rpID, origin: [`https://${host}`, `http://${host}`] };
}

async function merkeChallenge(db: Db, benutzerId: string, zweck: string, challenge: string) {
  await db.query("DELETE FROM webauthn_challenge WHERE laeuft_ab_am < now() OR (benutzer_id = $1 AND zweck = $2)", [benutzerId, zweck]);
  await db.query(`INSERT INTO webauthn_challenge (benutzer_id, zweck, challenge, laeuft_ab_am) VALUES ($1, $2, $3, now() + interval '${GUELTIG_MIN} minutes')`, [benutzerId, zweck, challenge]);
}

/** Löst die Herausforderung ein (einmalig): nur gültig für diese Person, diesen Zweck und innerhalb der Frist */
const loeseEin = (db: Db, benutzerId: string, zweck: string) => async (challenge: string) =>
  (await db.query("DELETE FROM webauthn_challenge WHERE benutzer_id = $1 AND zweck = $2 AND challenge = $3 AND laeuft_ab_am > now() RETURNING id", [benutzerId, zweck, challenge])).length === 1;

interface PasskeyZeile { id: string; credential_id: string; public_key: string; zaehler: number; transports: string[]; name: string; erstellt_am: string; zuletzt_am: string | null; }
export const passkeysVon = (db: Db, benutzerId: string) =>
  db.query<PasskeyZeile>("SELECT id, credential_id, public_key, zaehler, transports, name, erstellt_am, zuletzt_am FROM passkey WHERE benutzer_id = $1 ORDER BY erstellt_am", [benutzerId]);

export async function registrierOptionen(db: Db, b: Benutzer, req: FastifyRequest, appUrl?: string) {
  const vorhanden = await passkeysVon(db, b.id);
  const o = await generateRegistrationOptions({
    rpName: "Voss AI Procurement", rpID: rp(req, appUrl).rpID, userName: b.email, userDisplayName: b.name,
    userID: new TextEncoder().encode(b.id), attestationType: "none",
    excludeCredentials: vorhanden.map(p => ({ id: p.credential_id, transports: p.transports as AuthenticatorTransportFuture[] })),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" }
  });
  await merkeChallenge(db, b.id, "registrieren", o.challenge);
  return o;
}

export async function registriere(db: Db, b: Benutzer, req: FastifyRequest, antwort: RegistrationResponseJSON, name: string, appUrl?: string) {
  const { rpID, origin } = rp(req, appUrl);
  let v;
  try { v = await verifyRegistrationResponse({ response: antwort, expectedChallenge: loeseEin(db, b.id, "registrieren"), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
  catch { throw new Fehler(400, "Passkey konnte nicht geprüft werden. Bitte erneut versuchen."); }
  if (!v.verified) throw new Fehler(400, "Passkey nicht bestätigt");
  const c = v.registrationInfo.credential;
  const [p] = await db.query<{ id: string }>(
    "INSERT INTO passkey (mandant_id, benutzer_id, credential_id, public_key, zaehler, transports, name) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    [b.mandant_id, b.id, c.id, Buffer.from(c.publicKey).toString("base64url"), c.counter, c.transports ?? [], name]);
  return p!.id;
}

export async function bestaetigungOptionen(db: Db, b: Benutzer, req: FastifyRequest, zweck: string, appUrl?: string) {
  const pk = await passkeysVon(db, b.id);
  if (!pk.length) return null;
  const o = await generateAuthenticationOptions({
    rpID: rp(req, appUrl).rpID, userVerification: "required",
    allowCredentials: pk.map(p => ({ id: p.credential_id, transports: p.transports as AuthenticatorTransportFuture[] }))
  });
  await merkeChallenge(db, b.id, zweck, o.challenge);
  return o;
}

/** Prüft eine Passkey-Bestätigung für genau diesen Zweck. Liefert den Namen des Passkeys. */
export async function pruefePasskey(db: Db, b: Benutzer, req: FastifyRequest, zweck: string, antwort: AuthenticationResponseJSON, appUrl?: string): Promise<string> {
  const [p] = await db.query<PasskeyZeile>("SELECT id, credential_id, public_key, zaehler, transports, name FROM passkey WHERE benutzer_id = $1 AND credential_id = $2", [b.id, String(antwort?.id ?? "")]);
  if (!p) throw new Fehler(400, "Dieser Passkey gehört nicht zu Ihrem Konto");
  const { rpID, origin } = rp(req, appUrl);
  let v;
  try {
    v = await verifyAuthenticationResponse({
      response: antwort, expectedChallenge: loeseEin(db, b.id, zweck), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: p.credential_id, publicKey: new Uint8Array(Buffer.from(p.public_key, "base64url")), counter: Number(p.zaehler), transports: p.transports as AuthenticatorTransportFuture[] }
    });
  } catch { throw new Fehler(400, "Bestätigung ungültig oder abgelaufen. Bitte erneut bestätigen."); }
  if (!v.verified) throw new Fehler(400, "Bestätigung nicht erfolgreich");
  await db.query("UPDATE passkey SET zaehler = $1, zuletzt_am = now() WHERE id = $2", [v.authenticationInfo.newCounter, p.id]);
  return p.name;
}
