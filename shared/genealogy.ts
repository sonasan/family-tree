import {
  ACCENT_COLOR_PRESETS,
  OUTFIT_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
  type CharacterAppearance,
  type ComputedTreeLayout,
  type CrossTreeBridge,
  type FamilyInsights,
  type KinshipResult,
  type KinshipStep,
  type LayoutNode,
  type MemberNode,
  type ProposalAction,
  type RelationType,
  type SubTree,
  type TreeCenterInfo,
  type TreeEdge,
  type VersionDiff
} from "./types.js";
import { computeFamilyChart, withDerivedGenerations } from "./familyChart.js";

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

export function isMemberDeceased(member: MemberNode): boolean {
  return Boolean(member.isDeceased || member.deathYear || member.passedYear);
}

export function formatLifeSpan(member: MemberNode): string {
  const birthYear = extractBirthYear(member.birthDate);
  const pass = member.passedYear || member.deathYear;
  if (birthYear && pass) return `${birthYear} – ${pass}`;
  if (birthYear) return `b. ${birthYear}`;
  if (pass) return `d. ${pass}`;
  return "Year not listed";
}

/** For pick lists: the years tell apart people who share a name */
export function nameWithYears(member: MemberNode): string {
  const known = extractBirthYear(member.birthDate) || member.passedYear || member.deathYear;
  return known ? `${member.fullName} (${formatLifeSpan(member)})` : member.fullName;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Resolves a member's CharacterAppearance, falling back to rich deterministic Gujarati defaults */
export function resolveCharacterAppearance(member: MemberNode): CharacterAppearance {
  if (member.avatar) return member.avatar;

  const h = hashSeed(member.id + member.fullName);
  const birthYearNum = Number(extractBirthYear(member.birthDate) ?? 1985);
  const isElder = member.generation === 1 || birthYearNum <= 1958;
  const isFemale = member.gender === "female";

  const skinTone = SKIN_TONE_PRESETS[h % SKIN_TONE_PRESETS.length];
  const primaryColor = OUTFIT_COLOR_PRESETS[(h >>> 3) % OUTFIT_COLOR_PRESETS.length];
  const accentColor = ACCENT_COLOR_PRESETS[(h >>> 6) % ACCENT_COLOR_PRESETS.length];

  const attire: CharacterAppearance["attire"] = isFemale
    ? isElder
      ? "saree"
      : (h & 1) === 0
        ? "saree"
        : "lehenga"
    : member.generation === 1
      ? "sherwani"
      : member.generation >= 4 && (h & 1) === 0
        ? "modern"
        : "kurta";

  const hairStyle: CharacterAppearance["hairStyle"] = !isFemale && member.generation === 1
    ? "turban"
    : isElder
      ? "elder-white"
      : isFemale
        ? (h & 2) === 0
          ? "bun"
          : "braid"
        : "classic";

  const hairColor = isElder ? "#DCD7D0" : "#1B1210";

  return {
    skinTone,
    attire,
    primaryColor,
    accentColor,
    hairStyle,
    hairColor,
    glasses: isElder && (h & 4) === 0,
    facialHair: !isFemale && isElder ? ((h & 8) === 0 ? "mustache" : "beard") : "none",
    bindiOrTilak: isFemale ? "bindi" : member.generation === 1 ? "tilak" : "none",
    accessory: isMemberDeceased(member) ? "diya" : "none"
  };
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

interface LocalSubTreeLayout {
  subTree: SubTree;
  nodes: LayoutNode[];
  radius: number;
  height: number;
  minGen: number;
}

/**
 * Computes local bottom-to-top 3D coordinates for a single Banyan tree.
 * Scales seamlessly from small 4-person trees to 80+ member super-trees by switching
 * dense generations (> 8 members) into radial terraced Banyan canopy rings!
 */
function computeLocalSubTreeLayout(
  subTree: SubTree,
  treeMembers: MemberNode[],
  chartX: (memberId: string) => number
): LocalSubTreeLayout {
  if (treeMembers.length === 0) {
    return { subTree, nodes: [], radius: 7, height: 8, minGen: 1 };
  }

  const byId = new Map(treeMembers.map((m) => [m.id, m]));
  const generations = Array.from(new Set(treeMembers.map((m) => m.generation))).sort((a, b) => a - b);
  const totalGens = generations.length;
  const minGen = generations[0] ?? 1;

  const localNodes: LayoutNode[] = [];

  generations.forEach((gen, genIdx) => {
    const genMembers = treeMembers.filter((m) => m.generation === gen);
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

    // The 2D chart decides who stands next to whom.
    for (const unit of units) unit.sort((a, b) => chartX(a.id) - chartX(b.id));
    units.sort((a, b) => chartX(a[0].id) - chartX(b[0].id));

    const y2d = (totalGens - 1 - genIdx) * GEN_SPACING_Y;
    const baseY3d = -0.4 + genIdx * 5.2;
    const flatMembers = units.flat();

    // Dense generations (> 8 members): arrange in radial terraced Banyan canopy rings!
    if (flatMembers.length > 8) {
      const ringCapacity = 10;
      const ringCount = Math.ceil(flatMembers.length / ringCapacity);
      let cursor = 0;

      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const remaining = flatMembers.length - cursor;
        const countInRing = Math.min(ringCapacity + rIdx * 4, remaining);
        const ringRadius = Math.max(5.8 + rIdx * 4.6, (countInRing * 4.2) / (Math.PI * 2));
        const ringY = baseY3d + (ringCount - 1 - rIdx) * 1.05;

        for (let i = 0; i < countInRing; i++) {
          const member = flatMembers[cursor++];
          const angle = (i / countInRing) * Math.PI * 2 - Math.PI / 2 + rIdx * 0.35;
          const x3d = Math.cos(angle) * ringRadius;
          const z3d = Math.sin(angle) * ringRadius;
          const x2d = x3d / 0.022;

          localNodes.push({
            member,
            subTreeId: subTree.id,
            x2d,
            y2d,
            x3d,
            y3d: ringY,
            z3d,
            slotIndex: cursor - 1
          });
        }
      }
      return;
    }

    // Classic graceful Banyan amphitheater arc for <= 8 members per generation
    const tierSpreadBoost = genIdx === 0 ? 1.0 : 1.0 + Math.min(genIdx, 3) * 0.08;
    const cardSpacing = Math.round(CARD_SPACING_X * tierSpreadBoost);
    const unitWidths = units.map((u) =>
      u.length === 1 ? cardSpacing : SPOUSE_SPACING_X * (u.length - 1) + cardSpacing
    );
    const totalWidth = unitWidths.reduce((sum, w) => sum + w, 0);
    let cursorX = -totalWidth / 2;

    const orderedMembers: MemberNode[] = [];
    const memberXs: number[] = [];

    units.forEach((unit, uIdx) => {
      const w = unitWidths[uIdx];
      const unitCenter = cursorX + w / 2;
      if (unit.length === 1) {
        orderedMembers.push(unit[0]);
        memberXs.push(unitCenter);
      } else {
        const span = SPOUSE_SPACING_X * (unit.length - 1);
        unit.forEach((m, i) => {
          orderedMembers.push(m);
          memberXs.push(unitCenter - span / 2 + i * SPOUSE_SPACING_X);
        });
      }
      cursorX += w;
    });

    const maxAbsX = Math.max(1, ...memberXs.map((x) => Math.abs(x)));
    const crownRadius = 2.0 + genIdx * 2.2;

    orderedMembers.forEach((member, idx) => {
      const x2d = memberXs[idx];

      const x3d = x2d * 0.022;
      const norm = x2d / (maxAbsX + 260);
      const domeLift = genIdx > 0 ? Math.cos(norm * Math.PI * 0.5) * 0.85 : 0;
      const y3d = baseY3d + domeLift;
      const z3d =
        Math.cos(norm * Math.PI * 0.72) * crownRadius -
        crownRadius * 0.55 +
        (genIdx % 2 === 0 ? 0.35 : -0.35);

      localNodes.push({
        member,
        subTreeId: subTree.id,
        x2d,
        y2d,
        x3d,
        y3d,
        z3d,
        slotIndex: idx
      });
    });
  });

  const maxRadial = Math.max(
    4.8,
    ...localNodes.map((n) => Math.hypot(n.x3d, n.z3d))
  );
  const maxY3d = Math.max(6, ...localNodes.map((n) => n.y3d));

  return {
    subTree,
    nodes: localNodes,
    radius: maxRadial + 4.8,
    height: maxY3d + 5.5,
    minGen
  };
}

/**
 * Computes deterministic 3D Banyan Grove (Vat-Van) coordinates across 1 to 20+ connected
 * family sub-trees (500+ members!), using expanding concentric grove rings so zero
 * canopies or treehouses ever collide.
 */
export function computeTreeLayout(
  members: MemberNode[],
  subTreesInput?: SubTree[]
): ComputedTreeLayout {
  if (members.length === 0 && (!subTreesInput || subTreesInput.length === 0)) {
    return {
      nodes: [],
      nodeMap: {},
      parentChildEdges: [],
      spouseEdges: [],
      localParentChildEdges: [],
      localSpouseEdges: [],
      crossTreeBridges: [],
      treeCenters: {},
      generations: [],
      bounds2d: { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 }
    };
  }

  const defaultMain: SubTree = {
    id: "main",
    name: "Main Parivar",
    ancestralGam: "Gujarat",
    accentColor: "#D4942A",
    createdAt: new Date(0).toISOString()
  };

  const subTrees: SubTree[] =
    subTreesInput && subTreesInput.length > 0 ? [...subTreesInput] : [defaultMain];
  const validSubTreeIds = new Set(subTrees.map((s) => s.id));
  const primaryId = subTrees[0].id;

  const membersByTree = new Map<string, MemberNode[]>();
  for (const st of subTrees) membersByTree.set(st.id, []);
  for (const m of members) {
    const tid = m.subTreeId && validSubTreeIds.has(m.subTreeId) ? m.subTreeId : primaryId;
    membersByTree.get(tid)!.push(m);
  }

  const chart = computeFamilyChart(members, subTrees);
  const chartX = (id: string) => chart.nodeById.get(id)?.x ?? 0;
  const localLayouts = subTrees.map((st) =>
    computeLocalSubTreeLayout(st, membersByTree.get(st.id) ?? [], chartX)
  );
  const mainLocal = localLayouts[0];
  const secondaryLocals = localLayouts.slice(1);

  const treeCenters: Record<string, TreeCenterInfo> = {};
  treeCenters[mainLocal.subTree.id] = {
    x: 0,
    z: 0,
    radius: mainLocal.radius,
    height: mainLocal.height,
    minGen: mainLocal.minGen,
    memberCount: mainLocal.nodes.length,
    subTree: mainLocal.subTree
  };

  const secCount = secondaryLocals.length;
  if (secCount === 1) {
    const sec = secondaryLocals[0];
    const dist = Math.max(26, mainLocal.radius + sec.radius + 9.5);
    treeCenters[sec.subTree.id] = {
      x: dist,
      z: -4,
      radius: sec.radius,
      height: sec.height,
      minGen: sec.minGen,
      memberCount: sec.nodes.length,
      subTree: sec.subTree
    };
  } else if (secCount === 2) {
    secondaryLocals.forEach((sec, idx) => {
      const dist = Math.max(26, mainLocal.radius + sec.radius + 9.5);
      treeCenters[sec.subTree.id] = {
        x: idx === 0 ? -dist : dist,
        z: idx === 0 ? -5.5 : -4.5,
        radius: sec.radius,
        height: sec.height,
        minGen: sec.minGen,
        memberCount: sec.nodes.length,
        subTree: sec.subTree
      };
    });
  } else if (secCount > 2) {
    // Expanding concentric grove rings: up to 6 in inner ring, rest in outer ring(s)
    let cursor = 0;
    let ringIdx = 0;
    let prevRingOuter = mainLocal.radius;

    while (cursor < secCount) {
      const cap = 6 + ringIdx * 4;
      const slice = secondaryLocals.slice(cursor, cursor + cap);
      const maxSliceRadius = Math.max(...slice.map((s) => s.radius));
      // Guarantee both radial clearance from previous ring AND tangential clearance between siblings
      const minRadial = prevRingOuter + maxSliceRadius + 11;
      const minTangential =
        slice.length > 1
          ? (maxSliceRadius * 2 + 10) / (2 * Math.sin(Math.PI / slice.length))
          : minRadial;
      const ringRadius = Math.max(minRadial, minTangential);

      slice.forEach((sec, i) => {
        const angle = (i / slice.length) * Math.PI * 2 - Math.PI / 2 + ringIdx * 0.45;
        treeCenters[sec.subTree.id] = {
          x: Math.cos(angle) * ringRadius,
          z: Math.sin(angle) * ringRadius,
          radius: sec.radius,
          height: sec.height,
          minGen: sec.minGen,
          memberCount: sec.nodes.length,
          subTree: sec.subTree
        };
      });

      prevRingOuter = ringRadius + maxSliceRadius;
      cursor += slice.length;
      ringIdx++;
    }
  }

  const layoutNodes: LayoutNode[] = [];
  const nodeMap: Record<string, LayoutNode> = {};

  for (const local of localLayouts) {
    const center = treeCenters[local.subTree.id];
    for (const ln of local.nodes) {
      const worldNode: LayoutNode = {
        ...ln,
        x3d: ln.x3d + center.x,
        z3d: ln.z3d + center.z
      };
      layoutNodes.push(worldNode);
      nodeMap[worldNode.member.id] = worldNode;
    }
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const parentChildEdges: TreeEdge[] = [];
  const spouseEdges: TreeEdge[] = [];
  const localParentChildEdges: TreeEdge[] = [];
  const localSpouseEdges: TreeEdge[] = [];
  const crossTreeBridges: CrossTreeBridge[] = [];
  const spousePairSeen = new Set<string>();
  const crossPairSeen = new Set<string>();

  for (const m of members) {
    const mNode = nodeMap[m.id];
    const mTree = mNode?.subTreeId ?? primaryId;

    for (const pid of m.parentIds) {
      if (!byId.has(pid)) continue;
      const pTree = nodeMap[pid]?.subTreeId ?? primaryId;
      const edge: TreeEdge = {
        id: `pc:${pid}->${m.id}`,
        fromId: pid,
        toId: m.id,
        kind: "parent-child",
        subTreeId: pTree === mTree ? mTree : undefined
      };
      parentChildEdges.push(edge);
      if (pTree === mTree) {
        localParentChildEdges.push(edge);
      } else {
        const key = [pid, m.id].sort().join("--");
        if (!crossPairSeen.has(key)) {
          crossPairSeen.add(key);
          crossTreeBridges.push({
            id: `bridge:pc:${pid}->${m.id}`,
            fromId: pid,
            toId: m.id,
            fromSubTreeId: pTree,
            toSubTreeId: mTree,
            kind: "parent-child"
          });
        }
      }
    }

    for (const sid of m.spouseIds) {
      if (!byId.has(sid)) continue;
      const key = [m.id, sid].sort().join("--");
      if (spousePairSeen.has(key)) continue;
      spousePairSeen.add(key);

      const sTree = nodeMap[sid]?.subTreeId ?? primaryId;
      const edge: TreeEdge = {
        id: `sp:${key}`,
        fromId: m.id,
        toId: sid,
        kind: "spouse",
        subTreeId: sTree === mTree ? mTree : undefined
      };
      spouseEdges.push(edge);
      if (sTree === mTree) {
        localSpouseEdges.push(edge);
      } else if (!crossPairSeen.has(key)) {
        crossPairSeen.add(key);
        crossTreeBridges.push({
          id: `bridge:sp:${key}`,
          fromId: m.id,
          toId: sid,
          fromSubTreeId: mTree,
          toSubTreeId: sTree,
          kind: "spouse"
        });
      }
    }
  }

  const generations = Array.from(new Set(members.map((m) => m.generation))).sort((a, b) => a - b);
  const xs = layoutNodes.length > 0 ? layoutNodes.map((n) => n.x2d) : [0];
  const ys = layoutNodes.length > 0 ? layoutNodes.map((n) => n.y2d) : [0];
  const minX = Math.min(...xs) - 240;
  const maxX = Math.max(...xs) + 240;
  const minY = Math.min(...ys) - 200;
  const maxY = Math.max(...ys) + 320;

  return {
    nodes: layoutNodes,
    nodeMap,
    parentChildEdges,
    spouseEdges,
    localParentChildEdges,
    localSpouseEdges,
    crossTreeBridges,
    treeCenters,
    generations,
    bounds2d: { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
  };
}

/** Computes Family Atlas insights: Gams, Cities, Upcoming Birthdays/Anniversaries, Decade Timeline */
export function computeFamilyInsights(
  members: MemberNode[],
  subTrees: SubTree[],
  referenceDate = new Date()
): FamilyInsights {
  let ancestorCount = 0;
  const gamCounts = new Map<string, number>();
  const cityCounts = new Map<string, number>();
  const celebrations: FamilyInsights["upcomingCelebrations"] = [];
  const decades = new Map<
    string,
    { count: number; highlights: { id: string; fullName: string; year: string; birthPlace?: string }[] }
  >();

  const refYear = referenceDate.getFullYear();
  const refStart = new Date(refYear, referenceDate.getMonth(), referenceDate.getDate()).getTime();

  const parseMonthDay = (raw?: string): { month: number; day: number } | null => {
    if (!raw) return null;
    const m = raw.match(/(?:\d{4}-)?(\d{1,2})-(\d{1,2})/);
    if (!m) return null;
    const month = Number(m[1]);
    const day = Number(m[2]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return { month, day };
  };

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  for (const m of members) {
    const deceased = isMemberDeceased(m);
    if (deceased) ancestorCount++;

    if (m.birthPlace?.trim()) {
      const k = m.birthPlace.trim();
      gamCounts.set(k, (gamCounts.get(k) ?? 0) + 1);
    }
    if (m.currentCity?.trim()) {
      const k = m.currentCity.trim();
      cityCounts.set(k, (cityCounts.get(k) ?? 0) + 1);
    }

    const bYear = extractBirthYear(m.birthDate);
    if (bYear) {
      const dec = `${Math.floor(Number(bYear) / 10) * 10}s`;
      if (!decades.has(dec)) decades.set(dec, { count: 0, highlights: [] });
      const entry = decades.get(dec)!;
      entry.count++;
      if (entry.highlights.length < 4) {
        entry.highlights.push({ id: m.id, fullName: m.fullName, year: bYear, birthPlace: m.birthPlace });
      }
    }

    const addCelebration = (raw: string | undefined, kind: "birthday" | "anniversary") => {
      const md = parseMonthDay(raw);
      if (!md) return;
      let target = new Date(refYear, md.month - 1, md.day).getTime();
      if (target < refStart) {
        target = new Date(refYear + 1, md.month - 1, md.day).getTime();
      }
      const daysAway = Math.round((target - refStart) / 86_400_000);
      celebrations.push({
        memberId: m.id,
        fullName: m.fullName,
        kind,
        dateLabel: `${monthNames[md.month - 1]} ${md.day}`,
        daysAway
      });
    };

    if (!deceased) {
      addCelebration(m.birthDate, "birthday");
      addCelebration(m.anniversary, "anniversary");
    }
  }

  const sortCounts = (map: Map<string, number>) =>
    Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

  celebrations.sort((a, b) => a.daysAway - b.daysAway);

  const decadeTimeline = Array.from(decades.entries())
    .map(([decade, data]) => ({ decade, ...data }))
    .sort((a, b) => a.decade.localeCompare(b.decade));

  return {
    totalMembers: members.length,
    totalSubTrees: subTrees.length,
    livingCount: members.length - ancestorCount,
    ancestorCount,
    topGams: sortCounts(gamCounts),
    topCities: sortCounts(cityCounts),
    upcomingCelebrations: celebrations.slice(0, 12),
    decadeTimeline
  };
}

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

interface ActionResult {
  members: MemberNode[];
  subTrees: SubTree[];
  createdMemberId?: string;
  createdSubTreeId?: string;
}

/** Applies a change, then works every generation out again from the relationships. */
export function applyProposalAction(
  members: MemberNode[],
  action: ProposalAction,
  actorName: string,
  subTrees: SubTree[] = []
): ActionResult {
  const result = applyAction(members, action, actorName, subTrees);
  return { ...result, members: withDerivedGenerations(result.members) };
}

function applyAction(
  members: MemberNode[],
  action: ProposalAction,
  actorName: string,
  subTrees: SubTree[]
): ActionResult {
  const now = new Date().toISOString();
  let nextMembers = members.map((m) => ({
    ...m,
    parentIds: [...m.parentIds],
    spouseIds: [...m.spouseIds]
  }));
  const nextSubTrees = subTrees.map((st) => ({ ...st }));

  if (action.type === "create_subtree") {
    const { subTree, founderMember, bridgeFromMemberId, relationType } = action.payload;
    const newSubTreeId = subTree.id || makeId("tree");
    let createdMemberId: string | undefined;

    if (founderMember) {
      const newMemberId = founderMember.id || makeId("mem");
      const anchor = bridgeFromMemberId
        ? nextMembers.find((m) => m.id === bridgeFromMemberId)
        : undefined;
      let inferredGen = founderMember.generation || 1;
      if (anchor && relationType) {
        if (relationType === "parent") inferredGen = Math.max(1, anchor.generation - 1);
        else if (relationType === "child") inferredGen = anchor.generation + 1;
        else inferredGen = anchor.generation;
      }

      const created: MemberNode = {
        ...founderMember,
        id: newMemberId,
        subTreeId: newSubTreeId,
        generation: inferredGen,
        parentIds: dedupe(founderMember.parentIds ?? []),
        spouseIds: dedupe(founderMember.spouseIds ?? []),
        updatedAt: now,
        updatedBy: actorName
      };
      nextMembers.push(created);
      createdMemberId = newMemberId;

      if (bridgeFromMemberId && relationType) {
        nextMembers = applyRelationLink(
          nextMembers,
          newMemberId,
          bridgeFromMemberId,
          relationType,
          actorName,
          now
        );
      }
    }

    const parentAnchor = bridgeFromMemberId
      ? nextMembers.find((m) => m.id === bridgeFromMemberId)
      : undefined;

    const createdSubTree: SubTree = {
      ...subTree,
      id: newSubTreeId,
      parentSubTreeId: subTree.parentSubTreeId ?? parentAnchor?.subTreeId ?? nextSubTrees[0]?.id ?? "main",
      bridgeFromMemberId: bridgeFromMemberId ?? subTree.bridgeFromMemberId,
      bridgeToMemberId: createdMemberId ?? subTree.bridgeToMemberId,
      createdAt: now
    };
    nextSubTrees.push(createdSubTree);

    return {
      members: nextMembers,
      subTrees: nextSubTrees,
      createdMemberId,
      createdSubTreeId: newSubTreeId
    };
  }

  if (action.type === "create_member") {
    const { member, linkToMemberId, relationType } = action.payload;
    const newId = member.id || makeId("mem");
    const anchor = linkToMemberId ? nextMembers.find((m) => m.id === linkToMemberId) : undefined;
    let inferredGen = member.generation;
    if (anchor && relationType) {
      if (relationType === "parent") inferredGen = Math.max(1, anchor.generation - 1);
      else if (relationType === "child") inferredGen = anchor.generation + 1;
      else inferredGen = anchor.generation;
    }

    const created: MemberNode = {
      ...member,
      id: newId,
      subTreeId: member.subTreeId || anchor?.subTreeId || nextSubTrees[0]?.id || "main",
      generation: inferredGen,
      parentIds: dedupe(member.parentIds ?? []),
      spouseIds: dedupe(member.spouseIds ?? []),
      updatedAt: now,
      updatedBy: actorName
    };

    nextMembers.push(created);

    if (linkToMemberId && relationType) {
      nextMembers = applyRelationLink(nextMembers, newId, linkToMemberId, relationType, actorName, now);
    }

    return { members: nextMembers, subTrees: nextSubTrees, createdMemberId: newId };
  }

  if (action.type === "update_member") {
    const { memberId, patch } = action.payload;
    nextMembers = nextMembers.map((m) =>
      m.id === memberId
        ? {
            ...m,
            ...patch,
            updatedAt: now,
            updatedBy: actorName
          }
        : m
    );
    return { members: nextMembers, subTrees: nextSubTrees };
  }

  if (action.type === "delete_member") {
    const { memberId } = action.payload;
    nextMembers = nextMembers
      .filter((m) => m.id !== memberId)
      .map((m) => ({
        ...m,
        parentIds: m.parentIds.filter((id) => id !== memberId),
        spouseIds: m.spouseIds.filter((id) => id !== memberId)
      }));
    return { members: nextMembers, subTrees: nextSubTrees };
  }

  if (action.type === "link_relation") {
    const { sourceMemberId, targetMemberId, relationType } = action.payload;
    nextMembers = applyRelationLink(
      nextMembers,
      sourceMemberId,
      targetMemberId,
      relationType,
      actorName,
      now
    );
    return { members: nextMembers, subTrees: nextSubTrees };
  }

  if (action.type === "unlink_relation") {
    const { sourceMemberId, targetMemberId, relationType } = action.payload;
    nextMembers = nextMembers.map((m) => {
      if (relationType === "spouse") {
        if (m.id === sourceMemberId) {
          return { ...m, spouseIds: m.spouseIds.filter((id) => id !== targetMemberId), updatedAt: now, updatedBy: actorName };
        }
        if (m.id === targetMemberId) {
          return { ...m, spouseIds: m.spouseIds.filter((id) => id !== sourceMemberId), updatedAt: now, updatedBy: actorName };
        }
      } else if (relationType === "parent") {
        if (m.id === targetMemberId) {
          return { ...m, parentIds: m.parentIds.filter((id) => id !== sourceMemberId), updatedAt: now, updatedBy: actorName };
        }
      } else if (relationType === "child") {
        if (m.id === sourceMemberId) {
          return { ...m, parentIds: m.parentIds.filter((id) => id !== targetMemberId), updatedAt: now, updatedBy: actorName };
        }
      }
      return m;
    });
    return { members: nextMembers, subTrees: nextSubTrees };
  }

  return { members: nextMembers, subTrees: nextSubTrees };
}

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
      if (m.id === targetId) {
        return { ...m, parentIds: dedupe([...m.parentIds, sourceId]), updatedAt: now, updatedBy: actorName };
      }
    } else if (relationType === "child") {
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
          subTreeId: n.subTreeId || "main",
          fullName: n.fullName,
          gujaratiName: n.gujaratiName,
          nickname: n.nickname,
          gender: n.gender,
          birthDate: n.birthDate,
          birthPlace: n.birthPlace,
          currentCity: n.currentCity,
          deathYear: n.deathYear,
          passedYear: n.passedYear,
          isDeceased: n.isDeceased,
          anniversary: n.anniversary,
          profession: n.profession,
          bio: n.bio,
          avatar: n.avatar,
          photo: n.photo || undefined,
          // generation is left out: it follows from the links, so adding one
          // ancestor would otherwise list the whole family as modified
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
