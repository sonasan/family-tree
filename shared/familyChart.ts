import type { MemberNode, SubTree } from "./types.js";

/**
 * The 2D family chart.
 *
 * People and their parent/spouse links are the stored data. Generations and the
 * 2D arrangement are worked out from those links here, and the 3D village takes
 * its generations and left-to-right order from this chart.
 *
 * The chart follows the usual conventions of printed family trees:
 * - one row per generation, with partners side by side, husband on the left
 * - children hang from their own parents' marriage line, eldest first
 * - a married couple can have both sets of parents above them
 * - lines never cross. Where they would have to, or where a relative belongs to
 *   another family tree, that person's card is repeated under their parents and
 *   their own card points back to it.
 */

export const CARD_W = 212;
export const CARD_H = 56;
/** Centre to centre, for partners and for neighbours who are not a couple */
const PARTNER_STEP = CARD_W + 26;
const NEIGHBOUR_STEP = CARD_W + 44;
const ROW_H = 156;
const TREE_GAP = 130;
const TITLE_H = 60;
/**
 * Going up from a card: its "parents are over there" tab, then marriage lines that
 * pass over other partners, then the lines from parents to children.
 */
const OVER_START = 25;
const OVER_SPACE = 12;
const LANE_START = 44;
const LANE_STEP = 10;
const LANE_SPACE = 40;

/** A pointer from someone's card to their parents, when those are drawn elsewhere */
export interface ParentsElsewhere {
  label: string;
  parents: MemberNode[];
}

export interface ChartNode {
  member: MemberNode;
  subTreeId: string;
  /** Centre of the card */
  x: number;
  /** Top of the card */
  y: number;
  parentsElsewhere: ParentsElsewhere[];
}

/** A second card for someone whose own card is in another place */
export interface ChartRepeat {
  id: string;
  member: MemberNode;
  /** The family tree this copy is drawn in */
  subTreeId: string;
  x: number;
  y: number;
  /** Says where the person's own card is */
  where: string;
}

