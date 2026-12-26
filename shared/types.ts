export type Role = "master" | "editor" | "member";

export type RelationType = "parent" | "child" | "spouse" | "sibling";

export interface RoleMeta {
  id: Role;
  gujaratiTitle: string;
  gujaratiScript: string;
  englishSubtitle: string;
  description: string;
  badgeColor: string;
}

export const ROLE_META: Record<Role, RoleMeta> = {
  master: {
    id: "master",
    gujaratiTitle: "Kula Pramukh",
    gujaratiScript: "કુળ પ્રમુખ",
    englishSubtitle: "Family Master",
    description:
      "Full stewardship: approves edits, manages member roles, restores versions, and controls the Family Code.",
    badgeColor: "#D4942A"
  },
  editor: {
    id: "editor",
    gujaratiTitle: "Vansha Lekhak",
    gujaratiScript: "વંશ લેખક",
    englishSubtitle: "Editor",
    description:
      "Can add and link family members & sub-trees directly or submit proposals when Master approval mode is enabled.",
    badgeColor: "#1F6E6C"
  },
  member: {
    id: "member",
    gujaratiTitle: "Sadasya",
    gujaratiScript: "સદસ્ય",
    englishSubtitle: "Member · Read-Only",
    description:
      "Explore the 3D Banyan Grove, claim and edit your personal profile, and submit suggestions for approval.",
    badgeColor: "#9E2A2B"
  }
};

export const HERITAGE_AVATAR_COLORS = [
  "#9E2A2B", // Sindoor crimson
  "#D4942A", // Marigold gold
  "#1F6E6C", // Peacock teal
  "#6B2D5C", // Patola plum
  "#B5542D", // Terracotta haveli
  "#2F4858", // Royal indigo
  "#7A5C2E", // Antique bronze
  "#4A6B4E"  // Mehndi olive
] as const;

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
  bio?: string;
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
  displayName: string;
  role: Role;
  claimedMemberId?: string;
  joinedAt: string;
  lastSeenAt: string;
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
      | "bio"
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

export interface ApprovalProposal {
  id: string;
  status: "pending" | "approved" | "rejected";
  summary: string;
  action: ProposalAction;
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
  masterPin: string;
  editorPin?: string;
  createdAt: string;
  subTrees: SubTree[];
  members: MemberNode[];
  users: FamilyUser[];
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
  hasEditorPin: boolean;
  createdAt: string;
  subTrees: SubTree[];
  members: MemberNode[];
  users: FamilyUser[];
  proposals: ApprovalProposal[];
  versions: TreeVersion[];
  presence: PresenceUser[];
}

export interface SessionInfo {
  token: string;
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
