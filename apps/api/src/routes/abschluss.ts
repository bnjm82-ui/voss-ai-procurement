/**
 * Projektabschluss: Nachhaltigkeit (CO₂-Bilanz, Nachweise) und Übergabe an den Eigentümer
 * (Schlussabrechnung, Garantien, Unterlagen, Dokumente). Die Daten liegen je Projekt und Bereich als JSON;
 * Freigaben der Schlussabrechnung und die Übergabe setzt nur der Server (mit Rollenprüfung und Prüfprotokoll).
 * Das Übergabedossier (ZIP) stellt die Oberfläche aus diesen Daten und den Dokumenten zusammen.
 */
import { ABRECHNUNG_STATUS, co2Bilanz, NACHWEISE, schlussabrechnung, uebergabeStand, unterlagenListe, type NachhaltigkeitDaten, type Stufe, type UebergabeDaten } from "@voss/core";
import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { z } from "zod";
import { erfordere, Fehler } from "../app.js";
import { protokolliere } from "../audit.js";
import { darfEntscheiden } from "../auth/rollen.js";
import { ladePakete, ladeRegelwerk } from "../daten.js";
import type { Db } from "../db/index.js";

/** Höchstgrösse einer Datei im Übergabedossier (Inhalt; die Anfrage trägt ihn Base64-kodiert) */
export const DOKUMENT_MAX = 3 * 1024 * 1024;
const MIME_ERLAUBT = /^(application\/pdf|image\/(png|jpeg|webp)|text\/(plain|csv)|application\/(zip|vnd\.openxmlformats-officedocument\.[\w.]+|vnd\.ms-excel|msword))$/;

const Param = z.object({ pid: z.uuid() });
const Bereich = z.enum(["nachhaltigkeit", "uebergabe"]);
const Betrag = z.number().finite().min(-1e10).max(1e10);
const Datum = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]);
const Bkp = z.string().min(1).max(20);
const NachweisStatus = z.enum(["offen", "arbeit", "erledigt"]);

const NachhaltigkeitSchema = z.object({
  ziel_kg_m2a: z.number().min(0).max(100),
  ebf: z.number().positive().max(1e7).optional(),
  betrieb: z.object({
    energietraeger: z.enum(["waermepumpe", "fernwaerme", "gas", "oel", "holz"]),
    waerme_kwh_m2a: z.number().min(0).max(1000), strom_kwh_m2a: z.number().min(0).max(1000), pv_kwh_a: z.number().min(0).max(1e8)
  }),
  varianten: z.record(Bkp, z.enum(["standard", "alternative"])),
  mengen: z.record(Bkp, z.number().min(0).max(1e8)),
  nachweise: z.record(z.enum(NACHWEISE.map(n => n.id) as [string, ...string[]]), z.object({ aktiv: z.boolean(), punkte: z.record(z.string().max(40), NachweisStatus) }))
}).strict();

const UebergabeSchema = z.object({
  abrechnung: z.record(Bkp, z.object({
    nachtraege: Betrag, abzuege: Betrag, akonto: Betrag, garantie_pct: z.number().min(0).max(100),
    status: z.enum(ABRECHNUNG_STATUS as [string, ...string[]]), abnahme: Datum,
    freigabe: z.object({ von: z.string(), am: z.string() }).optional()
  })),
  unterlagen: z.record(z.string().max(60), z.object({ status: z.enum(["fehlt", "vorhanden", "entfaellt"]), dokument: z.uuid().optional(), notiz: z.string().max(500).optional() })),
  eigentuemer: z.object({ name: z.string().trim().max(200), kontakt: z.string().trim().max(300) }),
  uebergeben: z.object({ am: z.string(), von: z.string(), empfaenger: z.string(), bemerkung: z.string() }).optional()
}).strict();

interface Zeile { daten: Record<string, unknown>; version: number; geaendert_am: string; }

