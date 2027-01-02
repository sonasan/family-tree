import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { HERITAGE_AVATAR_COLORS } from "../shared/types.js";
import { DEMO_FAMILY_CODE } from "../server/seed.js";
import { cookieOf, logIn, signUp } from "./helpers.js";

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

  it("seeds the 3-tree demo grove", async () => {
    const res = await logIn(appBundle.app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    expect(res.status).toBe(200);
    expect(res.body.session.user.role).toBe("master");
    expect(res.body.state.subTrees).toHaveLength(3);
    expect(res.body.state.members).toHaveLength(25);
    expect(res.body.state.versions).toHaveLength(2);
  });

  it("runs full Approval Queue workflow (propose -> pending -> approve/reject) and bumps versions", async () => {
    const { app } = appBundle;

    const masterRes = await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    const masterCookie = cookieOf(masterRes);

    const memberRes = await signUp(app, DEMO_FAMILY_CODE, "Kush Patel");
    const memberCookie = cookieOf(memberRes);

    const proposeAdd = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/members`)
      .set("Cookie", memberCookie)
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
      .set("Cookie", memberCookie)
      .send({});
    expect(forbiddenApprove.status).toBe(403);

    const approved = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${proposalId}/approve`)
      .set("Cookie", masterCookie)
      .send({ reviewNote: "Welcome to the London branch!" });
    expect(approved.status).toBe(200);
    expect(approved.body.version.versionNumber).toBe(3);
    expect(approved.body.version.diff.added).toContain("Neha Patel");

    const proposeReject = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_govind`)
      .set("Cookie", memberCookie)
      .send({ patch: { nickname: "Wrong Nickname" } });
    expect(proposeReject.status).toBe(202);

    const rejected = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${proposeReject.body.proposal.id}/reject`)
      .set("Cookie", masterCookie)
      .send({ reviewNote: "We always called him Bapuji" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.proposal.status).toBe("rejected");
  });

  it("supports creating companion Sub-Trees directly as Admin and via Approval Queue as Member", async () => {
    const { app } = appBundle;

    const masterRes = await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    const masterCookie = cookieOf(masterRes);

    const memberRes = await logIn(app, DEMO_FAMILY_CODE, "Aarav Patel");
    const memberCookie = cookieOf(memberRes);

    // Admin creates a Shah Parivar sub-tree directly -> 201 + version v3
    const masterCreate = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/subtrees`)
      .set("Cookie", masterCookie)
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

    // Member proposes a Joshi Parivar sub-tree -> 202 pending -> Admin approves -> v4
    const memberPropose = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/subtrees`)
      .set("Cookie", memberCookie)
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
      .set("Cookie", masterCookie)
      .send({ reviewNote: "Welcome Joshi Parivar to the grove!" });
    expect(approveSubTree.status).toBe(200);
    expect(approveSubTree.body.version.versionNumber).toBe(4);
    expect(approveSubTree.body.state.subTrees).toHaveLength(5);
  });

  describe("claiming a profile", () => {
    const url = `/api/families/${DEMO_FAMILY_CODE}`;
    const post = (cookie: string, path: string, body = {}) =>
      request(appBundle.app).post(`${url}${path}`).set("Cookie", cookie).send(body);
    const claim = (cookie: string, memberId: string) => post(cookie, `/members/${memberId}/claim`);
    const edit = (cookie: string, memberId: string, patch: object = { currentCity: "Princeton" }) =>
      request(appBundle.app).patch(`${url}/members/${memberId}`).set("Cookie", cookie).send({ patch });
    const family = () => appBundle.store.getFamilyRecord(DEMO_FAMILY_CODE);
    const holderOf = (memberId: string) =>
      family().members.find((m) => m.id === memberId)!.claimedByUserId;
    let master: string;
    let aarav: string;

    beforeEach(async () => {
      master = cookieOf(await logIn(appBundle.app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
      aarav = cookieOf(await logIn(appBundle.app, DEMO_FAMILY_CODE, "Aarav Patel"));
    });

    it("lets a member edit the profile only after an admin approves the claim", async () => {
      const asked = await claim(aarav, "m_aarav");
      expect(asked.status).toBe(202);
      expect(asked.body.proposal.summary).toBe("Aarav Patel says they are Aarav Patel");
      expect(holderOf("m_aarav")).toBeUndefined();
      expect((await edit(aarav, "m_aarav")).status).toBe(202);

      const approvePath = `/proposals/${asked.body.proposal.id}/approve`;
      expect((await post(aarav, approvePath)).status).toBe(403);
      const editor = cookieOf(await logIn(appBundle.app, DEMO_FAMILY_CODE, "Priya Patel"));
      expect((await post(editor, approvePath)).status).toBe(403);

      const approved = await post(master, approvePath);
      expect(approved.status).toBe(200);
      expect(approved.body.version).toBeUndefined();
      expect(holderOf("m_aarav")).toBe("u_seed_member");
      expect((await edit(aarav, "m_aarav")).status).toBe(200);
    });

    it("changes nothing when the claim is rejected", async () => {
      const asked = await claim(aarav, "m_kavya");
      await post(master, `/proposals/${asked.body.proposal.id}/reject`);
      expect(holderOf("m_kavya")).toBeUndefined();
      expect((await edit(aarav, "m_kavya")).status).toBe(202);
    });

    it("keeps one waiting claim per person", async () => {
      await claim(aarav, "m_kavya");
      expect((await claim(aarav, "m_kavya")).status).toBe(409);
      expect((await claim(aarav, "m_aarav")).status).toBe(202);
      const waiting = family().proposals.filter((p) => p.action.type === "claim_profile");
      expect(waiting.map((p) => p.action.payload)).toEqual([{ memberId: "m_aarav" }]);
    });

    it("gives a profile to one person, even when two claims were waiting", async () => {
      const kush = cookieOf(await signUp(appBundle.app, DEMO_FAMILY_CODE, "Kush Patel"));
      const first = await claim(aarav, "m_kavya");
      const second = await claim(kush, "m_kavya");
      expect((await post(master, `/proposals/${first.body.proposal.id}/approve`)).status).toBe(200);
      expect((await post(master, `/proposals/${second.body.proposal.id}/approve`)).status).toBe(409);
      expect(holderOf("m_kavya")).toBe("u_seed_member");
      expect((await claim(kush, "m_harish")).status).toBe(409);
    });

    it("cannot be disguised as another suggestion or slipped into an edit", async () => {
      const disguised = await post(aarav, "/proposals", {
        summary: "Fix a spelling mistake",
        action: { type: "claim_profile", payload: { memberId: "m_kavya" } }
      });
      expect(disguised.status).toBe(400);
      await edit(master, "m_kavya", { nickname: "Kavu", claimedByUserId: "u_seed_member" });
      expect(holderOf("m_kavya")).toBeUndefined();
    });

    it("lets only an admin take a claim back, which ends direct editing", async () => {
      const takeBack = (cookie: string, memberId = "m_aarav") =>
        request(appBundle.app).delete(`${url}/members/${memberId}/claim`).set("Cookie", cookie);
      expect((await takeBack(master)).status).toBe(404);
      const asked = await claim(aarav, "m_aarav");
      await post(master, `/proposals/${asked.body.proposal.id}/approve`);
      expect((await edit(aarav, "m_aarav")).status).toBe(200);

      const editor = cookieOf(await logIn(appBundle.app, DEMO_FAMILY_CODE, "Priya Patel"));
      expect((await takeBack(aarav)).status).toBe(403);
      expect((await takeBack(editor)).status).toBe(403);
      const taken = await takeBack(master);
      expect(taken.status).toBe(200);
      expect(taken.body.user.displayName).toBe("Aarav Patel");
      expect(holderOf("m_aarav")).toBeUndefined();
      expect(family().members.find((m) => m.id === "m_aarav")!.currentCity).toBe("Princeton");

      expect((await edit(aarav, "m_aarav")).status).toBe(202);
      expect((await claim(aarav, "m_aarav")).status).toBe(202);
    });

    it("lets an admin claim directly, and survives going back to an older version", async () => {
      expect((await claim(master, "m_kavya")).status).toBe(200);
      expect(holderOf("m_harish")).toBeUndefined();
      const latest = family().versions.at(-1)!;
      expect((await post(master, `/versions/${latest.id}/restore`)).status).toBe(200);
      expect(holderOf("m_kavya")).toBe("u_seed_master");
      expect(holderOf("m_harish")).toBeUndefined();
    });
  });

  it("lets people update their own claimed profile directly, but not their family links", async () => {
    const { app } = appBundle;
    const family = `/api/families/${DEMO_FAMILY_CODE}`;
    const admin = cookieOf(await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
    await request(app)
      .patch(`${family}/settings`)
      .set("Cookie", admin)
      .send({ requireApprovalForEditors: true });

    for (const [name, role, own] of [
      ["Kavya Patel", "editor", "m_kavya"],
      ["Devang Patel", "member", "m_devang"]
    ]) {
      const signedUp = await signUp(app, DEMO_FAMILY_CODE, name);
      const cookie = cookieOf(signedUp);
      const edit = (memberId: string, patch: object) =>
        request(app).patch(`${family}/members/${memberId}`).set("Cookie", cookie).send({ patch });
      await request(app)
        .patch(`${family}/users/${signedUp.body.session.user.id}/role`)
        .set("Cookie", admin)
        .send({ role });
      expect((await edit(own, { bio: "Not mine yet" })).status).toBe(202);
      const claim = await request(app).post(`${family}/members/${own}/claim`).set("Cookie", cookie);
      await request(app)
        .post(`${family}/proposals/${claim.body.proposal.id}/approve`)
        .set("Cookie", admin)
        .send({});

      expect((await edit(own, { bio: "Hello", currentCity: "Surat" })).status).toBe(200);
      const photo = await request(app)
        .put(`${family}/members/${own}/photo`)
        .set("Cookie", cookie)
        .set("Content-Type", "image/jpeg")
        .send(Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
      expect(photo.status).toBe(200);
      expect((await edit("m_kokila", { bio: "Someone else" })).status).toBe(202);
      expect((await edit(own, { bio: "Hi", parentIds: ["m_kokila"] })).status).toBe(202);
      expect((await edit(own, { spouseIds: [] })).status).toBe(202);
    }
  });

  it("supports strict approval toggle for Editors and restores both members and subTrees on Version rollback", async () => {
    const { app } = appBundle;

    const masterRes = await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    const masterCookie = cookieOf(masterRes);

    const editorRes = await logIn(app, DEMO_FAMILY_CODE, "Priya Patel");
    const editorCookie = cookieOf(editorRes);

    const strictOn = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/settings`)
      .set("Cookie", masterCookie)
      .send({ requireApprovalForEditors: true });
    expect(strictOn.status).toBe(200);

    const editorEdit = await request(app)
      .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_devang`)
      .set("Cookie", editorCookie)
      .send({ patch: { currentCity: "New York, NY, USA" } });
    expect(editorEdit.status).toBe(202);

    // Admin restores tree back to v1 -> restores 8 founding members AND 1 founding subTree!
    const versionsRes = await request(app)
      .get(`/api/families/${DEMO_FAMILY_CODE}/versions`)
      .set("Cookie", masterCookie);
    const v1 = versionsRes.body.versions.find((v: { versionNumber: number }) => v.versionNumber === 1);

    const restored = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/versions/${v1.id}/restore`)
      .set("Cookie", masterCookie)
      .send();
    expect(restored.status).toBe(200);
    expect(restored.body.version.versionNumber).toBe(3);
    expect(restored.body.version.restoredFromVersion).toBe(1);
    expect(restored.body.state.members).toHaveLength(8);
    expect(restored.body.state.subTrees).toHaveLength(1);
  });

  it("shows the version history only to admins", async () => {
    const { app, store, sse } = appBundle;
    const url = `/api/families/${DEMO_FAMILY_CODE}`;
    const seenBy = async (name: string) => {
      const login = await logIn(app, DEMO_FAMILY_CODE, name);
      const cookie = cookieOf(login);
      const state = await request(app).get(url).set("Cookie", cookie);
      const list = await request(app).get(`${url}/versions`).set("Cookie", cookie);
      return [login.body.state.versions.length, state.body.state.versions.length, list.status];
    };
    expect(await seenBy("Harishbhai Patel")).toEqual([2, 2, 200]);
    expect(await seenBy("Priya Patel")).toEqual([0, 0, 403]);
    expect(await seenBy("Aarav Patel")).toEqual([0, 0, 403]);

    // Live updates follow the role someone has now, not the one they connected with.
    const sent: Record<string, string[]> = {};
    for (const user of store.getFamilyRecord(DEMO_FAMILY_CODE).users) {
      sent[user.id] = [];
      const res = { write: (text: string) => sent[user.id].push(text), end() {} };
      sse.addClient({
        id: user.id,
        familyCode: DEMO_FAMILY_CODE,
        userId: user.id,
        displayName: user.displayName,
        role: user.role,
        activeView: "2d",
        res: res as never
      });
    }
    const versionsSentTo = (userId: string) => {
      const updates = sent[userId].filter((text) => text.startsWith("event: tree_updated"));
      return JSON.parse(updates.at(-1)!.split("data: ")[1]).versions.length;
    };
    const editor = cookieOf(await logIn(app, DEMO_FAMILY_CODE, "Priya Patel"));
    const edited = await request(app)
      .patch(`${url}/members/m_devang`)
      .set("Cookie", editor)
      .send({ patch: { currentCity: "New York" } });
    expect(edited.status).toBe(200);
    expect(edited.body.version).toBeUndefined();
    expect(edited.body.state.versions).toEqual([]);
    expect(versionsSentTo("u_seed_master")).toBe(3);
    expect(versionsSentTo("u_seed_member")).toBe(0);

    const master = cookieOf(await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
    await request(app)
      .patch(`${url}/users/u_seed_member/role`)
      .set("Cookie", master)
      .send({ role: "master" });
    expect(versionsSentTo("u_seed_member")).toBe(3);
  });

  it("rejects a link that would make someone their own ancestor", async () => {
    const { app } = appBundle;
    const login = await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    const res = await request(app)
      .post(`/api/families/${DEMO_FAMILY_CODE}/relations`)
      .set("Cookie", cookieOf(login))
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
      username: "kush.patel",
      password: "a-good-password",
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
    const joinRes = await logIn(app, "SAMAJ-500", "Harishbhai Patel");
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.state.members.length).toBe(500);
    expect(joinRes.body.state.subTrees.length).toBe(10);

    const cookie = cookieOf(joinRes);
    const targetId = joinRes.body.state.members[2].id as string;

    const patchRes = await request(app)
      .patch(`/api/families/SAMAJ-500/members/${targetId}`)
      .set("Cookie", cookie)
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
    const login = await logIn(app, DEMO_FAMILY_CODE, "Harishbhai Patel");
    const add = async (avatarColor?: string): Promise<string> => {
      const res = await request(app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/members`)
        .set("Cookie", cookieOf(login))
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
    const logInMaster = async () =>
      cookieOf(await logIn(appBundle.app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
    const upload = (cookie: string, id: string, body: Buffer = picture, type = "image/jpeg") =>
      request(appBundle.app)
        .put(`/api/families/${DEMO_FAMILY_CODE}/members/${id}/photo`)
        .set("Cookie", cookie)
        .set("Content-Type", type)
        .send(body);
    const view = (photo: string, cookie = "", code = DEMO_FAMILY_CODE) =>
      request(appBundle.app).get(`/api/families/${code}/photos/${photo}`).set("Cookie", cookie);

    it("saves a photo, shows it only to that family, and can remove and restore it", async () => {
      const master = await logInMaster();
      const saved = await upload(master, "m_kavya");
      expect(saved.status).toBe(200);
      expect(saved.body.version.diff.modified).toEqual(["Kavya Patel"]);
      const photo = photoOf(saved.body, "m_kavya")!;

      const seen = await view(photo, master);
      expect(seen.headers["content-type"]).toBe("image/jpeg");
      expect(seen.body).toEqual(picture);
      expect((await view(photo)).status).toBe(401);
      const outsider = cookieOf(await signUp(appBundle.app, "SAMAJ-500", "Outsider"));
      expect((await view(photo, outsider)).status).toBe(403);
      expect((await view(photo, outsider, "SAMAJ-500")).status).toBe(404);
      expect((await view("..%2F..%2Fstore", master)).status).toBe(404);

      const removed = await request(appBundle.app)
        .delete(`/api/families/${DEMO_FAMILY_CODE}/members/m_kavya/photo`)
        .set("Cookie", master);
      expect(photoOf(removed.body, "m_kavya")).toBeFalsy();
      const restored = await request(appBundle.app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/versions/${saved.body.version.id}/restore`)
        .set("Cookie", master);
      expect(photoOf(restored.body, "m_kavya")).toBe(photo);
      expect((await view(photo, master)).status).toBe(200);
    });

    it("sends a member's photo of someone else for approval", async () => {
      const master = await logInMaster();
      const member = cookieOf(await signUp(appBundle.app, DEMO_FAMILY_CODE, "Kush Patel"));
      const sent = await upload(member, "m_kavya");
      expect(sent.status).toBe(202);
      expect(sent.body.proposal.summary).toBe("Add photo of Kavya Patel");
      expect(photoOf(sent.body, "m_kavya")).toBeUndefined();
      const suggested = sent.body.proposal.action.payload.patch.photo;
      expect((await view(suggested, master)).status).toBe(200);

      const approved = await request(appBundle.app)
        .post(`/api/families/${DEMO_FAMILY_CODE}/proposals/${sent.body.proposal.id}/approve`)
        .set("Cookie", master)
        .send({});
      expect(photoOf(approved.body, "m_kavya")).toBe(suggested);
    });

    it("rejects files that are not JPEGs, and photo ids sent through a profile edit", async () => {
      const master = await logInMaster();
      expect((await upload(master, "m_kavya", Buffer.from("<svg onload=alert(1)>"))).status).toBe(400);
      expect((await upload(master, "m_kavya", picture, "image/png")).status).toBe(400);
      expect((await upload(master, "nobody")).status).toBe(404);
      const edited = await request(appBundle.app)
        .patch(`/api/families/${DEMO_FAMILY_CODE}/members/m_kavya`)
        .set("Cookie", master)
        .send({ patch: { nickname: "Kavu", photo: "made-up" } });
      expect(photoOf(edited.body, "m_kavya")).toBeUndefined();
    });
  });
});
