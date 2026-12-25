import { computeMemberDiff } from "../shared/genealogy.js";
import type { FamilyTreeRecord, MemberNode } from "../shared/types.js";

export const DEMO_FAMILY_CODE = "SAMAJ-1947";
export const DEMO_MASTER_PIN = "1947";
export const DEMO_EDITOR_PIN = "2026";

export function createSeedFamily(): FamilyTreeRecord {
  const t1 = "2026-01-14T10:00:00.000Z";
  const t2 = "2026-06-22T15:30:00.000Z";
  const t3 = "2026-11-18T18:15:00.000Z";

  const gen1And2: MemberNode[] = [
    {
      id: "m_govind",
      fullName: "Govindbhai Patel",
      gujaratiName: "ગોવિંદભાઈ પટેલ",
      nickname: "Bapuji",
      gender: "male",
      birthDate: "1924-03-18",
      deathYear: "2008",
      birthPlace: "Anand, Gujarat",
      currentCity: "Anand, Gujarat",
      bio: "Patriarch of the Charotar branch. Founded the family's cotton and spice trading house near Anand station and built the ancestral haveli in 1954.",
      generation: 1,
      avatarColor: "#D4942A",
      parentIds: [],
      spouseIds: ["m_shanta"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_shanta",
      fullName: "Shantaben Patel",
      gujaratiName: "શાંતાબેન પટેલ",
      nickname: "Ba",
      gender: "female",
      birthDate: "1928-11-04",
      deathYear: "2015",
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
      fullName: "Harishbhai Patel",
      gujaratiName: "હરીશભાઈ પટેલ",
      nickname: "Harish Kaka",
      gender: "male",
      birthDate: "1951-08-12",
      birthPlace: "Anand, Gujarat",
      currentCity: "Ahmedabad, Gujarat",
      bio: "Eldest son and current Kula Pramukh keeping the family chronicle. Civil engineer who led bridge projects across Gujarat.",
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
      fullName: "Kokilaben Patel",
      gujaratiName: "કોકિલાબેન પટેલ",
      nickname: "Kokila Foi",
      gender: "female",
      birthDate: "1954-02-27",
      birthPlace: "Vadodara, Gujarat",
      currentCity: "Ahmedabad, Gujarat",
      bio: "Classical vocalist trained in Vadodara and curator of the family's archival photo albums and recipes.",
      generation: 2,
      avatarColor: "#6B2D5C",
      parentIds: [],
      spouseIds: ["m_harish"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_meena",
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
      fullName: "Rajeshbhai Desai",
      gujaratiName: "રાજેશભાઈ દેસાઈ",
      nickname: "Rajesh Fua",
      gender: "male",
      birthDate: "1952-05-21",
      birthPlace: "Surat, Gujarat",
      currentCity: "Surat, Gujarat",
      bio: "Textile entrepreneur in Surat with roots in Navsari. Passionate about cricket and restoring heritage stepwells.",
      generation: 2,
      avatarColor: "#2F4858",
      parentIds: [],
      spouseIds: ["m_meena"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    },
    {
      id: "m_kirit",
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
      fullName: "Jyotiben Patel",
      gujaratiName: "જ્યોતિબેન પટેલ",
      gender: "female",
      birthDate: "1962-01-19",
      birthPlace: "Rajkot, Gujarat",
      currentCity: "London, UK",
      bio: "Schoolteacher in London and organizer of the annual Samaj Navratri Garba night.",
      generation: 2,
      avatarColor: "#4A6B4E",
      parentIds: [],
      spouseIds: ["m_kirit"],
      updatedAt: t1,
      updatedBy: "Harishbhai Patel"
    }
  ];

  const gen3And4: MemberNode[] = [
    {
      id: "m_devang",
      fullName: "Devang Patel",
      gujaratiName: "દેવાંગ પટેલ",
      gender: "male",
      birthDate: "1979-04-15",
      birthPlace: "Ahmedabad, Gujarat",
      currentCity: "Edison, NJ, USA",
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
      fullName: "Priya Patel",
      gujaratiName: "પ્રિયા પટેલ",
      gender: "female",
      birthDate: "1981-09-28",
      birthPlace: "Mumbai, Maharashtra",
      currentCity: "Edison, NJ, USA",
      bio: "Pediatrician and Vansha Lekhak (family editor) helping document birthplaces and stories from both the Mumbai and Anand sides.",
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

  const allMembers = [...gen1And2, ...gen3And4];

  return {
    code: DEMO_FAMILY_CODE,
    name: "Desai–Patel Parivar",
    subNote: "Samaj · સમાજ",
    ancestralGam: "Charotar · Anand & Vadodara, Gujarat",
    description:
      "Sample 4-generation Gujarati heritage family tree spanning Anand, Ahmedabad, Surat, Vadodara, Mumbai, London, and Edison. Try switching roles or create your own Family Tree!",
    isSample: true,
    requireApprovalForEditors: false,
    masterPin: DEMO_MASTER_PIN,
    editorPin: DEMO_EDITOR_PIN,
    createdAt: t1,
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
      }
    ],
    proposals: [
      {
        id: "prop_seed_1",
        status: "pending",
        summary: "Add Veer Patel (born 2011, Edison, NJ) as child of Devang & Priya Patel",
        action: {
          type: "create_member",
          payload: {
            member: {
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
        summary: "Founding chronicle — Generations 1 & 2 from Anand, Surat, and London",
        diff: computeMemberDiff([], gen1And2),
        snapshot: structuredClone(gen1And2)
      },
      {
        id: "ver_2",
        versionNumber: 2,
        authorName: "Priya Patel",
        authorRole: "editor",
        timestamp: t2,
        summary: "Added Generations 3 & 4 (Ahmedabad, Mumbai, London & Edison diaspora branches)",
        diff: computeMemberDiff(gen1And2, allMembers),
        snapshot: structuredClone(allMembers)
      }
    ]
  };
}
