/**
 * Datenbankzugriff. Produktion: PostgreSQL (DATABASE_URL=postgres://…).
 * Entwicklung und Tests: eingebettetes PostgreSQL (PGlite), im Speicher oder in einem Ordner.
 * Beide sprechen dasselbe SQL, die Migrationen gelten für beide.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Führt fn in einer Transaktion aus. */
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  /** Mehrere Anweisungen ohne Parameter (Migrationen). */
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export async function connect(url: string): Promise<Db> {
  if (/^postgres(ql)?:\/\//.test(url)) {
    const pg = (await import("pg")).default;
    // numeric als Zahl lesen (Beträge bis 14 Stellen, sicher in double)
    pg.types.setTypeParser(1700, v => parseFloat(v));
    pg.types.setTypeParser(20, v => parseInt(v, 10));
    const pool = new pg.Pool({ connectionString: url, max: 10 });
    const wrap = (c: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }, inTx: boolean): Db => ({
      query: async <T>(s: string, p?: unknown[]) => (await c.query(s, p)).rows as T[],
      exec: async s => { await c.query(s); },
      tx: async fn => {
        if (inTx) return fn(wrap(c, true));
        const client = await pool.connect();
        try { await client.query("BEGIN"); const r = await fn(wrap(client, true)); await client.query("COMMIT"); return r; }
        catch (e) { await client.query("ROLLBACK"); throw e; }
        finally { client.release(); }
      },
      close: async () => { if (!inTx) await pool.end(); }
    });
    return wrap(pool, false);
  }
  const { PGlite, types } = await import("@electric-sql/pglite");
  const dataDir = url === "memory://" || url === "" ? undefined : url.replace(/^file:\/\//, "");
  const parsers = { [types.NUMERIC]: (v: string) => parseFloat(v), [types.INT8]: (v: string) => parseInt(v, 10) };
  const lite = new PGlite({ dataDir, parsers });
  // PGlite hat eine einzige Verbindung: Transaktionen werden serialisiert
  let kette: Promise<unknown> = Promise.resolve();
  type Q = { query: (s: string, p?: unknown[], o?: object) => Promise<{ rows: unknown[] }>; exec: (s: string) => Promise<unknown> };
  const wrap = (c: Q, inTx: boolean): Db => ({
    query: async <T>(s: string, p?: unknown[]) => (await c.query(s, p, { parsers })).rows as T[],
    exec: async s => { await c.exec(s); },
    tx: async fn => {
      if (inTx) return fn(wrap(c, true));
      const lauf = kette.then(() => lite.transaction(t => fn(wrap(t as unknown as Q, true))));
      kette = lauf.catch(() => undefined);
      return lauf;
    },
    close: async () => { if (!inTx) await lite.close(); }
  });
  return wrap(lite as unknown as Q, false);
}

const MIG_DIR = join(dirname(fileURLToPath(import.meta.url)), "migrations");

/** Spielt alle noch nicht angewendeten Migrationen ein (Dateien NNN_name.sql, aufsteigend). */
export async function migrate(db: Db): Promise<string[]> {
  await db.exec("CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, angewendet_am timestamptz NOT NULL DEFAULT now())");
  const done = new Set((await db.query<{ name: string }>("SELECT name FROM schema_migration")).map(r => r.name));
  const neu: string[] = [];
  for (const f of readdirSync(MIG_DIR).filter(f => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    const sql = readFileSync(join(MIG_DIR, f), "utf8");
    await db.tx(async t => { await t.exec(sql); await t.query("INSERT INTO schema_migration (name) VALUES ($1)", [f]); });
    neu.push(f);
  }
  return neu;
}
