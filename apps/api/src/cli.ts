/** Verwaltungsbefehle: migrate, seed-demo, mandant-anlegen, pruefen, passwort-zuruecksetzen, mandant-loeschen, aufraeumen, tickets, ticket */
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
  } else if (cmd === "tickets") {
    // Support-Eingang aller Mandanten (Betriebsteam). Standard: alles, was nicht erledigt ist.
    const [status] = args;
    const L = await db.query<{ nummer: number; mandant: string; benutzer: string | null; email: string | null; kategorie: string; dringlichkeit: string; status: string; betreff: string; erstellt_am: string }>(
      `SELECT t.nummer::int AS nummer, m.name AS mandant, u.name AS benutzer, u.email, t.kategorie, t.dringlichkeit, t.status, t.betreff, t.erstellt_am
         FROM support_ticket t JOIN mandant m ON m.id = t.mandant_id LEFT JOIN benutzer u ON u.id = t.benutzer_id
        WHERE ${status ? "t.status = $1" : "t.status <> 'erledigt'"}
        ORDER BY CASE t.dringlichkeit WHEN 'kritisch' THEN 0 WHEN 'hoch' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, t.erstellt_am`, status ? [status] : []);
    if (!L.length) console.log("Keine Anfragen.");
    for (const t of L) console.log(`#${t.nummer} [${t.dringlichkeit}/${t.status}] ${new Date(t.erstellt_am).toLocaleString("de-CH")} · ${t.mandant} · ${t.benutzer ?? "?"} <${t.email ?? "?"}> · ${t.kategorie}: ${t.betreff}`);
  } else if (cmd === "ticket") {
    // Anfrage ansehen oder Status setzen: ticket 12 | ticket 12 beantwortet "Antworttext"
    const [nr, status, antwort] = args;
    if (!nr) throw new Error('Aufruf: ticket <nummer> [offen|in_bearbeitung|beantwortet|erledigt] ["Antwort an die Kundin oder den Kunden"]');
    const [t] = await db.query<Record<string, unknown>>("SELECT t.*, t.nummer::int AS nummer, m.name AS mandant FROM support_ticket t JOIN mandant m ON m.id = t.mandant_id WHERE t.nummer = $1", [Number(nr)]);
    if (!t) throw new Error("Anfrage nicht gefunden");
    if (!status) console.log(JSON.stringify(t, null, 2));
    else {
      if (!["offen", "in_bearbeitung", "beantwortet", "erledigt"].includes(status)) throw new Error("Unbekannter Status");
      await db.tx(async q => {
        await q.query("UPDATE support_ticket SET status = $1, antwort = COALESCE($2, antwort), geaendert_am = now() WHERE nummer = $3", [status, antwort ?? null, Number(nr)]);
        await protokolliere(q, { mandant_id: String(t.mandant_id), benutzer_id: null, aktion: "support.status", objekt: `#${nr}`, details: { status, durch: "Support (Kommandozeile)" } });
      });
      console.log(`Anfrage #${nr}: ${status}${antwort ? " (mit Antwort)" : ""}`);
    }
  } else console.log("Befehle: migrate | seed-demo | mandant-anlegen | pruefen | passwort-zuruecksetzen | mandant-loeschen | aufraeumen | tickets [status] | ticket <nummer> [status] [antwort]");
} finally { await db.close(); }
