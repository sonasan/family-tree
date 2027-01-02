import { computeMemberDiff } from "../shared/genealogy.js";
import type { FamilyTreeRecord, FamilyUser, MemberNode, SubTree } from "../shared/types.js";

export const DEMO_FAMILY_CODE = "SAMAJ-1947";
/** Every demo account uses this password, which is shown on the login page. */
export const DEMO_PASSWORD = "samaj-demo";
/** Usernames of the demo accounts by user id. */
export const DEMO_USERNAMES: Record<string, string> = {
  u_seed_master: "demo-admin",
  u_seed_editor: "demo-editor",
  u_seed_member: "demo-member",
  u_super_master: "demo-500"
};

/** The demo member. Also added to demo families saved before accounts had passwords. */
export const DEMO_MEMBER: FamilyUser = {
  id: "u_seed_member",
  displayName: "Aarav Patel",
  role: "member",
  joinedAt: "2026-01-01T00:00:00.000Z",
  lastSeenAt: "2026-01-01T00:00:00.000Z"
};

export function createSeedFamily(): FamilyTreeRecord {
  const t1 = "2026-01-14T10:00:00.000Z";
  const t2 = "2026-06-22T15:30:00.000Z";
  const t3 = "2026-11-18T18:15:00.000Z";

  const mainSubTree: SubTree = {
    id: "main",
    name: "Desai–Patel Family",
    gujaratiName: "દેસાઈ–પટેલ પરિવાર",
    ancestralGam: "Charotar · Anand, Gujarat",
    accentColor: "#D4942A",
    createdAt: t1
  };

  const mehtaSubTree: SubTree = {
    id: "mehta-vadodara",
    name: "Mehta Family",
    gujaratiName: "મહેતા પરિવાર",
    ancestralGam: "Vadodara, Gujarat",
    accentColor: "#1F6E6C",
    parentSubTreeId: "main",
    bridgeFromMemberId: "m_kokila",
    bridgeToMemberId: "m_narendra",
    createdAt: t2
  };

  const desaiSubTree: SubTree = {
    id: "desai-surat",
    name: "Desai Family",
    gujaratiName: "દેસાઈ પરિવાર",
    ancestralGam: "Surat, Gujarat",
    accentColor: "#8B2C5D",
    parentSubTreeId: "main",
    bridgeFromMemberId: "m_rajesh",
    bridgeToMemberId: "m_mohan",
    createdAt: t2
  };

  const gen1And2: MemberNode[] = [
    {
      id: "m_govind",
      subTreeId: "main",
      fullName: "Govindbhai Patel",
      gujaratiName: "ગોવિંદભાઈ પટેલ",
      nickname: "Bapuji",
      gender: "male",
      birthDate: "1924-03-18",
      deathYear: "2008",
      passedYear: "2008",
      isDeceased: true,
      profession: "Cotton & Spice Merchant",
      birthPlace: "Anand, Gujarat",
      currentCity: "Anand, Gujarat",
      bio: "Patriarch of the Charotar branch. Founded the family's cotton and spice trading house near Anand station and built the ancestral home in 1954.",
      generation: 1,
      avatarColor: "#D4942A",
      parentIds: [],
      spouseIds: ["m_shanta"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_shanta",
      subTreeId: "main",
      fullName: "Shantaben Patel",
      gujaratiName: "શાંતાબેન પટેલ",
      nickname: "Ba",
      gender: "female",
      birthDate: "1928-11-04",
      deathYear: "2015",
      passedYear: "2015",
      isDeceased: true,
      birthPlace: "Nadiad, Gujarat",
      currentCity: "Anand, Gujarat",
      bio: "Beloved matriarch famed for her hand-embroidered Patola shawls, Diwali farali feasts, and encyclopedic memory of every relative's birthday.",
      generation: 1,
      avatarColor: "#9E2A2B",
      parentIds: [],
      spouseIds: ["m_govind"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_harish",
      subTreeId: "main",
      fullName: "Harishbhai Patel",
      gujaratiName: "હરીશભાઈ પટેલ",
      nickname: "Harish Kaka",
      gender: "male",
      birthDate: "1951-08-12",
      birthPlace: "Anand, Gujarat",
      currentCity: "Ahmedabad, Gujarat",
      profession: "Civil Engineer",
      anniversary: "05-14",
      bio: "Eldest son and current Family Admin keeping the family chronicle. Civil engineer who led bridge projects across Gujarat.",
      generation: 2,
      avatarColor: "#1F6E6C",
      parentIds: ["m_govind", "m_shanta"],
      spouseIds: ["m_kokila"],
      claimedByUserId: "u_seed_master",
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_kokila",
      subTreeId: "main",
      fullName: "Kokilaben Patel",
      gujaratiName: "કોકિલાબેન પટેલ",
      nickname: "Kokila Foi",
      gender: "female",
      birthDate: "1954-02-27",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Ahmedabad, Gujarat",
      bio: "Classical vocalist trained in Vadodara and curator of the family's archival photo albums. Connects the Patel tree to her maternal Mehta Family in Vadodara.",
      generation: 2,
      avatarColor: "#6B2D5C",
      parentIds: [],
      spouseIds: ["m_harish"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_meena",
      subTreeId: "main",
      fullName: "Meenaben Desai",
      gujaratiName: "મીનાબેન દેસાઈ",
      nickname: "Meena Masi",
      gender: "female",
      birthDate: "1955-10-09",
      birthPlace: "Anand, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Moved to Surat after marrying Rajeshbhai Desai. Runs a beloved Gujarati literature circle and hosts Uttarayan on her terrace every January.",
      generation: 2,
      avatarColor: "#B5542D",
      parentIds: ["m_govind", "m_shanta"],
      spouseIds: ["m_rajesh"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_rajesh",
      subTreeId: "main",
      fullName: "Rajeshbhai Desai",
      gujaratiName: "રાજેશભાઈ દેસાઈ",
      nickname: "Rajesh Fua",
      gender: "male",
      birthDate: "1952-05-21",
      birthPlace: "Surat, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Textile entrepreneur in Surat with roots in Navsari. Bridges the Desai Family of Surat to the wider family.",
      generation: 2,
      avatarColor: "#2F4858",
      parentIds: [],
      spouseIds: ["m_meena"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_kirit",
      subTreeId: "main",
      fullName: "Kiritbhai Patel",
      gujaratiName: "કિરીટભાઈ પટેલ",
      nickname: "Kirit Mama",
      gender: "male",
      birthDate: "1959-07-03",
      birthPlace: "Anand, Gujarat",
      currentCity: "London, UK",
      bio: "Pioneered the UK branch in 1984. Pharmacist in Harrow who welcomes every visiting cousin with hot masala chai.",
      generation: 2,
      avatarColor: "#7A5C2E",
      parentIds: ["m_govind", "m_shanta"],
      spouseIds: ["m_jyoti"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_jyoti",
      subTreeId: "main",
      fullName: "Jyotiben Patel",
      gujaratiName: "જ્યોતિબેન પટેલ",
      gender: "female",
      birthDate: "1962-01-19",
      birthPlace: "Rajkot, Gujarat",
      currentCity: "London, UK",
      bio: "Schoolteacher in London and organizer of the annual community Navratri Garba night.",
      generation: 2,
      avatarColor: "#4A6B4E",
      parentIds: [],
      spouseIds: ["m_kirit"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    }
  ];

  // For v2, Kokilaben links to her Mehta parents & Rajeshbhai links to his Desai parents across skybridges!
  const mainWithBridges: MemberNode[] = gen1And2.map((m) => {
    if (m.id === "m_kokila") {
      return { ...m, parentIds: ["m_narendra", "m_saroj"], updatedAt: t2 };
    }
    if (m.id === "m_rajesh") {
      return { ...m, parentIds: ["m_mohan", "m_kamla"], updatedAt: t2 };
    }
    return m;
  });

  const gen3And4: MemberNode[] = [
    {
      id: "m_devang",
      subTreeId: "main",
      fullName: "Devang Patel",
      gujaratiName: "દેવાંગ પટેલ",
      gender: "male",
      birthDate: "1979-04-15",
      birthPlace: "Ahmedabad, Gujarat",
      currentCity: "Edison, NJ, USA",
      profession: "Software Architect",
      anniversary: "11-26",
      bio: "Software architect who moved to New Jersey in 2004. Loves connecting the diaspora cousins across three continents.",
      generation: 3,
      avatarColor: "#1F6E6C",
      parentIds: ["m_harish", "m_kokila"],
      spouseIds: ["m_priya"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_priya",
      subTreeId: "main",
      fullName: "Priya Patel",
      gujaratiName: "પ્રિયા પટેલ",
      gender: "female",
      birthDate: "1981-09-28",
      birthPlace: "Mumbai, Maharashtra",
      currentCity: "Edison, NJ, USA",
      profession: "Pediatrician",
      anniversary: "11-26",
      bio: "Pediatrician and family editor helping document birthplaces and stories from both the Mumbai and Anand sides.",
      generation: 3,
      avatarColor: "#9E2A2B",
      parentIds: [],
      spouseIds: ["m_devang"],
      claimedByUserId: "u_seed_editor",
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_nisha",
      subTreeId: "main",
      fullName: "Nisha Shah",
      gujaratiName: "નિશા શાહ",
      gender: "female",
      birthDate: "1983-12-06",
      birthPlace: "Ahmedabad, Gujarat",
      currentCity: "Ahmedabad, Gujarat",
      bio: "Architect specializing in adaptive reuse of Pol houses in Old Ahmedabad.",
      generation: 3,
      avatarColor: "#6B2D5C",
      parentIds: ["m_harish", "m_kokila"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_rohan",
      subTreeId: "main",
      fullName: "Rohan Desai",
      gujaratiName: "રોહન દેસાઈ",
      gender: "male",
      birthDate: "1982-06-14",
      birthPlace: "Surat, Gujarat",
      currentCity: "Mumbai, Maharashtra",
      bio: "Film composer and tabla player in Mumbai. Scored two Gujarati heritage documentaries.",
      generation: 3,
      avatarColor: "#B5542D",
      parentIds: ["m_meena", "m_rajesh"],
      spouseIds: ["m_ananya"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_ananya",
      subTreeId: "main",
      fullName: "Ananya Desai",
      gujaratiName: "અનન્યા દેસાઈ",
      gender: "female",
      birthDate: "1985-03-30",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Mumbai, Maharashtra",
      bio: "Textile designer reviving handloom Patola motifs for contemporary fashion.",
      generation: 3,
      avatarColor: "#D4942A",
      parentIds: [],
      spouseIds: ["m_rohan"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_kavya",
      subTreeId: "main",
      fullName: "Kavya Patel",
      gujaratiName: "કાવ્યા પટેલ",
      gender: "female",
      birthDate: "1989-11-11",
      birthPlace: "London, UK",
      currentCity: "London, UK",
      bio: "Journalist and documentary producer based in London, collecting oral histories from elders in Gujarat.",
      generation: 3,
      avatarColor: "#4A6B4E",
      parentIds: ["m_kirit", "m_jyoti"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_aarav",
      subTreeId: "main",
      fullName: "Aarav Patel",
      gujaratiName: "આરવ પટેલ",
      nickname: "Aru",
      gender: "male",
      birthDate: "2008-05-17",
      birthPlace: "Edison, NJ, USA",
      currentCity: "Edison, NJ, USA",
      bio: "High-school robotics captain and die-hard sports trivia buff learning Gujarati from his Dada.",
      generation: 4,
      avatarColor: "#2F4858",
      parentIds: ["m_devang", "m_priya"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_diya",
      subTreeId: "main",
      fullName: "Diya Desai",
      gujaratiName: "દિયા દેસાઈ",
      gender: "female",
      birthDate: "2013-08-24",
      birthPlace: "Mumbai, Maharashtra",
      currentCity: "Mumbai, Maharashtra",
      bio: "Youngest storyteller in the Mumbai branch, classical Bharatanatyam dancer and avid sketch artist.",
      generation: 4,
      avatarColor: "#9E2A2B",
      parentIds: ["m_rohan", "m_ananya"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    }
  ];

  // Sub-Tree 1: Mehta Family (Vadodara · Kokilaben's maternal family)
  const mehtaMembers: MemberNode[] = [
    {
      id: "m_narendra",
      subTreeId: "mehta-vadodara",
      fullName: "Narendrabhai Mehta",
      gujaratiName: "નરેન્દ્રભાઈ મહેતા",
      nickname: "Nana",
      gender: "male",
      birthDate: "1926-06-11",
      deathYear: "2011",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Vadodara, Gujarat",
      bio: "Distinguished professor of Gujarati literature at Maharaja Sayajirao University in Vadodara and father of Kokilaben.",
      generation: 1,
      avatarColor: "#1F6E6C",
      parentIds: [],
      spouseIds: ["m_saroj"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_saroj",
      subTreeId: "mehta-vadodara",
      fullName: "Sarojben Mehta",
      gujaratiName: "સરોજબેન મહેતા",
      nickname: "Nani",
      gender: "female",
      birthDate: "1930-09-14",
      deathYear: "2019",
      birthPlace: "Bharuch, Gujarat",
      currentCity: "Vadodara, Gujarat",
      bio: "Beloved matriarch of the Vadodara Mehta haveli, famed for her mango chundo and intricate bandhani textiles.",
      generation: 1,
      avatarColor: "#6B2D5C",
      parentIds: [],
      spouseIds: ["m_narendra"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_suresh",
      subTreeId: "mehta-vadodara",
      fullName: "Sureshbhai Mehta",
      gujaratiName: "સુરેશભાઈ મહેતા",
      nickname: "Suresh Mama",
      gender: "male",
      birthDate: "1957-04-22",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Vadodara, Gujarat",
      bio: "Kokilaben's younger brother. Restores antique wooden jharokhas and hosts summer mango feasts in Alkapuri.",
      generation: 2,
      avatarColor: "#1F6E6C",
      parentIds: ["m_narendra", "m_saroj"],
      spouseIds: ["m_bina"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_bina",
      subTreeId: "mehta-vadodara",
      fullName: "Binaben Mehta",
      gujaratiName: "બીનાબેન મહેતા",
      nickname: "Bina Mami",
      gender: "female",
      birthDate: "1960-11-08",
      birthPlace: "Ahmedabad, Gujarat",
      currentCity: "Vadodara, Gujarat",
      bio: "Botanist and orchid grower who inspired the family's love for ancient banyan trees.",
      generation: 2,
      avatarColor: "#4A6B4E",
      parentIds: [],
      spouseIds: ["m_suresh"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_kunal",
      subTreeId: "mehta-vadodara",
      fullName: "Kunal Mehta",
      gujaratiName: "કુણાલ મહેતા",
      gender: "male",
      birthDate: "1986-01-29",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Toronto, Canada",
      bio: "Devang's maternal cousin (Masiyai/Mama's son). Aerospace engineer in Toronto and passionate photographer.",
      generation: 3,
      avatarColor: "#2F4858",
      parentIds: ["m_suresh", "m_bina"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    }
  ];

  // Sub-Tree 2: Desai Family (Surat · Rajeshbhai's branch)
  const desaiMembers: MemberNode[] = [
    {
      id: "m_mohan",
      subTreeId: "desai-surat",
      fullName: "Mohanbhai Desai",
      gujaratiName: "મોહનભાઈ દેસાઈ",
      nickname: "Dada",
      gender: "male",
      birthDate: "1925-07-19",
      deathYear: "2006",
      birthPlace: "Navsari, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Founder of the Surat zari and silk loom house and father of Rajeshbhai Desai.",
      generation: 1,
      avatarColor: "#8B2C5D",
      parentIds: [],
      spouseIds: ["m_kamla"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_kamla",
      subTreeId: "desai-surat",
      fullName: "Kamlaben Desai",
      gujaratiName: "કમલાબેન દેસાઈ",
      nickname: "Motiba",
      gender: "female",
      birthDate: "1929-12-02",
      deathYear: "2017",
      birthPlace: "Surat, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Master Surti chef whose undhiyu and ghari brought three generations together every winter.",
      generation: 1,
      avatarColor: "#9E2A2B",
      parentIds: [],
      spouseIds: ["m_mohan"],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_hema",
      subTreeId: "desai-surat",
      fullName: "Hemaben Joshi",
      gujaratiName: "હેમાબેન જોશી",
      nickname: "Hema Foi",
      gender: "female",
      birthDate: "1956-03-17",
      birthPlace: "Surat, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Rajeshbhai's sister, music teacher and collector of traditional Gujarati folk bhajans.",
      generation: 2,
      avatarColor: "#B5542D",
      parentIds: ["m_mohan", "m_kamla"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    },
    {
      id: "m_neel",
      subTreeId: "desai-surat",
      fullName: "Neel Joshi",
      gujaratiName: "નીલ જોશી",
      gender: "male",
      birthDate: "1984-10-05",
      birthPlace: "Surat, Gujarat",
      currentCity: "Bengaluru, India",
      bio: "Rohan's cousin on the Surat Desai side; industrial designer crafting sustainable bamboo furniture.",
      generation: 3,
      avatarColor: "#7A5C2E",
      parentIds: ["m_hema"],
      spouseIds: [],
      updatedAt: t2,
      updatedBy: "Priya Patel"
    }
  ];

  const allSubTrees = [mainSubTree, mehtaSubTree, desaiSubTree];
  const allMembers = [...mainWithBridges, ...gen3And4, ...mehtaMembers, ...desaiMembers];

  return {
    code: DEMO_FAMILY_CODE,
    name: "Desai–Patel Family",
    subNote: "",
    ancestralGam: "Charotar · Anand, Vadodara & Surat",
    description:
      "Sample family with 3 connected trees, linking the Desai–Patel Family (Anand) with the Mehta Family (Vadodara) and Desai Family (Surat).",
    isSample: true,
    requireApprovalForEditors: false,
    createdAt: t1,
    subTrees: allSubTrees,
    members: allMembers,
    users: [
      {
        id: "u_seed_master",
        displayName: "Harishbhai Patel",
        role: "master",
        claimedMemberId: "m_harish",
        joinedAt: t1,
        lastSeenAt: t3
      },
      {
        id: "u_seed_editor",
        displayName: "Priya Patel",
        role: "editor",
        claimedMemberId: "m_priya",
        joinedAt: t2,
        lastSeenAt: t3
      },
      { ...DEMO_MEMBER }
    ],
    credentials: {},
    proposals: [
      {
        id: "prop_seed_1",
        status: "pending",
        summary: "Add Veer Patel (born 2011, Edison, NJ) as child of Devang & Priya Patel",
        action: {
          type: "create_member",
          payload: {
            member: {
              subTreeId: "main",
              fullName: "Veer Patel",
              gujaratiName: "વીર પટેલ",
              nickname: "Veeru",
              gender: "male",
              birthDate: "2011-02-09",
              birthPlace: "Edison, NJ, USA",
              currentCity: "Edison, NJ, USA",
              bio: "Younger brother of Aarav; plays varsity tennis and loves visiting Anand every winter.",
              generation: 4,
              avatarColor: "#D4942A",
              parentIds: ["m_devang", "m_priya"],
              spouseIds: []
            },
            linkToMemberId: "m_devang",
            relationType: "child"
          }
        },
        submittedByUserId: "u_seed_editor",
        submittedByName: "Priya Patel",
        submittedAt: t3
      }
    ],
    versions: [
      {
        id: "ver_1",
        versionNumber: 1,
        authorName: "Harishbhai Patel",
        authorRole: "master",
        timestamp: t1,
        summary: "Started the tree — Anand Desai–Patel Generations 1 & 2",
        diff: computeMemberDiff([], gen1And2),
        snapshot: structuredClone(gen1And2),
        subTreesSnapshot: structuredClone([mainSubTree])
      },
      {
        id: "ver_2",
        versionNumber: 2,
        authorName: "Priya Patel",
        authorRole: "editor",
        timestamp: t2,
        summary: "Added Generations 3 & 4 + Mehta (Vadodara) & Desai (Surat) companion sub-trees",
        diff: computeMemberDiff(gen1And2, allMembers),
        snapshot: structuredClone(allMembers),
        subTreesSnapshot: structuredClone(allSubTrees)
      }
    ]
  };
}