async function projekt(db: Db, mandantId: string, pid: string) {
  const [p] = await db.query<{ id: string; name: string; daten: Record<string, unknown> }>("SELECT id, name, daten FROM projekt WHERE id = $1 AND mandant_id = $2", [pid, mandantId]);
  if (!p) throw new Fehler(404, "Projekt nicht gefunden");
  return p;
}
async function lade(db: Db, pid: string, bereich: "nachhaltigkeit" | "uebergabe", sperren = false): Promise<Zeile | null> {
  const [r] = await db.query<Zeile>(`SELECT daten, version, geaendert_am FROM projekt_abschluss WHERE projekt_id = $1 AND bereich = $2${sperren ? " FOR UPDATE" : ""}`, [pid, bereich]);
  return r ?? null;
}
async function schreibe(db: Db, mandantId: string, pid: string, bereich: string, daten: unknown, benutzerId: string): Promise<number> {
  const [r] = await db.query<{ version: number }>(
    `INSERT INTO projekt_abschluss (projekt_id, mandant_id, bereich, daten, geaendert_von) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (projekt_id, bereich) DO UPDATE SET daten = EXCLUDED.daten, version = projekt_abschluss.version + 1, geaendert_am = now(), geaendert_von = EXCLUDED.geaendert_von
     RETURNING version`, [pid, mandantId, bereich, JSON.stringify(daten), benutzerId]);
  return r!.version;
}
const leer = (): UebergabeDaten => ({ abrechnung: {}, unterlagen: {}, eigentuemer: { name: "", kontakt: "" } });

/** Wer gibt eine Schlussabrechnung frei: bis zur Schwelle B die Einkaufsleitung, darüber die Geschäftsleitung */
export const stufeSchlussabrechnung = (betrag: number, schwelleB: number): Stufe => (betrag > schwelleB ? 2 : 1);

