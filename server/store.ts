import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { applyProposalAction, computeMemberDiff } from "../shared/genealogy.js";
import type {
  ApprovalProposal,
  FamilyTreeRecord,
  FamilyUser,
  PresenceUser,
  ProposalAction,
  PublicFamilyState,
  Role,
  SessionInfo,
  TreeVersion
} from "../shared/types.js";
import { createSeedFamily } from "./seed.js";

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

export class FamilyStore {
  private filePath: string;
  private data: PersistedData;

  constructor(filePath?: string) {
    this.filePath =
      filePath ?? path.resolve(process.cwd(), "server", "data", "store.json");
    this.data = this.loadOrSeed();
  }

  private loadOrSeed(): PersistedData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf8");
        const parsed = JSON.parse(raw) as PersistedData;
        if (parsed && parsed.families && Object.keys(parsed.families).length > 0) {
          if (!parsed.sessions) parsed.sessions = {};
          return parsed;
        }
      }
    } catch {
      // Fall through to seed fresh data if store is corrupted
    }

    const seed = createSeedFamily();
    const initial: PersistedData = {
      families: { [seed.code]: seed },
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

  getFamilyRecord(rawCode: string): FamilyTreeRecord {
    const code = normalizeFamilyCode(rawCode);
    const fam = this.data.families[code];
    if (!fam) {
      throw new StoreError(`Family Code "${code}" was not found.`, 404);
    }
    return fam;
  }

  toPublicState(fam: FamilyTreeRecord, presence: PresenceUser[] = []): PublicFamilyState {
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

    const founderMember = {
      id: founderMemberId,
      fullName: input.founderName.trim(),
      gujaratiName: input.founderGujaratiName?.trim() || undefined,
      birthDate: input.founderBirthDate?.trim() || undefined,
      birthPlace: input.founderBirthPlace?.trim() || input.ancestralGam?.trim() || undefined,
      currentCity: input.founderCurrentCity?.trim() || undefined,
      bio: "Founder & Kula Pramukh of this Samaj family tree.",
      generation: 1,
      avatarColor: "#D4942A",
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
      snapshot: structuredClone([founderMember])
    };

    const record: FamilyTreeRecord = {
      code,
      name: input.name.trim(),
      subNote: "Samaj · સમાજ",
      ancestralGam: input.ancestralGam?.trim() || "Gujarat",
      description:
        input.description?.trim() ||
        "Living Gujarati heritage family chronicle with collaborative approvals and version history.",
      isSample: false,
      requireApprovalForEditors: false,
      masterPin: input.masterPin.trim(),
      editorPin: input.editorPin?.trim() || undefined,
      createdAt: now,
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
      // Upgrade or switch role if authorized by PIN (or demote to member)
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
    // Sadasya (member) can directly edit their own claimed personal profile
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
      snapshot: structuredClone(nextMembers)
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
    | { applied: true; version: TreeVersion; createdMemberId?: string }
    | { applied: false; proposal: ApprovalProposal } {
    if (!forceProposal && this.canApplyDirectly(family, user, action)) {
      const prev = family.members;
      const { members: next, createdMemberId } = applyProposalAction(prev, action, user.displayName);
      family.members = next;
      const version = this.appendVersion(family, user.displayName, user.role, summary, prev, next);
      this.persist();
      return { applied: true, version, createdMemberId };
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
    const { members: next } = applyProposalAction(prev, proposal.action, proposal.submittedByName);
    family.members = next;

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
      next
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
    const restored = structuredClone(target.snapshot);
    family.members = restored;

    const newVersion = this.appendVersion(
      family,
      master.displayName,
      master.role,
      `Restored tree to v${target.versionNumber}: "${target.summary}"`,
      prev,
      restored,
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
    // Unclaim previous node if user had one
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
