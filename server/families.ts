import type { LocalStore } from "./localStore.js";
import type { NeonFamilies } from "./neonFamilies.js";
import { normalizeFamilyCode, type FamilyStore } from "./store.js";

type Work<T> = (store: FamilyStore) => T;

/**
 * Finds where a family is kept: the sample families in the local file, and all others in Neon.
 * Without a database everything is in the file, which is how it works on a developer's computer.
 */
export class Families {
  constructor(
    readonly local: LocalStore,
    private neon?: NeonFamilies
  ) {}

  /** For requests that change nothing. */
  async read<T>(token: string | undefined, work: Work<T>): Promise<T> {
    const login = await this.findNeonLogin(token);
    return login ? this.neon!.read(login, work) : work(this.local);
  }

  /** Returns once the change is saved. Do not tell anyone about the change before that. */
  async change<T>(token: string | undefined, work: Work<T>): Promise<T> {
    const login = await this.findNeonLogin(token);
    return login ? this.neon!.change(login.session.familyCode, work) : work(this.local);
  }

  /** Like change, for people who are not logged in and gave a Family Code. */
  async changeByCode<T>(rawCode: unknown, work: Work<T>): Promise<T> {
    const code = normalizeFamilyCode(typeof rawCode === "string" ? rawCode : "");
    if (!this.neon || this.local.hasFamily(code)) return work(this.local);
    return this.neon.change(code, work);
  }

  private async findNeonLogin(token: string | undefined) {
    if (!this.neon || !token || this.local.hasSession(token)) return undefined;
    return this.neon.findLogin(token);
  }
}
