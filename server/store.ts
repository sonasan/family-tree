import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hasAncestryCycle, withDerivedGenerations } from "../shared/familyChart.js";
import { applyProposalAction, computeMemberDiff } from "../shared/genealogy.js";
import { MIN_PASSWORD_LENGTH, randomMedallionColor } from "../shared/types.js";
import type {
  ApprovalProposal,
  FamilyTreeRecord,
  FamilyUser,
  PresenceUser,
  ProposalAction,
  PublicFamilyState,
  Role,
  SubTree,
  TreeVersion
} from "../shared/types.js";
import { AttemptLimiter } from "./attemptLimiter.js";
import { hashPassword, hashToken, verifyPassword } from "./passwords.js";
import { createSeedFamily, DEMO_ACCOUNT_IDS, DEMO_FAMILY_CODE, DEMO_MEMBER, DEMO_PASSWORD } from "./seed.js";
import { createSuperFamilySeed, SUPER_FAMILY_CODE } from "./superSeed.js";

interface PersistedData {
  families: Record<string, FamilyTreeRecord>;
  /** Keyed by the hash of the token, so a copy of this file cannot be used to log in. */
  sessions: Record<string, { familyCode: string; userId: string; createdAt: string; expiresAt: string }>;
}

export interface NewSession {
  token: string;
  family: FamilyTreeRecord;
  user: FamilyUser;
}

export const SESSION_DAYS = 30;
const RESET_LINK_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_NAME_LENGTH = 80;
const MAX_PASSWORD_LENGTH = 200;

export class StoreError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function normalizeFamilyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function tidyName(value: unknown): string {
  return asText(value).normalize("NFKC").trim().replace(/\s+/g, " ");
}

function findUserByName(family: FamilyTreeRecord, rawName: unknown): FamilyUser | undefined {
  const wanted = tidyName(rawName).toLowerCase();
  return family.users.find((u) => tidyName(u.displayName).toLowerCase() === wanted);
}

function checkNewPassword(value: unknown): string {
  const password = asText(value);
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new StoreError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new StoreError(`Password must be at most ${MAX_PASSWORD_LENGTH} characters.`, 400);
  }
  return password;
}

function ensureSubTreesMigrated(fam: FamilyTreeRecord): FamilyTreeRecord {
  if (!Array.isArray(fam.subTrees) || fam.subTrees.length === 0) {
    fam.subTrees = [
      {
        id: "main",
        name: fam.name || "Main Parivar",
        ancestralGam: fam.ancestralGam || "Gujarat",
        accentColor: "#D4942A",
        createdAt: fam.createdAt || new Date().toISOString()
      }
    ];
  }
  const primaryId = fam.subTrees[0].id;
  for (const m of fam.members) {
    if (!m.subTreeId) m.subTreeId = primaryId;
  }
  return fam;
}

