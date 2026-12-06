import fs from 'node:fs';
import path from 'node:path';

type Client = { query: (sql: string, params?: any[]) => Promise<{ rows: any[] }>; exec?: (sql: string) => Promise<any> };
const g = globalThis as any;

async function open(): Promise<Client> {
  if (process.env.DATABASE_URL) {
    const { Pool, types } = await import('pg');
    types.setTypeParser(1082, (v: string) => v); // keep DATE as 'YYYY-MM-DD' (no timezone shifts)
    types.setTypeParser(1700, (v: string) => v);
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 8, ssl: process.env.DATABASE_URL.includes('localhost') ? undefined : { rejectUnauthorized: false } });
    return { query: (s, p) => pool.query(s, p) as any, exec: (s) => pool.query(s) };
  }
  // Embedded Postgres (PGlite) for zero-config local development & demos.
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pg');
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir, { parsers: { 1082: (v: string) => v } } as any);
  await db.waitReady;
  return { query: (s, p) => db.query(s, p) as any, exec: (s) => db.exec(s) };
}

export async function db(): Promise<Client> {
  if (!g.__vdb) {
    g.__vdb = open().then(async (c) => { await migrate(c); return c; });
  }
  return g.__vdb;
}

export async function migrate(c: Client) {
  await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, at TIMESTAMPTZ DEFAULT now())');
  const dir = path.join(process.cwd(), 'migrations');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    const done = await c.query('SELECT 1 FROM schema_migrations WHERE name=$1', [f]);
    if (done.rows.length) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    if (c.exec) await c.exec(sql); else await c.query(sql);
    await c.query('INSERT INTO schema_migrations(name) VALUES($1)', [f]);
  }
}

export async function q<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const c = await db();
  const r = await c.query(sql, params);
  return r.rows as T[];
}
export async function one<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  return (await q<T>(sql, params))[0] ?? null;
}
