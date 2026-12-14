import { SCHEMA, SCHEMA_VERSION } from "./schema";

export type Row = Record<string, any>;
export type Query = <T extends Row = Row>(text: string, params?: unknown[]) => Promise<T[]>;
interface Driver {
  query: Query;
  tx<T>(fn: (q: Query) => Promise<T>): Promise<T>;
  script(sql: string): Promise<void>;
}

async function postgres(url: string): Promise<Driver> {
  const { Pool } = await import("pg");
  // Railway's private network is already encrypted, and this computer needs no encryption.
  const direct = /@(localhost|127\.0\.0\.1|[\w.-]+\.railway\.internal)[:/]/.test(url);
  const pool = new Pool({
    connectionString: url.replace(/[?&]sslmode=[^&]*/, ""),
    max: 5,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 20_000,
    // Hosted databases often present a private certificate. Traffic is encrypted either way.
    ssl: direct ? undefined : { rejectUnauthorized: false },
  });
  pool.on("error", (e) => console.error("database pool:", e.message));
  return {
    query: async (text, params) => (await pool.query(text, params as any[])).rows as any,
    script: async (sql) => void (await pool.query(sql)),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(async (t, p) => (await client.query(t, p as any[])).rows as any);
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

/** Development only: a real Postgres running in-process, so `npm run dev` needs no setup. */
async function embedded(): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(".data", { recursive: true });
  const db = new PGlite(process.env.PGLITE_DIR || ".data/pg");
  return {
    query: async (t, p) => (await db.query(t, p as any[])).rows as any,
    script: async (sql) => void (await db.exec(sql)),
    tx: (fn) =>
      db.transaction((t) => fn(async (s, p) => (await t.query(s, p as any[])).rows as any)) as any,
  };
}

async function open(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is not set");
  const d = url ? await postgres(url) : await embedded();
  const current = await d
    .query("select max(version) as v from schema_meta")
    .then((r) => Number(r[0]?.v ?? 0))
    .catch(() => 0);
  if (current < SCHEMA_VERSION) {
    await d.script(SCHEMA);
    await d.query("insert into schema_meta (version) values ($1)", [SCHEMA_VERSION]);
  }
  return d;
}

// Kept on globalThis so dev hot reloads do not open a second database.
const g = globalThis as unknown as { __db?: Promise<Driver> };
function driver() {
  g.__db ??= open().catch((e) => {
    g.__db = undefined;
    throw e;
  });
  return g.__db;
}

export const query: Query = async (text, params) => (await driver()).query(text, params);
export const tx = async <T>(fn: (q: Query) => Promise<T>) => (await driver()).tx(fn);