export class FamilyStore {
  private filePath: string;
  private data: PersistedData;
  private attempts = new AttemptLimiter();

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.resolve(process.cwd(), "server", "data", "store.json");
    this.data = this.loadOrSeed();
    // Outside loadOrSeed on purpose: an error there replaces the store with demo data.
    for (const fam of Object.values(this.data.families)) {
      fam.members = withDerivedGenerations(fam.members);
    }
    this.prepareAccounts();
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
        if (DEMO_ACCOUNT_IDS.includes(user.id) && !fam.credentials[user.id]) {
          fam.credentials[user.id] = { passwordHash: hashPassword(DEMO_PASSWORD) };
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

  private assertNoCycle(prev: FamilyTreeRecord["members"], next: FamilyTreeRecord["members"]): void {
    if (hasAncestryCycle(next) && !hasAncestryCycle(prev)) {
      throw new StoreError("That link would make someone their own ancestor.", 400);
    }
  }

  private loadOrSeed(): PersistedData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as PersistedData;
        if (parsed && parsed.families && Object.keys(parsed.families).length > 0) {
          if (!parsed.sessions) parsed.sessions = {};
          for (const key of Object.keys(parsed.families)) {
            parsed.families[key] = ensureSubTreesMigrated(parsed.families[key]);
          }
          if (!parsed.families[SUPER_FAMILY_CODE]) {
            const superSeed = createSuperFamilySeed();
            parsed.families[superSeed.code] = superSeed;
          }
          return parsed;
        }
      }
    } catch {
      // Fall through to seed fresh data if store is corrupted
    }

    const seed = createSeedFamily();
    const superSeed = createSuperFamilySeed();
    const initial: PersistedData = {
      families: { [seed.code]: seed, [superSeed.code]: superSeed },
      sessions: {}
    };
    this.data = initial;
    this.persist();
    return initial;
  }

  private persist(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.data, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
  }

  private createToken(): string {
    return crypto.randomBytes(24).toString("hex");
  }

  private makeId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(5).toString("hex")}`;
  }

  /** Photos are files beside the store, so that versions only repeat a short id. */
  private photoPath(family: FamilyTreeRecord, photoId: string): string {
    return path.join(path.dirname(this.filePath), "photos", family.code, `${photoId}.jpg`);
  }

  savePhoto(family: FamilyTreeRecord, image: unknown): string {
    const isJpeg =
      Buffer.isBuffer(image) && image.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    if (!isJpeg) {
      throw new StoreError("Profile photos must be JPEG pictures.", 400);
    }
    const photoId = crypto.randomBytes(16).toString("hex");
    const file = this.photoPath(family, photoId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, image);
    return photoId;
  }

  readPhoto(family: FamilyTreeRecord, photoId: string): Buffer {
    const file = /^[a-f0-9]{32}$/.test(photoId) ? this.photoPath(family, photoId) : undefined;
    if (!file || !fs.existsSync(file)) {
      throw new StoreError("Photo not found.", 404);
    }
    return fs.readFileSync(file);
  }

  getFamilyRecord(rawCode: string): FamilyTreeRecord {
    const code = normalizeFamilyCode(rawCode);
    const fam = this.data.families[code];
    if (!fam) {
      throw new StoreError(`Family Code "${code}" was not found.`, 404);
    }
    return ensureSubTreesMigrated(fam);
  }

  /** What someone with this role may see of the family. */
  toPublicState(fam: FamilyTreeRecord, role: Role, presence: PresenceUser[] = []): PublicFamilyState {
    ensureSubTreesMigrated(fam);
    return {
      code: fam.code,
      name: fam.name,
      subNote: fam.subNote,
      ancestralGam: fam.ancestralGam,
      description: fam.description,
      isSample: fam.isSample,
      requireApprovalForEditors: fam.requireApprovalForEditors,
      createdAt: fam.createdAt,
      subTrees: fam.subTrees,
      members: fam.members,
      users: fam.users.map((u) => ({ ...u, hasPassword: this.hasPassword(fam, u.id) })),
      proposals: fam.proposals,
      versions: role === "master" ? fam.versions : [],
      presence
    };
  }

  authenticate(token: string | undefined, rawCode?: string): { family: FamilyTreeRecord; user: FamilyUser } {
    if (!token) {
      throw new StoreError("Please log in first.", 401);
    }
    const sess = this.data.sessions[hashToken(token)];
    if (!sess || Date.parse(sess.expiresAt) <= Date.now()) {
      throw new StoreError("Your login has expired. Please log in again.", 401);
    }
    if (rawCode && normalizeFamilyCode(rawCode) !== sess.familyCode) {
      throw new StoreError("This session belongs to a different Family Code.", 403);
    }
    const family = this.getFamilyRecord(sess.familyCode);
    const user = family.users.find((u) => u.id === sess.userId);
    if (!user) {
      throw new StoreError("User record not found in this family.", 401);
    }
    user.lastSeenAt = new Date().toISOString();
    return { family, user };
  }

  createFamily(input: {
    code: string;
    name: string;
    ancestralGam?: string;
    description?: string;
    password: string;
    founderName: string;
    founderGujaratiName?: string;
    founderBirthDate?: string;
    founderBirthPlace?: string;
    founderCurrentCity?: string;
  }): NewSession {
    const code = normalizeFamilyCode(asText(input.code));
    if (code.length < 4) {
      throw new StoreError("Family Code must be at least 4 letters or numbers (e.g. PATEL-2026).", 400);
    }
    if (this.data.families[code]) {
      throw new StoreError(`Family Code "${code}" is already taken. Choose a different code.`, 409);
    }
    if (!asText(input.name).trim()) {
      throw new StoreError("Family name is required.", 400);
    }
    const founderName = this.checkNewName(input.founderName);
    const passwordHash = hashPassword(checkNewPassword(input.password));

    const now = new Date().toISOString();
    const userId = this.makeId("usr");
    const founderMemberId = this.makeId("mem");

    const mainSubTree: SubTree = {
      id: "main",
      name: input.name.trim(),
      ancestralGam: input.ancestralGam?.trim() || "Gujarat",
      accentColor: "#D4942A",
      createdAt: now
    };

    const founderMember = {
      id: founderMemberId,
      subTreeId: "main",
      fullName: founderName,
      gujaratiName: input.founderGujaratiName?.trim() || undefined,
      birthDate: input.founderBirthDate?.trim() || undefined,
      birthPlace: input.founderBirthPlace?.trim() || input.ancestralGam?.trim() || undefined,
      currentCity: input.founderCurrentCity?.trim() || undefined,
      bio: "Founder & Kula Pramukh of this Samaj family tree.",
      generation: 1,
      avatarColor: randomMedallionColor(),
      parentIds: [],
      spouseIds: [],
      claimedByUserId: userId,
      updatedAt: now,
      updatedBy: founderName
    };

    const founderUser: FamilyUser = {
      id: userId,
      displayName: founderName,
      role: "master",
      claimedMemberId: founderMemberId,
      joinedAt: now,
      lastSeenAt: now
    };

    const initialVersion: TreeVersion = {
      id: this.makeId("ver"),
      versionNumber: 1,
      authorName: founderUser.displayName,
      authorRole: "master",
      timestamp: now,
      summary: `Founded ${input.name.trim()} chronicle`,
      diff: { added: [founderMember.fullName], modified: [], removed: [] },
      snapshot: structuredClone([founderMember]),
      subTreesSnapshot: structuredClone([mainSubTree])
    };

    const record: FamilyTreeRecord = {
      code,
      name: input.name.trim(),
      subNote: "Samaj · સમાજ",
      ancestralGam: input.ancestralGam?.trim() || "Gujarat",
      description:
        input.description?.trim() ||
        "Living Gujarati heritage family grove with collaborative approvals and version history.",
      isSample: false,
      requireApprovalForEditors: false,
      createdAt: now,
      subTrees: [mainSubTree],
      members: [founderMember],
      users: [founderUser],
      credentials: { [userId]: { passwordHash } },
      proposals: [],
      versions: [initialVersion]
    };

    this.data.families[code] = record;
    return this.startSession(record, founderUser);
  }

  private hasPassword(family: FamilyTreeRecord, userId: string): boolean {
    return Boolean(family.credentials[userId]?.passwordHash);
  }

  private checkNewName(value: unknown): string {
    const name = tidyName(value);
    if (!name) throw new StoreError("Your name is required.", 400);
    if (name.length > MAX_NAME_LENGTH) {
      throw new StoreError(`Your name must be at most ${MAX_NAME_LENGTH} characters.`, 400);
    }
    return name;
  }

  private startSession(family: FamilyTreeRecord, user: FamilyUser): NewSession {
    const now = Date.now();
    for (const [key, session] of Object.entries(this.data.sessions)) {
      if (Date.parse(session.expiresAt) <= now) delete this.data.sessions[key];
    }
    user.lastSeenAt = new Date(now).toISOString();
    const token = this.createToken();
    this.data.sessions[hashToken(token)] = {
      familyCode: family.code,
      userId: user.id,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + SESSION_DAYS * DAY_MS).toISOString()
    };
    this.persist();
    return { token, family, user };
  }

  private endSessions(family: FamilyTreeRecord, userId: string): void {
    for (const [key, session] of Object.entries(this.data.sessions)) {
      if (session.familyCode === family.code && session.userId === userId) {
        delete this.data.sessions[key];
      }
    }
  }

  /** Sets a password, which also cancels any reset link and logs the account out everywhere. */
  private setPassword(family: FamilyTreeRecord, user: FamilyUser, newPassword: unknown): NewSession {
    family.credentials[user.id] = {
      ...family.credentials[user.id],
      passwordHash: hashPassword(checkNewPassword(newPassword)),
      reset: undefined
    };
    this.endSessions(family, user.id);
    this.dropUnusedMasterPin(family);
    return this.startSession(family, user);
  }

  private dropUnusedMasterPin(family: FamilyTreeRecord): void {
    const stillNeeded = family.users.some(
      (u) => u.role === "master" && !this.hasPassword(family, u.id)
    );
    if (!stillNeeded) delete family.masterPin;
  }

  /** Runs a password or PIN check, and stops after too many wrong guesses. */
  private checkSecret(key: string, isCorrect: () => boolean, wrongMessage: string): void {
    if (this.attempts.isBlocked(key)) {
      throw new StoreError("Too many wrong tries. Please wait 15 minutes and try again.", 429);
    }
    if (!isCorrect()) {
      this.attempts.recordFailure(key);
      throw new StoreError(wrongMessage, 403);
    }
    this.attempts.clear(key);
  }

  /** New accounts are always normal members. Only an admin can change that, in Settings. */
  signUp(input: { code: string; displayName: string; password: string }): NewSession {
    const family = this.getFamilyRecord(asText(input.code));
    const displayName = this.checkNewName(input.displayName);
    if (findUserByName(family, displayName)) {
      throw new StoreError(
        `There is already an account for "${displayName}". Log in instead, or add a middle name or city if you are someone else.`,
        409
      );
    }
    const passwordHash = hashPassword(checkNewPassword(input.password));
    const now = new Date().toISOString();
    const user: FamilyUser = {
      id: this.makeId("usr"),
      displayName,
      role: "member",
      joinedAt: now,
      lastSeenAt: now
    };
    family.users.push(user);
    family.credentials[user.id] = { passwordHash };
    return this.startSession(family, user);
  }

  logIn(input: { code: string; displayName: string; password: string }): NewSession {
    const family = this.getFamilyRecord(asText(input.code));
    const user = findUserByName(family, input.displayName);
    const wrong = "That name and password do not match.";
    if (!user) throw new StoreError(wrong, 403);

    const stored = family.credentials[user.id]?.passwordHash;
    if (!stored) {
      throw new StoreError(
        user.role === "master" && family.masterPin
          ? 'This account has no password yet. Choose "Set a password with your Admin PIN" below.'
          : "This account has no password yet. Ask your Kula Pramukh (Family Admin) for a password link.",
        403
      );
    }
    this.checkSecret(
      `password:${family.code}:${user.id}`,
      () => verifyPassword(asText(input.password), stored),
      wrong
    );
    return this.startSession(family, user);
  }

  logOut(token: string | undefined): void {
    if (token && this.data.sessions[hashToken(token)]) {
      delete this.data.sessions[hashToken(token)];
      this.persist();
    }
  }

  /** For admins from before passwords. The PIN stops working once they have all set one. */
  setMasterPassword(input: {
    code: string;
    displayName: string;
    masterPin: string;
    password: string;
  }): NewSession {
    const family = this.getFamilyRecord(asText(input.code));
    const user = findUserByName(family, input.displayName);
    const eligible = user?.role === "master" && !this.hasPassword(family, user.id);
    this.checkSecret(
      `pin:${family.code}`,
      () =>
        Boolean(eligible && family.masterPin) && asText(input.masterPin).trim() === family.masterPin,
      "That name and Admin PIN do not match an account that still needs a password."
    );
    return this.setPassword(family, user!, input.password);
  }

  changePassword(
    family: FamilyTreeRecord,
    user: FamilyUser,
    input: { currentPassword: string; newPassword: string }
  ): NewSession {
    const stored = family.credentials[user.id]?.passwordHash ?? "";
    this.checkSecret(
      `password:${family.code}:${user.id}`,
      () => verifyPassword(asText(input.currentPassword), stored),
      "Your current password is not right."
    );
    return this.setPassword(family, user, input.newPassword);
  }

  /** Makes the code for a one-time password link. The old password works until the link is used. */
  createResetCode(family: FamilyTreeRecord, userId: string): { user: FamilyUser; resetCode: string } {
    const user = family.users.find((u) => u.id === userId);
    if (!user) throw new StoreError("User not found.", 404);
    const resetCode = this.createToken();
    family.credentials[user.id] = {
      ...family.credentials[user.id],
      reset: {
        codeHash: hashToken(resetCode),
        expiresAt: new Date(Date.now() + RESET_LINK_DAYS * DAY_MS).toISOString()
      }
    };
    this.persist();
    return { user, resetCode };
  }

  resetPassword(input: { code: string; resetCode: string; password: string }): NewSession {
    const family = this.getFamilyRecord(asText(input.code));
    const codeHash = hashToken(asText(input.resetCode));
    const user = family.users.find((u) => {
      const reset = family.credentials[u.id]?.reset;
      return reset?.codeHash === codeHash && Date.parse(reset.expiresAt) > Date.now();
    });
    if (!user) {
      throw new StoreError("This password link has expired or was already used. Ask for a new one.", 403);
    }
    const session = this.setPassword(family, user, input.password);
    this.attempts.clear(`password:${family.code}:${user.id}`);
    return session;
  }

  canApplyDirectly(family: FamilyTreeRecord, user: FamilyUser, action: ProposalAction): boolean {
    if (user.role === "master") return true;
    if (user.role === "editor") {
      return !family.requireApprovalForEditors;
    }
    if (
      user.role === "member" &&
      action.type === "update_member" &&
      user.claimedMemberId &&
      user.claimedMemberId === action.payload.memberId
    ) {
      return true;
    }
    return false;
  }

  private appendVersion(
    family: FamilyTreeRecord,
    authorName: string,
    authorRole: Role,
    summary: string,
    prevMembers: FamilyTreeRecord["members"],
    nextMembers: FamilyTreeRecord["members"],
    nextSubTrees: SubTree[],
    restoredFromVersion?: number
  ): TreeVersion {
    const versionNumber =
      family.versions.length > 0
        ? Math.max(...family.versions.map((v) => v.versionNumber)) + 1
        : 1;
    const version: TreeVersion = {
      id: this.makeId("ver"),
      versionNumber,
      authorName,
      authorRole,
      timestamp: new Date().toISOString(),
      summary,
      diff: computeMemberDiff(prevMembers, nextMembers),
      restoredFromVersion,
      snapshot: structuredClone(nextMembers),
      subTreesSnapshot: structuredClone(nextSubTrees)
    };
    family.versions.push(version);
    return version;
  }

  executeOrPropose(
    family: FamilyTreeRecord,
    user: FamilyUser,
    action: ProposalAction,
    summary: string,
    forceProposal = false
  ):
    | { applied: true; version: TreeVersion; createdMemberId?: string; createdSubTreeId?: string }
    | { applied: false; proposal: ApprovalProposal } {
    if (!forceProposal && this.canApplyDirectly(family, user, action)) {
      const prev = family.members;
      const {
        members: next,
        subTrees: nextSubTrees,
        createdMemberId,
        createdSubTreeId
      } = applyProposalAction(prev, action, user.displayName, family.subTrees);
      this.assertNoCycle(prev, next);
      family.members = next;
      family.subTrees = nextSubTrees;
      const version = this.appendVersion(
        family,
        user.displayName,
        user.role,
        summary,
        prev,
        next,
        nextSubTrees
      );
      this.persist();
      return { applied: true, version, createdMemberId, createdSubTreeId };
    }

    const proposal: ApprovalProposal = {
      id: this.makeId("prop"),
      status: "pending",
      summary,
      action,
      submittedByUserId: user.id,
      submittedByName: user.displayName,
      submittedAt: new Date().toISOString()
    };
    family.proposals.unshift(proposal);
    this.persist();
    return { applied: false, proposal };
  }

  approveProposal(
    family: FamilyTreeRecord,
    master: FamilyUser,
    proposalId: string,
    reviewNote?: string
  ): { proposal: ApprovalProposal; version?: TreeVersion } {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can approve proposals.", 403);
    }
    const proposal = family.proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      throw new StoreError("Proposal not found.", 404);
    }
    if (proposal.status !== "pending") {
      throw new StoreError(`Proposal is already ${proposal.status}.`, 400);
    }

    const markApproved = () => {
      proposal.status = "approved";
      proposal.reviewedByName = master.displayName;
      proposal.reviewedAt = new Date().toISOString();
      proposal.reviewNote = reviewNote?.trim() || undefined;
    };

    if (proposal.action.type === "claim_profile") {
      const claimant = family.users.find((u) => u.id === proposal.submittedByUserId);
      if (!claimant) throw new StoreError("User not found.", 404);
      this.assignProfile(family, claimant, proposal.action.payload.memberId);
      markApproved();
      this.persist();
      return { proposal };
    }

    const prev = family.members;
    const { members: next, subTrees: nextSubTrees } = applyProposalAction(
      prev,
      proposal.action,
      proposal.submittedByName,
      family.subTrees
    );
    this.assertNoCycle(prev, next);
    family.members = next;
    family.subTrees = nextSubTrees;
    markApproved();

    const version = this.appendVersion(
      family,
      `${proposal.submittedByName} (approved by ${master.displayName})`,
      master.role,
      proposal.summary,
      prev,
      next,
      nextSubTrees
    );
    this.persist();
    return { proposal, version };
  }

  rejectProposal(
    family: FamilyTreeRecord,
    master: FamilyUser,
    proposalId: string,
    reviewNote?: string
  ): ApprovalProposal {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can reject proposals.", 403);
    }
    const proposal = family.proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      throw new StoreError("Proposal not found.", 404);
    }
    if (proposal.status !== "pending") {
      throw new StoreError(`Proposal is already ${proposal.status}.`, 400);
    }

    proposal.status = "rejected";
    proposal.reviewedByName = master.displayName;
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewNote = reviewNote?.trim() || "Declined by Kula Pramukh";
    this.persist();
    return proposal;
  }

  restoreVersion(
    family: FamilyTreeRecord,
    master: FamilyUser,
    versionId: string
  ): TreeVersion {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can restore previous versions.", 403);
    }
    const target = family.versions.find((v) => v.id === versionId);
    if (!target) {
      throw new StoreError("Version snapshot not found.", 404);
    }
    const prev = family.members;
    const restoredMembers = withDerivedGenerations(structuredClone(target.snapshot));
    const restoredSubTrees = target.subTreesSnapshot
      ? structuredClone(target.subTreesSnapshot)
      : structuredClone(family.subTrees);

    family.members = restoredMembers;
    family.subTrees = restoredSubTrees;
    // Going back to an older tree does not undo or bring back anyone's claim.
    this.markClaimedMembers(family);

    const newVersion = this.appendVersion(
      family,
      master.displayName,
      master.role,
      `Restored grove to v${target.versionNumber}: "${target.summary}"`,
      prev,
      restoredMembers,
      restoredSubTrees,
      target.versionNumber
    );
    this.persist();
    return newVersion;
  }

  /** Admins claim a profile directly. Everyone else's claim waits for an admin to approve it. */
  claimProfile(
    family: FamilyTreeRecord,
    user: FamilyUser,
    memberId: string
  ): { applied: boolean; user: FamilyUser; proposal?: ApprovalProposal } {
    const member = this.getClaimableMember(family, user, memberId);
    if (user.claimedMemberId === memberId) return { applied: true, user };
    if (user.role === "master") {
      this.assignProfile(family, user, memberId);
      this.persist();
      return { applied: true, user };
    }

    const earlier = family.proposals.find(
      (p) =>
        p.status === "pending" &&
        p.action.type === "claim_profile" &&
        p.submittedByUserId === user.id
    );
    if (earlier) {
      if (earlier.action.type === "claim_profile" && earlier.action.payload.memberId === memberId) {
        throw new StoreError("Your claim is already waiting for a Kula Pramukh to approve it.", 409);
      }
      // People can only be one person, so a new claim replaces the one still waiting.
      family.proposals = family.proposals.filter((p) => p !== earlier);
    }
    const proposal: ApprovalProposal = {
      id: this.makeId("prop"),
      status: "pending",
      summary: `${user.displayName} says they are ${member.fullName}`,
      action: { type: "claim_profile", payload: { memberId } },
      submittedByUserId: user.id,
      submittedByName: user.displayName,
      submittedAt: new Date().toISOString()
    };
    family.proposals.unshift(proposal);
    this.persist();
    return { applied: false, user, proposal };
  }

  private getClaimableMember(family: FamilyTreeRecord, user: FamilyUser, memberId: string) {
    const member = family.members.find((m) => m.id === memberId);
    if (!member) {
      throw new StoreError("Family member node not found.", 404);
    }
    if (family.users.some((u) => u.claimedMemberId === memberId && u.id !== user.id)) {
      throw new StoreError("This profile has already been claimed by another family member.", 409);
    }
    return member;
  }

  private assignProfile(family: FamilyTreeRecord, user: FamilyUser, memberId: string): void {
    this.getClaimableMember(family, user, memberId);
    user.claimedMemberId = memberId;
    this.markClaimedMembers(family);
  }

  /** Takes a profile back from whoever claimed it. What they already changed on it stays. */
  removeClaim(family: FamilyTreeRecord, master: FamilyUser, memberId: string): FamilyUser {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can take back a claim.", 403);
    }
    const holder = family.users.find((u) => u.claimedMemberId === memberId);
    if (!holder) {
      throw new StoreError("Nobody has claimed this profile.", 404);
    }
    holder.claimedMemberId = undefined;
    this.markClaimedMembers(family);
    this.persist();
    return holder;
  }

  /** The accounts decide who has which profile. The tree only repeats it for display. */
  private markClaimedMembers(family: FamilyTreeRecord): void {
    for (const member of family.members) {
      member.claimedByUserId = family.users.find((u) => u.claimedMemberId === member.id)?.id;
    }
  }

  /**
   * Deletes someone's account and ends their logins. The person in the tree stays, without a claim,
   * and so do the changes they made or suggested.
   */
  removeUser(family: FamilyTreeRecord, master: FamilyUser, targetUserId: string): FamilyUser {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can remove accounts.", 403);
    }
    const target = family.users.find((u) => u.id === targetUserId);
    if (!target) {
      throw new StoreError("User not found.", 404);
    }
    // This also means that a family always keeps an admin.
    if (target.id === master.id) {
      throw new StoreError("You cannot remove your own account. Ask another Kula Pramukh.", 400);
    }
    family.users = family.users.filter((u) => u !== target);
    delete family.credentials[target.id];
    this.endSessions(family, target.id);
    family.proposals = family.proposals.filter(
      (p) =>
        !(
          p.status === "pending" &&
          p.action.type === "claim_profile" &&
          p.submittedByUserId === target.id
        )
    );
    this.markClaimedMembers(family);
    this.dropUnusedMasterPin(family);
    this.persist();
    return target;
  }

  updateUserRole(
    family: FamilyTreeRecord,
    master: FamilyUser,
    targetUserId: string,
    newRole: Role
  ): FamilyUser {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can change member roles.", 403);
    }
    const target = family.users.find((u) => u.id === targetUserId);
    if (!target) {
      throw new StoreError("User not found.", 404);
    }
    if (newRole === "master" && target.role !== "master" && !this.hasPassword(family, target.id)) {
      throw new StoreError(
        `${target.displayName} has no password yet. Send them a password link before making them an admin.`,
        400
      );
    }
    if (target.id === master.id && newRole !== "master") {
      const otherMasters = family.users.filter(
        (u) => u.role === "master" && u.id !== master.id && this.hasPassword(family, u.id)
      );
      if (otherMasters.length === 0) {
        throw new StoreError("At least one Kula Pramukh (Family Admin) must remain.", 400);
      }
    }
    target.role = newRole;
    this.persist();
    return target;
  }

  updateSettings(
    family: FamilyTreeRecord,
    master: FamilyUser,
    patch: {
      name?: string;
      ancestralGam?: string;
      description?: string;
      requireApprovalForEditors?: boolean;
    }
  ): FamilyTreeRecord {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Admin) can update tree settings.", 403);
    }
    if (typeof patch.name === "string" && patch.name.trim()) family.name = patch.name.trim();
    if (typeof patch.ancestralGam === "string") family.ancestralGam = patch.ancestralGam.trim();
    if (typeof patch.description === "string") family.description = patch.description.trim();
    if (typeof patch.requireApprovalForEditors === "boolean") {
      family.requireApprovalForEditors = patch.requireApprovalForEditors;
    }
    this.persist();
    return family;
  }
}
