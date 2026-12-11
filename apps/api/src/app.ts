/** Aufbau des HTTP-Servers (Fastify): Sicherheit, Sitzungen, API-Routen, Auslieferung der Web-App. */
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { existsSync } from "node:fs";
import { ZodError } from "zod";
import { benutzerZuToken, COOKIE, type Benutzer } from "./auth/sitzung.js";
import { darf, type Recht } from "./auth/rollen.js";
import type { Db } from "./db/index.js";
import { apiRouten } from "./routes/api.js";
import { authRouten } from "./routes/auth.js";
import { kiRouten } from "./routes/ki.js";
import { kundenalltagRouten } from "./routes/kundenalltag.js";
import { projektRouten } from "./routes/projekte.js";
import { erstelleKi, type KiDienst } from "./ki/dienst.js";
import { schnittstellenRouten } from "./routes/schnittstellen.js";
import { Benachrichtigung, ohneVersand, type MailVersand } from "./schnittstellen/mail.js";
import { simapDemo, type SimapQuelle } from "./schnittstellen/simap.js";
import { erstellePush, type PushDienst } from "./push.js";
import { handyRouten } from "./routes/handy.js";
import { bieterpruefungRouten } from "./routes/bieterpruefung.js";
import { demoAnbieter, type BonitaetsAnbieter } from "./schnittstellen/bonitaet.js";
import { abschlussRouten } from "./routes/abschluss.js";
import { finanzierungRouten } from "./routes/finanzierung.js";
import { planungRouten } from "./routes/planung.js";

export interface Konfig {
  db: Db;
  /** Cookie nur über HTTPS (Produktion: true) */
  sicheresCookie: boolean;
  /** Ordner mit der gebauten Web-App (apps/web/dist), optional */
  webDir?: string;
  logger?: boolean;
  /** Versuche pro Minute und IP für den Login */
  loginLimit?: number;
  /** KI-Agenten (Standard: Claude, falls Zugang vorhanden, sonst Simulation) */
  ki?: KiDienst;
  /** Nur hinter einem eigenen Reverse-Proxy setzen, sonst lässt sich die IP fälschen (Login-Bremse) */
  vertraueProxy?: boolean;
  /** Mailserver für Benachrichtigungen (Standard: keiner, Mails nur im Postausgang) */
  mail?: MailVersand;
  /** Quelle für öffentliche Ausschreibungen (Standard: Demo-Daten) */
  simap?: SimapQuelle;
  /** Öffentliche Adresse der App (z. B. https://app.voss.ai): Grundlage für Passkeys; ohne Angabe aus der Anfrage abgeleitet */
  appUrl?: string;
  /** Bonitätsauskünfte (Standard: Demo-Daten) */
  bonitaet?: BonitaetsAnbieter;
  /** Push-Mitteilungen (Standard: Web Push mit VAPID) */
  push?: PushDienst;
}

declare module "fastify" {
  interface FastifyRequest { benutzer: Benutzer | null; }
  interface FastifyInstance { db: Db; konfig: Konfig; ki: KiDienst; push: PushDienst; mail: Benachrichtigung; simap: SimapQuelle; bonitaet: BonitaetsAnbieter; }
}

export class Fehler extends Error {
  /** zusatz: weitere Felder in der Antwort, z. B. die Passkey-Herausforderung bei einer verlangten Bestätigung */
  constructor(public status: number, message: string, public zusatz?: Record<string, unknown>) { super(message); }
}

export function erfordere(req: FastifyRequest, recht?: Recht): Benutzer {
  const b = req.benutzer;
  if (!b) throw new Fehler(401, "Nicht angemeldet");
  // Nach dem Zurücksetzen erst das Passwort ändern; bei Zwei-Faktor-Pflicht erst einrichten
  if (recht && b.passwort_wechsel) throw new Fehler(403, "Bitte zuerst ein eigenes Passwort setzen");
  if (recht && b.zwei_faktor_pflicht && !b.totp_aktiv) throw new Fehler(403, "Bitte zuerst die Zwei-Faktor-Anmeldung einrichten");
  if (recht && !darf(b.rolle, recht)) throw new Fehler(403, "Für diese Aktion fehlt die Berechtigung");
  return b;
}

