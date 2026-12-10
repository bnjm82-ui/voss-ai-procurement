/**
 * Push-Mitteilungen aufs Handy (Web Push mit VAPID). Der Inhalt ist Ende-zu-Ende verschlüsselt;
 * Apple, Google oder Mozilla leiten nur weiter. Bewusst knapp: BKP, Bezeichnung und Stufe, keine Beträge.
 * Die VAPID-Schlüssel kommen aus VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY oder werden einmalig erzeugt und in der Datenbank abgelegt.
 */
import { t, type Sprache } from "./sprache.js";
import webpush from "web-push";
import { darfEntscheiden, type Rolle } from "./auth/rollen.js";
import type { Stufe } from "@voss/core";
import type { Db } from "./db/index.js";

export interface PushNachricht { titel: string; text: string; /** Pfad in der App, z. B. "#/freigaben?k=281" */ url: string; tag?: string; }
export interface PushAbo { endpoint: string; keys: { p256dh: string; auth: string } }
export type PushErgebnis = "ok" | "abgelaufen" | "fehler";

export interface PushDienst {
  /** Öffentlicher Schlüssel für pushManager.subscribe (applicationServerKey) */
  schluessel(): Promise<string>;
  sende(abo: PushAbo, n: PushNachricht): Promise<PushErgebnis>;
}

export function erstellePush(db: Db, env: NodeJS.ProcessEnv = process.env): PushDienst {
  let vapid: Promise<{ publicKey: string; privateKey: string }> | undefined;
  const lade = () => (vapid ??= (async () => {
    if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
    const neu = webpush.generateVAPIDKeys();
    // Bei mehreren Server-Instanzen gewinnt der erste Eintrag; alle lesen danach denselben
    await db.query("INSERT INTO server_schluessel (name, wert) VALUES ('vapid', $1) ON CONFLICT (name) DO NOTHING", [JSON.stringify(neu)]);
    const [r] = await db.query<{ wert: string }>("SELECT wert FROM server_schluessel WHERE name = 'vapid'");
    return JSON.parse(r!.wert) as { publicKey: string; privateKey: string };
  })().catch(e => { vapid = undefined; throw e; }));
  return {
    schluessel: async () => (await lade()).publicKey,
    async sende(abo, n) {
      const k = await lade();
      try {
        await webpush.sendNotification(abo, JSON.stringify(n), {
          TTL: 12 * 3600, urgency: "high",
          vapidDetails: { subject: env.VAPID_KONTAKT || "mailto:betrieb@voss.ai", publicKey: k.publicKey, privateKey: k.privateKey }
        });
        return "ok";
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        return status === 404 || status === 410 ? "abgelaufen" : "fehler";
      }
    }
  };
}

/** Schickt eine Mitteilung an alle Geräte der gewählten Benutzer des Mandanten; abgelaufene Abos werden entfernt. */
export async function benachrichtige(db: Db, push: PushDienst, x: { mandantId: string; nachricht: PushNachricht | ((s: Sprache) => PushNachricht); fuer: (b: { id: string; rolle: Rolle }) => boolean }): Promise<number> {
  const abos = await db.query<{ id: string; benutzer_id: string; rolle: Rolle; endpoint: string; p256dh: string; auth: string; sprache: Sprache }>(
    `SELECT a.id, a.benutzer_id, b.rolle, b.sprache, a.endpoint, a.p256dh, a.auth FROM push_abo a JOIN benutzer b ON b.id = a.benutzer_id
      WHERE a.mandant_id = $1 AND b.aktiv`, [x.mandantId]);
  let gesendet = 0;
  for (const a of abos.filter(a => x.fuer({ id: a.benutzer_id, rolle: a.rolle }))) {
    const r = await push.sende({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, typeof x.nachricht === "function" ? x.nachricht(a.sprache) : x.nachricht);
    if (r === "ok") gesendet++;
    if (r === "abgelaufen") await db.query("DELETE FROM push_abo WHERE id = $1", [a.id]);
  }
  return gesendet;
}

/** Neue Freigabe wartet: an alle, die auf dieser Stufe entscheiden dürfen, ausser der auslösenden Person */
export const neueFreigabe = (db: Db, push: PushDienst, x: { mandantId: string; ausser: string; bkp: string; bezeichnung: string; stufe: Stufe; projektId: string }) =>
  benachrichtige(db, push, {
    mandantId: x.mandantId,
    fuer: b => b.id !== x.ausser && darfEntscheiden(b.rolle, x.stufe),
    nachricht: s => ({ titel: t(s, "Freigabe wartet · Stufe {s}", { s: "ABC"[x.stufe]! }), text: t(s, "BKP {k} {n}: Empfehlung liegt vor. Jetzt prüfen und entscheiden.", { k: x.bkp, n: x.bezeichnung }), url: `#/freigaben?k=${encodeURIComponent(x.bkp)}&p=${x.projektId}`, tag: `freigabe-${x.projektId}-${x.bkp}` })
  });
