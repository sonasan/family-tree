import { describe, expect, it } from "vitest";
import {
  CARD_H,
  CARD_W,
  computeFamilyChart,
  deriveGenerations,
  hasAncestryCycle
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
      for (const n of chart.nodes) rows.set(n.y, [...(rows.get(n.y) ?? []), n.x]);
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
