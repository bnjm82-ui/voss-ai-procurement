/**
 * Bestätigung eines Entscheids mit dem zweiten Faktor (Passkey oder Code aus der Authenticator-App).
 * Hat die Person einen Passkey oder die Zwei-Faktor-Anmeldung eingerichtet, gilt ein Entscheid erst mit
 * frischer Bestätigung. Fehlt sie, antwortet der Server mit 428 und liefert die Passkey-Herausforderung gleich mit.
 */
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { Fehler } from "../app.js";
import { bestaetigungOptionen, passkeysVon, pruefePasskey } from "./passkey.js";
import type { Benutzer } from "./sitzung.js";
import { pruefeCode } from "./totp.js";

export const BestaetigungBody = z.object({ passkey: z.looseObject({ id: z.string().max(1000) }).optional(), code: z.string().max(20).optional() }).optional();
export type Bestaetigung = z.infer<typeof BestaetigungBody>;
export type Verfahren = "passkey" | "code";

export async function verfahrenVon(app: FastifyInstance, b: Benutzer): Promise<Verfahren[]> {
  const v: Verfahren[] = [];
  if ((await passkeysVon(app.db, b.id)).length) v.push("passkey");
  if (b.totp_aktiv) v.push("code");
  return v;
}

/** Liefert das verwendete Verfahren, null wenn die Person keinen zweiten Faktor hat. Wirft 428, wenn die Bestätigung fehlt. */
export async function verlangeBestaetigung(app: FastifyInstance, req: FastifyRequest, b: Benutzer, zweck: string, best: Bestaetigung): Promise<Verfahren | null> {
  const verfahren = await verfahrenVon(app, b);
  if (!verfahren.length) return null;
  if (best?.passkey && verfahren.includes("passkey")) {
    await pruefePasskey(app.db, b, req, zweck, best.passkey as unknown as AuthenticationResponseJSON, app.konfig.appUrl);
    return "passkey";
  }
  if (best?.code && verfahren.includes("code")) {
    const [r] = await app.db.query<{ totp_secret: string | null; totp_letzter_schritt: string | number }>("SELECT totp_secret, totp_letzter_schritt FROM benutzer WHERE id = $1", [b.id]);
    const schritt = r?.totp_secret ? pruefeCode(r.totp_secret, best.code, Number(r.totp_letzter_schritt)) : null;
    if (schritt === null) throw new Fehler(400, "Code ungültig oder bereits verwendet", { bestaetigung: { verfahren } });
    await app.db.query("UPDATE benutzer SET totp_letzter_schritt = $1 WHERE id = $2", [schritt, b.id]);
    return "code";
  }
  const passkey = verfahren.includes("passkey") ? await bestaetigungOptionen(app.db, b, req, zweck, app.konfig.appUrl) : null;
  throw new Fehler(428, "Bitte bestätigen Sie den Entscheid", { bestaetigung: { verfahren, passkey } });
}
