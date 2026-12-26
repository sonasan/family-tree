import {
  ACCENT_COLOR_PRESETS,
  HERITAGE_AVATAR_COLORS,
  OUTFIT_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
  type FamilyTreeRecord,
  type MemberNode,
  type SubTree
} from "../shared/types.js";

export const SUPER_FAMILY_CODE = "SAMAJ-500";
export const SUPER_MASTER_PIN = "1947";
export const SUPER_EDITOR_PIN = "2026";

const SUBTREE_TEMPLATES = [
  { id: "main", name: "Patel Grand Parivar", guj: "પટેલ મહા પરિવાર", gam: "Anand, Gujarat", accent: "#D4942A", surname: "Patel" },
  { id: "mehta-baroda", name: "Mehta Parivar", guj: "મહેતા પરિવાર", gam: "Vadodara, Gujarat", accent: "#1F6E6C", surname: "Mehta" },
  { id: "desai-surat", name: "Desai Parivar", guj: "દેસાઈ પરિવાર", gam: "Surat, Gujarat", accent: "#8B2C5D", surname: "Desai" },
  { id: "shah-ahmedabad", name: "Shah Parivar", guj: "શાહ પરિવાર", gam: "Ahmedabad, Gujarat", accent: "#B84A27", surname: "Shah" },
  { id: "amin-nadiad", name: "Amin Parivar", guj: "અમીન પરિવાર", gam: "Nadiad, Gujarat", accent: "#9E2A2B", surname: "Amin" },
  { id: "parekh-rajkot", name: "Parekh Parivar", guj: "પારેખ પરિવાર", gam: "Rajkot, Gujarat", accent: "#3A6B4C", surname: "Parekh" },
  { id: "joshi-bhavnagar", name: "Joshi Parivar", guj: "જોશી પરિવાર", gam: "Bhavnagar, Gujarat", accent: "#2F4858", surname: "Joshi" },
  { id: "trivedi-navsari", name: "Trivedi Parivar", guj: "ત્રિવેદી પરિવાર", gam: "Navsari, Gujarat", accent: "#7A5C2E", surname: "Trivedi" },
  { id: "bhatt-jamnagar", name: "Bhatt Parivar", guj: "ભટ્ટ પરિવાર", gam: "Jamnagar, Gujarat", accent: "#6B2D5C", surname: "Bhatt" },
  { id: "kothari-bharuch", name: "Kothari Parivar", guj: "કોઠારી પરિવાર", gam: "Bharuch, Gujarat", accent: "#C97E1F", surname: "Kothari" }
] as const;

const MALE_NAMES = [
  "Govindbhai", "Harishbhai", "Kiritbhai", "Rajeshbhai", "Narendrabhai", "Sureshbhai",
  "Mohanbhai", "Arvindbhai", "Dineshbhai", "Rameshbhai", "Maheshbhai", "Pravinbhai",
  "Devang", "Rohan", "Kunal", "Neel", "Kush", "Aarav", "Veer", "Vihaan", "Reyansh",
  "Aditya", "Nikhil", "Pranav", "Siddharth", "Yash", "Dhruv", "Ansh", "Kabir", "Parth",
  "Jignesh", "Hitesh", "Keyur", "Chirag", "Mihir", "Sagar", "Darshan", "Tushar", "Akash", "Rishi"
];

const FEMALE_NAMES = [
  "Shantaben", "Kokilaben", "Meenaben", "Jyotiben", "Sarojben", "Binaben",
  "Kamlaben", "Hemaben", "Savita", "Lata", "Usha", "Rekha",
  "Priya", "Nisha", "Ananya", "Kavya", "Diya", "Aanya", "Myra", "Riya", "Isha",
  "Meera", "Tara", "Sanya", "Neha", "Pooja", "Komal", "Hetal", "Bhumi", "Kruti",
  "Foram", "Riddhi", "Siddhi", "Payal", "Swati", "Nidhi", "Mansi", "Khushi", "Janki", "Vrunda"
];

const DIASPORA_CITIES = [
  "Anand, Gujarat", "Ahmedabad, Gujarat", "Vadodara, Gujarat", "Surat, Gujarat",
  "Mumbai, Maharashtra", "Bengaluru, India", "London, UK", "Leicester, UK",
  "Edison, NJ, USA", "Chicago, IL, USA", "San Jose, CA, USA", "Toronto, Canada",
  "Atlanta, GA, USA", "Houston, TX, USA", "Nairobi, Kenya"
];

const PROFESSIONS = [
  "Architect", "Cardiologist", "Software Engineer", "Textile Entrepreneur", "Professor",
  "Pharmacist", "Civil Engineer", "Classical Vocalist", "Pediatrician", "Chartered Accountant",
  "Botanist", "Film Composer", "Industrial Designer", "Aerospace Engineer", "Student",
  "Diamond Merchant", "Restaurateur", "Journalist", "Attorney", "Robotics Captain"
];

