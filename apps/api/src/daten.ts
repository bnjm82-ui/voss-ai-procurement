/** Laden und Speichern der Fachobjekte; wandelt Datenbankzeilen in die Typen der Fachlogik (@voss/core). */
import { regelwerk as standardRegelwerk, type Bieter, type LvZeile, type Paket, type Regelwerk } from "@voss/core";
import type { Db } from "./db/index.js";

const PAKET_SPALTEN = `id, bkp AS k, bezeichnung AS n, menge AS q, art AS a, budget AS b, angebot AS o, kraljic AS kr,
  neuer_lieferant AS nw, lieferzeit_wo AS lz, montage_kw AS mk, quelle AS src, sparpotenzial AS sp`;

export type PaketMitId = Paket & { id: string };

export async function ladeRegelwerk(db: Db, mandantId: string): Promise<Regelwerk> {
  const [r] = await db.query<{ schwelle_a: number; schwelle_b: number; regeln: Regelwerk["regeln"] }>(
    "SELECT schwelle_a, schwelle_b, regeln FROM regelwerk WHERE mandant_id = $1", [mandantId]);
  const std = standardRegelwerk({ A: 25000, B: 150000 });
  return r ? { A: r.schwelle_a, B: r.schwelle_b, regeln: { ...std.regeln, ...r.regeln } } : std;
}

export async function ladePakete(db: Db, mandantId: string, projektId: string): Promise<PaketMitId[]> {
  return db.query<PaketMitId>(`SELECT ${PAKET_SPALTEN} FROM paket WHERE mandant_id = $1 AND projekt_id = $2 ORDER BY bkp`, [mandantId, projektId]);
}

export async function ladePaket(db: Db, mandantId: string, projektId: string, bkp: string): Promise<PaketMitId | null> {
  const [p] = await db.query<PaketMitId>(`SELECT ${PAKET_SPALTEN} FROM paket WHERE mandant_id = $1 AND projekt_id = $2 AND bkp = $3`, [mandantId, projektId, bkp]);
  return p ?? null;
}

export async function ladeLv(db: Db, mandantId: string, projektId: string): Promise<Record<string, LvZeile[]>> {
  const rows = await db.query<{ bkp: string; text: string; menge: number; einheit: string; gewicht: number }>(
    "SELECT bkp, text, menge, einheit, gewicht FROM lv_position WHERE mandant_id = $1 AND projekt_id = $2 ORDER BY bkp, pos", [mandantId, projektId]);
  const L: Record<string, LvZeile[]> = {};
  for (const r of rows) (L[r.bkp] ??= []).push([r.text, r.menge, r.einheit, r.gewicht]);
  return L;
}

export async function ladeBieter(db: Db, mandantId: string): Promise<Bieter[]> {
  return db.query<Bieter>(
    `SELECT nr AS id, name, ort, kanton AS kt, land, bkp, praeq, bewertung AS rating, iso, nachh, reakt, auftraege AS auftr, neu, uid
       FROM bieter WHERE mandant_id = $1 ORDER BY nr`, [mandantId]);
}

export async function ersetzeBieter(db: Db, mandantId: string, liste: Bieter[]): Promise<void> {
  await db.query("DELETE FROM bieter WHERE mandant_id = $1", [mandantId]);
  for (const b of liste)
    await db.query(
      `INSERT INTO bieter (mandant_id, nr, name, ort, kanton, land, bkp, praeq, bewertung, iso, nachh, reakt, auftraege, neu, uid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [mandantId, b.id, b.name, b.ort, b.kt, b.land, b.bkp, b.praeq, b.rating, b.iso, b.nachh, b.reakt, b.auftr, b.neu, b.uid ?? null]);
}

/** Ersetzt die LV-Positionen der BKP-Nummern, die in der Datei vorkommen; andere bleiben unverändert. */
export async function ersetzeLv(db: Db, mandantId: string, projektId: string, lv: Record<string, LvZeile[]>): Promise<void> {
  for (const [bkp, zeilen] of Object.entries(lv)) {
    await db.query("DELETE FROM lv_position WHERE projekt_id = $1 AND bkp = $2 AND mandant_id = $3", [projektId, bkp, mandantId]);
    let pos = 0;
    for (const [text, menge, einheit, gewicht] of zeilen)
      await db.query("INSERT INTO lv_position (mandant_id, projekt_id, bkp, pos, text, menge, einheit, gewicht) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [mandantId, projektId, bkp, ++pos, text, menge, einheit, gewicht]);
  }
}