export interface ChartLink {
  id: string;
  kind: "spouse" | "co-parent" | "child";
  /** One or two parents, or one partner */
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
  /** Everyone, exactly once */
  nodes: ChartNode[];
  nodeById: Map<string, ChartNode>;
  repeats: ChartRepeat[];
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

type Side = "left" | "right";
const opposite = (side: Side): Side => (side === "left" ? "right" : "left");

interface Card {
  key: string;
  member: MemberNode;
  repeat: boolean;
  /** Keys of the parents and partners drawn in the same tree */
  parents: string[];
  spouses: string[];
  /** Parents who are not drawn above this card */
  movedParents: MemberNode[];
  row: number;
  x: number;
}

/** A pair of partners within a household, by position */
interface Union {
  a: number;
  b: number;
  kind: "spouse" | "co-parent";
  /** How far above the cards the line runs when other partners stand in between; 0 if adjacent */
  over: number;
}

/** Partners side by side, nested under the parents of one of them */
interface Household {
  cards: Card[];
  unions: Union[];
  children: Household[];
  parent?: Household;
  /** The card that hangs from `parent` */
  via?: Card;
  /** Children who must stand at the edge so that their in-laws fit beside them */
  edge: Partial<Record<Side, Household>>;
  /** The side on which the other partner's parents stand */
  inLawSide?: Side;
}

/** The second set of parents above a couple */
interface InLaw {
  household: Household;
  card: Card;
  parents: Household;
  kin: number;
  /** Households whose birth order was changed to make room */
  reordered: Household[];
}

/** One set of parents and their children, with the line joining them */
interface Family {
  household: Household;
  parents: Card[];
  children: Card[];
  x: number;
  y: number;
  busY: number;
  minX: number;
  maxX: number;
}

interface TreeDrawing {
  cards: Card[];
  households: Household[];
  families: Family[];
  firstRow: number;
  lastRow: number;
  width: number;
}

/** Leftmost and rightmost card centre in each row */
type Extents = Map<number, [number, number]>;

const widen = (ext: Extents, row: number, min: number, max = min) => {
  const old = ext.get(row);
  ext.set(row, old ? [Math.min(old[0], min), Math.max(old[1], max)] : [min, max]);
};

const addExtents = (into: Extents, from: Extents, dx: number) => {
  for (const [row, [min, max]] of from) widen(into, row, min + dx, max + dx);
};

/** How far `right` must move to stand clear of `left`; -Infinity if they share no row */
const clearance = (left: Extents, right: Extents): number => {
  let dx = Number.NEGATIVE_INFINITY;
  for (const [row, [min]] of right) {
    const other = left.get(row);
    if (other) dx = Math.max(dx, other[1] + NEIGHBOUR_STEP - min);
  }
  return dx;
};

const birthKey = (m: MemberNode) => m.birthDate?.match(/\d{4}.*/)?.[0] ?? "9999";
const unique = <T>(items: T[]) => [...new Set(items)];

/** Puts partners in order, so that as many couples as possible stand next to each other. */
function orderPartners(group: Card[], partners: Map<string, Set<string>>): Card[] {
  if (group.length < 2) return group;
  if (group.length === 2) {
    const [a, b] = group;
    if (a.member.gender === "male" && b.member.gender === "female") return [a, b];
    if (a.member.gender === "female" && b.member.gender === "male") return [b, a];
    return [...group].sort((x, y) => Number(y.parents.length > 0) - Number(x.parents.length > 0));
  }

  // Remarriages: stand along the longest chain of partners, so most couples are adjacent.
  const byKey = new Map(group.map((c) => [c.key, c]));
  const longestFrom = (start: Card): Card[] => {
    const paths = new Map<Card, Card[]>([[start, [start]]]);
    let longest = [start];
    for (const [c, path] of paths) {
      if (path.length > longest.length) longest = path;
      for (const key of partners.get(c.key)!) {
        const next = byKey.get(key)!;
        if (!paths.has(next)) paths.set(next, [...path, next]);
      }
    }
    return longest;
  };
  const chain = longestFrom(longestFrom(group[0]).pop()!);
  if (group.indexOf(chain[0]) > group.indexOf(chain[chain.length - 1])) chain.reverse();
  // Anyone left over follows at the end, in an order that keeps their marriage lines nested.
  const spot = (c: Card) => chain.findIndex((x) => partners.get(c.key)!.has(x.key));
  const rest = group.filter((c) => !chain.includes(c)).map((c) => ({ c, spot: spot(c) }));
  return [...chain, ...rest.sort((x, y) => y.spot - x.spot).map((x) => x.c)];
}

function buildHouseholds(cards: Card[]): { households: Household[]; homeOf: Map<string, Household> } {
  const byKey = new Map(cards.map((c) => [c.key, c]));
  const married = new Map<string, Set<string>>(cards.map((c) => [c.key, new Set<string>()]));
  const partners = new Map<string, Set<string>>(cards.map((c) => [c.key, new Set<string>()]));
  const join = (pairs: Map<string, Set<string>>, a: string, b: string) => {
    pairs.get(a)!.add(b);
    pairs.get(b)!.add(a);
  };
  for (const c of cards) {
    for (const s of c.spouses) {
      join(married, c.key, s);
      join(partners, c.key, s);
    }
    for (const p of c.parents.slice(1)) join(partners, c.parents[0], p);
  }

  const homeOf = new Map<string, Household>();
  const households: Household[] = [];
  for (const c of cards) {
    if (homeOf.has(c.key)) continue;
    const group = new Set([c.key]);
    for (const key of group) for (const p of partners.get(key)!) group.add(p);
    const household: Household = {
      cards: orderPartners([...group].map((k) => byKey.get(k)!), partners),
      unions: [],
      children: [],
      edge: {}
    };
    household.cards.forEach((first, a) =>
      household.cards.forEach((second, b) => {
        if (b <= a || !partners.get(first.key)!.has(second.key)) return;
        household.unions.push({
          a,
          b,
          kind: married.get(first.key)!.has(second.key) ? "spouse" : "co-parent",
          over: 0
        });
      })
    );
    const passing = household.unions.filter((u) => u.b - u.a > 1).sort((x, y) => x.b - y.b);
    const step = Math.min(6, OVER_SPACE / Math.max(1, passing.length - 1));
    passing.forEach((u, i) => (u.over = OVER_START + i * step));
    households.push(household);
    for (const key of group) homeOf.set(key, household);
  }
  return { households, homeOf };
}

/** Where the line to a set of parents' children starts, relative to the top of their cards. */
function descentPoint(h: Household, parents: string[]): { x: number; y: number } {
  const spots = h.cards.flatMap((c, i) => (parents.includes(c.key) ? [i] : []));
  const unions = h.unions.filter((u) => spots.includes(u.a) && spots.includes(u.b));
  const union = unions.find((u) => u.over === 0) ?? unions[0];
  if (!union) return { x: h.cards[spots[0]].x, y: CARD_H };
  return {
    x: h.cards[union.b].x - PARTNER_STEP / 2,
    y: union.over === 0 ? CARD_H / 2 : -union.over
  };
}

const withDescendants = (h: Household): Household[] => [h, ...h.children.flatMap(withDescendants)];
const shift = (h: Household, dx: number) => {
  for (const x of withDescendants(h)) for (const c of x.cards) c.x += dx;
};
const rootOf = (h: Household): Household => (h.parent ? rootOf(h.parent) : h);

/** Draws one family tree, or names a card that has to be repeated for the lines to stay clear. */
function tryDrawing(cards: Card[]): TreeDrawing | { repeat: Card } {
  const { households, homeOf } = buildHouseholds(cards);

  // How much family someone would bring with them, not counting their own household.
  const near = new Map<string, Set<string>>(cards.map((c) => [c.key, new Set<string>()]));
  for (const c of cards) {
    for (const other of [...c.parents, ...c.spouses]) {
      near.get(c.key)!.add(other);
      near.get(other)!.add(c.key);
    }
  }
  const countKin = (card: Card) => {
    const own = homeOf.get(card.key);
    const found = new Set(card.parents);
    for (const key of found) {
      for (const n of near.get(key)!) if (homeOf.get(n) !== own) found.add(n);
    }
    return found.size;
  };

  // 1. Hang every household from one set of parents. A partner's parents are in-laws.
  const inLaws: InLaw[] = [];
  for (const h of households) {
    const born = h.cards.filter((c) => c.parents.length > 0);
    const options = born.map((card) => ({ card, kin: born.length > 1 ? countKin(card) : 0 }));
    options.sort((a, b) => b.kin - a.kin);
    // Another partner's marriage line would cut through the line to this one's parents.
    const passed = born.find((c) => {
      const spot = h.cards.indexOf(c);
      return h.unions.some((u) => u.a < spot && spot < u.b);
    });
    if (passed) return { repeat: passed };
    for (const { card, kin } of options) {
      const parents = homeOf.get(card.parents[0])!;
      for (let above: Household | undefined = parents; above; above = above.parent) {
        if (above === h) return { repeat: card };
      }
      if (h.parent) {
        inLaws.push({ household: h, card, parents, kin, reordered: [] });
      } else {
        h.parent = parents;
        h.via = card;
        parents.children.push(h);
      }
    }
  }
  inLaws.sort((a, b) => a.card.row - b.card.row || b.kin - a.kin);

  // 2. Put couples with in-laws at the edge of their own family, next to the in-laws.
  const canStandAt = (h: Household, side: Side) => {
    for (let x = h; x.parent; x = x.parent) {
      const { edge, children } = x.parent;
      if (edge[side] && edge[side] !== x) return false;
      if (edge[opposite(side)] === x && children.length > 1) return false;
    }
    return true;
  };
  const standAt = (h: Household, side: Side, inLaw: InLaw) => {
    for (let x = h; x.parent; x = x.parent) {
      x.parent.edge[side] = x;
      inLaw.reordered.push(x.parent);
    }
  };
  for (const inLaw of inLaws) {
    const { household: h, card, parents } = inLaw;
    const spot = h.cards.indexOf(card);
    if (spot > 0 && spot < h.cards.length - 1) return { repeat: card };
    let side: Side = spot === 0 ? "left" : "right";
    if (h.cards.length === 2 && !canStandAt(h, side) && canStandAt(h, opposite(side))) {
      h.cards.reverse();
      side = opposite(side);
    }
    if (!canStandAt(h, side) || !canStandAt(parents, opposite(side))) return { repeat: card };
    h.inLawSide = side;
    standAt(h, side, inLaw);
    standAt(parents, opposite(side), inLaw);
  }

  // 3. Children stand eldest first, grouped by which of the partners are their parents.
  for (const h of households) {
    const sortKey = (child: Household): [number, number, string] => {
      const edge = h.edge.left === child ? -1 : h.edge.right === child ? 1 : 0;
      const spots = child.via!.parents.map((p) => h.cards.findIndex((c) => c.key === p));
      return [edge, spots.reduce((a, b) => a + b, 0) / spots.length, birthKey(child.via!.member)];
    };
    const keys = new Map(h.children.map((c) => [c, sortKey(c)]));
    h.children.sort((a, b) => {
      const [edgeA, spotA, bornA] = keys.get(a)!;
      const [edgeB, spotB, bornB] = keys.get(b)!;
      return edgeA - edgeB || spotA - spotB || bornA.localeCompare(bornB);
    });
  }

  // Contradictory links can leave partners on different rows, or a child level with
  // a parent. Keep the drawing readable anyway.
  const settleRows = (h: Household, above: number) => {
    const row = Math.max(above + 1, ...h.cards.map((c) => c.row));
    for (const c of h.cards) c.row = row;
    for (const child of h.children) settleRows(child, row);
  };
  for (const h of households) if (!h.parent) settleRows(h, 0);

  // 4. Pack each tree of descendants, with parents centred over their children.
  const place = (h: Household): Extents => {
    const ext: Extents = new Map();
    for (const child of h.children) {
      const childExt = place(child);
      for (let row = h.cards[0].row + 1; row < child.via!.row; row++) widen(childExt, row, child.via!.x);
      const dx = clearance(ext, childExt);
      const move = Number.isFinite(dx) ? dx : 0;
      shift(child, move);
      addExtents(ext, childExt, move);
    }
    h.cards.forEach((c, i) => (c.x = i * PARTNER_STEP));
    if (h.children.length > 0) {
      const first = h.children[0];
      const last = h.children[h.children.length - 1];
      let target = (first.via!.x + last.via!.x) / 2;
      // An only child with in-laws: leave room for both sets of parents.
      if (first === last && first.inLawSide) {
        target += (first.inLawSide === "left" ? 1 : -1) * (PARTNER_STEP / 2);
      }
      const starts = h.children.map((c) => descentPoint(h, c.via!.parents).x);
      const dx = target - (Math.min(...starts) + Math.max(...starts)) / 2;
      for (const c of h.cards) c.x += dx;
    }
    for (const c of h.cards) widen(ext, c.row, c.x);
    return ext;
  };

  interface Block {
    roots: Household[];
    ext: Extents;
  }
  const blockOf = new Map<Household, Block>();
  for (const h of households) if (!h.parent) blockOf.set(h, { roots: [h], ext: place(h) });

  // 5. Bring each set of in-laws alongside the couple.
  for (const { household: h, card, parents } of inLaws) {
    const block = blockOf.get(rootOf(h))!;
    const joining = blockOf.get(rootOf(parents))!;
    if (block === joining) return { repeat: card }; // the couple were already related
    const over = card.x - descentPoint(parents, card.parents).x;
    const dx =
      h.inLawSide === "right"
        ? Math.max(over, clearance(block.ext, joining.ext))
        : Math.min(over, -clearance(joining.ext, block.ext));
    for (const r of joining.roots) {
      shift(r, dx);
      block.roots.push(r);
      blockOf.set(r, block);
    }
    addExtents(block.ext, joining.ext, dx);
  }

  // 6. Centre an only child's couple between the two sets of parents, if there is room.
  for (const { household: h, card, parents } of inLaws) {
    if (h.parent!.children.length > 1 || h.cards.length !== 2) continue;
    const ownX = descentPoint(h.parent!, h.via!.parents).x;
    const inLawX = descentPoint(parents, card.parents).x;
    let dx = (ownX + inLawX - h.cards[0].x - h.cards[1].x) / 2;
    const moving = new Set(withDescendants(h));
    const others = blockOf.get(rootOf(h))!.roots.flatMap(withDescendants).filter((x) => !moving.has(x));
    for (const c of [...moving].flatMap((x) => x.cards)) {
      for (const o of others.flatMap((x) => x.cards)) {
        if (o.row !== c.row) continue;
        if (o.x > c.x) dx = Math.min(dx, Math.max(0, o.x - c.x - NEIGHBOUR_STEP));
        else dx = Math.max(dx, Math.min(0, o.x - c.x + NEIGHBOUR_STEP));
      }
    }
    shift(h, dx);
  }

  // 7. Families with no link to each other stand side by side.
  let left = 0;
  for (const block of new Set(blockOf.values())) {
    const xs = block.roots.flatMap(withDescendants).flatMap((h) => h.cards.map((c) => c.x));
    const dx = left + CARD_W / 2 - Math.min(...xs);
    for (const r of block.roots) shift(r, dx);
    left = Math.max(...xs) + dx + CARD_W / 2 + (NEIGHBOUR_STEP - CARD_W) * 1.5;
  }

  const rows = cards.map((c) => c.row);
  const firstRow = rows.length ? Math.min(...rows) : 1;
  const families = drawFamilies(cards, homeOf, firstRow);
  for (const clash of findClashes(families, cards, firstRow)) {
    const moved = (i: InLaw) =>
      clash.families.some((f) => f.household === i.parents && f.children.includes(i.card));
    const reordered = (i: InLaw) => clash.families.some((f) => i.reordered.includes(f.household));
    // Least family first, so that the smaller move is made.
    const lastFirst = [...inLaws].reverse();
    const culprit = lastFirst.find(moved) ?? lastFirst.find(reordered);
    if (culprit) return { repeat: culprit.card };
    if (clash.skips) return { repeat: clash.skips };
  }

  return {
    cards,
    households,
    families,
    firstRow,
    lastRow: rows.length ? Math.max(...rows) : 1,
    width: cards.length ? Math.max(...cards.map((c) => c.x)) + CARD_W / 2 : 0
  };
}

/** Works out the parent-to-children lines, giving neighbouring families separate lanes. */
function drawFamilies(cards: Card[], homeOf: Map<string, Household>, firstRow: number): Family[] {
  const top = (row: number) => (row - firstRow) * ROW_H;
  const found = new Map<string, Family>();
  for (const child of cards) {
    if (child.parents.length === 0) continue;
    const key = [...child.parents].sort().join("+");
    const household = homeOf.get(child.parents[0])!;
    let family = found.get(key);
    if (!family) {
      const parents = household.cards.filter((c) => child.parents.includes(c.key));
      const start = descentPoint(household, child.parents);
      const y = top(parents[0].row) + start.y;
      family = { household, parents, children: [], x: start.x, y, busY: 0, minX: start.x, maxX: start.x };
      found.set(key, family);
    }
    family.children.push(child);
    family.minX = Math.min(family.minX, child.x);
    family.maxX = Math.max(family.maxX, child.x);
  }

  const gaps = new Map<number, Family[]>();
  for (const f of found.values()) {
    const row = f.parents[0].row;
    gaps.set(row, [...(gaps.get(row) ?? []), f]);
  }
  for (const [row, gap] of gaps) {
    const touching = (f: Family, g: Family) => f.minX <= g.maxX + 8 && g.minX <= f.maxX + 8;
    const inside = (x: number, f: Family) => x > f.minX && x < f.maxX;
    /** Lines crossed if f's horizontal line runs below g's */
    const costBelow = (f: Family, g: Family) =>
      Number(inside(f.x, g)) + g.children.filter((c) => inside(c.x, f)).length;
    const lane = new Map<Family, number>();
    const waiting = gap.sort((a, b) => a.minX - b.minX);
    while (waiting.length > 0) {
      let pick = 0;
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < waiting.length && best > 0; i++) {
        const f = waiting[i];
        const cost = waiting.reduce((n, g) => (g !== f && touching(f, g) ? n + costBelow(f, g) : n), 0);
        if (cost < best) [pick, best] = [i, cost];
      }
      const [f] = waiting.splice(pick, 1);
      const below = [...lane].filter(([g]) => touching(f, g)).map(([, n]) => n);
      lane.set(f, below.length ? Math.max(...below) + 1 : 0);
    }
    const step = Math.min(LANE_STEP, LANE_SPACE / Math.max(1, ...lane.values()));
    for (const [f, n] of lane) f.busY = top(row + 1) - LANE_START - n * step;
  }
  return [...found.values()];
}

