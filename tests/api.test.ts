import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { HERITAGE_AVATAR_COLORS } from "../shared/types.js";
import { DEMO_EDITOR_PIN, DEMO_FAMILY_CODE, DEMO_MASTER_PIN } from "../server/seed.js";

describe("Family Tree (Samaj) Multiplayer API, Sub-Trees, Approvals & Version Control", () => {
  let tmpDir: string;
  let storePath: string;
  let appBundle: ReturnType<typeof createApp>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "samaj-test-"));
    storePath = path.join(tmpDir, "store.json");
    appBundle = createApp({ storePath });
  });

  afterEach(() => {
    appBundle.sse.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("enforces Family Code login & role PIN authorization and seeds 3-tree grove", async () => {
    const { app } = appBundle;

    const missing = await request(app).post("/api/families/join").send({
      code: "NOPE-9999",
      displayName: "Guest",
      requestedRole: "member"
    });
    expect(missing.status).toBe(404);

    const badPin = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Intruder",
      requestedRole: "master",
      pin: "0000"
    });
    expect(badPin.status).toBe(403);

    const masterLogin = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    expect(masterLogin.status).toBe(200);
    expect(masterLogin.body.session.user.role).toBe("master");
    expect(masterLogin.body.state.subTrees).toHaveLength(3);
    expect(masterLogin.body.state.members).toHaveLength(25);
    expect(masterLogin.body.state.versions).toHaveLength(2);
  });

  it("runs full Approval Queue workflow (propose -> pending -> approve/reject) and bumps versions", async () => {
    const { app } = appBundle;

    const masterRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    const masterToken = masterRes.body.session.token;

    const memberRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Kush Patel",
      requestedRole: "member"
    });
    const memberToken = memberRes.body.session.token;

    const proposeAdd = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/members`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        member: {
          subTreeId: "main",
          fullName: "Neha Patel",
          gujaratiName: "નેહા પટેલ",
          birthDate: "1992-07-15",
          birthPlace: "London, UK",
          generation: 3,
          avatarColor: "#6B2D5C",
          parentIds: [],
          spouseIds: []
        },
        linkToMemberId: "m_kirit",
        relationType: "child"
      });
    expect(proposeAdd.status).toBe(202);
    expect(proposeAdd.body.applied).toBe(false);
    const proposalId = proposeAdd.body.proposal.id;

    const forbiddenApprove = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${proposalId}/approve`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({});
    expect(forbiddenApprove.status).toBe(403);

    const approved = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${proposalId}/approve`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send({ reviewNote: "Welcome to the London branch!" });
    expect(approved.status).toBe(200);
    expect(approved.body.version.versionNumber).toBe(3);
    expect(approved.body.version.diff.added).toContain("Neha Patel");

    const proposeReject = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_govind`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({ patch: { nickname: "Wrong Nickname" } });
    expect(proposeReject.status).toBe(202);

    const rejected = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${proposeReject.body.proposal.id}/reject`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send({ reviewNote: "We always called him Bapuji" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.proposal.status).toBe("rejected");
  });

  it("supports creating companion Sub-Trees directly as Master and via Approval Queue as Sadasya", async () => {
    const { app } = appBundle;

    const masterRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    const masterToken = masterRes.body.session.token;

    const memberRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Aarav Patel",
      requestedRole: "member"
    });
    const memberToken = memberRes.body.session.token;

    // Master creates a Shah Parivar sub-tree directly -> 201 + version v3
    const masterCreate = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/subtrees`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send({
        subTree: {
          name: "Shah Parivar",
          gujaratiName: "શાહ પરિવાર",
          ancestralGam: "Rajkot, Gujarat",
          accentColor: "#B84A27"
        },
        founderMember: {
          fullName: "Arvindbhai Shah",
          gender: "male",
          birthDate: "1955-03-10",
          generation: 2,
          avatarColor: "#B84A27",
          parentIds: [],
          spouseIds: []
        },
        bridgeFromMemberId: "m_nisha",
        relationType: "parent"
      });
    expect(masterCreate.status).toBe(201);
    expect(masterCreate.body.applied).toBe(true);
    expect(masterCreate.body.version.versionNumber).toBe(3);
    expect(masterCreate.body.state.subTrees).toHaveLength(4);

    // Sadasya proposes a Joshi Parivar sub-tree -> 202 pending -> Master approves -> v4
    const memberPropose = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/subtrees`)
      .set("Authorization", `Bearer ${memberToken}`)
      .send({
        subTree: {
          name: "Joshi Parivar",
          ancestralGam: "Bhavnagar, Gujarat",
          accentColor: "#3A6B4C"
        },
        founderMember: {
          fullName: "Maheshbhai Joshi",
          gender: "male",
          generation: 2,
          avatarColor: "#3A6B4C",
          parentIds: [],
          spouseIds: []
        },
        bridgeFromMemberId: "m_hema",
        relationType: "spouse"
      });
    expect(memberPropose.status).toBe(202);
    expect(memberPropose.body.applied).toBe(false);
    expect(memberPropose.body.state.subTrees).toHaveLength(4);

    const approveSubTree = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${memberPropose.body.proposal.id}/approve`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send({ reviewNote: "Welcome Joshi Parivar to the grove!" });
    expect(approveSubTree.status).toBe(200);
    expect(approveSubTree.body.version.versionNumber).toBe(4);
    expect(approveSubTree.body.state.subTrees).toHaveLength(5);
  });

  it("allows Sadasya to claim and directly update their own personal profile", async () => {
    const { app } = appBundle;

    const memberRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Aarav Patel",
      requestedRole: "member"
    });
    const token = memberRes.body.session.token;

    const claim = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/members/m_aarav/claim`)
      .set("Authorization", `Bearer ${token}`)
      .send();
    expect(claim.status).toBe(200);

    const selfEdit = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_aarav`)
      .set("Authorization", `Bearer ${token}`)
      .send({ patch: { currentCity: "Princeton, NJ, USA" } });
    expect(selfEdit.status).toBe(200);
    expect(selfEdit.body.applied).toBe(true);
  });

  it("supports strict approval toggle for Editors and restores both members and subTrees on Version rollback", async () => {
    const { app } = appBundle;

    const masterRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    const masterToken = masterRes.body.session.token;

    const editorRes = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Priya Patel",
      requestedRole: "editor",
      pin: DEMO_EDITOR_PIN
    });
    const editorToken = editorRes.body.session.token;

    const strictOn = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/settings`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send({ requireApprovalForEditors: true });
    expect(strictOn.status).toBe(200);

    const editorEdit = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_devang`)
      .set("Authorization", `Bearer ${editorToken}`)
      .send({ patch: { currentCity: "New York, NY, USA" } });
    expect(editorEdit.status).toBe(202);

    // Master restores tree back to v1 -> restores 8 founding members AND 1 founding subTree!
    const versionsRes = await request(app)
      .get(`/api/families/${DEMO_FAMILY_CODE}/versions`)
      .set("Authorization", `Bearer ${masterToken}`);
    const v1 = versionsRes.body.versions.find((v: { versionNumber: number }) => v.versionNumber === 1);

    const restored = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/versions/${v1.id}/restore`)
      .set("Authorization", `Bearer ${masterToken}`)
      .send();
    expect(restored.status).toBe(200);
    expect(restored.body.version.versionNumber).toBe(3);
    expect(restored.body.version.restoredFromVersion).toBe(1);
    expect(restored.body.state.members).toHaveLength(8);
    expect(restored.body.state.subTrees).toHaveLength(1);
  });

  it("rejects a link that would make someone their own ancestor", async () => {
    const { app } = appBundle;
    const login = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    const res = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/relations`)
      .set("Authorization", `Bearer ${login.body.session.token}`)
      .send({ sourceMemberId: "m_devang", targetMemberId: "m_govind", relationType: "parent" });
    expect(res.status).toBe(400);
    expect(appBundle.store.getFamilyRecord(DEMO_FAMILY_CODE).versions).toHaveLength(2);
  });

  it("allows creating a brand-new custom Family Tree with its own Family Code", async () => {
    const { app } = appBundle;

    const created = await request(app).post("/api/families").send({
      code: "PATEL-2026",
      name: "Patel Heritage Parivar",
      ancestralGam: "Nadiad, Gujarat",
      masterPin: "4321",
      founderName: "Kush Patel",
      founderGujaratiName: "કુશ પટેલ",
      founderBirthPlace: "Edison, NJ, USA"
    });
    expect(created.status).toBe(201);
    expect(created.body.state.subTrees).toHaveLength(1);
    expect(created.body.state.members).toHaveLength(1);
  });

  it("serves pre-seeded 500-member SAMAJ-500 and persists custom 3D avatar & Smriti fields", async () => {
    const { app } = appBundle;
    const joinRes = await request(app).post("/api/families/join").send({
      code: "SAMAJ-500",
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: "1947"
    });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.state.members.length).toBe(500);
    expect(joinRes.body.state.subTrees.length).toBe(10);

    const token = joinRes.body.session.token as string;
    const targetId = joinRes.body.state.members[2].id as string;

    const patchRes = await request(app)
      .patch(`/api/families/SAMAJ-500/members/${targetId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        profession: "Master Architect",
        anniversary: "11-26",
        isDeceased: true,
        passedYear: "2020",
        avatar: {
          skinTone: "#C68642",
          attire: "sherwani",
          primaryColor: "#8B2C5D",
          accentColor: "#F0B94B",
          hairStyle: "turban",
          hairColor: "#1B1210",
          glasses: true,
          facialHair: "mustache",
          bindiOrTilak: "tilak",
          accessory: "diya"
        }
      });

    expect(patchRes.status).toBe(200);
    const updated = patchRes.body.state.members.find((m: { id: string }) => m.id === targetId);
    expect(updated.profession).toBe("Master Architect");
    expect(updated.anniversary).toBe("11-26");
    expect(updated.isDeceased).toBe(true);
    expect(updated.avatar.attire).toBe("sherwani");
    expect(updated.avatar.hairStyle).toBe("turban");
    expect(updated.avatar.glasses).toBe(true);
  });

  it("gives new people a random medallion colour unless one is chosen", async () => {
    const { app } = appBundle;
    const login = await request(app).post("/api/families/join").send({
      code: DEMO_FAMILY_CODE,
      displayName: "Harishbhai Patel",
      requestedRole: "master",
      pin: DEMO_MASTER_PIN
    });
    const add = async (avatarColor?: string): Promise<string> => {
      const res = await request(app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/members`)
        .set("Authorization", `Bearer ${login.body.session.token}`)
        .send({ member: { fullName: "New Cousin", avatarColor } });
      return res.body.state.members.at(-1).avatarColor;
    };
    const colors: string[] = [];
    for (let i = 0; i < 30; i++) colors.push(await add());
    expect(new Set(colors).size).toBeGreaterThan(1);
    expect(colors.every((c) => (HERITAGE_AVATAR_COLORS as readonly string[]).includes(c))).toBe(true);
    expect(await add("#123456")).toBe("#123456");
  });

  describe("profile photos", () => {
    const picture = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const photoOf = (body: { state: { members: { id: string; photo?: string }[] } }, id: string) =>
      body.state.members.find((m) => m.id === id)!.photo;
    const join = async (code: string, displayName: string, requestedRole: string, pin?: string) => {
      const res = await request(appBundle.app)
        .post("/api/families/join")
        .send({ code, displayName, requestedRole, pin });
      return res.body.session.token as string;
    };
    const upload = (token: string, id: string, body: Buffer = picture, type = "image/jpeg") =>
      request(appBundle.app)
        .put(`/api/families/${DEMO_FAMILY_CODE}/members/${id}/photo`)
        .set("Authorization", `Bearer ${token}`)
        .set("Content-Type", type)
        .send(body);
    const view = (photo: string, token?: string, code = DEMO_FAMILY_CODE) =>
      request(appBundle.app).get(`/api/families/${code}/photos/${photo}${token ? `?token=${token}` : ""}`);

    it("saves a photo, shows it only to that family, and can remove and restore it", async () => {
      const master = await join(DEMO_FAMILY_CODE, "Harishbhai Patel", "master", DEMO_MASTER_PIN);
      const saved = await upload(master, "m_kavya");
      expect(saved.status).toBe(200);
      expect(saved.body.version.diff.modified).toEqual(["Kavya Patel"]);
      const photo = photoOf(saved.body, "m_kavya")!;

      const seen = await view(photo, master);
      expect(seen.headers["content-type"]).toBe("image/jpeg");
      expect(seen.body).toEqual(picture);
      expect((await view(photo)).status).toBe(401);
      const outsider = await join("SAMAJ-500", "Outsider", "member");
      expect((await view(photo, outsider)).status).toBe(403);
      expect((await view(photo, outsider, "SAMAJ-500")).status).toBe(404);
      expect((await view("..%2F..%2Fstore", master)).status).toBe(404);

      const removed = await request(appBundle.app)
        .delete(`/api/families/${DEMO_FAMILY_CODE}/members/m_kavya/photo`)
        .set("Authorization", `Bearer ${master}`);
      expect(photoOf(removed.body, "m_kavya")).toBeFalsy();
      const restored = await request(appBundle.app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/versions/${saved.body.version.id}/restore`)
        .set("Authorization", `Bearer ${master}`);
      expect(photoOf(restored.body, "m_kavya")).toBe(photo);
      expect((await view(photo, master)).status).toBe(200);
    });

    it("sends a member's photo of someone else for approval", async () => {
      const master = await join(DEMO_FAMILY_CODE, "Harishbhai Patel", "master", DEMO_MASTER_PIN);
      const member = await join(DEMO_FAMILY_CODE, "Kush Patel", "member");
      const sent = await upload(member, "m_kavya");
      expect(sent.status).toBe(202);
      expect(sent.body.proposal.summary).toBe("Add photo of Kavya Patel");
      expect(photoOf(sent.body, "m_kavya")).toBeUndefined();
      const suggested = sent.body.proposal.action.payload.patch.photo;
      expect((await view(suggested, master)).status).toBe(200);

      const approved = await request(appBundle.app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${sent.body.proposal.id}/approve`)
        .set("Authorization", `Bearer ${master}`)
        .send({});
      expect(photoOf(approved.body, "m_kavya")).toBe(suggested);
    });

    it("rejects files that are not JPEGs, and photo ids sent through a profile edit", async () => {
      const master = await join(DEMO_FAMILY_CODE, "Harishbhai Patel", "master", DEMO_MASTER_PIN);
      expect((await upload(master, "m_kavya", Buffer.from("<svg onload=alert(1)>"))).status).toBe(400);
      expect((await upload(master, "m_kavya", picture, "image/png")).status).toBe(400);
      expect((await upload(master, "nobody")).status).toBe(404);
      const edited = await request(appBundle.app)
        .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_kavya`)
        .set("Authorization", `Bearer ${master}`)
        .send({ patch: { nickname: "Kavu", photo: "made-up" } });
      expect(photoOf(edited.body, "m_kavya")).toBeUndefined();
    });
  });
});
