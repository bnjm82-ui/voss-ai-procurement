/** Legt einen Mandanten an, optional mit dem fiktiven Referenzszenario aus Cockpit 2.0 als Demo. */
import { REFERENZSZENARIO as S, demoAuftragsbewertungen, demoBonitaet, demoFinanzierung, regelwerk } from "@voss/core";
import { createHash } from "node:crypto";
import { protokolliere } from "./audit.js";
import { hashPasswort } from "./auth/passwort.js";
import type { Rolle } from "./auth/rollen.js";
import { ersetzeBieter, ersetzeLv } from "./daten.js";
import type { Db } from "./db/index.js";
import { seedPlanung } from "./routes/planung.js";

export interface NeuerBenutzer { email: string; name: string; rolle: Rolle; passwort: string; }

export async function legeMandantAn(db: Db, name: string, admin: NeuerBenutzer, demo = false): Promise<string> {
  return db.tx(async t => {
    const [m] = await t.query<{ id: string }>("INSERT INTO mandant (name, demo) VALUES ($1, $2) RETURNING id", [name, demo]);
    const rw = regelwerk(S.schwellen);
    await t.query("INSERT INTO regelwerk (mandant_id, schwelle_a, schwelle_b, regeln) VALUES ($1, $2, $3, $4)", [m!.id, rw.A, rw.B, JSON.stringify(rw.regeln)]);
    await t.query("INSERT INTO benutzer (mandant_id, email, name, rolle, passwort_hash) VALUES ($1, $2, $3, $4, $5)",
      [m!.id, admin.email, admin.name, admin.rolle, await hashPasswort(admin.passwort)]);
    await protokolliere(t, { mandant_id: m!.id, benutzer_id: null, aktion: "mandant.angelegt", objekt: name, details: { demo } });
    return m!.id;
  });
}

/** Demo-Mandant mit Referenzprojekt, 30 BKP-Paketen, LV, 114 fiktiven Bietern und einem Benutzer je Rolle. */
export async function seedDemo(db: Db, passwort: string): Promise<{ mandantId: string; projektId: string; benutzer: NeuerBenutzer[] }> {
  const benutzer: NeuerBenutzer[] = [
    { email: "admin@demo.voss.ai", name: "Alex Admin", rolle: "admin", passwort },
    { email: "gl@demo.voss.ai", name: "Gabriela Leitner", rolle: "geschaeftsleitung", passwort },
    { email: "el@demo.voss.ai", name: "Elias Lang", rolle: "einkaufsleitung", passwort },
    { email: "einkauf@demo.voss.ai", name: "Eva Kaufmann", rolle: "einkauf", passwort },
    { email: "lesen@demo.voss.ai", name: "Lea Sommer", rolle: "lesen", passwort }
  ];
  const mandantId = await legeMandantAn(db, "Demo AG (fiktiv)", benutzer[0]!, true);
  const projektId = await db.tx(async t => {
    for (const b of benutzer.slice(1))
      await t.query("INSERT INTO benutzer (mandant_id, email, name, rolle, passwort_hash) VALUES ($1, $2, $3, $4, $5)",
        [mandantId, b.email, b.name, b.rolle, await hashPasswort(b.passwort)]);
    const p = S.projekt;
    const [pr] = await t.query<{ id: string }>("INSERT INTO projekt (mandant_id, name, kurz, ort, daten) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [mandantId, p.name, p.kurz, p.ort, JSON.stringify({ gf: p.gf, whg: p.whg, waehrung: p.waehrung, start: p.start, fiktiv: true })]);
    for (const k of S.P)
      await t.query(`INSERT INTO paket (mandant_id, projekt_id, bkp, bezeichnung, menge, art, budget, angebot, kraljic, neuer_lieferant, lieferzeit_wo, montage_kw, quelle, sparpotenzial)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [mandantId, pr!.id, k.k, k.n, k.q, k.a, k.b, k.o, k.kr, k.nw, k.lz, k.mk, k.src, k.sp]);
    await ersetzeLv(t, mandantId, pr!.id, S.LV);
    await ersetzeBieter(t, mandantId, S.BIETER);
    // Fiktive Bonitätsauskünfte und Bewertungen früherer Aufträge (Bieterprüfung)
    const boni = S.BIETER.map(b => ({ ...demoBonitaet(b), name: b.name }));
    await t.query(`INSERT INTO bonitaet (mandant_id, bieter_name, quelle, stand, score, ampel, daten)
      SELECT $1, x->>'name', x->>'quelle', (x->>'stand')::date, (x->>'score')::int, x->>'ampel', x - 'name' FROM jsonb_array_elements($2::jsonb) x`, [mandantId, JSON.stringify(boni)]);
    await t.query(`UPDATE bieter b SET uid = x->>'uid' FROM jsonb_array_elements($2::jsonb) x WHERE b.mandant_id = $1 AND b.name = x->>'name'`, [mandantId, JSON.stringify(boni)]);
    const bew = S.BIETER.flatMap(b => demoAuftragsbewertungen(b).map(x => ({ ...x, name: b.name })));
    await t.query(`INSERT INTO auftragsbewertung (mandant_id, bieter_name, projekt, bkp, abgeschlossen, auftragswert_chf, termintreue, qualitaet, kostentreue, nachtraege_prozent, maengel, kommentar)
      SELECT $1, x->>'name', x->>'projekt', x->>'bkp', (x->>'abgeschlossen')::date, (x->>'auftragswert_chf')::numeric, (x->>'termintreue')::int, (x->>'qualitaet')::int, (x->>'kostentreue')::int,
             (x->>'nachtraege_prozent')::numeric, (x->>'maengel')::int, 'Demo (fiktiv)' FROM jsonb_array_elements($2::jsonb) x`, [mandantId, JSON.stringify(bew)]);
    // Finanzierung (fiktiv): Baukredit, frühere Monatsberichte, Dokumente im Datenraum
    const fin = demoFinanzierung(S.P);
    await t.query("INSERT INTO finanzierung (projekt_id, mandant_id, kredit) VALUES ($1, $2, $3)", [pr!.id, mandantId, JSON.stringify(fin.kredit)]);
    for (const k of fin.berichte)
      await t.query("INSERT INTO investorenbericht (mandant_id, projekt_id, monat, kennzahlen, kommentar) VALUES ($1, $2, $3, $4, 'Demo')", [mandantId, pr!.id, k.monat, JSON.stringify(k)]);
    for (const d of fin.dokumente) {
      const b = Buffer.from(d.text, "utf8");
      await t.query("INSERT INTO datenraum_dokument (mandant_id, projekt_id, ordner, name, typ, groesse, sha256, vertraulich, inhalt) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)",
        [mandantId, pr!.id, d.ordner, d.name, d.typ, b.length, createHash("sha256").update(b).digest("hex"), d.vertraulich ?? false, b]);
    }
    await protokolliere(t, { mandant_id: mandantId, benutzer_id: null, aktion: "demo.geladen", objekt: p.name, details: { pakete: S.P.length, bieter: S.BIETER.length } });
    return pr!.id;
  });
  await seedPlanung(db, mandantId, projektId);
  return { mandantId, projektId, benutzer };
}