export async function baueApp(k: Konfig) {
  const app = Fastify({ logger: k.logger ?? false, bodyLimit: 5 * 1024 * 1024, trustProxy: k.vertraueProxy ?? false });
  app.decorate("db", k.db);
  app.decorate("konfig", k);
  app.decorate("ki", k.ki ?? erstelleKi());
  app.decorate("mail", new Benachrichtigung(k.db, k.mail ?? ohneVersand(), k.appUrl ?? ""));
  app.decorate("simap", k.simap ?? simapDemo());
  app.decorate("bonitaet", k.bonitaet ?? demoAnbieter());
  app.decorate("push", k.push ?? erstellePush(k.db));
  app.decorateRequest("benutzer", null);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        // WebAssembly für den IFC-Viewer (web-ifc); erlaubt kein eval() für JavaScript
        scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
        // Die Cockpit-Ansichten setzen Stile direkt im HTML
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: k.sicheresCookie ? [] : null
      }
    },
    hsts: k.sicheresCookie
  });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  app.addHook("onRequest", async (req, reply) => {
    if (!req.url.startsWith("/api/")) return;
    // CSRF-Schutz: schreibende Anfragen nur mit eigenem Header (verlangt bei fremden Seiten eine CORS-Freigabe, die es nicht gibt)
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers["x-voss"] !== "1")
      return reply.code(403).send({ fehler: "Anfrage ohne Kennzeichnung abgelehnt" });
    req.benutzer = await benutzerZuToken(k.db, req.cookies[COOKIE]);
  });

  app.setErrorHandler((err: unknown, req: FastifyRequest, reply: FastifyReply) => {
    if (err instanceof Fehler) return reply.code(err.status).send({ fehler: err.message, ...err.zusatz, ...("fehler" in err ? { details: (err as { fehler: unknown }).fehler } : {}) });
    if (err instanceof ZodError) return reply.code(400).send({ fehler: "Ungültige Eingabe", details: err.issues.map(i => ({ feld: i.path.join("."), text: i.message })) });
    const e = err as { statusCode?: number; message?: string };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ fehler: e.message });
    req.log.error(err);
    return reply.code(500).send({ fehler: "Interner Fehler" });
  });

  await app.register(authRouten, { prefix: "/api" });
  await app.register(apiRouten, { prefix: "/api" });
  await app.register(kiRouten, { prefix: "/api" });
  await app.register(projektRouten, { prefix: "/api" });
  await app.register(schnittstellenRouten, { prefix: "/api" });
  await app.register(kundenalltagRouten, { prefix: "/api" });
  await app.register(handyRouten, { prefix: "/api" });
  await app.register(bieterpruefungRouten, { prefix: "/api" });
  await app.register(abschlussRouten, { prefix: "/api" });
  await app.register(finanzierungRouten, { prefix: "/api" });
  await app.register(planungRouten, { prefix: "/api" });
  app.get("/api/health", async (_req, reply) => {
    try { await k.db.query("SELECT 1"); return { ok: true }; }
    catch { return reply.code(503).send({ ok: false, fehler: "Datenbank nicht erreichbar" }); }
  });
  app.all("/api/*", async (_req, reply) => reply.code(404).send({ fehler: "Nicht gefunden" }));

  if (k.webDir && existsSync(k.webDir)) {
    // index.html nie zwischenspeichern (sonst sehen Nutzer nach einem Update die alte App);
    // Dateien unter assets/ tragen einen Hash im Namen und dürfen dauerhaft im Cache bleiben
    await app.register(fastifyStatic, {
      root: k.webDir, index: ["index.html"], cacheControl: false,
      setHeaders: (res: { header(k: string, v: string): unknown }, pfad: string) => res.header("cache-control",
        pfad.endsWith(".html") || /(^|[\\/])(sw\.js|manifest\.webmanifest)$/.test(pfad) ? "no-cache" : /[\\/]assets[\\/]/.test(pfad) ? "public, max-age=31536000, immutable" : "public, max-age=3600")
    });
    app.setNotFoundHandler((_req, reply) => reply.header("cache-control", "no-cache").sendFile("index.html"));
  }
  return app;
}
