import type {
  ComputedTreeLayout,
  KinshipResult,
  KinshipStep,
  LayoutNode,
  MemberNode,
  ProposalAction,
  RelationType,
  TreeEdge,
  VersionDiff
} from "./types.js";

const CARD_SPACING_X = 270;
const SPOUSE_SPACING_X = 235;
const GEN_SPACING_Y = 235;

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function extractBirthYear(birthDate?: string): string | undefined {
  if (!birthDate) return undefined;
  const match = birthDate.match(/\d{4}/);
  return match ? match[0] : undefined;
}

export function formatLifeSpan(member: MemberNode): string {
  const birthYear = extractBirthYear(member.birthDate);
  if (birthYear && member.deathYear) return `${birthYear} – ${member.deathYear}`;
  if (birthYear) return `b. ${birthYear}`;
  if (member.deathYear) return `d. ${member.deathYear}`;
  return "Year not listed";
}

export function getChildrenOf(members: MemberNode[], memberId: string): MemberNode[] {
  return members.filter((m) => m.parentIds.includes(memberId));
}

export function getParentsOf(members: MemberNode[], memberId: string): MemberNode[] {
  const target = members.find((m) => m.id === memberId);
  if (!target) return [];
  return target.parentIds
    .map((pid) => members.find((m) => m.id === pid))
    .filter((m): m is MemberNode => Boolean(m));
}

export function getSpousesOf(members: MemberNode[], memberId: string): MemberNode[] {
  const target = members.find((m) => m.id === memberId);
  if (!target) return [];
  return target.spouseIds
    .map((sid) => members.find((m) => m.id === sid))
    .filter((m): m is MemberNode => Boolean(m));
}

export function getSiblingsOf(members: MemberNode[], memberId: string): MemberNode[] {
  const target = members.find((m) => m.id === memberId);
  if (!target || target.parentIds.length === 0) return [];
  return members.filter(
    (m) =>
      m.id !== memberId &&
      m.parentIds.some((pid) => target.parentIds.includes(pid))
  );
}

/**
 * Computes deterministic 2D and 3D coordinates for the living Tree of Life.
 * Ancestors (Gen 1) anchor at the lower trunk crown and younger generations grow
 * upward and fan outward into a wide, arched canopy.
 */
