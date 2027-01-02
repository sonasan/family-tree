export type Role = "master" | "editor" | "member";

export type RelationType = "parent" | "child" | "spouse" | "sibling";

export type TimeOfDay = "dawn" | "day" | "sunset" | "night" | "auto";

export interface CharacterAppearance {
  skinTone: string;
  attire: "kurta" | "saree" | "lehenga" | "sherwani" | "modern";
  primaryColor: string;
  accentColor: string;
  hairStyle: "classic" | "bun" | "braid" | "wavy" | "turban" | "elder-white";
  hairColor: string;
  glasses?: boolean;
  facialHair?: "none" | "mustache" | "beard";
  bindiOrTilak?: "none" | "bindi" | "tilak";
  accessory?: "none" | "chai" | "garland" | "book" | "diya";
}

export const SKIN_TONE_PRESETS = [
  "#F1C7A3",
  "#E2B48D",
  "#D9A47B",
  "#C98F63",
  "#B57B50",
  "#8F5C38"
] as const;

export const OUTFIT_COLOR_PRESETS = [
  "#C53B3C", // Sindoor crimson
  "#E29C26", // Marigold saffron
  "#1F7A76", // Peacock teal
  "#7C366B", // Patola plum
  "#D96B27", // Deep kesari
  "#2E5B88", // Royal indigo
  "#3B7A4A", // Peepal emerald
  "#B5445A"  // Rani pink
] as const;

export const ACCENT_COLOR_PRESETS = [
  "#F0B94B", // Gold
  "#FAF3E6", // Ivory
  "#C53B3C", // Sindoor
  "#4FD1C5", // Turquoise
  "#FF9F43", // Saffron
  "#E879A9"  // Lotus pink
] as const;

export const HAIR_COLOR_PRESETS = [
  "#1B1210", // Jet black
  "#3B261C", // Deep espresso
  "#5E3D28", // Warm chestnut
  "#9B9692", // Salt & pepper
  "#DCD7D0"  // Silver elder
] as const;

export interface RoleMeta {
  id: Role;
  title: string;
  description: string;
  badgeColor: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  master: {
    id: "master",
    title: "Family Admin",
    description:
      "Full control: approves edits, manages member roles, sees and restores versions, and controls the Family Code.",
    badgeColor: "#D4942A"
  },
  editor: {
    id: "editor",
    title: "Editor",
    description:
      "Can add and link family members & sub-trees directly or submit proposals when Admin approval mode is enabled.",
    badgeColor: "#1F6E6C"
  },
  member: {
    id: "member",
    title: "Member",
    description:
      "Explore the family tree, claim and customize your personal profile & character, and submit suggestions for approval.",
    badgeColor: "#9E2A2B"
  }
};

export const HERITAGE_AVATAR_COLORS = [
  "#9E2A2B",
  "#D4942A",
  "#1F6E6C",
  "#6B2D5C",
  "#B5542D",
  "#2F4858",
  "#7A5C2E",
  "#4A6B4E"
] as const;

/** New people start with a random medallion colour; it can be changed on their profile. */
export function randomMedallionColor(): string {
  return HERITAGE_AVATAR_COLORS[Math.floor(Math.random() * HERITAGE_AVATAR_COLORS.length)];
}

export interface SubTree {
  id: string;
  name: string;
  gujaratiName?: string;
  ancestralGam: string;
  accentColor: string;
  parentSubTreeId?: string;
  bridgeFromMemberId?: string;
  bridgeToMemberId?: string;
  createdAt: string;
}

