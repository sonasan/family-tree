import { describe, expect, it } from "vitest";
import {
  applyProposalAction,
  computeMemberDiff,
  computeTreeLayout,
  findRelationshipPath
} from "../shared/genealogy.js";
import { createSeedFamily } from "../server/seed.js";

describe("Genealogy Layout & Kinship Engine", () => {
  const seed = createSeedFamily();

  it("computes deterministic bottom-to-top Tree of Life 2D and 3D layout for all generations and edges", () => {
    const layout = computeTreeLayout(seed.members);
    expect(layout.nodes).toHaveLength(seed.members.length);
    expect(layout.generations).toEqual([1, 2, 3, 4]);
    expect(layout.parentChildEdges.length).toBeGreaterThan(10);
    expect(layout.spouseEdges.length).toBe(6);

    // Tree of Life grows upward: eldest generation anchors at lower trunk crown,
    // younger generations rise into the upper canopy (smaller y2d, larger y3d)
    const govind = layout.nodeMap["m_govind"];
    const aarav = layout.nodeMap["m_aarav"];
    expect(govind.y2d).toBeGreaterThan(aarav.y2d);
    expect(govind.y3d).toBeLessThan(aarav.y3d);

    // Spouses are placed side-by-side in the same generation
    const shanta = layout.nodeMap["m_shanta"];
    expect(govind.y2d).toBe(shanta.y2d);
    expect(Math.abs(govind.x2d - shanta.x2d)).toBeLessThanOrEqual(240);
  });

  it("traces accurate English and Gujarati kinship paths across generations", () => {
    const spouse = findRelationshipPath(seed.members, "m_govind", "m_shanta");
    expect(spouse.connected).toBe(true);
    expect(spouse.englishLabel).toBe("Spouse");
    expect(spouse.gujaratiLabel).toContain("Jivan Sathi");

    const sibling = findRelationshipPath(seed.members, "m_devang", "m_nisha");
    expect(sibling.connected).toBe(true);
    expect(sibling.englishLabel).toBe("Sibling");
    expect(sibling.gujaratiLabel).toContain("Bhai-Bahen");

    const grandparent = findRelationshipPath(seed.members, "m_aarav", "m_harish");
    expect(grandparent.connected).toBe(true);
    expect(grandparent.englishLabel).toBe("Grandparent");

    const greatGrandparent = findRelationshipPath(seed.members, "m_aarav", "m_govind");
    expect(greatGrandparent.connected).toBe(true);
    expect(greatGrandparent.englishLabel).toBe("Great-Grandparent");

    const cousin = findRelationshipPath(seed.members, "m_devang", "m_rohan");
    expect(cousin.connected).toBe(true);
    expect(cousin.englishLabel).toBe("First Cousin");
    expect(cousin.gujaratiLabel).toContain("Pitrai");
  });

  it("applies member creation with automatic child linking and computes diffs", () => {
    const { members: next, createdMemberId } = applyProposalAction(
      seed.members,
      {
        type: "create_member",
        payload: {
          member: {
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
      "Harishbhai Patel"
    );

    expect(createdMemberId).toBeTruthy();
    const veer = next.find((m) => m.id === createdMemberId)!;
    // Automatically links both Devang and his spouse Priya
    expect(veer.parentIds).toContain("m_devang");
    expect(veer.parentIds).toContain("m_priya");

    const diff = computeMemberDiff(seed.members, next);
    expect(diff.added).toEqual(["Veer Patel"]);
    expect(diff.removed).toEqual([]);
  });
});
