import fs from "node:fs";
import path from "node:path";
import { withDerivedGenerations } from "../shared/familyChart.js";
import type { FamilyTreeRecord } from "../shared/types.js";
import { AttemptLimiter } from "./attemptLimiter.js";
import { hashPassword, hashToken } from "./passwords.js";
import { createSeedFamily, DEMO_FAMILY_CODE, DEMO_MEMBER, DEMO_PASSWORD, DEMO_USERNAMES } from "./seed.js";
import { ensureSubTreesMigrated, FamilyStore, findUserByName, type FamilyData } from "./store.js";
import { createSuperFamilySeed, SUPER_FAMILY_CODE } from "./superSeed.js";

function readSavedData(filePath: string): FamilyData | undefined {
  try {
    if (!fs.existsSync(filePath)) return undefined;
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as FamilyData;
    if (!parsed?.families || Object.keys(parsed.families).length === 0) return undefined;
    if (!parsed.sessions) parsed.sessions = {};
    for (const key of Object.keys(parsed.families)) {
      parsed.families[key] = ensureSubTreesMigrated(parsed.families[key]);
    }
    if (!parsed.families[SUPER_FAMILY_CODE]) {
      const superSeed = createSuperFamilySeed();
      parsed.families[superSeed.code] = superSeed;
    }
    return parsed;
  } catch {
    // Start again with the sample families if the file is damaged
    return undefined;
  }
}

function createSampleData(): FamilyData {
  const seed = createSeedFamily();
  const superSeed = createSuperFamilySeed();
  return { families: { [seed.code]: seed, [superSeed.code]: superSeed }, sessions: {} };
}

/** Keeps families in memory and in one file, with photos beside it. Always has the sample families. */
export class LocalStore extends FamilyStore {
  private filePath: string;

  constructor(filePath = path.resolve(process.cwd(), "server", "data", "store.json")) {
    const saved = readSavedData(filePath);
    super(saved ?? createSampleData(), new AttemptLimiter());
    this.filePath = filePath;
    if (!saved) this.persist();
    // Outside readSavedData on purpose: an error there replaces the store with demo data.
    for (const fam of Object.values(this.data.families)) {
      fam.members = withDerivedGenerations(fam.members);
    }
    this.prepareAccounts();
  }

  hasFamily(code: string): boolean {
    return Object.hasOwn(this.data.families, code);
  }

  hasUsername(username: string): boolean {
    return Boolean(this.findAccount(username));
  }

  hasSession(token: string): boolean {
    return Object.hasOwn(this.data.sessions, hashToken(token));
  }

  /** Brings families saved before accounts had passwords up to date, and sets up the demo logins. */
  private prepareAccounts(): void {
    let changed = false;
    for (const fam of Object.values(this.data.families)) {
      if (!fam.credentials) {
        fam.credentials = {};
        delete (fam as { editorPin?: string }).editorPin;
        if (fam.code === DEMO_FAMILY_CODE && !findUserByName(fam, DEMO_MEMBER.displayName)) {
          fam.users.push({ ...DEMO_MEMBER });
        }
        changed = true;
      }
      if (!fam.isSample) continue;
      for (const user of fam.users) {
        const demoUsername = DEMO_USERNAMES[user.id];
        if (!demoUsername) continue;
        if (!fam.credentials[user.id]) {
          fam.credentials[user.id] = { passwordHash: hashPassword(DEMO_PASSWORD) };
          changed = true;
        }
        if (!user.username) {
          user.username = demoUsername;
          changed = true;
        }
      }
    }
    // Old sessions never expired and could be opened with just a name, so everyone logs in again.
    for (const [key, session] of Object.entries(this.data.sessions)) {
      if (!session.expiresAt) {
        delete this.data.sessions[key];
        changed = true;
      }
    }
    if (changed) this.persist();
  }

  protected persist(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
  }

  private photoPath(family: FamilyTreeRecord, photoId: string): string {
    return path.join(path.dirname(this.filePath), "photos", family.code, `${photoId}.jpg`);
  }

  protected writePhoto(family: FamilyTreeRecord, photoId: string, image: Buffer): void {
    const file = this.photoPath(family, photoId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, image);
  }

  protected async loadPhoto(family: FamilyTreeRecord, photoId: string): Promise<Buffer | undefined> {
    const file = this.photoPath(family, photoId);
    return fs.existsSync(file) ? fs.readFileSync(file) : undefined;
  }
}