export async function abschlussRouten(app: FastifyInstance) {
  const db = app.db;

  app.get("/projekte/:pid/abschluss", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = Param.parse(req.params);
    await projekt(db, b.mandant_id, pid);
    const [n, u, dok] = await Promise.all([lade(db, pid, "nachhaltigkeit"), lade(db, pid, "uebergabe"),
      db.query("SELECT d.id, d.unterlage, d.dateiname, d.mime, d.groesse, d.sha256, d.erstellt_am, b.name AS benutzer FROM uebergabe_dokument d LEFT JOIN benutzer b ON b.id = d.benutzer_id WHERE d.projekt_id = $1 AND d.mandant_id = $2 ORDER BY d.erstellt_am", [pid, b.mandant_id])]);
    return {
      nachhaltigkeit: n ? { daten: n.daten, version: n.version, geaendert_am: n.geaendert_am } : null,
      uebergabe: u ? { daten: u.daten, version: u.version, geaendert_am: u.geaendert_am } : null,
      dokumente: dok, dokument_max: DOKUMENT_MAX
    };
  });

  app.put("/projekte/:pid/abschluss/:bereich", async req => {
    const b = erfordere(req, "daten.importieren");
    const { pid, bereich } = z.object({ pid: z.uuid(), bereich: Bereich }).parse(req.params);
    const body = z.object({ daten: z.unknown(), version: z.number().int().min(0).optional() }).parse(req.body);
    const p = await projekt(db, b.mandant_id, pid);
    return db.tx(async t => {
      const alt = await lade(t, pid, bereich, true);
      // Gleichzeitige Bearbeitung: wer mit einem älteren Stand speichert, muss neu laden
      if (body.version != null && (alt?.version ?? 0) !== body.version) throw new Fehler(409, "Inzwischen hat jemand anderes gespeichert. Bitte neu laden.");
      let daten: unknown;
      if (bereich === "nachhaltigkeit") daten = NachhaltigkeitSchema.parse(body.daten);
      else {
        const neu = UebergabeSchema.parse(body.daten) as UebergabeDaten, vorher = (alt?.daten ?? leer()) as UebergabeDaten;
        if (vorher.uebergeben) throw new Fehler(409, "Das Projekt ist bereits übergeben. Änderungen sind gesperrt.");
        // Freigaben und Übergabe setzt nur der Server: freigegebene Abrechnungen bleiben unverändert
        for (const [k, e] of Object.entries(neu.abrechnung)) {
          const v = vorher.abrechnung[k];
          if (v?.status === "freigegeben") neu.abrechnung[k] = v;
          else { delete e.freigabe; if (e.status === "freigegeben") e.status = "geprueft"; }
        }
        for (const [k, v] of Object.entries(vorher.abrechnung)) if (v.status === "freigegeben" && !neu.abrechnung[k]) neu.abrechnung[k] = v;
        delete neu.uebergeben;
        daten = neu;
      }
      const version = await schreibe(t, b.mandant_id, pid, bereich, daten, b.id);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: `abschluss.${bereich}.gespeichert`, objekt: p.name, details: { projekt: pid, version } });
      return { daten, version };
    });
  });

  /* ---------- Schlussabrechnung freigeben ---------- */
  app.post("/projekte/:pid/schlussabrechnung/:bkp/freigabe", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid, bkp } = z.object({ pid: z.uuid(), bkp: Bkp }).parse(req.params);
    const p = await projekt(db, b.mandant_id, pid);
    const [P, rw] = await Promise.all([ladePakete(db, b.mandant_id, pid), ladeRegelwerk(db, b.mandant_id)]);
    const paket = P.find(x => x.k === bkp);
    if (!paket) throw new Fehler(404, "Paket nicht gefunden");
    return db.tx(async t => {
      const alt = await lade(t, pid, "uebergabe", true);
      const d = (alt?.daten ?? leer()) as UebergabeDaten;
      if (d.uebergeben) throw new Fehler(409, "Das Projekt ist bereits übergeben. Änderungen sind gesperrt.");
      const e = d.abrechnung[bkp];
      if (!e || e.status !== "geprueft") throw new Fehler(400, "Nur geprüfte Schlussabrechnungen können freigegeben werden");
      const z0 = schlussabrechnung([paket], d).zeilen[0]!;
      const stufe = stufeSchlussabrechnung(z0.schluss, rw.B);
      if (!darfEntscheiden(b.rolle, stufe)) throw new Fehler(403, stufe === 2 ? "Schlussabrechnung über der Schwelle B: Freigabe durch die Geschäftsleitung" : "Freigabe der Schlussabrechnung durch Einkaufsleitung oder Geschäftsleitung");
      d.abrechnung[bkp] = { ...e, status: "freigegeben", freigabe: { von: b.name, am: new Date().toISOString() } };
      const version = await schreibe(t, b.mandant_id, pid, "uebergabe", d, b.id);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "schlussabrechnung.freigegeben", objekt: `BKP ${bkp}`,
        details: { projekt: pid, projekt_name: p.name, werkvertrag: z0.werkvertrag, nachtraege: z0.nachtraege, abzuege: z0.abzuege, schluss: Math.round(z0.schluss * 100) / 100, restzahlung: Math.round(z0.rest * 100) / 100, stufe } });
      return { daten: d, version };
    });
  });

  /* ---------- Übergabe an den Eigentümer ---------- */
  app.post("/projekte/:pid/uebergabe", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = Param.parse(req.params);
    const body = z.object({ empfaenger: z.string().trim().min(2).max(200), bemerkung: z.string().trim().max(2000).default("") }).parse(req.body);
    if (!darfEntscheiden(b.rolle, 2)) throw new Fehler(403, "Die Übergabe an den Eigentümer bestätigt die Geschäftsleitung");
    const p = await projekt(db, b.mandant_id, pid);
    const P = await ladePakete(db, b.mandant_id, pid);
    return db.tx(async t => {
      const alt = await lade(t, pid, "uebergabe", true);
      const d = (alt?.daten ?? leer()) as UebergabeDaten;
      if (d.uebergeben) throw new Fehler(409, "Das Projekt ist bereits übergeben. Änderungen sind gesperrt.");
      const st = uebergabeStand(P, d);
      // Übergabe mit offenen Punkten nur mit Vorbehalt (Bemerkung), damit es im Prüfprotokoll nachvollziehbar ist
      if (!st.bereit && !body.bemerkung) throw new Fehler(400, "Es sind noch Punkte offen: Übergabe nur mit Vorbehalt (Bemerkung)");
      d.uebergeben = { am: new Date().toISOString(), von: b.name, empfaenger: body.empfaenger, bemerkung: body.bemerkung };
      const version = await schreibe(t, b.mandant_id, pid, "uebergabe", d, b.id);
      const A = schlussabrechnung(P, d);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "projekt.uebergeben", objekt: p.name,
        details: { projekt: pid, empfaenger: body.empfaenger, vorbehalt: !st.bereit, bemerkung: body.bemerkung, offene_unterlagen: st.fehlend.length,
          abrechnungen_freigegeben: `${st.abrechnung.freigegeben}/${st.abrechnung.gesamt}`, schlussabrechnung_total: Math.round(A.total.schluss * 100) / 100 } });
      return { daten: d, version };
    });
  });

  /* ---------- Dokumente ---------- */
  app.post("/projekte/:pid/dokumente", async (req, reply) => {
    const b = erfordere(req, "daten.importieren");
    const { pid } = Param.parse(req.params);
    const body = z.object({ unterlage: z.string().min(3).max(60), dateiname: z.string().trim().min(1).max(200), mime: z.string().max(120), inhalt: z.string().min(1) }).parse(req.body);
    const p = await projekt(db, b.mandant_id, pid);
    if (!MIME_ERLAUBT.test(body.mime)) throw new Fehler(400, "Dateityp nicht erlaubt (PDF, Bilder, Office, CSV, ZIP)");
    const roh = Buffer.from(body.inhalt, "base64");
    if (!roh.length) throw new Fehler(400, "Datei ist leer");
    if (roh.length > DOKUMENT_MAX) throw new Fehler(413, "Datei zu gross (höchstens 3 MB)");
    const P = await ladePakete(db, b.mandant_id, pid);
    if (!unterlagenListe(P).some(u => u.key === body.unterlage)) throw new Fehler(400, "Unbekannte Unterlage");
    const sha = createHash("sha256").update(roh).digest("hex");
    const dateiname = body.dateiname.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_");
    const r = await db.tx(async t => {
      const [dok] = await t.query<{ id: string; erstellt_am: string }>(
        "INSERT INTO uebergabe_dokument (mandant_id, projekt_id, unterlage, dateiname, mime, groesse, sha256, inhalt, benutzer_id) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, erstellt_am",
        [b.mandant_id, pid, body.unterlage, dateiname, body.mime, roh.length, sha, roh.toString("base64"), b.id]);
      const alt = await lade(t, pid, "uebergabe", true);
      const d = (alt?.daten ?? leer()) as UebergabeDaten;
      if (d.uebergeben) throw new Fehler(409, "Das Projekt ist bereits übergeben. Änderungen sind gesperrt.");
      d.unterlagen[body.unterlage] = { ...d.unterlagen[body.unterlage], status: "vorhanden", dokument: dok!.id };
      const version = await schreibe(t, b.mandant_id, pid, "uebergabe", d, b.id);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "dokument.hochgeladen", objekt: dateiname, details: { projekt: pid, projekt_name: p.name, unterlage: body.unterlage, groesse: roh.length, sha256: sha } });
      return { dokument: { id: dok!.id, unterlage: body.unterlage, dateiname, mime: body.mime, groesse: roh.length, sha256: sha, erstellt_am: dok!.erstellt_am, benutzer: b.name }, daten: d, version };
    });
    return reply.code(201).send(r);
  });

  app.get("/projekte/:pid/dokumente/:id", async (req, reply) => {
    const b = erfordere(req, "daten.lesen");
    const { pid, id } = z.object({ pid: z.uuid(), id: z.uuid() }).parse(req.params);
    const [d] = await db.query<{ dateiname: string; mime: string; inhalt: string }>("SELECT dateiname, mime, inhalt FROM uebergabe_dokument WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3", [id, pid, b.mandant_id]);
    if (!d) throw new Fehler(404, "Dokument nicht gefunden");
    return reply.header("content-type", d.mime).header("x-content-type-options", "nosniff")
      .header("content-disposition", `attachment; filename="${d.dateiname.replace(/[^\w.-]+/g, "_")}"; filename*=UTF-8''${encodeURIComponent(d.dateiname)}`)
      .send(Buffer.from(d.inhalt, "base64"));
  });

  app.delete("/projekte/:pid/dokumente/:id", async req => {
    const b = erfordere(req, "projekte.verwalten");
    const { pid, id } = z.object({ pid: z.uuid(), id: z.uuid() }).parse(req.params);
    return db.tx(async t => {
      const [d] = await t.query<{ unterlage: string; dateiname: string; sha256: string }>("DELETE FROM uebergabe_dokument WHERE id = $1 AND projekt_id = $2 AND mandant_id = $3 RETURNING unterlage, dateiname, sha256", [id, pid, b.mandant_id]);
      if (!d) throw new Fehler(404, "Dokument nicht gefunden");
      const alt = await lade(t, pid, "uebergabe", true);
      const u = (alt?.daten ?? leer()) as UebergabeDaten;
      if (u.uebergeben) throw new Fehler(409, "Das Projekt ist bereits übergeben. Änderungen sind gesperrt.");
      if (u.unterlagen[d.unterlage]?.dokument === id) u.unterlagen[d.unterlage] = { status: "fehlt" };
      const version = await schreibe(t, b.mandant_id, pid, "uebergabe", u, b.id);
      await protokolliere(t, { mandant_id: b.mandant_id, benutzer_id: b.id, aktion: "dokument.geloescht", objekt: d.dateiname, details: { projekt: pid, unterlage: d.unterlage, sha256: d.sha256 } });
      return { daten: u, version };
    });
  });

  /* ---------- Kennzahlen für Berichte (Investoren, Banken) ---------- */
  app.get("/projekte/:pid/esg", async req => {
    const b = erfordere(req, "daten.lesen");
    const { pid } = Param.parse(req.params);
    const p = await projekt(db, b.mandant_id, pid);
    const [P, n] = await Promise.all([ladePakete(db, b.mandant_id, pid), lade(db, pid, "nachhaltigkeit")]);
    if (!n) throw new Fehler(404, "Noch keine Nachhaltigkeitsdaten erfasst");
    const gf = Number((p.daten as { gf?: number }).gf ?? 0);
    const B = co2Bilanz(P, n.daten as unknown as NachhaltigkeitDaten, gf);
    const r = (v: number, s = 1) => Math.round(v * 10 ** s) / 10 ** s;
    return { projekt: p.name, stand: n.geaendert_am, ebf_m2: B.ebf, thge_erstellung_t: r(B.total_t), thge_erstellung_kg_m2: r(B.kg_m2), thge_erstellung_kg_m2a: r(B.kg_m2a, 2), zielwert_kg_m2a: B.ziel_kg_m2a, thge_betrieb_kg_m2a: r(B.betrieb_kg_m2a, 2), ausstattung_t: r(B.ausstattung_t), einsparpotenzial_t: r(B.potenzial_t), mengenanteil: r(B.mengenanteil, 2), hinweis: "Richtwerte für die Steuerung; massgebend für Nachweise sind die aktuelle KBOB-Liste und das Nachweistool der Zertifizierungsstelle." };
  });
}
