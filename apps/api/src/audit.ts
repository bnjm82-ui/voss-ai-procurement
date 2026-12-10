/**
 * Prüfprotokoll (Audit-Trail). Jeder Eintrag enthält den Hash des vorherigen Eintrags desselben Mandanten.
 * Wird ein Eintrag nachträglich verändert oder gelöscht, bricht die Kette und pruefeKette() meldet die Stelle.
 * Zusätzlich verhindert ein Datenbank-Trigger UPDATE und DELETE.
 */
import { createHash } from "node:crypto";
import type { Db } from "./db/index.js";

export const START_HASH = "0".repeat(64);

interface Eintrag { mandant_id: string; zeit: string; benutzer_id: string | null; aktion: string; objekt: string; details: unknown; }

const kanonisch = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(kanonisch).join(",")}]`
  : v && typeof v === "object" ? `{${Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + kanonisch((v as Record<string, unknown>)[k])).join(",")}}`
  : JSON.stringify(v ?? null);

export const eintragsHash = (prev: string, e: Eintrag) =>
  createHash("sha256").update(prev + "|" + kanonisch({ ...e, zeit: new Date(e.zeit).toISOString() })).digest("hex");

/** Muss innerhalb einer Transaktion laufen, damit die Kette nicht durch parallele Schreiber verzweigt. */
export async function protokolliere(db: Db, e: Omit<Eintrag, "zeit">): Promise<void> {
  // Sperre je Mandant: serialisiert parallele Einträge (PostgreSQL); unter PGlite ohnehin seriell
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", [e.mandant_id]);
  const [last] = await db.query<{ hash: string }>("SELECT hash FROM audit_log WHERE mandant_id = $1 ORDER BY id DESC LIMIT 1", [e.mandant_id]);
  const prev = last?.hash ?? START_HASH;
  const [{ zeit }] = (await db.query<{ zeit: string }>("SELECT now() AS zeit")) as [{ zeit: string }];
  const voll = { ...e, zeit, details: e.details ?? {} };
  await db.query(
    "INSERT INTO audit_log (mandant_id, zeit, benutzer_id, aktion, objekt, details, prev_hash, hash) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
    [e.mandant_id, zeit, e.benutzer_id, e.aktion, e.objekt, JSON.stringify(voll.details), prev, eintragsHash(prev, voll)]
  );
}

export async function pruefeKette(db: Db, mandantId: string): Promise<{ ok: boolean; eintraege: number; bruchBei?: number }> {
  const rows = await db.query<Eintrag & { id: number; prev_hash: string; hash: string }>(
    "SELECT id, mandant_id, zeit, benutzer_id, aktion, objekt, details, prev_hash, hash FROM audit_log WHERE mandant_id = $1 ORDER BY id", [mandantId]);
  let prev = START_HASH;
  for (const r of rows) {
    const { id, prev_hash, hash, ...e } = r;
    if (prev_hash !== prev || eintragsHash(prev, e) !== hash) return { ok: false, eintraege: rows.length, bruchBei: id };
    prev = hash;
  }
  return { ok: true, eintraege: rows.length };
}
