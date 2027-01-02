import { describe, expect, it } from "vitest";
import {
  CARD_H,
  CARD_W,
  computeFamilyChart,
  deriveGenerations,
  hasAncestryCycle,
  type FamilyChart
} from "../shared/familyChart.js";
import { applyProposalAction, computeMemberDiff, computeTreeLayout } from "../shared/genealogy.js";
import type { MemberNode, SubTree } from "../shared/types.js";
import { createSeedFamily } from "../server/seed.js";
import { createSuperFamilySeed } from "../server/superSeed.js";

const person = (id: string, parentIds: string[] = [], spouseIds: string[] = []): MemberNode => ({
  id,
  subTreeId: "main",
  fullName: id,
  generation: 1,
  avatarColor: "#000",
  parentIds,
  spouseIds,
  updatedAt: "",
  updatedBy: ""
});
const main: SubTree = { id: "main", name: "Main", ancestralGam: "", accentColor: "#000", createdAt: "" };

/** Splits the drawn paths into straight lines and returns every place where two families' lines cross. */
function crossings(chart: FamilyChart): string[] {
  const lines = chart.links.flatMap((link) => {
    const owner = link.kind === "child" ? link.id.split(">")[0] : link.id;
    let x = 0;
    let y = 0;
    return [...link.path.matchAll(/([MLHV])(-?[\d.]+)(?: (-?[\d.]+))?/g)].flatMap(([, cmd, a, b]) => {
      const from = { x, y };
      if (cmd !== "V") x = Number(a);
      if (cmd === "V") y = Number(a);
      else if (cmd !== "H") y = Number(b);
      return cmd === "M" ? [] : [{ owner, x1: from.x, y1: from.y, x2: x, y2: y }];
    });
  });
  const within = (v: number, a: number, b: number) => v > Math.min(a, b) + 0.5 && v < Math.max(a, b) - 0.5;
  const found: string[] = [];
  for (const h of lines.filter((l) => l.y1 === l.y2)) {
    for (const v of lines.filter((l) => l.x1 === l.x2 && l.owner !== h.owner)) {
      if (within(v.x1, h.x1, h.x2) && within(h.y1, v.y1, v.y2)) found.push(`${h.owner} x ${v.owner}`);
    }
  }
  return found;
}

/** Every recorded parent must be joined to their child by a line somewhere in the chart. */
function missingParentLines(chart: FamilyChart, members: MemberNode[]): string[] {
  const drawn = new Set(
    chart.links.filter((l) => l.kind === "child").flatMap((l) => l.fromIds.map((p) => `${p}>${l.toId}`))
  );
  return members.flatMap((m) => m.parentIds.map((p) => `${p}>${m.id}`)).filter((k) => !drawn.has(k));
}

