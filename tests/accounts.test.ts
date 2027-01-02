import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.js";
import { DEMO_FAMILY_CODE } from "../server/seed.js";
import { buildResetLink, readResetLink } from "../shared/resetLink.js";
import { cookieOf, logIn, signUp, usernameFor } from "./helpers.js";

const CODE = "PATEL-2026";
const FOUNDER = "Kush Patel";
const PASSWORD = "a-good-password";
const DAY_MS = 24 * 60 * 60 * 1000;

describe("accounts and logging in", () => {
  let tmpDir: string;
  let storePath: string;
  let bundle: ReturnType<typeof createApp>;
  let master: string;
  let founderId: string;

  const app = () => bundle.app;
  const whoAmI = async (cookie: string) =>
    (await request(app()).get("/api/session").set("Cookie", cookie)).body.session?.user ?? null;
  const setRole = (cookie: string, userId: string, role: string) =>
    request(app())
      .patch(`/api/families/${CODE}/users/${userId}/role`)
      .set("Cookie", cookie)
      .send({ role });
  const makeLink = (cookie: string, userId: string) =>
    request(app()).post(`/api/families/${CODE}/users/${userId}/reset-link`).set("Cookie", cookie);
  const useLink = (resetCode: string, password: string, username?: string) =>
    request(app())
      .post("/api/families/reset-password")
      .send({ code: CODE, resetCode, username, password });
  /** Moves the clock without stopping the timers that requests need. */
  const later = (ms: number) => {
    const target = Date.now() + ms;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(target);
  };

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "samaj-accounts-"));
    storePath = path.join(tmpDir, "store.json");
    bundle = createApp({ storePath });
    const created = await request(app())
      .post("/api/families")
      .send({ code: CODE, name: "Patel Parivar", username: "kush.patel", password: PASSWORD, founderName: FOUNDER });
    master = cookieOf(created);
    founderId = created.body.session.user.id;
  });

  afterEach(() => {
    vi.useRealTimers();
    bundle.sse.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("signing up", () => {
    it("always makes a normal member, whatever the request asks for", async () => {
      const res = await request(app()).post("/api/families/signup").send({
        code: CODE,
        displayName: "Asha Patel",
        username: "asha.patel",
        password: PASSWORD,
        role: "master",
        requestedRole: "master"
      });
      expect(res.status).toBe(201);
      expect(res.body.session.user.role).toBe("member");
    });

    it("does not give anyone an existing account", async () => {
      for (const name of [FOUNDER, "  kush   PATEL "]) {
        expect((await signUp(app(), CODE, name, "my-own-password")).status).toBe(409);
      }
      expect((await logIn(app(), CODE, FOUNDER, "my-own-password")).status).toBe(403);
      expect((await whoAmI(master)).role).toBe("master");
    });

    it("needs a username that nobody has, in any family", async () => {
      const signUpAs = (username: string, code = CODE) =>
        signUp(app(), code, `Someone called ${username}`, PASSWORD, username);
      for (const bad of ["", "ab", "a".repeat(31), "has space", "asha@example.com", ".asha", "આશા"]) {
        expect((await signUpAs(bad)).status).toBe(400);
      }
      for (const taken of ["kush.patel", " Kush.Patel ", "demo-admin"]) {
        expect((await signUpAs(taken)).status).toBe(409);
        expect((await signUpAs(taken, DEMO_FAMILY_CODE)).status).toBe(409);
      }
      expect((await signUpAs("Asha_P-1")).body.session.user.username).toBe("asha_p-1");
      const loggedIn = await request(app())
        .post("/api/families/login")
        .send({ username: " ASHA_P-1 ", password: PASSWORD });
      expect(loggedIn.body.session).toMatchObject({ familyCode: CODE, user: { username: "asha_p-1" } });
    });

    it("shows other people's usernames only to admins", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      expect(asha.body.session.user.username).toBe("asha.patel");
      expect(JSON.stringify(asha.body.state)).not.toContain("kush.patel");
      const seen = await request(app()).get(`/api/families/${CODE}`).set("Cookie", master);
      expect(seen.body.state.users.map((u: any) => u.username)).toEqual(["kush.patel", "asha.patel"]);
    });

    it("needs a real family code, a name and a long enough password", async () => {
      expect((await signUp(app(), "NOPE-9999", "Asha Patel")).status).toBe(404);
      expect((await signUp(app(), CODE, "   ")).status).toBe(400);
      expect((await signUp(app(), CODE, "Asha Patel", "short")).status).toBe(400);
      expect((await request(app()).post("/api/families/signup").send({ code: 5 })).status).toBe(404);
    });
  });

  describe("roles", () => {
    it("lets only admins promote, and a new admin can make more admins", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      const ravi = await signUp(app(), CODE, "Ravi Patel");
      const ashaId = asha.body.session.user.id;
      const raviId = ravi.body.session.user.id;

      expect((await setRole(cookieOf(asha), ashaId, "master")).status).toBe(403);
      expect((await setRole(master, ashaId, "editor")).status).toBe(200);
      expect((await setRole(cookieOf(asha), raviId, "editor")).status).toBe(403);

      expect((await setRole(master, ashaId, "master")).status).toBe(200);
      expect((await setRole(cookieOf(asha), raviId, "master")).status).toBe(200);
      expect((await whoAmI(cookieOf(ravi))).role).toBe("master");
    });

    it("keeps a role when the person logs in again", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      await setRole(master, asha.body.session.user.id, "editor");
      const again = await logIn(app(), CODE, "asha patel", PASSWORD);
      expect(again.body.session.user.role).toBe("editor");
    });

    it("always leaves one admin", async () => {
      expect((await setRole(master, founderId, "member")).status).toBe(400);
    });
  });

  describe("removing an account", () => {
    const remove = (cookie: string, userId: string) =>
      request(app()).delete(`/api/families/${CODE}/users/${userId}`).set("Cookie", cookie);
    const family = () => bundle.store.getFamilyRecord(CODE);

    it("is only for admins, and not for their own account", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      const ravi = await signUp(app(), CODE, "Ravi Patel");
      const raviId = ravi.body.session.user.id;
      expect((await remove(cookieOf(asha), raviId)).status).toBe(403);
      await setRole(master, asha.body.session.user.id, "editor");
      expect((await remove(cookieOf(asha), raviId)).status).toBe(403);
      expect((await remove(master, founderId)).status).toBe(400);
      expect((await remove(master, "usr_nobody")).status).toBe(404);
      expect(family().users).toHaveLength(3);
    });

    it("ends logins, password links and claims, but keeps the person and their changes", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      const ashaId = asha.body.session.user.id;
      const added = await request(app())
        .post(`/api/families/${CODE}/members`)
        .set("Cookie", master)
        .send({ member: { fullName: "Asha Patel" } });
      const memberId = added.body.createdMemberId;
      const claim = (cookie: string) =>
        request(app()).post(`/api/families/${CODE}/members/${memberId}/claim`).set("Cookie", cookie);
      const asked = await claim(cookieOf(asha));
      await request(app())
        .post(`/api/families/${CODE}/proposals/${asked.body.proposal.id}/approve`)
        .set("Cookie", master);
      await request(app())
        .patch(`/api/families/${CODE}/members/${memberId}`)
        .set("Cookie", cookieOf(asha))
        .send({ patch: { currentCity: "Surat" } });
      const { resetCode } = (await makeLink(master, ashaId)).body;

      const removed = await remove(master, ashaId);
      expect(removed.status).toBe(200);
      expect(removed.body.state.users.map((u: any) => u.id)).toEqual([founderId]);
      expect(await whoAmI(cookieOf(asha))).toBeNull();
      expect((await logIn(app(), CODE, "Asha Patel", PASSWORD)).status).toBe(403);
      expect((await useLink(resetCode, "my-new-password")).status).toBe(403);
      const person = family().members.find((m) => m.id === memberId)!;
      expect(person).toMatchObject({ fullName: "Asha Patel", currentCity: "Surat" });
      expect(person.claimedByUserId).toBeUndefined();

      // Signing up again starts from nothing.
      const again = await signUp(app(), CODE, "Asha Patel");
      expect(again.body.session.user.role).toBe("member");
      expect(again.body.session.user.claimedMemberId).toBeUndefined();
    });

    it("drops a claim that was still waiting", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      const member = (
        await request(app())
          .post(`/api/families/${CODE}/members`)
          .set("Cookie", master)
          .send({ member: { fullName: "Asha Patel" } })
      ).body.createdMemberId;
      await request(app())
        .post(`/api/families/${CODE}/members/${member}/claim`)
        .set("Cookie", cookieOf(asha));
      expect(family().proposals).toHaveLength(1);
      await remove(master, asha.body.session.user.id);
      expect(family().proposals).toHaveLength(0);
    });
  });

  describe("sessions", () => {
    it("keeps the token in a cookie that scripts cannot read, and nowhere else", async () => {
      const res = await logIn(app(), CODE, FOUNDER, PASSWORD);
      const header = res.headers["set-cookie"][0];
      expect(header).toMatch(/HttpOnly/);
      expect(header).toMatch(/SameSite=Lax/);
      expect(header).not.toMatch(/Secure/);
      const token = cookieOf(res).split("=")[1];
      expect(res.text).not.toContain(token);
      expect(fs.readFileSync(storePath, "utf8")).not.toContain(token);

      const https = await request(app())
        .post("/api/families/login")
        .set("X-Forwarded-Proto", "https")
        .send({ username: "kush.patel", password: PASSWORD });
      expect(https.headers["set-cookie"][0]).toMatch(/Secure/);

      const url = `/api/families/${CODE}`;
      expect((await request(app()).get(url).set("Cookie", cookieOf(res))).status).toBe(200);
      expect((await request(app()).get(`${url}?token=${token}`)).status).toBe(401);
      expect((await request(app()).get(url).set("Authorization", `Bearer ${token}`)).status).toBe(401);
    });

    it("ends on the server when someone logs out, and only for that login", async () => {
      const second = cookieOf(await logIn(app(), CODE, FOUNDER, PASSWORD));
      await request(app()).delete("/api/session").set("Cookie", master);
      expect(await whoAmI(master)).toBeNull();
      expect(await whoAmI(second)).not.toBeNull();
    });

    it("lasts through a restart but not past 30 days", async () => {
      bundle.sse.close();
      bundle = createApp({ storePath });
      expect(await whoAmI(master)).not.toBeNull();
      later(31 * DAY_MS);
      expect(await whoAmI(master)).toBeNull();
    });
  });

  describe("passwords", () => {
    it("never sends or stores them readably", async () => {
      const res = await logIn(app(), CODE, FOUNDER, PASSWORD);
      expect(res.text).not.toMatch(/scrypt|credentials|passwordHash/);
      expect(res.body.state.users[0].hasPassword).toBe(true);
      expect(fs.readFileSync(storePath, "utf8")).not.toContain(PASSWORD);
    });

    it("stops guessing after 10 wrong tries, then allows it again after 15 minutes", async () => {
      for (let i = 0; i < 10; i++) {
        expect((await logIn(app(), CODE, FOUNDER, `wrong-${i}`)).status).toBe(403);
      }
      expect((await logIn(app(), CODE, FOUNDER, PASSWORD)).status).toBe(429);
      expect(await whoAmI(master)).not.toBeNull();
      later(16 * 60 * 1000);
      expect((await logIn(app(), CODE, FOUNDER, PASSWORD)).status).toBe(200);
    });

    it("can be changed with the current one, which logs out other devices", async () => {
      const other = cookieOf(await logIn(app(), CODE, FOUNDER, PASSWORD));
      const change = (currentPassword: string, newPassword: string) =>
        request(app())
          .post("/api/session/password")
          .set("Cookie", master)
          .send({ currentPassword, newPassword });
      expect((await change("not-it-at-all", "my-new-password")).status).toBe(403);
      expect((await change(PASSWORD, "short")).status).toBe(400);
      const changed = await change(PASSWORD, "my-new-password");
      expect(changed.status).toBe(200);
      expect(await whoAmI(cookieOf(changed))).not.toBeNull();
      expect(await whoAmI(other)).toBeNull();
      expect((await logIn(app(), CODE, FOUNDER, PASSWORD)).status).toBe(403);
    });
  });

  describe("password links", () => {
    it("are made only by admins, work once and end the old logins", async () => {
      const asha = await signUp(app(), CODE, "Asha Patel");
      const ashaId = asha.body.session.user.id;
      expect((await makeLink(cookieOf(asha), founderId)).status).toBe(403);

      const { resetCode } = (await makeLink(master, ashaId)).body;
      expect((await logIn(app(), CODE, "Asha Patel", PASSWORD)).status).toBe(200);
      expect((await useLink(resetCode, "short")).status).toBe(400);
      const used = await useLink(resetCode, "ashas-new-password");
      expect(used.status).toBe(200);
      expect(used.body.session.user.id).toBe(ashaId);
      expect(await whoAmI(cookieOf(asha))).toBeNull();
      expect((await logIn(app(), CODE, "Asha Patel", "ashas-new-password")).status).toBe(200);
      expect((await useLink(resetCode, "someone-elses-try")).status).toBe(403);
    });

    it("expire after 3 days, and a made-up code never works", async () => {
      const { resetCode } = (await makeLink(master, founderId)).body;
      expect((await useLink("", PASSWORD)).status).toBe(403);
      expect((await useLink("made-up", PASSWORD)).status).toBe(403);
      later(4 * DAY_MS);
      expect((await useLink(resetCode, "my-new-password")).status).toBe(403);
    });

    it("carry the name and code through the address", () => {
      const link = { familyCode: CODE, displayName: "કુશ Patel & Co", resetCode: "abc123" };
      const url = new URL(buildResetLink(link, "https://tree.example"));
      expect(url.search).toBe("");
      expect(readResetLink(url.hash)).toEqual(link);
      expect(readResetLink("")).toBeNull();
    });
  });

  describe("families saved before accounts had passwords", () => {
    const pinLogin = (displayName: string, masterPin: string, password = PASSWORD) =>
      request(app())
        .post("/api/families/master-password")
        .send({ code: CODE, displayName, masterPin, username: usernameFor(displayName), password });

    beforeEach(async () => {
      await signUp(app(), CODE, "Asha Patel");
      await signUp(app(), CODE, "Ravi Patel");
      bundle.sse.close();
      // Turn the saved file back into the old format.
      const saved = JSON.parse(fs.readFileSync(storePath, "utf8"));
      for (const family of Object.values<any>(saved.families)) {
        delete family.credentials;
        family.masterPin = "4321";
        family.editorPin = "8765";
        for (const user of family.users) delete user.username;
      }
      const family = saved.families[CODE];
      family.users.find((u: any) => u.displayName === "Ravi Patel").role = "master";
      const demo = saved.families[DEMO_FAMILY_CODE];
      demo.users = demo.users.filter((u: any) => u.displayName !== "Aarav Patel");
      saved.sessions = { "old-token": { familyCode: CODE, userId: founderId, createdAt: "2026-01-01" } };
      fs.writeFileSync(storePath, JSON.stringify(saved));
      bundle = createApp({ storePath });
    });

    it("lets each old admin set a password with the PIN once, then drops the PIN", async () => {
      expect((await logIn(app(), CODE, FOUNDER, "anything")).status).toBe(403);
      expect((await pinLogin(FOUNDER, "0000")).status).toBe(403);
      const first = await pinLogin(FOUNDER, "4321");
      expect(first.status).toBe(200);
      expect(first.body.session.user).toMatchObject({ id: founderId, role: "master" });
      expect(first.body.session.user.claimedMemberId).toBeTruthy();
      expect(first.body.state.members).toHaveLength(1);

      expect((await pinLogin(FOUNDER, "4321", "take-it-over")).status).toBe(403);
      expect((await pinLogin("Ravi Patel", "4321")).status).toBe(200);
      expect(bundle.store.getFamilyRecord(CODE).masterPin).toBeUndefined();
    });

    it("gives the PIN no power over normal members, who need a link from an admin", async () => {
      expect((await pinLogin("Asha Patel", "4321")).status).toBe(403);
      expect((await pinLogin("Nobody", "4321")).status).toBe(403);
      expect((await signUp(app(), CODE, "Asha Patel")).status).toBe(409);
      expect((await logIn(app(), CODE, "Asha Patel", "")).status).toBe(403);

      const entered = await pinLogin(FOUNDER, "4321");
      const asha = entered.body.state.users.find((u: any) => u.displayName === "Asha Patel");
      expect(asha.hasPassword).toBe(false);
      expect((await setRole(cookieOf(entered), asha.id, "master")).status).toBe(400);
      const { resetCode } = (await makeLink(cookieOf(entered), asha.id)).body;
      expect((await useLink(resetCode, PASSWORD)).status).toBe(400);
      expect((await useLink(resetCode, PASSWORD, "kush.patel")).status).toBe(409);
      expect((await useLink(resetCode, PASSWORD, "asha.patel")).status).toBe(200);
      expect((await logIn(app(), CODE, "Asha Patel", PASSWORD)).status).toBe(200);
      expect((await setRole(cookieOf(entered), asha.id, "master")).status).toBe(200);
    });

    it("ends old sessions, removes editor PINs and sets up the demo logins", async () => {
      expect(await whoAmI("samaj_session=old-token")).toBeNull();
      const saved = fs.readFileSync(storePath, "utf8");
      expect(saved).not.toContain("old-token");
      expect(saved).not.toContain("editorPin");
      for (const name of ["Harishbhai Patel", "Priya Patel", "Aarav Patel"]) {
        expect((await logIn(app(), DEMO_FAMILY_CODE, name)).status).toBe(200);
      }
    });
  });
});