export function computeTreeLayout(members: MemberNode[]): ComputedTreeLayout {
  if (members.length === 0) {
    return {
      nodes: [],
      nodeMap: {},
      parentChildEdges: [],
      spouseEdges: [],
      generations: [],
      bounds2d: { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 }
    };
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const generations = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b);
  const totalGens = generations.length;

  // Track placed x2d positions per member so upper boughs align cleanly above parents
  const placedX = new Map<string, number>();
  const layoutNodes: LayoutNode[] = [];
  const nodeMap: Record<string, LayoutNode> = {};

  generations.forEach((gen, genIdx) => {
    const genMembers = members.filter((m) => m.generation === gen);
    const visited = new Set<string>();
    const units: MemberNode[][] = [];

    for (const m of genMembers) {
      if (visited.has(m.id)) continue;
      const unit: MemberNode[] = [m];
      visited.add(m.id);
      for (const sid of m.spouseIds) {
        const sp = byId.get(sid);
        if (sp && sp.generation === gen && !visited.has(sp.id)) {
          unit.push(sp);
          visited.add(sp.id);
        }
      }
      units.push(unit);
    }

    const unitAnchor = (unit: MemberNode[]): number => {
      const parentXs: number[] = [];
      for (const m of unit) {
        for (const pid of m.parentIds) {
          const px = placedX.get(pid);
          if (px !== undefined) parentXs.push(px);
        }
      }
      if (parentXs.length > 0) {
        return parentXs.reduce((a, b) => a + b, 0) / parentXs.length;
      }
      return Number.POSITIVE_INFINITY;
    };

    units.sort((a, b) => {
      const ax = unitAnchor(a);
      const bx = unitAnchor(b);
      if (ax !== bx) {
        if (!Number.isFinite(ax)) return 1;
        if (!Number.isFinite(bx)) return -1;
        return ax - bx;
      }
      const aYear = extractBirthYear(a[0].birthDate) ?? "9999";
      const bYear = extractBirthYear(b[0].birthDate) ?? "9999";
      if (aYear !== bYear) return aYear.localeCompare(bYear);
      return a[0].fullName.localeCompare(b[0].fullName);
    });

    // Wider organic spread in upper canopy tiers
    const tierSpreadBoost = genIdx === 0 ? 1.0 : 1.0 + Math.min(genIdx, 3) * 0.08;
    const cardSpacing = Math.round(CARD_SPACING_X * tierSpreadBoost);
    const unitWidths = units.map((u) =>
      u.length === 1 ? cardSpacing : SPOUSE_SPACING_X * (u.length - 1) + cardSpacing
    );
    const totalWidth = unitWidths.reduce((sum, w) => sum + w, 0);
    let cursorX = -totalWidth / 2;

    // 2D grows UPWARD: eldest generation sits at bottom (largest y2d), youngest at top (y2d = 0)
    const y2d = (totalGens - 1 - genIdx) * GEN_SPACING_Y;

    // 3D grows UPWARD from trunk crown (-1.2) into the blooming canopy (+10+)
    const baseY3d = -1.2 + genIdx * 3.85;

    const flatMembers: MemberNode[] = [];
    const memberXs: number[] = [];

    units.forEach((unit, uIdx) => {
      const w = unitWidths[uIdx];
      const unitCenter = cursorX + w / 2;
      if (unit.length === 1) {
        flatMembers.push(unit[0]);
        memberXs.push(unitCenter);
      } else {
        const span = SPOUSE_SPACING_X * (unit.length - 1);
        unit.forEach((m, i) => {
          flatMembers.push(m);
          memberXs.push(unitCenter - span / 2 + i * SPOUSE_SPACING_X);
        });
      }
      cursorX += w;
    });

    const maxAbsX = Math.max(1, ...memberXs.map((x) => Math.abs(x)));
    // Organic 3D crown arch: wider radial depth in upper generations
    const crownRadius = 1.6 + genIdx * 1.9;

    flatMembers.forEach((member, idx) => {
      const x2d = memberXs[idx];
      placedX.set(member.id, x2d);

      const x3d = x2d * 0.0175;
      const norm = x2d / (maxAbsX + 260);
      // Slight dome lift in the center of upper tiers like a real Banyan crown
      const domeLift = genIdx > 0 ? Math.cos(norm * Math.PI * 0.5) * 0.85 : 0;
      const y3d = baseY3d + domeLift;
      // Gentle amphitheater arc curving subtly forward at the edges so every card is clear
      const z3d =
        Math.cos(norm * Math.PI * 0.72) * crownRadius -
        crownRadius * 0.55 +
        (genIdx % 2 === 0 ? 0.35 : -0.35);

      const node: LayoutNode = {
        member,
        x2d,
        y2d,
        x3d,
        y3d,
        z3d,
        slotIndex: idx
      };
      layoutNodes.push(node);
      nodeMap[member.id] = node;
    });
  });

  const parentChildEdges: TreeEdge[] = [];
  const spouseEdges: TreeEdge[] = [];
  const spousePairSeen = new Set<string>();

  for (const m of members) {
    for (const pid of m.parentIds) {
      if (byId.has(pid)) {
        parentChildEdges.push({
          id: `pc:${pid}->${m.id}`,
          fromId: pid,
          toId: m.id,
          kind: "parent-child"
        });
      }
    }
    for (const sid of m.spouseIds) {
      if (byId.has(sid)) {
        const key = [m.id, sid].sort().join("--");
        if (!spousePairSeen.has(key)) {
          spousePairSeen.add(key);
          spouseEdges.push({
            id: `sp:${key}`,
            fromId: m.id,
            toId: sid,
            kind: "spouse"
          });
        }
      }
    }
  }

  const xs = layoutNodes.map((n) => n.x2d);
  const ys = layoutNodes.map((n) => n.y2d);
  // Generous padding for illustrated canopy foliage at top/sides and trunk + roots at bottom
  const minX = Math.min(...xs) - 240;
  const maxX = Math.max(...xs) + 240;
  const minY = Math.min(...ys) - 200;
  const maxY = Math.max(...ys) + 320;

  return {
    nodes: layoutNodes,
    nodeMap,
    parentChildEdges,
    spouseEdges,
    generations,
    bounds2d: {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY
    }
  };
}

/**
 * Finds the shortest kinship path between two family members using BFS
 * and derives both English and Gujarati cultural relationship titles.
 */