function createPrng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates an authentic, deterministic 500-member Gujarati Super-Samaj across
 * 10 connected Banyan Sub-Trees spanning 6 generations (1905–2025).
 */
export function createSuperFamilySeed(): FamilyTreeRecord {
  const rand = createPrng(5001947);
  const createdAt = "2026-01-01T10:00:00.000Z";

  const subTrees: SubTree[] = [];
  const members: MemberNode[] = [];
  const treeFounders: Record<string, string[]> = {};
  const treeGen2Spouses: Record<string, string[]> = {};

  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const pad2 = (n: number) => String(n).padStart(2, "0");

  let counter = 0;
  const makeMember = (opts: {
    subTreeId: string;
    surname: string;
    gam: string;
    gender: "male" | "female";
    generation: number;
    parentIds: string[];
    spouseIds?: string[];
  }): MemberNode => {
    counter++;
    const id = `sm_${counter}`;
    const firstName = opts.gender === "male" ? pick(MALE_NAMES) : pick(FEMALE_NAMES);
    const baseBirthYear = 1905 + (opts.generation - 1) * 23 + Math.floor(rand() * 9);
    const clampedYear = Math.min(2024, baseBirthYear);
    const month = 1 + Math.floor(rand() * 12);
    const day = 1 + Math.floor(rand() * 28);
    const isDeceased = opts.generation === 1 || (opts.generation === 2 && rand() < 0.35);
    const passedYear = isDeceased ? String(Math.min(2025, clampedYear + 72 + Math.floor(rand() * 16))) : undefined;
    const isMarried = (opts.spouseIds?.length ?? 0) > 0;
    const annivMonth = 1 + Math.floor(rand() * 12);
    const annivDay = 1 + Math.floor(rand() * 28);

    return {
      id,
      subTreeId: opts.subTreeId,
      fullName: `${firstName} ${opts.surname}`,
      gender: opts.gender,
      birthDate: `${clampedYear}-${pad2(month)}-${pad2(day)}`,
      birthPlace: opts.generation <= 3 ? opts.gam : pick(DIASPORA_CITIES),
      currentCity: opts.generation <= 2 ? opts.gam : pick(DIASPORA_CITIES),
      isDeceased,
      passedYear,
      deathYear: passedYear,
      anniversary: isMarried ? `${pad2(annivMonth)}-${pad2(annivDay)}` : undefined,
      profession: opts.generation >= 6 ? "Student" : pick(PROFESSIONS),
      bio: `Generation ${opts.generation} member of the ${opts.surname} lineage with ancestral roots in ${opts.gam}.`,
      avatar: {
        skinTone: pick(SKIN_TONE_PRESETS),
        attire:
          opts.gender === "female"
            ? rand() > 0.35
              ? "saree"
              : "lehenga"
            : opts.generation === 1
              ? "sherwani"
              : opts.generation >= 5
                ? "modern"
                : "kurta",
        primaryColor: pick(OUTFIT_COLOR_PRESETS),
        accentColor: pick(ACCENT_COLOR_PRESETS),
        hairStyle:
          opts.gender === "male" && opts.generation === 1
            ? "turban"
            : opts.generation <= 2
              ? "elder-white"
              : opts.gender === "female"
                ? rand() > 0.5
                  ? "bun"
                  : "braid"
                : "classic",
        hairColor: opts.generation <= 2 ? "#DCD7D0" : "#1B1210",
        glasses: opts.generation <= 2 && rand() > 0.45,
        facialHair: opts.gender === "male" && opts.generation <= 2 ? (rand() > 0.5 ? "mustache" : "beard") : "none",
        bindiOrTilak: opts.gender === "female" ? "bindi" : opts.generation === 1 ? "tilak" : "none",
        accessory: isDeceased ? "diya" : rand() > 0.85 ? "chai" : rand() > 0.9 ? "garland" : "none"
      },
      generation: opts.generation,
      avatarColor: pick(HERITAGE_AVATAR_COLORS),
      parentIds: opts.parentIds,
      spouseIds: opts.spouseIds ?? [],
      updatedAt: createdAt,
      updatedBy: "Harishbhai Patel"
    };
  };

  // Exactly 50 members per sub-tree x 10 sub-trees = 500 members!
  // Distribution per sub-tree (50 members across 6 generations):
  // Gen 1: 2 (1 couple)
  // Gen 2: 6 (3 blood children + 3 spouses)
  // Gen 3: 10 (6 children + 4 spouses)
  // Gen 4: 14 (9 children + 5 spouses)
  // Gen 5: 12 (8 children + 4 spouses)
  // Gen 6: 6 (6 children)
  // Total = 2 + 6 + 10 + 14 + 12 + 6 = 50!
  for (let tIdx = 0; tIdx < SUBTREE_TEMPLATES.length; tIdx++) {
    const tpl = SUBTREE_TEMPLATES[tIdx];
    const subTree: SubTree = {
      id: tpl.id,
      name: tpl.name,
      gujaratiName: tpl.guj,
      ancestralGam: tpl.gam,
      accentColor: tpl.accent,
      parentSubTreeId: tIdx === 0 ? undefined : tIdx <= 6 ? "main" : SUBTREE_TEMPLATES[tIdx - 5].id,
      createdAt
    };
    subTrees.push(subTree);

    // Gen 1 founding couple (2)
    const g1m = makeMember({ subTreeId: tpl.id, surname: tpl.surname, gam: tpl.gam, gender: "male", generation: 1, parentIds: [] });
    const g1f = makeMember({ subTreeId: tpl.id, surname: tpl.surname, gam: tpl.gam, gender: "female", generation: 1, parentIds: [], spouseIds: [g1m.id] });
    g1m.spouseIds.push(g1f.id);
    members.push(g1m, g1f);
    treeFounders[tpl.id] = [g1m.id, g1f.id];
    treeGen2Spouses[tpl.id] = [];

    let prevCouples: [MemberNode, MemberNode][] = [[g1m, g1f]];

    const genPlan: { gen: number; children: number; marriedCount: number }[] = [
      { gen: 2, children: 3, marriedCount: 3 },
      { gen: 3, children: 6, marriedCount: 4 },
      { gen: 4, children: 9, marriedCount: 5 },
      { gen: 5, children: 8, marriedCount: 4 },
      { gen: 6, children: 6, marriedCount: 0 }
    ];

    for (const plan of genPlan) {
      const nextCouples: [MemberNode, MemberNode][] = [];
      for (let c = 0; c < plan.children; c++) {
        const [p1, p2] = prevCouples[c % prevCouples.length];
        const gender = c % 2 === 0 ? "male" : "female";
        const child = makeMember({
          subTreeId: tpl.id,
          surname: tpl.surname,
          gam: tpl.gam,
          gender,
          generation: plan.gen,
          parentIds: [p1.id, p2.id]
        });
        members.push(child);

        if (c < plan.marriedCount) {
          const spGender = gender === "male" ? "female" : "male";
          const spouse = makeMember({
            subTreeId: tpl.id,
            surname: tpl.surname,
            gam: tpl.gam,
            gender: spGender,
            generation: plan.gen,
            parentIds: [],
            spouseIds: [child.id]
          });
          child.spouseIds.push(spouse.id);
          members.push(spouse);
          nextCouples.push([child, spouse]);
          if (plan.gen === 2) {
            treeGen2Spouses[tpl.id].push(spouse.id);
          }
        }
      }
      prevCouples = nextCouples;
    }
  }

  // Wire glowing cross-tree marriage/parent skybridges connecting all 10 Banyan trees into one Super-Grove!
  const byId = new Map(members.map((m) => [m.id, m]));
  for (let tIdx = 1; tIdx < subTrees.length; tIdx++) {
    const st = subTrees[tIdx];
    const parentTreeId = st.parentSubTreeId || "main";
    const parentCandidates = treeGen2Spouses[parentTreeId] ?? treeFounders[parentTreeId];
    const bridgeFromId = parentCandidates[tIdx % parentCandidates.length];
    const bridgeToId = treeFounders[st.id][0];

    const fromMember = byId.get(bridgeFromId);
    if (fromMember && bridgeToId) {
      if (!fromMember.parentIds.includes(bridgeToId)) {
        fromMember.parentIds.push(bridgeToId);
      }
      st.bridgeFromMemberId = bridgeFromId;
      st.bridgeToMemberId = bridgeToId;
    }
  }

  return {
    code: SUPER_FAMILY_CODE,
    name: "Grand Charotar Super-Samaj",
    subNote: "Samaj · સમાજ (500-Member Super-Grove)",
    ancestralGam: "Charotar · 10 Connected Gujarati Parivars",
    description:
      "500-member, 6-generation Super-Family Grove spanning 10 interconnected Banyan trees across Gujarat and the global diaspora. Try the Top-Down Map shot and Day/Night Cycle!",
    isSample: true,
    requireApprovalForEditors: false,
    masterPin: SUPER_MASTER_PIN,
    editorPin: SUPER_EDITOR_PIN,
    createdAt,
    subTrees,
    members,
    users: [
      {
        id: "u_super_master",
        displayName: "Harishbhai Patel",
        role: "master",
        claimedMemberId: members[2]?.id,
        joinedAt: createdAt,
        lastSeenAt: createdAt
      }
    ],
    proposals: [],
    versions: [
      {
        id: "ver_super_1",
        versionNumber: 1,
        authorName: "Harishbhai Patel",
        authorRole: "master",
        timestamp: createdAt,
        summary: "Grand Charotar Super-Samaj — 500 members across 10 interconnected Banyan trees",
        diff: { added: ["500 family members across 10 sub-trees"], modified: [], removed: [] },
        snapshot: structuredClone(members),
        subTreesSnapshot: structuredClone(subTrees)
      }
    ]
  };
}