interface Clash {
  families: Family[];
  /** The child whose line skips a generation, if that is the line in the way */
  skips?: Card;
}

/** Finds families whose lines cross, and lines that run through a card or between partners. */
function findClashes(families: Family[], cards: Card[], firstRow: number): Clash[] {
  const top = (row: number) => (row - firstRow) * ROW_H;
  const clashes: Clash[] = [];
  const uprights = families.map((f) => [
    { x: f.x, from: f.y, to: f.busY, skips: undefined },
    ...f.children.map((c) => ({
      x: c.x,
      from: f.busY,
      to: top(c.row),
      skips: c.row > f.parents[0].row + 1 ? c : undefined
    }))
  ]);
  families.forEach((g, i) => {
    for (const f of families) {
      if (g === f || g.minX > f.maxX || g.maxX < f.minX) continue;
      for (const u of uprights[i]) {
        if (u.x > f.minX + 1 && u.x < f.maxX - 1 && u.from < f.busY && f.busY < u.to) {
          clashes.push({ families: [f, g], skips: u.skips });
        }
      }
    }
    for (const u of uprights[i]) {
      if (!u.skips) continue;
      const hit = cards.some(
        (c) => Math.abs(c.x - u.x) <= PARTNER_STEP / 2 && top(c.row) > u.from && top(c.row) + CARD_H < u.to
      );
      if (hit) clashes.push({ families: [g], skips: u.skips });
    }
  });
  return clashes;
}