export function findRelationshipPath(
  members: MemberNode[],
  fromId: string,
  toId: string
): KinshipResult {
  const byId = new Map(members.map((m) => [m.id, m]));
  const from = byId.get(fromId);
  const to = byId.get(toId);

  if (!from || !to) {
    return {
      connected: false,
      fromName: from?.fullName ?? "Unknown",
      toName: to?.fullName ?? "Unknown",
      englishLabel: "Not found",
      gujaratiLabel: "અજ્ઞાત",
      description: "One or both family members could not be found.",
      pathIds: [],
      steps: []
    };
  }

  if (fromId === toId) {
    return {
      connected: true,
      fromName: from.fullName,
      toName: to.fullName,
      englishLabel: "Self",
      gujaratiLabel: "સ્વયં (Svayam)",
      description: `${from.fullName} is the same person.`,
      pathIds: [fromId],
      steps: []
    };
  }

  // Build adjacency list with directed kinship steps
  const adj = new Map<string, { nextId: string; stepType: "parent" | "child" | "spouse" }[]>();
  const addEdge = (a: string, b: string, stepType: "parent" | "child" | "spouse") => {
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push({ nextId: b, stepType });
  };

  for (const m of members) {
    for (const pid of m.parentIds) {
      if (byId.has(pid)) {
        addEdge(m.id, pid, "parent");
        addEdge(pid, m.id, "child");
      }
    }
    for (const sid of m.spouseIds) {
      if (byId.has(sid)) {
        addEdge(m.id, sid, "spouse");
      }
    }
  }

  // BFS
  const visited = new Set<string>([fromId]);
  const parentTrace = new Map<string, { prevId: string; stepType: "parent" | "child" | "spouse" }>();
  const queue: string[] = [fromId];
  let found = false;

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === toId) {
      found = true;
      break;
    }
    for (const edge of adj.get(current) ?? []) {
      if (!visited.has(edge.nextId)) {
        visited.add(edge.nextId);
        parentTrace.set(edge.nextId, { prevId: current, stepType: edge.stepType });
        queue.push(edge.nextId);
      }
    }
  }

  if (!found) {
    return {
      connected: false,
      fromName: from.fullName,
      toName: to.fullName,
      englishLabel: "Unlinked Branch",
      gujaratiLabel: "જોડાણ બાકી",
      description: `No lineage link connects ${from.fullName} and ${to.fullName} yet.`,
      pathIds: [],
      steps: []
    };
  }

  const pathIds: string[] = [];
  const steps: KinshipStep[] = [];
  let cursor = toId;
  while (cursor !== fromId) {
    pathIds.unshift(cursor);
    const trace = parentTrace.get(cursor)!;
    steps.unshift({ fromId: trace.prevId, toId: cursor, stepType: trace.stepType });
    cursor = trace.prevId;
  }
  pathIds.unshift(fromId);

  const signature = steps.map((s) => s.stepType).join(">");
  const { englishLabel, gujaratiLabel } = classifyKinshipSignature(signature, steps);

  return {
    connected: true,
    fromName: from.fullName,
    toName: to.fullName,
    englishLabel,
    gujaratiLabel,
    description: `${to.fullName} is ${from.fullName}'s ${englishLabel} (${steps.length} ${
      steps.length === 1 ? "step" : "steps"
    }).`,
    pathIds,
    steps
  };
}

