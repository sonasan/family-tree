import { PGlite, type Transaction } from "@electric-sql/pglite";
import type { Database, Queryable } from "../server/database.js";

/** A real Postgres inside the test process. It has one connection, so users of it take turns. */
export function createTestDatabase() {
  const postgres = new PGlite();
  let last: Promise<unknown> = Promise.resolve();
  const takeTurn = async (): Promise<() => void> => {
    let done!: () => void;
    const before = last;
    last = new Promise<void>((resolve) => (done = resolve));
    await before;
    return done;
  };
  /** Set this to make matching queries fail. */
  const failing: { on?: RegExp } = {};
  const query = async (sql: string, params: unknown[] = []) => {
    if (failing.on?.test(sql)) throw new Error("secret-host.neon.tech is down");
    return (postgres as unknown as Pick<Transaction, "query">).query<any>(sql, params);
  };

  const database: Database = {
    async query(sql, params) {
      const done = await takeTurn();
      try {
        return await query(sql, params);
      } finally {
        done();
      }
    },
    async connect() {
      const done = await takeTurn();
      return { query, release: done } satisfies Queryable & { release(): void };
    }
  };
  return { database, failing, close: () => postgres.close() };
}
