/** Start des Servers. Konfiguration über Umgebungsvariablen (siehe README). */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { baueApp } from "./app.js";
import { connect, migrate } from "./db/index.js";
import { seedDemo } from "./seed.js";
import { smtpAusUmgebung } from "./schnittstellen/mail.js";
import { simapAusUmgebung } from "./schnittstellen/simap.js";
import { bonitaetAusUmgebung } from "./schnittstellen/bonitaet.js";

const env = process.env;
const prod = env.NODE_ENV === "production";
const db = await connect(env.DATABASE_URL ?? (prod ? "" : "memory://"));
if (prod && !env.DATABASE_URL) throw new Error("DATABASE_URL fehlt");
const neu = await migrate(db);
if (neu.length) console.log("Migrationen angewendet:", neu.join(", "));

// Demo-Mandant: nur wenn ausdrücklich verlangt und die Datenbank noch leer ist
if (env.DEMO_PASSWORT) {
  const [{ n }] = (await db.query<{ n: number }>("SELECT count(*)::int AS n FROM mandant")) as [{ n: number }];
  if (n === 0) {
    const d = await seedDemo(db, env.DEMO_PASSWORT);
    console.log(`Demo-Mandant angelegt. Anmeldung z. B. mit ${d.benutzer.map(b => b.email).join(", ")}`);
  }
}

const hier = dirname(fileURLToPath(import.meta.url));
const app = await baueApp({
  db,
  sicheresCookie: env.COOKIE_SECURE ? env.COOKIE_SECURE === "1" : prod,
  webDir: env.WEB_DIR ?? resolve(hier, "../../web/dist"),
  logger: true,
  vertraueProxy: env.TRUST_PROXY === "1",
  mail: await smtpAusUmgebung(env),
  simap: simapAusUmgebung(env),
  bonitaet: bonitaetAusUmgebung(env),
  ...(env.APP_URL ? { appUrl: env.APP_URL } : {}),
  ...(env.LOGIN_LIMIT ? { loginLimit: Number(env.LOGIN_LIMIT) } : {})
});
const port = Number(env.PORT ?? 3000);
await app.listen({ port, host: env.HOST ?? "0.0.0.0" });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, async () => { await app.mail.leeren(); await app.close(); await db.close(); process.exit(0); });