function classifyKinshipSignature(
  sig: string,
  steps: KinshipStep[]
): { englishLabel: string; gujaratiLabel: string } {
  switch (sig) {
    case "parent":
      return { englishLabel: "Parent", gujaratiLabel: "માતા-પિતા (Mata-Pita)" };
    case "child":
      return { englishLabel: "Child", gujaratiLabel: "સંતાન (Santan)" };
    case "spouse":
      return { englishLabel: "Spouse", gujaratiLabel: "જીવનસાથી (Jivan Sathi)" };
    case "parent>child":
      return { englishLabel: "Sibling", gujaratiLabel: "ભાઈ-બહેન (Bhai-Bahen)" };
    case "parent>parent":
      return { englishLabel: "Grandparent", gujaratiLabel: "દાદા-દાદી / નાના-નાની (Dada-Dadi)" };
    case "child>child":
      return { englishLabel: "Grandchild", gujaratiLabel: "પૌત્ર-પૌત્રી (Pautra-Pautri)" };
    case "parent>parent>parent":
      return { englishLabel: "Great-Grandparent", gujaratiLabel: "પરદાદા-પરદાદી (Pardada-Pardadi)" };
    case "child>child>child":
      return { englishLabel: "Great-Grandchild", gujaratiLabel: "પ્રપૌત્ર (Prapautra)" };
    case "parent>parent>child":
      return { englishLabel: "Aunt / Uncle", gujaratiLabel: "કાકા-ફોઈ / મામા-માસી (Kaka-Foi / Mama-Masi)" };
    case "parent>child>child":
      return { englishLabel: "Niece / Nephew", gujaratiLabel: "ભત્રીજો-ભત્રીજી / ભાણેજ (Bhatrijo / Bhanej)" };
    case "parent>parent>child>child":
      return { englishLabel: "First Cousin", gujaratiLabel: "પિતરાઈ ભાઈ-બહેન (Pitrai)" };
    case "spouse>parent":
      return { englishLabel: "Parent-in-Law", gujaratiLabel: "સાસુ-સસરા (Sasu-Sasra)" };
    case "child>spouse":
      return { englishLabel: "Child-in-Law", gujaratiLabel: "પુત્રવધૂ / જમાઈ (Vahu / Jamai)" };
    case "spouse>parent>child":
    case "parent>child>spouse":
      return { englishLabel: "Sibling-in-Law", gujaratiLabel: "દિયર-નણંદ / સાળા-ભાભી (Bhabhi / Banevi)" };
    default: {
      const hasSpouse = steps.some((s) => s.stepType === "spouse");
      if (hasSpouse) {
        return {
          englishLabel: `Extended Kin by Marriage (${steps.length} steps)`,
          gujaratiLabel: "સગાં-સંબંધી (Saga-Sambandhi)"
        };
      }
      return {
        englishLabel: `Extended Blood Relative (${steps.length} steps)`,
        gujaratiLabel: "કુળ સંબંધી (Kula Sambandhi)"
      };
    }
  }
}

