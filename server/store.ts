import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hasAncestryCycle, withDerivedGenerations } from "../shared/familyChart.js";
import { applyProposalAction, computeMemberDiff } from "../shared/genealogy.js";
import { randomMedallionColor } from "../shared/types.js";
import type {
  ApprovalProposal,
  FamilyTreeRecord,
  FamilyUser,
  PresenceUser,
  ProposalAction,
  PublicFamilyState,
  Role,
  SessionInfo,
  SubTree,
  TreeVersion
} from "../shared/types.js";
import { createSeedFamily } from "./seed.js";
import { createSuperFamilySeed, SUPER_FAMILY_CODE } from "./superSeed.js";

interface PersistedData {
  families: Record<string, FamilyTreeRecord>;
  sessions: Record<string, { familyCode: string; userId: string; createdAt: string }>;
}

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

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.resolve(process.cwd(), "server", "data", "store.json");
    this.data = this.loadOrSeed();
    // Outside loadOrSeed on purpose: an error there replaces the store with demo data.
    for (const fam of Object.values(this.data.families)) {
      fam.members = withDerivedGenerations(fam.members);
    }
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

  toPublicState(fam: FamilyTreeRecord, presence: PresenceUser[] = []): PublicFamilyState {
    ensureSubTreesMigrated(fam);
    return {
      code: fam.code,
      name: fam.name,
      subNote: fam.subNote,
      ancestralGam: fam.ancestralGam,
      description: fam.description,
      isSample: fam.isSample,
      requireApprovalForEditors: fam.requireApprovalForEditors,
      hasEditorPin: Boolean(fam.editorPin),
      createdAt: fam.createdAt,
      subTrees: fam.subTrees,
      members: fam.members,
      users: fam.users,
      proposals: fam.proposals,
      versions: fam.versions,
      presence
    };
  }

  authenticate(token: string | undefined, rawCode?: string): { family: FamilyTreeRecord; user: FamilyUser } {
    if (!token) {
      throw new StoreError("Authentication required. Please sign in with a Family Code.", 401);
    }
    const sess = this.data.sessions[token];
    if (!sess) {
      throw new StoreError("Session expired or invalid. Please sign in again.", 401);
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
    masterPin: string;
    editorPin?: string;
    founderName: string;
    founderGujaratiName?: string;
    founderBirthDate?: string;
    founderBirthPlace?: string;
    founderCurrentCity?: string;
  }): { session: SessionInfo; family: FamilyTreeRecord } {
    const code = normalizeFamilyCode(input.code);
    if (code.length < 4) {
      throw new StoreError("Family Code must be at least 4 letters or numbers (e.g. PATEL-2026).", 400);
    }
    if (this.data.families[code]) {
      throw new StoreError(`Family Code "${code}" is already taken. Choose a different code.`, 409);
    }
    if (!input.name.trim()) {
      throw new StoreError("Family name is required.", 400);
    }
    if (!input.masterPin || input.masterPin.trim().length < 4) {
      throw new StoreError("Kula Pramukh (Master) PIN must be at least 4 characters.", 400);
    }
    if (!input.founderName.trim()) {
      throw new StoreError("Your name is required.", 400);
    }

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
      fullName: input.founderName.trim(),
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
      updatedBy: input.founderName.trim()
    };

    const founderUser: FamilyUser = {
      id: userId,
      displayName: input.founderName.trim(),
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
      masterPin: input.masterPin.trim(),
      editorPin: input.editorPin?.trim() || undefined,
      createdAt: now,
      subTrees: [mainSubTree],
      members: [founderMember],
      users: [founderUser],
      proposals: [],
      versions: [initialVersion]
    };

    this.data.families[code] = record;
    const token = this.createToken();
    this.data.sessions[token] = { familyCode: code, userId, createdAt: now };
    this.persist();

    return {
      session: { token, familyCode: code, user: founderUser },
      family: record
    };
  }

  joinFamily(input: {
    code: string;
    displayName: string;
    requestedRole?: Role;
    pin?: string;
  }): { session: SessionInfo; family: FamilyTreeRecord } {
    const family = this.getFamilyRecord(input.code);
    const displayName = input.displayName.trim();
    if (!displayName) {
      throw new StoreError("Please enter your name to join the family tree.", 400);
    }

    const requestedRole: Role = input.requestedRole ?? "member";
    const providedPin = input.pin?.trim() ?? "";

    if (requestedRole === "master") {
      if (providedPin !== family.masterPin) {
        throw new StoreError("Invalid Kula Pramukh (Family Master) PIN.", 403);
      }
    } else if (requestedRole === "editor") {
      if (family.editorPin && providedPin !== family.editorPin && providedPin !== family.masterPin) {
        throw new StoreError("Invalid Vansha Lekhak (Editor) PIN.", 403);
      }
    }

    const now = new Date().toISOString();
    let user = family.users.find(
      (u) => u.displayName.toLowerCase() === displayName.toLowerCase()
    );

    if (user) {
      user.role = requestedRole;
      user.lastSeenAt = now;
    } else {
      user = {
        id: this.makeId("usr"),
        displayName,
        role: requestedRole,
        joinedAt: now,
        lastSeenAt: now
      };
      family.users.push(user);
    }

    const token = this.createToken();
    this.data.sessions[token] = { familyCode: family.code, userId: user.id, createdAt: now };
    this.persist();

    return {
      session: { token, familyCode: family.code, user },
      family
    };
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
  ): { proposal: ApprovalProposal; version: TreeVersion } {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Master) can approve proposals.", 403);
    }
    const proposal = family.proposals.find((p) => p.id === proposalId);
    if (!proposal) {
      throw new StoreError("Proposal not found.", 404);
    }
    if (proposal.status !== "pending") {
      throw new StoreError(`Proposal is already ${proposal.status}.`, 400);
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

    proposal.status = "approved";
    proposal.reviewedByName = master.displayName;
    proposal.reviewedAt = new Date().toISOString();
    proposal.reviewNote = reviewNote?.trim() || undefined;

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
      throw new StoreError("Only Kula Pramukh (Family Master) can reject proposals.", 403);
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
      throw new StoreError("Only Kula Pramukh (Family Master) can restore previous versions.", 403);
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

  claimProfile(family: FamilyTreeRecord, user: FamilyUser, memberId: string): FamilyUser {
    const member = family.members.find((m) => m.id === memberId);
    if (!member) {
      throw new StoreError("Family member node not found.", 404);
    }
    if (member.claimedByUserId && member.claimedByUserId !== user.id) {
      throw new StoreError("This profile has already been claimed by another family member.", 409);
    }
    if (user.claimedMemberId && user.claimedMemberId !== memberId) {
      const prevNode = family.members.find((m) => m.id === user.claimedMemberId);
      if (prevNode && prevNode.claimedByUserId === user.id) {
        prevNode.claimedByUserId = undefined;
      }
    }
    member.claimedByUserId = user.id;
    user.claimedMemberId = memberId;
    this.persist();
    return user;
  }

  updateUserRole(
    family: FamilyTreeRecord,
    master: FamilyUser,
    targetUserId: string,
    newRole: Role
  ): FamilyUser {
    if (master.role !== "master") {
      throw new StoreError("Only Kula Pramukh (Family Master) can change member roles.", 403);
    }
    const target = family.users.find((u) => u.id === targetUserId);
    if (!target) {
      throw new StoreError("User not found.", 404);
    }
    if (target.id === master.id && newRole !== "master") {
      const otherMasters = family.users.filter((u) => u.role === "master" && u.id !== master.id);
      if (otherMasters.length === 0) {
        throw new StoreError("At least one Kula Pramukh (Family Master) must remain.", 400);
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
      throw new StoreError("Only Kula Pramukh (Family Master) can update tree settings.", 403);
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