describe("2D family chart", () => {
  for (const fam of [createSeedFamily(), createSuperFamilySeed()]) {
    it(`${fam.code}: derived generations match the recorded ones`, () => {
      const gens = deriveGenerations(fam.members);
      const wrong = fam.members.filter((m) => gens.get(m.id) !== m.generation);
      expect(wrong.map((m) => m.fullName)).toEqual([]);
    });

    it(`${fam.code}: places everyone once, with no overlapping cards`, () => {
      const chart = computeFamilyChart(fam.members, fam.subTrees);
      expect(chart.nodes).toHaveLength(fam.members.length);
      const rows = new Map<number, number[]>();
      for (const n of [...chart.nodes, ...chart.repeats]) rows.set(n.y, [...(rows.get(n.y) ?? []), n.x]);
      for (const xs of rows.values()) {
        xs.sort((a, b) => a - b);
        for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(CARD_W);
      }
      for (const m of fam.members) {
        for (const p of m.parentIds) {
          const parent = chart.nodeById.get(p)!;
          const child = chart.nodeById.get(m.id)!;
          if (parent.subTreeId === child.subTreeId) {
            expect(child.y).toBeGreaterThan(parent.y + CARD_H);
          }
        }
      }
    });
  }

  for (const fam of [createSeedFamily(), createSuperFamilySeed()]) {
    it(`${fam.code}: draws every parent link, with no crossing lines`, () => {
      const chart = computeFamilyChart(fam.members, fam.subTrees);
      expect(missingParentLines(chart, fam.members)).toEqual([]);
      expect(crossings(chart)).toEqual([]);
    });
  }

  it("repeats a relative who belongs to another family tree, and points back to their parents", () => {
    const seed = createSeedFamily();
    const chart = computeFamilyChart(seed.members, seed.subTrees);
    const copy = chart.repeats.find((r) => r.member.id === "m_kokila")!;
    expect([copy.subTreeId, copy.where]).toEqual(["mehta-vadodara", "In Desai–Patel Parivar"]);
    const [pointer] = chart.nodeById.get("m_kokila")!.parentsElsewhere;
    expect(pointer.label).toBe("Mehta Parivar");
    expect(pointer.parents.map((p) => p.id)).toEqual(["m_narendra", "m_saroj"]);
  });

  it("puts both sets of grandparents above a couple, husband's family on the left", () => {
    const man = (m: MemberNode): MemberNode => ({ ...m, gender: "male" });
    const woman = (m: MemberNode): MemberNode => ({ ...m, gender: "female" });
    const members = [
      woman(person("mum", ["mf", "mm"], ["dad"])),
      man(person("dad", ["ff", "fm"], ["mum"])),
      woman(person("fm", [], ["ff"])),
      man(person("ff", [], ["fm"])),
      { ...person("uncle", ["ff", "fm"]), birthDate: "1940" },
      { ...person("aunt", ["ff", "fm"]), birthDate: "1935" },
      man(person("mf", [], ["mm"])),
      woman(person("mm", [], ["mf"])),
      person("me", ["dad", "mum"])
    ];
    const chart = computeFamilyChart(members, [main]);
    const order = (...ids: string[]) =>
      [...ids].sort((a, b) => chart.nodeById.get(a)!.x - chart.nodeById.get(b)!.x);
    expect(order("mm", "mf", "fm", "ff")).toEqual(["ff", "fm", "mf", "mm"]);
    expect(order("mum", "dad", "uncle", "aunt")).toEqual(["aunt", "uncle", "dad", "mum"]);
    expect(chart.repeats).toEqual([]);
    expect(missingParentLines(chart, members)).toEqual([]);
    expect(crossings(chart)).toEqual([]);
  });

  it("repeats a card instead of crossing lines when relatives marry", () => {
    const members = [
      person("top"),
      person("a", ["top"]),
      person("b", ["top"]),
      person("x", ["a"], ["y"]),
      person("y", ["b"], ["x"]),
      person("kid", ["x", "y"])
    ];
    const chart = computeFamilyChart(members, [main]);
    expect(chart.nodes).toHaveLength(members.length);
    expect(chart.repeats).toHaveLength(1);
    expect(missingParentLines(chart, members)).toEqual([]);
    expect(crossings(chart)).toEqual([]);
  });

  it("keeps a third marriage clear of the second", () => {
    const members = [
      person("me", ["p"], ["w1", "w2", "w3"]),
      person("p"),
      person("w1", [], ["me"]),
      person("w2", ["q"], ["me"]),
      person("q"),
      person("w3", [], ["me"]),
      person("k1", ["me", "w1"]),
      person("k2", ["me", "w2"]),
      person("k3", ["me", "w3"])
    ];
    const chart = computeFamilyChart(members, [main]);
    expect(crossings(chart)).toEqual([]);
    expect(missingParentLines(chart, members)).toEqual([]);
  });

  it("moves everyone down when a parent is added above generation 1", () => {
    const seed = createSeedFamily();
    const { members, createdMemberId } = applyProposalAction(
      seed.members,
      {
        type: "create_member",
        payload: {
          member: { ...person("x"), id: undefined, fullName: "Elder Patel" },
          linkToMemberId: "m_govind",
          relationType: "parent"
        }
      },
      "Tester",
      seed.subTrees
    );
    const gen = (id: string) => members.find((m) => m.id === id)!.generation;
    expect([gen(createdMemberId!), gen("m_govind"), gen("m_harish"), gen("m_devang")]).toEqual([1, 2, 3, 4]);
    expect(computeMemberDiff(seed.members, members).modified).toEqual(["Govindbhai Patel"]);
  });

  it("handles remarriage, a marriage across generations, and contradictory data", () => {
    const remarried = [
      person("a", [], ["b", "c"]),
      person("b", [], ["a"]),
      person("c", [], ["a"]),
      person("kid1", ["a", "b"]),
      person("kid2", ["a", "c"])
    ];
    const chart = computeFamilyChart(remarried, [main]);
    const x = (id: string) => chart.nodeById.get(id)!.x;
    expect(x("b")).toBeLessThan(x("a"));
    expect(x("a")).toBeLessThan(x("c"));
    expect(x("kid1")).toBeLessThan(x("kid2"));

    const crossed = [
      person("root"),
      person("uncle", ["root"], ["niece"]),
      person("sib", ["root"]),
      person("niece", ["sib"], ["uncle"])
    ];
    const gens = deriveGenerations(crossed);
    expect(gens.get("uncle")).toBe(gens.get("niece"));
    expect(gens.get("niece")!).toBeGreaterThan(gens.get("sib")!);

    const loop = [person("p", ["q"]), person("q", ["p"])];
    expect(hasAncestryCycle(loop)).toBe(true);
    expect(hasAncestryCycle(remarried)).toBe(false);
    expect(computeFamilyChart(loop, [main]).nodes).toHaveLength(2);
  });

  it("keeps the 2D left-to-right order in the 3D village", () => {
    const seed = createSeedFamily();
    const chart = computeFamilyChart(seed.members, seed.subTrees);
    const layout = computeTreeLayout(seed.members, seed.subTrees);
    for (const gen of layout.generations) {
      const row = layout.nodes.filter((n) => n.subTreeId === "main" && n.member.generation === gen);
      if (row.length > 8) continue; // large generations stand in rings
      const by3d = [...row].sort((a, b) => a.x3d - b.x3d).map((n) => n.member.id);
      const by2d = [...row]
        .sort((a, b) => chart.nodeById.get(a.member.id)!.x - chart.nodeById.get(b.member.id)!.x)
        .map((n) => n.member.id);
      expect(by3d).toEqual(by2d);
    }
  });
});