function dedupe(arr: string[]): string[] {
  return Array.from(new Set(arr));
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Pure immutable reducer that applies a member or relationship mutation
 * (used both for direct Master/Editor writes and when approving a Proposal).
 */
export function applyProposalAction(
  members: MemberNode[],
  action: ProposalAction,
  actorName: string
): { members: MemberNode[]; createdMemberId?: string } {
  const now = new Date().toISOString();
  let next = members.map((m) => ({
    ...m,
    parentIds: [...m.parentIds],
    spouseIds: [...m.spouseIds]
  }));

  if (action.type === "create_member") {
    const { member, linkToMemberId, relationType } = action.payload;
    const newId = member.id || makeId("mem");
    let inferredGen = member.generation;
    if (linkToMemberId && relationType) {
      const anchor = next.find((m) => m.id === linkToMemberId);
      if (anchor) {
        if (relationType === "parent") inferredGen = Math.max(1, anchor.generation - 1);
        else if (relationType === "child") inferredGen = anchor.generation + 1;
        else inferredGen = anchor.generation;
      }
    }

    const created: MemberNode = {
      ...member,
      id: newId,
      generation: inferredGen,
      parentIds: dedupe(member.parentIds ?? []),
      spouseIds: dedupe(member.spouseIds ?? []),
      updatedAt: now,
      updatedBy: actorName
    };

    next.push(created);

    if (linkToMemberId && relationType) {
      const linked = applyRelationLink(next, newId, linkToMemberId, relationType, actorName, now);
      next = linked;
    }

    return { members: next, createdMemberId: newId };
  }

  if (action.type === "update_member") {
    const { memberId, patch } = action.payload;
    next = next.map((m) =>
      m.id === memberId
        ? {
            ...m,
            ...patch,
            updatedAt: now,
            updatedBy: actorName
          }
        : m
    );
    return { members: next };
  }

  if (action.type === "delete_member") {
    const { memberId } = action.payload;
    next = next
      .filter((m) => m.id !== memberId)
      .map((m) => ({
        ...m,
        parentIds: m.parentIds.filter((id) => id !== memberId),
        spouseIds: m.spouseIds.filter((id) => id !== memberId)
      }));
    return { members: next };
  }

  if (action.type === "link_relation") {
    const { sourceMemberId, targetMemberId, relationType } = action.payload;
    next = applyRelationLink(next, sourceMemberId, targetMemberId, relationType, actorName, now);
    return { members: next };
  }

  if (action.type === "unlink_relation") {
    const { sourceMemberId, targetMemberId, relationType } = action.payload;
    next = next.map((m) => {
      if (relationType === "spouse") {
        if (m.id === sourceMemberId) {
          return { ...m, spouseIds: m.spouseIds.filter((id) => id !== targetMemberId), updatedAt: now, updatedBy: actorName };
        }
        if (m.id === targetMemberId) {
          return { ...m, spouseIds: m.spouseIds.filter((id) => id !== sourceMemberId), updatedAt: now, updatedBy: actorName };
        }
      } else if (relationType === "parent") {
        // source is parent of target
        if (m.id === targetMemberId) {
          return { ...m, parentIds: m.parentIds.filter((id) => id !== sourceMemberId), updatedAt: now, updatedBy: actorName };
        }
      } else if (relationType === "child") {
        // source is child of target
        if (m.id === sourceMemberId) {
          return { ...m, parentIds: m.parentIds.filter((id) => id !== targetMemberId), updatedAt: now, updatedBy: actorName };
        }
      }
      return m;
    });
    return { members: next };
  }

  return { members: next };
}

/**
 * Links sourceMemberId to targetMemberId where relationType describes what
 * sourceMemberId IS to targetMemberId:
 * - "parent": source is a parent of target
 * - "child": source is a child of target
 * - "spouse": source and target are spouses
 * - "sibling": source shares parents with target
 */
function applyRelationLink(
  members: MemberNode[],
  sourceId: string,
  targetId: string,
  relationType: RelationType,
  actorName: string,
  now: string
): MemberNode[] {
  if (sourceId === targetId) return members;
  const source = members.find((m) => m.id === sourceId);
  const target = members.find((m) => m.id === targetId);
  if (!source || !target) return members;

  return members.map((m) => {
    if (relationType === "spouse") {
      if (m.id === sourceId) {
        return { ...m, spouseIds: dedupe([...m.spouseIds, targetId]), updatedAt: now, updatedBy: actorName };
      }
      if (m.id === targetId) {
        return { ...m, spouseIds: dedupe([...m.spouseIds, sourceId]), updatedAt: now, updatedBy: actorName };
      }
    } else if (relationType === "parent") {
      // source is parent of target
      if (m.id === targetId) {
        return { ...m, parentIds: dedupe([...m.parentIds, sourceId]), updatedAt: now, updatedBy: actorName };
      }
    } else if (relationType === "child") {
      // source is child of target (also attach target's spouse if target has exactly 1 spouse and source has no parents yet)
      if (m.id === sourceId) {
        const extraParents = target.spouseIds.length === 1 && m.parentIds.length === 0 ? target.spouseIds : [];
        return {
          ...m,
          parentIds: dedupe([...m.parentIds, targetId, ...extraParents]),
          updatedAt: now,
          updatedBy: actorName
        };
      }
    } else if (relationType === "sibling") {
      // Share parents bidirectionally
      const sharedParents = dedupe([...source.parentIds, ...target.parentIds]);
      if (m.id === sourceId || m.id === targetId) {
        return { ...m, parentIds: sharedParents, updatedAt: now, updatedBy: actorName };
      }
    }
    return m;
  });
}

export function computeMemberDiff(prev: MemberNode[], next: MemberNode[]): VersionDiff {
  const prevMap = new Map(prev.map((m) => [m.id, m]));
  const nextMap = new Map(next.map((m) => [m.id, m]));

  const added: string[] = [];
  const modified: string[] = [];
  const removed: string[] = [];

  for (const [id, m] of nextMap) {
    const old = prevMap.get(id);
    if (!old) {
      added.push(m.fullName);
    } else {
      const stripMeta = (n: MemberNode) =>
        JSON.stringify({
          fullName: n.fullName,
          gujaratiName: n.gujaratiName,
          nickname: n.nickname,
          gender: n.gender,
          birthDate: n.birthDate,
          birthPlace: n.birthPlace,
          currentCity: n.currentCity,
          deathYear: n.deathYear,
          bio: n.bio,
          generation: n.generation,
          avatarColor: n.avatarColor,
          parentIds: [...n.parentIds].sort(),
          spouseIds: [...n.spouseIds].sort(),
          claimedByUserId: n.claimedByUserId
        });
      if (stripMeta(old) !== stripMeta(m)) {
        modified.push(m.fullName);
      }
    }
  }

  for (const [id, m] of prevMap) {
    if (!nextMap.has(id)) {
      removed.push(m.fullName);
    }
  }

  return { added, modified, removed };
}
