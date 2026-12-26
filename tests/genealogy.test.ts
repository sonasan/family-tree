import { describe, expect, it } from "vitest";
import {
  applyProposalAction,
  computeMemberDiff,
  computeTreeLayout,
  computeFamilyInsights,
  findRelationshipPath,
  resolveCharacterAppearance
} from "../shared/genealogy.js";
import { createSuperFamilySeed } from "../server/superSeed.js";
import { createSeedFamily } from "../server/seed.js";

describe("Genealogy Banyan Grove Layout & Kinship Engine", () => {
  const seed = createSeedFamily();

  it("computes multi-tree 3D Banyan Grove layout with non-overlapping tree centers & cross-tree skybridges", () => {
    const layout = computeTreeLayout(seed.members, seed.subTrees);
    expect(layout.nodes).toHaveLength(25);
    expect(Object.keys(layout.treeCenters)).toEqual(["main", "mehta-vadodara", "desai-surat"]);
    expect(layout.crossTreeBridges.length).toBeGreaterThanOrEqual(2);

    // Verify all pairs of trees have generous non-overlapping clearance
    const centers = Object.values(layout.treeCenters);
    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        const dist = Math.hypot(centers[i].x - centers[j].x, centers[i].z - centers[j].z);
        expect(dist).toBeGreaterThanOrEqual(centers[i].radius + centers[j].radius);
      }
    }

    // Tree of Life grows upward: eldest generation at lower trunk crown, youngest in upper canopy
    const govind = layout.nodeMap["m_govind"];
    const aarav = layout.nodeMap["m_aarav"];
    expect(govind.y3d).toBeLessThan(aarav.y3d);
  });

  it("traces English and Gujarati kinship paths both within trees and across skybridges between sub-trees", () => {
    const spouse = findRelationshipPath(seed.members, "m_govind", "m_shanta");
    expect(spouse.connected).toBe(true);
    expect(spouse.englishLabel).toBe("Spouse");
    expect(spouse.gujaratiLabel).toContain("Jivan Sathi");

    const sibling = findRelationshipPath(seed.members, "m_devang", "m_nisha");
    expect(sibling.connected).toBe(true);
    expect(sibling.englishLabel).toBe("Sibling");

    const cousin = findRelationshipPath(seed.members, "m_devang", "m_rohan");
    expect(cousin.connected).toBe(true);
    expect(cousin.englishLabel).toBe("First Cousin");

    // Cross-tree skybridge kinship: Devang Patel (main) -> Kokilaben -> Narendrabhai (mehta-vadodara) -> Sureshbhai -> Kunal Mehta
    const crossTreeCousin = findRelationshipPath(seed.members, "m_devang", "m_kunal");
    expect(crossTreeCousin.connected).toBe(true);
    expect(crossTreeCousin.englishLabel).toBe("First Cousin");
    expect(crossTreeCousin.pathIds).toContain("m_kokila");
    expect(crossTreeCousin.pathIds).toContain("m_suresh");

    // Cross-tree grandparent: Devang Patel (main) -> Narendrabhai Mehta (mehta-vadodara)
    const maternalGrandpa = findRelationshipPath(seed.members, "m_devang", "m_narendra");
    expect(maternalGrandpa.connected).toBe(true);
    expect(maternalGrandpa.englishLabel).toBe("Grandparent");
  });

  it("applies member creation with automatic child linking and computes diffs", () => {
    const { members: next, createdMemberId } = applyProposalAction(
      seed.members,
      {
        type: "create_member",
        payload: {
          member: {
            subTreeId: "main",
            fullName: "Veer Patel",
            birthDate: "2011-02-09",
            birthPlace: "Edison, NJ, USA",
            generation: 4,
            avatarColor: "#D4942A",
            parentIds: [],
            spouseIds: []
          },
          linkToMemberId: "m_devang",
          relationType: "child"
        }
      },
      "Harishbhai Patel",
      seed.subTrees
    );

    expect(createdMemberId).toBeTruthy();
    const veer = next.find((m) => m.id === createdMemberId)!;
    expect(veer.parentIds).toContain("m_devang");
    expect(veer.parentIds).toContain("m_priya");

    const diff = computeMemberDiff(seed.members, next);
    expect(diff.added).toEqual(["Veer Patel"]);
    expect(diff.removed).toEqual([]);
  });

  it("lays out 500-member SAMAJ-500 Super-Grove across 10 non-overlapping sub-trees in < 200ms", () => {
    const superFam = createSuperFamilySeed();
    expect(superFam.members.length).toBe(500);
    expect(superFam.subTrees.length).toBe(10);

    const t0 = performance.now();
    const layout = computeTreeLayout(superFam.members, superFam.subTrees);
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(200);
    expect(layout.nodes.length).toBe(500);
    const centers = Object.values(layout.treeCenters);
    expect(centers.length).toBe(10);
    expect(layout.crossTreeBridges.length).toBeGreaterThanOrEqual(9);

    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x3d)).toBe(true);
      expect(Number.isFinite(node.y3d)).toBe(true);
      expect(Number.isFinite(node.z3d)).toBe(true);
    }

    for (let i = 0; i < centers.length; i++) {
      for (let j = i + 1; j < centers.length; j++) {
        const a = centers[i];
        const b = centers[j];
        const dist = Math.hypot(a.x - b.x, a.z - b.z);
        expect(dist).toBeGreaterThanOrEqual(a.radius + b.radius - 1);
      }
    }
  });

  it("computes Family Insights (Parivar Atlas) and character appearance defaults", () => {
    const superFam = createSuperFamilySeed();
    const insights = computeFamilyInsights(superFam.members, superFam.subTrees, new Date("2026-06-15T12:00:00Z"));
    expect(insights.totalMembers).toBe(500);
    expect(insights.totalSubTrees).toBe(10);
    expect(insights.generationsCount).toBe(6);
    expect(insights.livingCount + insights.ancestorCount).toBe(500);
    expect(insights.topGams.length).toBeGreaterThan(0);
    expect(insights.topCities.length).toBeGreaterThan(0);
    expect(insights.upcomingCelebrations.length).toBeGreaterThan(0);
    expect(insights.decadeTimeline.length).toBeGreaterThan(0);

    const resolved = resolveCharacterAppearance(superFam.members[0]);
    expect(resolved.skinTone).toMatch(/^#/);
    expect(resolved.primaryColor).toMatch(/^#/);
  });
});
