/** Betriebsfunktionen, die bewusst nicht über die Web-API erreichbar sind. */
import type { Db } from "./db/index.js";

/**
 * Löscht einen Mandanten mit allen Daten (Vertragsende, nach Übergabe des Exports).
 * Das Prüfprotokoll ist sonst gegen Löschen gesperrt; die Sperre wird nur innerhalb dieser Transaktion aufgehoben.
 */
export async function loescheMandant(db: Db, id: string, name: string): Promise<boolean> {
  return db.tx(async t => {
    const [m] = await t.query<{ name: string }>("SELECT name FROM mandant WHERE id = $1", [id]);
    if (!m) return false;
    if (m.name !== name) throw new Error(`Name stimmt nicht: Mandant heisst „${m.name}“`);
    await t.exec("ALTER TABLE audit_log DISABLE TRIGGER audit_keine_aenderung");
    await t.query("DELETE FROM mandant WHERE id = $1", [id]);
    await t.exec("ALTER TABLE audit_log ENABLE TRIGGER audit_keine_aenderung");
    return true;
  });
}
