/**
 * E-Mail-Benachrichtigungen. Versand über einen eigenen Mailserver (SMTP), eingestellt mit Umgebungsvariablen:
 * SMTP_HOST, SMTP_PORT (Standard 587), SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE=1 (TLS ab Verbindungsbeginn, Port 465),
 * APP_URL (Adresse der Web-App für Links in den Mails).
 *
 * Ohne SMTP_HOST, und immer im Demo-Mandanten, wird nichts verschickt: die Mail landet nur im Postausgang
 * (Tabelle mail_ausgang, sichtbar in der Verwaltung). So lässt sich alles ohne Zugangsdaten ausprobieren.
 */
import type { Db } from "../db/index.js";
import type { Rolle } from "../auth/rollen.js";
import { t, type Sprache } from "../sprache.js";

export interface MailVersand {
  /** true, wenn ein Mailserver eingerichtet ist */
  aktiv: boolean;
  absender: string;
  sende(an: string, betreff: string, text: string): Promise<void>;
}

/** Kein Mailserver: nur Postausgang */
export const ohneVersand = (): MailVersand => ({ aktiv: false, absender: "", sende: async () => { throw new Error("Kein Mailserver eingerichtet"); } });

export async function smtpAusUmgebung(env: NodeJS.ProcessEnv = process.env): Promise<MailVersand> {
  if (!env.SMTP_HOST) return ohneVersand();
  const nodemailer = (await import("nodemailer")).default;
  const port = Number(env.SMTP_PORT ?? 587);
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST, port, secure: env.SMTP_SECURE === "1" || port === 465,
    // STARTTLS verlangen, damit Inhalte nie unverschlüsselt übertragen werden (ausser ausdrücklich SMTP_TLS=aus, z. B. lokaler Testserver)
    requireTLS: env.SMTP_TLS !== "aus",
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS ?? "" } } : {})
  });
  const absender = env.SMTP_FROM ?? env.SMTP_USER ?? "voss@localhost";
  return { aktiv: true, absender, sende: async (an, betreff, text) => { await transport.sendMail({ from: absender, to: an, subject: betreff, text }); } };
}

export interface Empfaenger { email: string; name: string; sprache: Sprache; }

export class Benachrichtigung {
  private offen = new Set<Promise<void>>();
  constructor(private db: Db, public versand: MailVersand, public appUrl = "") {}

  /** Personen im Mandanten mit einer der Rollen, die Benachrichtigungen wollen (ohne die auslösende Person) */
  async empfaenger(mandantId: string, rollen: Rolle[], ausser?: string): Promise<Empfaenger[]> {
    return this.db.query<Empfaenger>(
      "SELECT email, name, sprache FROM benutzer WHERE mandant_id = $1 AND aktiv AND mail_benachrichtigung AND rolle = ANY($2) AND id <> coalesce($3::uuid, '00000000-0000-0000-0000-000000000000') ORDER BY email",
      [mandantId, rollen, ausser ?? null]);
  }

  /** Legt die Mails im Postausgang an und verschickt sie im Hintergrund (blockiert die Anfrage nicht) */
  async melde(mandantId: string, an: Empfaenger[], anlass: string, betreff: string | ((e: Empfaenger) => string), text: (e: Empfaenger) => string): Promise<number> {
    if (!an.length) return 0;
    const [m] = await this.db.query<{ demo: boolean }>("SELECT demo FROM mandant WHERE id = $1", [mandantId]);
    const echt = this.versand.aktiv && !m?.demo;
    const fuss = (s: Sprache) => `\n\n--\nVoss AI Procurement${this.appUrl ? ` · ${this.appUrl}` : ""}\n${t(s, "Sie erhalten diese Nachricht, weil Benachrichtigungen in Ihrem Konto eingeschaltet sind. Abschalten: Verwaltung → Schnittstellen → E-Mail.")}`;
    for (const e of an) {
      const inhalt = text(e) + fuss(e.sprache), titel = typeof betreff === "string" ? betreff : betreff(e);
      const [z] = await this.db.query<{ id: string }>(
        "INSERT INTO mail_ausgang (mandant_id, an, betreff, text, anlass, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        [mandantId, e.email, titel, inhalt, anlass, echt ? "wartet" : "demo"]);
      if (!echt) continue;
      const p = this.versand.sende(e.email, titel, inhalt)
        .then(() => this.db.query("UPDATE mail_ausgang SET status = 'versendet' WHERE id = $1", [z!.id]))
        .catch(err => this.db.query("UPDATE mail_ausgang SET status = 'fehler', fehler = $2 WHERE id = $1", [z!.id, String((err as Error)?.message ?? err).slice(0, 500)]))
        .then(() => undefined, () => undefined);
      this.offen.add(p);
      p.finally(() => this.offen.delete(p));
    }
    return an.length;
  }

  /** Wartet, bis alle Mails verschickt sind (Tests, Herunterfahren) */
  async leeren() { while (this.offen.size) await Promise.all([...this.offen]); }

}
