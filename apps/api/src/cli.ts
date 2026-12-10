/** Verwaltungsbefehle: migrate, seed-demo, mandant-anlegen */
import { connect, migrate } from "./db/index.js";
import { legeMandantAn, seedDemo } from "./seed.js";

const [cmd, ...args] = process.argv.slice(2);
const db = await connect(process.env.DATABASE_URL ?? "memory://");
try {
  await migrate(db);
  if (cmd === "migrate") console.log("Datenbank ist aktuell.");
  else if (cmd === "seed-demo") {
    const pw = process.env.DEMO_PASSWORT;
    if (!pw) throw new Error("DEMO_PASSWORT setzen");
    const d = await seedDemo(db, pw);
    console.log("Demo-Mandant", d.mandantId, "Benutzer:", d.benutzer.map(b => `${b.email} (${b.rolle})`).join(", "));
  } else if (cmd === "mandant-anlegen") {
    const [name, email, adminName] = args;
    const pw = process.env.ADMIN_PASSWORT;
    if (!name || !email || !adminName || !pw || pw.length < 10) throw new Error('Aufruf: ADMIN_PASSWORT=… mandant-anlegen "Firma AG" admin@firma.ch "Vorname Name" (Passwort min. 10 Zeichen)');
    console.log("Mandant angelegt:", await legeMandantAn(db, name, { email, name: adminName, rolle: "admin", passwort: pw }));
  } else console.log("Befehle: migrate | seed-demo | mandant-anlegen");
} finally { await db.close(); }
