import pg from "pg";
import { StoreError } from "./store.js";

export interface Queryable {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

/** The part of a Postgres pool that is used here, so that tests can run on a Postgres of their own. */
export interface Database extends Queryable {
  connect(): Promise<Queryable & { release(destroy?: boolean): void }>;
}

export function connectDatabase(url: string): Database {
  const pool = new pg.Pool({
    // Always check that the server is the real one. "require" will stop doing that in a later pg.
    connectionString: url.replace(/sslmode=(prefer|require|verify-ca)\b/, "sslmode=verify-full"),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
    query_timeout: 20_000
  });
  // Neon sleeps when it is not used and closes its connections. Unheard, that would stop the app.
  const onLost = (err: Error) => console.warn(`[Neon] Connection closed: ${err.message}`);
  pool.on("error", onLost);
  pool.on("connect", (client) => client.on("error", onLost));
  return pool;
}

/** Runs a database step. Its errors are logged here, so that visitors do not see the details. */
export async function useDatabase<T>(step: () => Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (err) {
    if (err instanceof StoreError) throw err;
    console.error("[Neon]", err instanceof Error ? err.message : err);
    throw new StoreError("The family trees cannot be reached right now. Please try again in a minute.", 503);
  }
}

const TABLES = [
  `create table if not exists families (
    code text primary key,
    revision integer not null,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`,
  `create table if not exists family_versions (
    family_code text not null references families (code) on delete cascade,
    id text not null,
    version_number integer not null,
    data jsonb not null,
    primary key (family_code, id)
  )`,
  `create table if not exists family_photos (
    family_code text not null references families (code) on delete cascade,
    id text not null,
    image bytea not null,
    created_at timestamptz not null default now(),
    primary key (family_code, id)
  )`,
  `create table if not exists sessions (
    token_hash text primary key,
    family_code text not null references families (code) on delete cascade,
    user_id text not null,
    created_at timestamptz not null,
    expires_at timestamptz not null
  )`,
  `create index if not exists sessions_family_code on sessions (family_code)`,
  // Usernames are also in families.data. This table keeps them unique and finds the family for a login.
  `create table if not exists usernames (
    username text primary key,
    family_code text not null references families (code) on delete cascade,
    user_id text not null,
    unique (family_code, user_id)
  )`
];

export async function createTables(database: Database): Promise<void> {
  const client = await database.connect();
  let failed = true;
  try {
    await client.query("begin");
    // Two servers can start at once during a deploy.
    await client.query("select pg_advisory_xact_lock(1947)");
    for (const table of TABLES) await client.query(table);
    await client.query("commit");
    failed = false;
  } finally {
    client.release(failed);
  }
}