function drawTree(initial: Card[]): TreeDrawing {
  let cards = initial;
  for (;;) {
    const drawing = tryDrawing(cards);
    if (!("repeat" in drawing)) return drawing;
    // Cut the card loose from its parents and hang a copy from them instead.
    const { repeat: card } = drawing;
    const byKey = new Map(cards.map((c) => [c.key, c]));
    const parents = card.parents.map((p) => byKey.get(p)!);
    const copy: Card = {
      ...card,
      key: `${card.key}~copy`,
      repeat: true,
      spouses: [],
      movedParents: [],
      row: Math.max(...parents.map((p) => p.row)) + 1
    };
    const freed: Card = {
      ...card,
      parents: [],
      movedParents: [...card.movedParents, ...parents.map((p) => p.member)]
    };
    cards = [...cards.map((c) => (c === card ? freed : c)), copy];
  }
}

export function computeFamilyChart(members: MemberNode[], subTrees: SubTree[]): FamilyChart {
  const nodes: ChartNode[] = [];
  const nodeById = new Map<string, ChartNode>();
  const repeats: ChartRepeat[] = [];
  const links: ChartLink[] = [];
  const trees: ChartTree[] = [];
  if (subTrees.length === 0) return { nodes, nodeById, repeats, links, trees, width: 0, height: 0 };

  const gens = deriveGenerations(members);
  const byId = new Map(members.map((m) => [m.id, m]));
  const treeById = new Map(subTrees.map((s) => [s.id, s]));
  const treeOf = (m: MemberNode): SubTree => treeById.get(m.subTreeId ?? "") ?? subTrees[0];
  const known = (ids: string[], self: string) =>
    unique(ids).flatMap((id) => (id !== self && byId.has(id) ? [byId.get(id)!] : []));
  const childrenOf = new Map<string, MemberNode[]>();
  const spousesOf = new Map<string, MemberNode[]>();
  const push = (map: Map<string, MemberNode[]>, key: string, m: MemberNode) =>
    map.set(key, [...(map.get(key) ?? []), m]);
  for (const m of members) {
    for (const p of known(m.parentIds, m.id)) push(childrenOf, p.id, m);
    for (const s of known(m.spouseIds, m.id)) {
      push(spousesOf, m.id, s);
      push(spousesOf, s.id, m);
    }
  }

  const drawings = subTrees.map((subTree) => {
    const own = members.filter((m) => treeOf(m) === subTree);
    // Partners and children from other trees are shown here too, as repeated cards.
    const shown = new Map(own.map((m) => [m.id, m]));
    for (const m of own) {
      for (const r of [...(spousesOf.get(m.id) ?? []), ...(childrenOf.get(m.id) ?? [])]) shown.set(r.id, r);
    }
    const cards = [...shown.values()].map((m): Card => {
      const parents = known(m.parentIds, m.id);
      const repeat = treeOf(m) !== subTree;
      return {
        key: m.id,
        member: m,
        repeat,
        parents: parents.filter((p) => shown.has(p.id)).map((p) => p.id),
        spouses: known(m.spouseIds, m.id).filter((s) => shown.has(s.id)).map((s) => s.id),
        movedParents: repeat ? [] : parents.filter((p) => !shown.has(p.id)),
        row: gens.get(m.id)!,
        x: 0
      };
    });
    const drawing = drawTree(cards);
    return { subTree, memberCount: own.length, drawing, width: Math.max(360, drawing.width) };
  });

  // A few trees sit side by side; a large samaj wraps onto several shelves.
  const rowCount = (d: TreeDrawing) => d.lastRow - d.firstRow + 1;
  const area = drawings.reduce(
    (sum, d) => sum + (d.width + TREE_GAP) * (rowCount(d.drawing) * ROW_H + TITLE_H),
    0
  );
  const shelfWidth =
    drawings.length <= 3
      ? Number.POSITIVE_INFINITY
      : Math.max(...drawings.map((d) => d.width), Math.sqrt(area * 1.9));
  const shelves: (typeof drawings)[] = [[]];
  let used = 0;
  for (const d of drawings) {
    if (used > 0 && used + d.width > shelfWidth) {
      shelves.push([]);
      used = 0;
    }
    shelves[shelves.length - 1].push(d);
    used += d.width + TREE_GAP;
  }

  let shelfY = 0;
  let chartWidth = 0;
  for (const shelf of shelves) {
    const firstRow = Math.min(...shelf.map((d) => d.drawing.firstRow));
    const lastRow = Math.max(...shelf.map((d) => d.drawing.lastRow));
    const rowY = (row: number) => shelfY + TITLE_H + (row - firstRow) * ROW_H;
    let x = 0;
    for (const { subTree, memberCount, drawing, width } of shelf) {
      const dx = x + (width - drawing.width) / 2;
      const partnerOf = (m: MemberNode) =>
        (spousesOf.get(m.id) ?? []).find((s) => treeOf(s) === subTree)?.fullName;
      for (const c of drawing.cards) {
        const at = { member: c.member, subTreeId: subTree.id, x: c.x + dx, y: rowY(c.row) };
        if (c.repeat) {
          const home = treeOf(c.member);
          const partner = partnerOf(c.member);
          const where = home !== subTree ? `In ${home.name}` : partner ? `Beside ${partner}` : "Also shown above";
          repeats.push({ ...at, id: `${subTree.id}:${c.key}`, where });
          continue;
        }
        const groups = new Map<string, MemberNode[]>();
        for (const p of c.movedParents) push(groups, treeOf(p).id, p);
        const parentsElsewhere = [...groups].map(([treeId, parents]) => ({
          label: treeId === subTree.id ? parents[0].fullName : treeById.get(treeId)!.name,
          parents
        }));
        const node: ChartNode = { ...at, parentsElsewhere };
        nodes.push(node);
        nodeById.set(c.member.id, node);
      }
      links.push(...drawLinks(drawing, subTree.id, dx, rowY(drawing.firstRow)));
      const top = rowY(drawing.firstRow) - TITLE_H;
      trees.push({
        subTree,
        memberCount,
        x,
        y: top,
        width,
        height: rowY(drawing.lastRow) + CARD_H + 24 - top
      });
      x += width + TREE_GAP;
    }
    chartWidth = Math.max(chartWidth, x - TREE_GAP);
    shelfY = rowY(lastRow) + CARD_H + TREE_GAP;
  }

  return { nodes, nodeById, repeats, links, trees, width: chartWidth, height: shelfY - TREE_GAP };
}

