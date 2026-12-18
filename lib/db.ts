import 'server-only';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Query = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
type Db = { query: Query; tx: <R>(fn: (q: Query) => Promise<R>) => Promise<R> };

const SCHEMA_VERSION = '2';
const SCHEMA = `
create table if not exists election (
  id int primary key default 1 check (id = 1),
  title text not null default 'LJLA Vanguards Class Election',
  opens_at timestamptz,
  closes_at timestamptz,
  status text not null default 'setup',            -- setup | scheduled | closed | published
  threshold_pct numeric not null default 50,       -- % needed by an unopposed candidate
  threshold_basis text not null default 'valid',   -- valid | turnout | eligible
  approvals_required int not null default 2,
  published_at timestamptz
);
insert into election (id) values (1) on conflict do nothing;

create table if not exists positions (
  id serial primary key,
  name text not null,
  sort int not null default 0
);
create table if not exists candidates (
  id serial primary key,
  position_id int not null references positions(id) on delete cascade,
  name text not null,
  manifesto text not null default '',
  photo_url text not null default ''
);

-- The voter roll. Only records WHETHER a code was issued, never which code.
create table if not exists voters (
  email text primary key,
  full_name text not null default '',
  code_issued boolean not null default false
);

-- Voting codes: stored only as a keyed hash, with no link to any voter and no timestamps.
create table if not exists tokens (
  code_hash text primary key,
  used boolean not null default false
);

-- Ballots: grouped by a random ballot id. No voter, code, receipt or time is stored with them.
create table if not exists votes (
  id uuid primary key default gen_random_uuid(),
  ballot_id uuid not null,
  position_id int not null,
  candidate_id int,
  choice text not null                              -- candidate | yes | no | abstain
);
-- Receipts: proof a ballot was counted. Deliberately not linked to the ballot's contents.
create table if not exists receipts (receipt text primary key);

create table if not exists admins (
  email text primary key,
  role text not null check (role in ('officer', 'observer')),
  added_by text not null default ''
);
create table if not exists pending_actions (
  id serial primary key,
  action text not null,
  payload text not null default '',
  requested_by text not null,
  requested_at timestamptz not null default now(),
  status text not null default 'pending'            -- pending | done | cancelled
);
create table if not exists audit_log (
  id serial primary key,
  at timestamptz not null,
  actor text not null,
  action text not null,
  details text not null default '',
  prev_hash text not null,
  hash text not null
);

-- Lock every table against Supabase's public Data API. The app connects as the table owner, which bypasses RLS.
alter table election enable row level security;
alter table positions enable row level security;
alter table candidates enable row level security;
alter table voters enable row level security;
alter table tokens enable row level security;
alter table votes enable row level security;
alter table receipts enable row level security;
alter table admins enable row level security;
alter table pending_actions enable row level security;
alter table audit_log enable row level security;
-- v2: uploaded candidate photos (small JPEGs stored in the database)
alter table candidates add column if not exists photo_data text not null default '';
alter table candidates add column if not exists photo_rev int not null default 0;

create table if not exists app_meta (key text primary key, value text not null);
alter table app_meta enable row level security;
insert into app_meta (key, value) values ('schema', '${SCHEMA_VERSION}')
  on conflict (key) do update set value = excluded.value;
`;

/** Runs the schema only when it has changed, so cold starts skip about 25 statements and their table locks. */
async function ensureSchema(run: (sql: string) => Promise<unknown>, read: (sql: string) => Promise<{ value: string }[]>) {
  try {
    const rows = await read("select value from app_meta where key = 'schema'");
    if (rows[0]?.value === SCHEMA_VERSION) return;
  } catch {
    // app_meta does not exist yet: first run.
  }
  await run(SCHEMA);
}

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const { Pool } = await import('pg');
    const local = /localhost|127\.0\.0\.1/.test(url);
    const pool = new Pool({ connectionString: url, max: 3, ssl: local ? undefined : { rejectUnauthorized: false } });
    const query: Query = async (sql, params) => (await pool.query(sql, params as any[])).rows;
    await ensureSchema((s) => pool.query(s), async (s) => (await pool.query(s)).rows);
    return {
      query,
      async tx(fn) {
        const client = await pool.connect();
        try {
          await client.query('begin isolation level serializable');
          const r = await fn(async (s, p) => (await client.query(s, p as any[])).rows);
          await client.query('commit');
          return r;
        } catch (e) {
          await client.query('rollback').catch(() => {});
          throw e;
        } finally {
          client.release();
        }
      },
    };
  }
  if (process.env.NODE_ENV === 'production' && !process.env.PGLITE_DIR) {
    throw new Error('DATABASE_URL is required in production.');
  }
  const { PGlite } = await import('@electric-sql/pglite');
  const dir = process.env.PGLITE_DIR || './.data/pglite';
  (await import('fs')).mkdirSync(dir, { recursive: true });
  const pg = new PGlite(dir);
  await ensureSchema((s) => pg.exec(s), async (s) => (await pg.query<{ value: string }>(s)).rows);
  const query: Query = async (sql, params) => (await pg.query(sql, params as any[])).rows as any[];
  return {
    query,
    tx: (fn) => pg.transaction((t) => fn(async (s, p) => (await t.query(s, p as any[])).rows as any[])),
  };
}

const g = globalThis as unknown as { __fiecDb?: Promise<Db> };
export function db(): Promise<Db> {
  if (!g.__fiecDb) g.__fiecDb = createDb().catch((e) => { g.__fiecDb = undefined; throw e; });
  return g.__fiecDb;
}
export async function q<T = any>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}
export async function tx<R>(fn: (q: Query) => Promise<R>): Promise<R> {
  return (await db()).tx(fn);
}
