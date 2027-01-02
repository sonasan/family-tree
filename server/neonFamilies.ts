import type { FamilyTreeRecord } from "../shared/types.js";
import { AttemptLimiter } from "./attemptLimiter.js";
import { createTables, useDatabase, type Database, type Queryable } from "./database.js";
import { hashToken } from "./passwords.js";
import { FamilyStore, usernameTaken, type FamilyData, type Session } from "./store.js";

interface SavedFamily {
  /** Goes up with every change, which shows whether a copy in memory is still current. */
  revision: number;
  family: FamilyTreeRecord;
}

export interface NeonLogin {
  tokenHash: string;
  session: Session;
  revision: number;
}

const MAX_FAMILIES_IN_MEMORY = 50;

function usernamesOf(family: FamilyTreeRecord | undefined): Map<string, string> {
  return new Map(family?.users.flatMap((u) => (u.username ? [[u.username, u.id]] : [])));
}

function toSession(row: any): Session {
  return {
    familyCode: row.family_code,
    userId: row.user_id,
    createdAt: new Date(row.created_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString()
  };
}

/** One family from Neon for the length of one request. Changes are collected here and saved after. */
class FamilyInUse extends FamilyStore {
  changed = false;
  readonly newPhotos = new Map<string, Buffer>();

  constructor(
    readonly contents: FamilyData,
    attempts: AttemptLimiter,
    private database: Database
  ) {
    super(contents, attempts);
  }

  protected persist(): void {
    this.changed = true;
  }

  protected writePhoto(_family: FamilyTreeRecord, photoId: string, image: Buffer): void {
    this.newPhotos.set(photoId, image);
  }

  protected async loadPhoto(family: FamilyTreeRecord, photoId: string): Promise<Buffer | undefined> {
    const { rows } = await useDatabase(() =>
      this.database.query("select image from family_photos where family_code = $1 and id = $2", [
        family.code,
        photoId
      ])
    );
    return rows[0] && Buffer.from(rows[0].image);
  }
}

/** Thrown when someone else used the same new Family Code a moment earlier. */
class CodeJustTaken extends Error {}

/** Families kept in Neon. The database has the real copy; memory only saves loading it again. */
export class NeonFamilies {
  private attempts = new AttemptLimiter();
  private inMemory = new Map<string, SavedFamily>();
  private tables?: Promise<void>;

  constructor(private database: Database) {}

  /** Makes the tables if needed. Tried again on the next request if it fails. */
  prepare(): Promise<void> {
    this.tables ??= useDatabase(() => createTables(this.database)).catch((err) => {
      this.tables = undefined;
      throw err;
    });
    return this.tables;
  }

  async findLogin(token: string): Promise<NeonLogin | undefined> {
    await this.prepare();
    const tokenHash = hashToken(token);
    const { rows } = await useDatabase(() =>
      this.database.query(
        `select s.family_code, s.user_id, s.created_at, s.expires_at, f.revision
         from sessions s join families f on f.code = s.family_code
         where s.token_hash = $1 and s.expires_at > now()`,
        [tokenHash]
      )
    );
    return rows[0] && { tokenHash, session: toSession(rows[0]), revision: rows[0].revision };
  }

  async findFamilyOf(username: string): Promise<string | undefined> {
    await this.prepare();
    const { rows } = await useDatabase(() =>
      this.database.query("select family_code from usernames where username = $1", [username])
    );
    return rows[0]?.family_code;
  }

  async read<T>(login: NeonLogin, work: (store: FamilyStore) => T): Promise<T> {
    const code = login.session.familyCode;
    const saved = await useDatabase(() => this.load(this.database, code, login.revision));
    if (saved) this.remember(code, saved);
    return work(
      new FamilyInUse(
        {
          families: saved ? { [code]: saved.family } : {},
          sessions: { [login.tokenHash]: login.session }
        },
        this.attempts,
        this.database
      )
    );
  }

  /**
   * Runs a change and returns once it is saved. The row stays locked meanwhile, so that changes to
   * one family wait for each other, even between two servers during a deploy.
   */
  async change<T>(code: string, work: (store: FamilyStore) => T): Promise<T> {
    await this.prepare();
    try {
      return await this.tryChange(code, work);
    } catch (err) {
      if (!(err instanceof CodeJustTaken)) throw err;
      // The family exists now, so this time the work gives its normal "already taken" answer.
      return this.tryChange(code, work);
    }
  }

  private async tryChange<T>(code: string, work: (store: FamilyStore) => T): Promise<T> {
    const client = await useDatabase(() => this.database.connect());
    let finished = false;
    try {
      const { saved, sessions } = await useDatabase(async () => {
        await client.query("begin");
        const locked = await client.query("select revision from families where code = $1 for update", [code]);
        const current = locked.rows[0] && (await this.load(client, code, locked.rows[0].revision));
        const logins = await client.query(
          `select token_hash, family_code, user_id, created_at, expires_at
           from sessions where family_code = $1`,
          [code]
        );
        return {
          saved: current as SavedFamily | undefined,
          sessions: Object.fromEntries(logins.rows.map((row) => [row.token_hash, toSession(row)]))
        };
      });

      // Nobody else may see the copy that is being changed, and it is dropped if saving fails.
      this.inMemory.delete(code);
      const store = new FamilyInUse(
        { families: saved ? { [code]: saved.family } : {}, sessions: { ...sessions } },
        this.attempts,
        this.database
      );
      // Noted now, because the work changes the family itself.
      const before = {
        versions: new Set(saved?.family.versions.map((v) => v.id)),
        usernames: usernamesOf(saved?.family),
        sessions
      };
      let result: T;
      try {
        result = work(store);
      } catch (err) {
        // For example a wrong password: nothing changed, so the copy in memory is still right.
        if (saved && !store.changed) this.remember(code, saved);
        throw err;
      }

      const next = store.changed
        ? await useDatabase(() => this.save(client, code, store, saved, before))
        : saved;
      if (next === "code taken") throw new CodeJustTaken();
      await useDatabase(() => client.query("commit"));
      finished = true;
      if (next) this.remember(code, next);
      return result;
    } finally {
      if (finished) {
        client.release();
      } else {
        const undone = await client.query("rollback").then(() => true, () => false);
        client.release(!undone);
      }
    }
  }

  private async save(
    client: Queryable,
    code: string,
    store: FamilyInUse,
    saved: SavedFamily | undefined,
    before: { versions: Set<string>; usernames: Map<string, string>; sessions: Record<string, Session> }
  ): Promise<SavedFamily | "code taken"> {
    const family = store.contents.families[code];
    // Versions are large and never change, so each one is written once, in its own row.
    const { versions, ...data } = family;
    const { rows } = saved
      ? await client.query(
          `update families set data = $2, revision = revision + 1, updated_at = now()
           where code = $1 returning revision`,
          [code, JSON.stringify(data)]
        )
      : await client.query(
          `insert into families (code, revision, data) values ($1, 1, $2)
           on conflict (code) do nothing returning revision`,
          [code, JSON.stringify(data)]
        );
    if (rows.length === 0) return "code taken";

    const usernames = usernamesOf(family);
    const freed = [...before.usernames.keys()].filter((name) => !usernames.has(name));
    if (freed.length > 0) {
      await client.query("delete from usernames where username = any($1::text[])", [freed]);
    }
    for (const [username, userId] of usernames) {
      if (before.usernames.has(username)) continue;
      const added = await client.query(
        `insert into usernames (username, family_code, user_id) values ($1, $2, $3)
         on conflict (username) do nothing returning username`,
        [username, code, userId]
      );
      if (added.rows.length === 0) throw usernameTaken(username);
    }

    for (const version of versions) {
      if (before.versions.has(version.id)) continue;
      await client.query(
        "insert into family_versions (family_code, id, version_number, data) values ($1, $2, $3, $4)",
        [code, version.id, version.versionNumber, JSON.stringify(version)]
      );
    }
    for (const [id, image] of store.newPhotos) {
      await client.query("insert into family_photos (family_code, id, image) values ($1, $2, $3)", [
        code,
        id,
        image
      ]);
    }
    const { sessions } = store.contents;
    const ended = Object.keys(before.sessions).filter((hash) => !sessions[hash]);
    if (ended.length > 0) {
      await client.query("delete from sessions where token_hash = any($1::text[])", [ended]);
    }
    for (const [hash, session] of Object.entries(sessions)) {
      if (before.sessions[hash]) continue;
      await client.query(
        `insert into sessions (token_hash, family_code, user_id, created_at, expires_at)
         values ($1, $2, $3, $4, $5)`,
        [hash, code, session.userId, session.createdAt, session.expiresAt]
      );
    }
    return { revision: rows[0].revision, family };
  }

  private async load(from: Queryable, code: string, revision: number): Promise<SavedFamily | undefined> {
    const known = this.inMemory.get(code);
    if (known?.revision === revision) return known;
    // One query, so that the family and its versions are from the same moment.
    const { rows } = await from.query(
      `select f.revision, f.data, coalesce(
         (select jsonb_agg(v.data order by v.version_number)
          from family_versions v where v.family_code = f.code), '[]'::jsonb) as versions
       from families f where f.code = $1`,
      [code]
    );
    return rows[0] && { revision: rows[0].revision, family: { ...rows[0].data, versions: rows[0].versions } };
  }

  private remember(code: string, saved: SavedFamily): void {
    this.inMemory.delete(code);
    this.inMemory.set(code, saved);
    if (this.inMemory.size > MAX_FAMILIES_IN_MEMORY) {
      const [oldest] = this.inMemory.keys();
      this.inMemory.delete(oldest);
    }
  }
}