function drawLinks(drawing: TreeDrawing, treeId: string, dx: number, dy: number): ChartLink[] {
  const links: ChartLink[] = [];
  const top = (c: Card) => dy + (c.row - drawing.firstRow) * ROW_H;
  for (const h of drawing.households) {
    for (const u of h.unions) {
      const a = h.cards[u.a];
      const b = h.cards[u.b];
      const x1 = a.x + dx;
      const x2 = b.x + dx;
      links.push({
        id: `${treeId}:${u.kind}:${a.key}|${b.key}`,
        kind: u.kind,
        fromIds: [a.member.id],
        toId: b.member.id,
        path:
          u.over === 0
            ? `M${x1 + CARD_W / 2} ${top(a) + CARD_H / 2} L${x2 - CARD_W / 2} ${top(b) + CARD_H / 2}`
            : `M${x1 + 65 - u.over} ${top(a)} V${top(a) - u.over} H${x2 - 20} V${top(b)}`
      });
    }
  }
  for (const f of drawing.families) {
    for (const c of f.children) {
      links.push({
        id: `${treeId}:child:${f.parents.map((p) => p.key).join("+")}>${c.key}`,
        kind: "child",
        fromIds: f.parents.map((p) => p.member.id),
        toId: c.member.id,
        path: `M${f.x + dx} ${f.y + dy} V${f.busY + dy} H${c.x + dx} V${top(c)}`
      });
    }
  }
  return links;
}
