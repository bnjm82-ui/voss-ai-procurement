/** Verwaltungsbefehle: migrate, seed-demo, mandant-anlegen, pruefen, passwort-zuruecksetzen, mandant-loeschen, aufraeumen */
import { randomBytes } from "node:crypto";
import { protokolliere, pruefeKette } from "./audit.js";
import { hashPasswort } from "./auth/passwort.js";
import { loescheMandant } from "./betrieb.js";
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
  } else if (cmd === "pruefen") {
    // Prüfprotokoll aller Mandanten verifizieren (z. B. nach einer Wiederherstellung)
    let fehler = 0;
    for (const m of await db.query<{ id: string; name: string }>("SELECT id, name FROM mandant ORDER BY name")) {
      const k = await pruefeKette(db, m.id);
      const [z] = await db.query<{ projekte: number; pakete: number; entscheide: number }>(
        "SELECT (SELECT count(*)::int FROM projekt WHERE mandant_id = $1) AS projekte, (SELECT count(*)::int FROM paket WHERE mandant_id = $1) AS pakete, (SELECT count(*)::int FROM entscheid WHERE mandant_id = $1) AS entscheide", [m.id]);
      console.log(`${k.ok ? "✓" : "✕"} ${m.name}: Protokoll ${k.eintraege} Einträge${k.ok ? "" : `, Bruch bei ${k.bruchBei}`} · ${z!.projekte} Projekte, ${z!.pakete} Pakete, ${z!.entscheide} Entscheide`);
      if (!k.ok) fehler++;
    }
    if (fehler) process.exitCode = 1;
  } else if (cmd === "passwort-zuruecksetzen") {
    // Notfall: z. B. einzige Administration ausgesperrt. Zwei-Faktor wird mit zurückgesetzt.
    const [email] = args;
    if (!email) throw new Error("Aufruf: passwort-zuruecksetzen admin@firma.ch");
    const [b] = await db.query<{ id: string; mandant_id: string }>("SELECT id, mandant_id FROM benutzer WHERE lower(email) = lower($1)", [email]);
    if (!b) throw new Error("Benutzer nicht gefunden");
    const pw = randomBytes(12).toString("base64url").replace(/[-_]/g, "x").slice(0, 14);
    await db.tx(async t => {
      await t.query("UPDATE benutzer SET passwort_hash = $1, passwort_wechsel = true, totp_aktiv = false, totp_secret = NULL WHERE id = $2", [await hashPasswort(pw), b.id]);
      await t.query("DELETE FROM sitzung WHERE benutzer_id = $1", [b.id]);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: null, aktion: "passwort.zurueckgesetzt", objekt: email, details: { durch: "Betrieb (Kommandozeile)" } });
    });
    console.log(`Startpasswort für ${email}: ${pw}\nMuss bei der nächsten Anmeldung ersetzt werden.`);
  } else if (cmd === "mandant-loeschen") {
    const [id, name] = args;
    if (!id || !name) throw new Error('Aufruf: mandant-loeschen <mandant-id> "Exakter Name"  (vorher Datenexport übergeben!)');
    console.log((await loescheMandant(db, id, name)) ? `Mandant ${name} mit allen Daten gelöscht.` : "Mandant nicht gefunden.");
  } else if (cmd === "aufraeumen") {
    const r = await db.query<{ n: number }>("WITH d AS (DELETE FROM sitzung WHERE laeuft_ab_am < now() RETURNING 1) SELECT count(*)::int AS n FROM d");
    console.log(`${r[0]!.n} abgelaufene Sitzungen gelöscht.`);
  } else console.log("Befehle: migrate | seed-demo | mandant-anlegen | pruefen | passwort-zuruecksetzen | mandant-loeschen | aufraeumen");
} finally { await db.close(); }