export interface MemberNode {
  id: string;
  subTreeId?: string;
  fullName: string;
  gujaratiName?: string;
  nickname?: string;
  gender?: "female" | "male" | "other";
  birthDate?: string;
  birthPlace?: string;
  currentCity?: string;
  deathYear?: string;
  passedYear?: string;
  isDeceased?: boolean;
  anniversary?: string;
  profession?: string;
  bio?: string;
  avatar?: CharacterAppearance;
  /** Id of the profile photo, stored by the server as a file. Empty if it was removed. */
  photo?: string;
  generation: number;
  avatarColor: string;
  parentIds: string[];
  spouseIds: string[];
  claimedByUserId?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface FamilyUser {
  id: string;
  /** What they log in with. Missing only on accounts from before usernames, and when hidden from others. */
  username?: string;
  displayName: string;
  role: Role;
  claimedMemberId?: string;
  joinedAt: string;
  lastSeenAt: string;
}

/** What the browser sees of an account. `hasPassword` is false until someone sets one. */
export interface PublicUser extends FamilyUser {
  hasPassword: boolean;
}

/**
 * How someone proves who they are. Only ever kept on the server.
 * Another way to sign in, such as email, would be a new optional field here.
 */
export interface UserCredentials {
  passwordHash?: string;
  /** One-time code from a reset link made by the Family Admin. */
  reset?: { codeHash: string; expiresAt: string };
}

export const MIN_PASSWORD_LENGTH = 8;

export const USERNAME_RULE = "3 to 30 letters, numbers, dots, dashes or underscores";

/** Capital letters do not matter in a username. */
export function normalizeUsername(raw: unknown): string {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

export interface CreateMemberPayload {
  member: Omit<MemberNode, "id" | "updatedAt" | "updatedBy"> & { id?: string };
  linkToMemberId?: string;
  relationType?: RelationType;
}

export interface UpdateMemberPayload {
  memberId: string;
  patch: Partial<
    Pick<
      MemberNode,
      | "subTreeId"
      | "fullName"
      | "gujaratiName"
      | "nickname"
      | "gender"
      | "birthDate"
      | "birthPlace"
      | "currentCity"
      | "deathYear"
      | "passedYear"
      | "isDeceased"
      | "anniversary"
      | "profession"
      | "bio"
      | "avatar"
      | "photo"
      | "generation"
      | "avatarColor"
    >
  >;
}

export interface DeleteMemberPayload {
  memberId: string;
}

export interface RelationPayload {
  sourceMemberId: string;
  targetMemberId: string;
  relationType: RelationType;
}

export interface CreateSubTreePayload {
  subTree: Omit<SubTree, "id" | "createdAt"> & { id?: string };
  founderMember?: Omit<MemberNode, "id" | "updatedAt" | "updatedBy" | "subTreeId"> & { id?: string };
  bridgeFromMemberId?: string;
  relationType?: RelationType;
}

export type ProposalAction =
  | { type: "create_member"; payload: CreateMemberPayload }
  | { type: "update_member"; payload: UpdateMemberPayload }
  | { type: "delete_member"; payload: DeleteMemberPayload }
  | { type: "link_relation"; payload: RelationPayload }
  | { type: "unlink_relation"; payload: RelationPayload }
  | { type: "create_subtree"; payload: CreateSubTreePayload };

/** Someone saying "this person is me". It changes who may edit a profile, not the tree itself. */
export interface ClaimAction {
  type: "claim_profile";
  payload: { memberId: string };
}

export interface ApprovalProposal {
  id: string;
  status: "pending" | "approved" | "rejected";
  summary: string;
  action: ProposalAction | ClaimAction;
  submittedByUserId: string;
  submittedByName: string;
  submittedAt: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export interface VersionDiff {
  added: string[];
  modified: string[];
  removed: string[];
}

export interface TreeVersion {
  id: string;
  versionNumber: number;
  authorName: string;
  authorRole: Role;
  timestamp: string;
  summary: string;
  diff: VersionDiff;
  restoredFromVersion?: number;
  snapshot: MemberNode[];
  subTreesSnapshot?: SubTree[];
}

export interface FamilyTreeRecord {
  code: string;
  name: string;
  subNote: string;
  ancestralGam: string;
  description: string;
  isSample?: boolean;
  requireApprovalForEditors: boolean;
  /** Only on families from before passwords: lets each of their admins set a first password. */
  masterPin?: string;
  createdAt: string;
  subTrees: SubTree[];
  members: MemberNode[];
  users: FamilyUser[];
  /** Sign-in details by user id. */
  credentials: Record<string, UserCredentials>;
  proposals: ApprovalProposal[];
  versions: TreeVersion[];
}

export interface PresenceUser {
  userId: string;
  displayName: string;
  role: Role;
  activeView: "2d" | "3d";
  selectedMemberId?: string;
  connectedAt: string;
}

export interface PublicFamilyState {
  code: string;
  name: string;
  subNote: string;
  ancestralGam: string;
  description: string;
  isSample?: boolean;
  requireApprovalForEditors: boolean;
  createdAt: string;
  subTrees: SubTree[];
  members: MemberNode[];
  users: PublicUser[];
  proposals: ApprovalProposal[];
  /** Empty unless the person looking is an admin. */
  versions: TreeVersion[];
  presence: PresenceUser[];
}

export interface SessionInfo {
  familyCode: string;
  user: FamilyUser;
}

export interface LayoutNode {
  member: MemberNode;
  subTreeId: string;
  x2d: number;
  y2d: number;
  x3d: number;
  y3d: number;
  z3d: number;
  slotIndex: number;
}

export interface TreeEdge {
  id: string;
  fromId: string;
  toId: string;
  kind: "parent-child" | "spouse";
  subTreeId?: string;
}

export interface CrossTreeBridge {
  id: string;
  fromId: string;
  toId: string;
  fromSubTreeId: string;
  toSubTreeId: string;
  kind: "parent-child" | "spouse";
}

export interface TreeCenterInfo {
  x: number;
  z: number;
  radius: number;
  height: number;
  minGen: number;
  memberCount: number;
  subTree: SubTree;
}

export interface ComputedTreeLayout {
  nodes: LayoutNode[];
  nodeMap: Record<string, LayoutNode>;
  parentChildEdges: TreeEdge[];
  spouseEdges: TreeEdge[];
  localParentChildEdges: TreeEdge[];
  localSpouseEdges: TreeEdge[];
  crossTreeBridges: CrossTreeBridge[];
  treeCenters: Record<string, TreeCenterInfo>;
  generations: number[];
  bounds2d: { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number };
}

export interface KinshipStep {
  fromId: string;
  toId: string;
  stepType: "parent" | "child" | "spouse";
}

export interface KinshipResult {
  connected: boolean;
  fromName: string;
  toName: string;
  englishLabel: string;
  gujaratiLabel: string;
  description: string;
  pathIds: string[];
  steps: KinshipStep[];
}

export interface FamilyInsights {
  totalMembers: number;
  totalSubTrees: number;
  livingCount: number;
  ancestorCount: number;
  topGams: { name: string; count: number }[];
  topCities: { name: string; count: number }[];
  upcomingCelebrations: {
    memberId: string;
    fullName: string;
    kind: "birthday" | "anniversary";
    dateLabel: string;
    daysAway: number;
  }[];
  decadeTimeline: {
    decade: string;
    count: number;
    highlights: { id: string; fullName: string; year: string; birthPlace?: string }[];
  }[];
}
