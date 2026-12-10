/** Serverseitige Sitzungen: zufälliges Token im HttpOnly-Cookie, in der Datenbank nur als SHA-256-Hash. */
import { createHash, randomBytes } from "node:crypto";
import type { Db } from "../db/index.js";
import type { Rolle } from "./rollen.js";

export const COOKIE = "voss_sid";
export const DAUER_STUNDEN = 12;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export interface Benutzer { id: string; mandant_id: string; email: string; name: string; rolle: Rolle; mandant_name: string; mandant_demo: boolean; passwort_wechsel: boolean; totp_aktiv: boolean; zwei_faktor_pflicht: boolean; }

export async function neueSitzung(db: Db, benutzerId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.query("DELETE FROM sitzung WHERE laeuft_ab_am < now()");
  await db.query(`INSERT INTO sitzung (token_hash, benutzer_id, laeuft_ab_am) VALUES ($1, $2, now() + interval '${DAUER_STUNDEN} hours')`, [hash(token), benutzerId]);
  return token;
}

export async function benutzerZuToken(db: Db, token: string | undefined): Promise<Benutzer | null> {
  if (!token || token.length > 100) return null;
  const [b] = await db.query<Benutzer>(
    `SELECT b.id, b.mandant_id, b.email, b.name, b.rolle, b.passwort_wechsel, b.totp_aktiv, m.zwei_faktor_pflicht, m.name AS mandant_name, m.demo AS mandant_demo
       FROM sitzung s JOIN benutzer b ON b.id = s.benutzer_id JOIN mandant m ON m.id = b.mandant_id
      WHERE s.token_hash = $1 AND s.laeuft_ab_am > now() AND b.aktiv`, [hash(token)]);
  return b ?? null;
}

export async function beendeSitzung(db: Db, token: string | undefined) {
  if (token) await db.query("DELETE FROM sitzung WHERE token_hash = $1", [hash(token)]);
}
