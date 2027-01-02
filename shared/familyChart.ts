import type { MemberNode, SubTree } from "./types.js";

/**
 * The 2D family chart.
 *
 * People and their parent/spouse links are the stored data. Generations and the
 * 2D arrangement are worked out from those links here, and the 3D village takes
 * its generations and left-to-right order from this chart.
 */

export const CARD_W = 184;
export const CARD_H = 56;
const CARD_GAP = 26;
const ROW_H = 148;
const TREE_GAP = 130;
const TITLE_H = 60;
const BUS_LANES = 6;

export interface ChartNode {
  member: MemberNode;
  subTreeId: string;
  /** Centre of the card */
  x: number;
  /** Top of the card */
  y: number;
}

export interface ChartLink {
  id: string;
  kind: "spouse" | "co-parent" | "child";
  /** True when the link joins two different family trees */
  crossTree: boolean;
  /** One or two parents, or one spouse */
  fromIds: string[];
  toId: string;
  path: string;
}

export interface ChartTree {
  subTree: SubTree;
  memberCount: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FamilyChart {
  nodes: ChartNode[];
  nodeById: Map<string, ChartNode>;
  links: ChartLink[];
  trees: ChartTree[];
  width: number;
  height: number;
}

/** True if anyone is recorded as their own ancestor. */
export function hasAncestryCycle(members: MemberNode[]): boolean {
  const ids = new Set(members.map((m) => m.id));
  const childrenOf = new Map<string, string[]>();
  const waitingOn = new Map<string, number>();
  for (const m of members) {
    const parents = m.parentIds.filter((p) => ids.has(p));
    waitingOn.set(m.id, parents.length);
    for (const p of parents) childrenOf.set(p, [...(childrenOf.get(p) ?? []), m.id]);
  }
  const ready = members.filter((m) => waitingOn.get(m.id) === 0).map((m) => m.id);
  let resolved = 0;
  while (ready.length > 0) {
    const id = ready.pop()!;
    resolved++;
    for (const child of childrenOf.get(id) ?? []) {
      const left = waitingOn.get(child)! - 1;
      waitingOn.set(child, left);
      if (left === 0) ready.push(child);
    }
  }
  return resolved < members.length;
}

/**
 * Works out every generation from the relationships: children sit below all their
 * parents, spouses share a row, and the eldest row of each connected family is 1.
 * People with no links yet keep the generation they were given.
 */
export function deriveGenerations(members: MemberNode[]): Map<string, number> {
  const ids = new Set(members.map((m) => m.id));
  const neighbours = new Map<string, { id: string; step: number }[]>();
  for (const m of members) neighbours.set(m.id, []);
  for (const m of members) {
    for (const p of m.parentIds) {
      if (!ids.has(p)) continue;
      neighbours.get(m.id)!.push({ id: p, step: -1 });
      neighbours.get(p)!.push({ id: m.id, step: 1 });
    }
    for (const s of m.spouseIds) {
      if (!ids.has(s)) continue;
      neighbours.get(m.id)!.push({ id: s, step: 0 });
      neighbours.get(s)!.push({ id: m.id, step: 0 });
    }
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const result = new Map<string, number>();

  for (const start of members) {
    if (result.has(start.id)) continue;
    if (neighbours.get(start.id)!.length === 0) {
      result.set(start.id, Math.max(1, start.generation || 1));
      continue;
    }

    // Walk the connected family, counting generations up and down from the start.
    const gen = new Map<string, number>([[start.id, 0]]);
    const component = [start.id];
    for (let i = 0; i < component.length; i++) {
      const here = gen.get(component[i])!;
      for (const n of neighbours.get(component[i])!) {
        if (gen.has(n.id)) continue;
        gen.set(n.id, here + n.step);
        component.push(n.id);
      }
    }

    // Marriages across generations can disagree, so push people down until all
    // links hold. Contradictory data never settles; keep the first walk then.
    const settled = new Map(gen);
    let changed = true;
    for (let pass = 0; changed && pass <= component.length; pass++) {
      changed = false;
      for (const id of component) {
        for (const n of neighbours.get(id)!) {
          if (n.step < 0) continue;
          const needed = settled.get(id)! + n.step;
          if (settled.get(n.id)! < needed) {
            settled.set(n.id, needed);
            changed = true;
          }
        }
      }
    }
    const final = changed ? gen : settled;
    const top = Math.min(...component.map((id) => final.get(id)!));
    for (const id of component) result.set(byId.get(id)!.id, final.get(id)! - top + 1);
  }
  return result;
}

export function withDerivedGenerations(members: MemberNode[]): MemberNode[] {
  const gens = deriveGenerations(members);
  return members.map((m) => {
    const generation = gens.get(m.id)!;
    return generation === m.generation ? m : { ...m, generation };
  });
}

interface Household {
  members: MemberNode[];
  children: Household[];
  width: number;
}

const birthKey = (m: MemberNode) => m.birthDate?.match(/\d{4}.*/)?.[0] ?? "9999";

/** Groups one tree into households (partners side by side) nested under their parents. */
function buildHouseholds(treeMembers: MemberNode[]): Household[] {
  const byId = new Map(treeMembers.map((m) => [m.id, m]));
  const partners = new Map<string, Set<string>>(treeMembers.map((m) => [m.id, new Set<string>()]));
  const join = (a: string, b: string) => {
    if (a === b || !byId.has(a) || !byId.has(b)) return;
    partners.get(a)!.add(b);
    partners.get(b)!.add(a);
  };
  for (const m of treeMembers) {
    for (const s of m.spouseIds) join(m.id, s);
    const local = m.parentIds.filter((p) => byId.has(p));
    for (let i = 1; i < local.length; i++) join(local[0], local[i]);
  }
  const hasLocalParent = (m: MemberNode) => m.parentIds.some((p) => byId.has(p));

  const householdOf = new Map<string, Household>();
  const households: Household[] = [];
  for (const m of treeMembers) {
    if (householdOf.has(m.id)) continue;
    const group = [m.id];
    const seen = new Set(group);
    for (let i = 0; i < group.length; i++) {
      for (const p of partners.get(group[i])!) {
        if (!seen.has(p)) {
          seen.add(p);
          group.push(p);
        }
      }
    }
    let ordered = group.map((id) => byId.get(id)!);
    if (ordered.length === 2) {
      ordered.sort((a, b) => Number(hasLocalParent(b)) - Number(hasLocalParent(a)));
    } else if (ordered.length > 2) {
      // Someone who married more than once sits between their partners.
      const hub = ordered.reduce((best, x) =>
        partners.get(x.id)!.size > partners.get(best.id)!.size ? x : best
      );
      const rest = ordered.filter((x) => x !== hub);
      ordered = [rest[0], hub, ...rest.slice(1)];
    }
    const household: Household = { members: ordered, children: [], width: 0 };
    households.push(household);
    for (const x of ordered) householdOf.set(x.id, household);
  }

  const parentOf = new Map<Household, Household>();
  for (const h of households) {
    for (const m of h.members) {
      const parentId = m.parentIds.find((p) => byId.has(p));
      const parent = parentId ? householdOf.get(parentId) : undefined;
      if (!parent || parent === h) continue;
      let above: Household | undefined = parent;
      while (above && above !== h) above = parentOf.get(above);
      if (above === h) continue;
      parentOf.set(h, parent);
      parent.children.push(h);
      break;
    }
  }

  const childKey = (parent: Household, h: Household): [number, string] => {
    const ids = parent.members.map((m) => m.id);
    const child = h.members.find((m) => m.parentIds.some((p) => ids.includes(p)))!;
    const spots = child.parentIds.map((p) => ids.indexOf(p)).filter((i) => i >= 0);
    return [spots.reduce((a, b) => a + b, 0) / spots.length, birthKey(child)];
  };
  for (const h of households) {
    h.children.sort((a, b) => {
      const [sa, ba] = childKey(h, a);
      const [sb, bb] = childKey(h, b);
      return sa - sb || ba.localeCompare(bb);
    });
  }

  const measure = (h: Household): number => {
    const own = h.members.length * (CARD_W + CARD_GAP);
    h.width = Math.max(own, h.children.reduce((sum, c) => sum + measure(c), 0));
    return h.width;
  };
  const roots = households.filter((h) => !parentOf.has(h));
  roots.forEach(measure);
  return roots;
}

export function computeFamilyChart(members: MemberNode[], subTrees: SubTree[]): FamilyChart {
  const nodes: ChartNode[] = [];
  const nodeById = new Map<string, ChartNode>();
  const trees: ChartTree[] = [];
  if (subTrees.length === 0) return { nodes, nodeById, links: [], trees, width: 0, height: 0 };

  const gens = deriveGenerations(members);
  const treeIds = new Set(subTrees.map((s) => s.id));
  const treeOf = (m: MemberNode) =>
    m.subTreeId && treeIds.has(m.subTreeId) ? m.subTreeId : subTrees[0].id;

  const locals = subTrees.map((subTree) => {
    const own = members.filter((m) => treeOf(m) === subTree.id);
    const roots = buildHouseholds(own);
    const rows = own.map((m) => gens.get(m.id)!);
    return {
      subTree,
      own,
      roots,
      minGen: rows.length ? Math.min(...rows) : 1,
      maxGen: rows.length ? Math.max(...rows) : 1,
      width: Math.max(360, roots.reduce((sum, r) => sum + r.width, 0))
    };
  });

  // A few trees sit side by side; a large samaj wraps onto several shelves.
  const area = locals.reduce((s, l) => s + (l.width + TREE_GAP) * (l.maxGen * ROW_H + TITLE_H), 0);
  const shelfWidth =
    locals.length <= 3
      ? Number.POSITIVE_INFINITY
      : Math.max(...locals.map((l) => l.width), Math.sqrt(area * 1.9));
  const shelves: (typeof locals)[] = [[]];
  let used = 0;
  for (const l of locals) {
    if (used > 0 && used + l.width > shelfWidth) {
      shelves.push([]);
      used = 0;
    }
    shelves[shelves.length - 1].push(l);
    used += l.width + TREE_GAP;
  }

  let shelfY = 0;
  let chartWidth = 0;
  for (const shelf of shelves) {
    const firstGen = Math.min(...shelf.map((l) => l.minGen));
    const lastGen = Math.max(...shelf.map((l) => l.maxGen));
    const rowY = (gen: number) => shelfY + TITLE_H + (gen - firstGen) * ROW_H;
    let x = 0;
    for (const l of shelf) {
      const place = (h: Household, left: number) => {
        const own = h.members.length * (CARD_W + CARD_GAP);
        h.members.forEach((member, i) => {
          const node: ChartNode = {
            member,
            subTreeId: l.subTree.id,
            x: left + (h.width - own) / 2 + (i + 0.5) * (CARD_W + CARD_GAP),
            y: rowY(gens.get(member.id)!)
          };
          nodes.push(node);
          nodeById.set(member.id, node);
        });
        const below = h.children.reduce((sum, c) => sum + c.width, 0);
        let childLeft = left + (h.width - below) / 2;
        for (const c of h.children) {
          place(c, childLeft);
          childLeft += c.width;
        }
      };
      let left = x;
      for (const r of l.roots) {
        place(r, left);
        left += r.width;
      }
      const top = rowY(l.minGen) - TITLE_H;
      trees.push({
        subTree: l.subTree,
        memberCount: l.own.length,
        x,
        y: top,
        width: l.width,
        height: rowY(l.maxGen) + CARD_H + 24 - top
      });
      x += l.width + TREE_GAP;
    }
    chartWidth = Math.max(chartWidth, x - TREE_GAP);
    shelfY = rowY(lastGen) + CARD_H + TREE_GAP;
  }

  return {
    nodes,
    nodeById,
    links: buildLinks(members, nodeById),
    trees,
    width: chartWidth,
    height: shelfY - TREE_GAP
  };
}

function buildLinks(members: MemberNode[], nodeById: Map<string, ChartNode>): ChartLink[] {
  const links: ChartLink[] = [];
  const pairs = new Set<string>();

  const addPair = (a: ChartNode, b: ChartNode, kind: "spouse" | "co-parent") => {
    const key = [a.member.id, b.member.id].sort().join("|");
    if (pairs.has(key)) return;
    pairs.add(key);
    const [l, r] = a.x <= b.x ? [a, b] : [b, a];
    const crossTree = a.subTreeId !== b.subTreeId;
    const y1 = l.y + CARD_H / 2;
    const y2 = r.y + CARD_H / 2;
    const x1 = l.x + CARD_W / 2;
    const x2 = r.x - CARD_W / 2;
    links.push({
      id: `${kind}:${key}`,
      kind,
      crossTree,
      fromIds: [l.member.id],
      toId: r.member.id,
      path: crossTree
        ? `M${x1} ${y1} C${x1 + 60} ${y1} ${x2 - 60} ${y2} ${x2} ${y2}`
        : `M${x1} ${y1} L${x2} ${y2}`
    });
  };

  for (const m of members) {
    for (const s of m.spouseIds) {
      const a = nodeById.get(m.id);
      const b = nodeById.get(s);
      if (a && b) addPair(a, b, "spouse");
    }
  }

  interface Family {
    id: string;
    parents: ChartNode[];
    children: ChartNode[];
    fromX: number;
    fromY: number;
  }
  const families = new Map<string, Family>();
  for (const m of members) {
    const child = nodeById.get(m.id);
    if (!child) continue;
    const parents = m.parentIds.map((p) => nodeById.get(p)).filter((p): p is ChartNode => !!p);
    for (const treeId of new Set(parents.map((p) => p.subTreeId))) {
      const group = parents.filter((p) => p.subTreeId === treeId);
      const fromX = group.reduce((s, p) => s + p.x, 0) / group.length;
      const lowest = Math.max(...group.map((p) => p.y));
      const fromY = group.length > 1 ? lowest + CARD_H / 2 : lowest + CARD_H;
      const key = group.map((p) => p.member.id).sort().join("+");
      if (treeId !== child.subTreeId) {
        links.push({
          id: `child:${key}>${m.id}`,
          kind: "child",
          crossTree: true,
          fromIds: group.map((p) => p.member.id),
          toId: m.id,
          path: `M${fromX} ${fromY} C${fromX} ${fromY + 90} ${child.x} ${child.y - 70} ${child.x} ${child.y}`
        });
        continue;
      }
      for (let i = 1; i < group.length; i++) addPair(group[0], group[i], "co-parent");
      // Siblings from a cross-generation marriage can land on different rows.
      const familyKey = `${key}@${child.y}`;
      const family = families.get(familyKey) ?? { id: key, parents: group, children: [], fromX, fromY };
      family.children.push(child);
      families.set(familyKey, family);
    }
  }

  // Give overlapping families in the same gap their own lane so lines never merge.
  const lanes = new Map<number, number[]>();
  const spanOf = (f: Family) => {
    const xs = [f.fromX, ...f.children.map((c) => c.x)];
    return [Math.min(...xs), Math.max(...xs)];
  };
  for (const f of [...families.values()].sort((a, b) => spanOf(a)[0] - spanOf(b)[0])) {
    const childY = f.children[0].y;
    const [minX, maxX] = spanOf(f);
    const ends = lanes.get(childY) ?? [];
    lanes.set(childY, ends);
    let lane = ends.findIndex((end) => end < minX - 8);
    if (lane < 0) lane = ends.length;
    ends[lane] = maxX;
    const busY = childY - 20 - (lane % BUS_LANES) * 10;
    for (const c of f.children) {
      links.push({
        id: `child:${f.id}>${c.member.id}`,
        kind: "child",
        crossTree: false,
        fromIds: f.parents.map((p) => p.member.id),
        toId: c.member.id,
        path: `M${f.fromX} ${f.fromY} V${busY} H${c.x} V${c.y}`
      });
    }
  }
  return links;
}
