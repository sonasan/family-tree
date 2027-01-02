import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../server/app.js";
import { DEMO_FAMILY_CODE } from "../server/seed.js";
import { cookieOf, logIn, signUp } from "./helpers.js";
import { createTestDatabase } from "./testDatabase.js";

const CODE = "SHAH-2026";
const PASSWORD = "a-good-password";

describe("families kept in Neon", () => {
  let db: ReturnType<typeof createTestDatabase>;
  let tmpDir: string;
  let servers: ReturnType<typeof createApp>[];

  /** Starts a server with an empty disk, as Render does on every deploy and restart. */
  const startServer = () => {
    const storePath = path.join(tmpDir, `server-${servers.length}`, "store.json");
    const server = createApp({ storePath, database: db.database });
    servers.push(server);
    return { ...server, storePath };
  };
  type Server = ReturnType<typeof startServer>;

  const create = ({ app }: Server, code = CODE, username = "nisha.shah") =>
    request(app)
      .post("/api/families")
      .send({ code, name: "Shah Family", username, password: PASSWORD, founderName: "Nisha Shah" });
  const addPerson = ({ app }: Server, cookie: string, fullName: string) =>
    request(app).post(`/api/families/${CODE}/members`).set("Cookie", cookie).send({ member: { fullName } });
  const see = ({ app }: Server, cookie: string) =>
    request(app).get(`/api/families/${CODE}`).set("Cookie", cookie);
  const namesIn = (res: { body: { state: { members: { fullName: string }[] } } }) =>
    res.body.state.members.map((m) => m.fullName);
  const count = async (table: string) =>
    (await db.database.query(`select count(*)::int as n from ${table}`)).rows[0].n;

  beforeAll(async () => {
    db = createTestDatabase();
    await db.database.query("select 1");
  }, 30_000);
  afterAll(() => db.close());

  beforeEach(async () => {
    servers = [];
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "samaj-neon-"));
    await startServer().neon!.prepare();
    await db.database.query("truncate families cascade");
  });
  afterEach(() => {
    db.failing.on = undefined;
    vi.restoreAllMocks();
    for (const server of servers) server.sse.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("saves new families in the database and leaves the sample families in the file", async () => {
    const server = startServer();
    expect((await create(server)).status).toBe(201);
    const sample = cookieOf(await logIn(server.app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
    expect((await request(server.app).get(`/api/families/${DEMO_FAMILY_CODE}`).set("Cookie", sample)).status).toBe(200);

    const { rows } = await db.database.query("select code from families");
    expect(rows).toEqual([{ code: CODE }]);
    expect(await count("sessions")).toBe(1);
    const file = fs.readFileSync(server.storePath, "utf8");
    expect(file).toContain(DEMO_FAMILY_CODE);
    expect(file).not.toContain(CODE);
  });

  it("keeps logins, people, photos, suggestions and history when the server is replaced", async () => {
    const before = startServer();
    const admin = cookieOf(await create(before));
    const added = await addPerson(before, admin, "Asha Shah");
    expect(added.status).toBe(201);
    const picture = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 255]);
    const withPhoto = await request(before.app)
      .put(`/api/families/${CODE}/members/${added.body.createdMemberId}/photo`)
      .set("Cookie", admin)
      .set("Content-Type", "image/jpeg")
      .send(picture);
    expect(withPhoto.status).toBe(200);
    const member = cookieOf(await signUp(before.app, CODE, "Rohan Shah"));
    expect((await addPerson(before, member, "Meera Shah")).status).toBe(202);

    const after = startServer();
    const seen = await see(after, admin);
    expect(seen.status).toBe(200);
    expect(namesIn(seen)).toEqual(["Nisha Shah", "Asha Shah"]);
    expect(seen.body.state.versions.map((v: { versionNumber: number }) => v.versionNumber)).toEqual([1, 2, 3]);
    expect(seen.body.state.proposals).toHaveLength(1);
    const photoId = seen.body.state.members[1].photo;
    const photo = await request(after.app).get(`/api/families/${CODE}/photos/${photoId}`).set("Cookie", admin);
    expect(photo.body).toEqual(picture);
    expect((await request(after.app).get(`/api/families/${CODE}/photos/${photoId}`)).status).toBe(401);

    const approved = await request(after.app)
      .post(`/api/families/${CODE}/proposals/${seen.body.state.proposals[0].id}/approve`)
      .set("Cookie", admin)
      .send({});
    expect(namesIn(approved)).toContain("Meera Shah");
    const restored = await request(after.app)
      .post(`/api/families/${CODE}/versions/${seen.body.state.versions[0].id}/restore`)
      .set("Cookie", admin);
    expect(namesIn(restored)).toEqual(["Nisha Shah"]);
    expect((await logIn(after.app, CODE, "Nisha Shah", PASSWORD)).status).toBe(200);
    expect((await logIn(after.app, CODE, "Nisha Shah", "wrong-password")).status).toBe(403);
  });

  it("keeps every change when two servers run at once during a deploy", async () => {
    const [old, fresh] = [startServer(), startServer()];
    const admin = cookieOf(await create(old));
    expect((await see(fresh, admin)).status).toBe(200);
    const names = ["Asha", "Bina", "Chirag", "Deepa", "Esha", "Falguni"].map((n) => `${n} Shah`);
    const results = await Promise.all(
      names.map((name, i) => addPerson(i % 2 ? old : fresh, admin, name))
    );
    expect(results.map((r) => r.status)).toEqual(names.map(() => 201));
    for (const server of [old, fresh]) {
      const seen = await see(server, admin);
      expect(namesIn(seen).sort()).toEqual([...names, "Nisha Shah"].sort());
      expect(seen.body.state.versions).toHaveLength(names.length + 1);
    }
  });

  it("does not show or announce a change that could not be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const server = startServer();
    const admin = cookieOf(await create(server));
    const announce = vi.spyOn(server.sse, "broadcast");

    db.failing.on = /insert into family_versions/;
    const failed = await addPerson(server, admin, "Asha Shah");
    expect(failed.status).toBe(503);
    expect(failed.text).not.toContain("secret-host");
    expect(announce).not.toHaveBeenCalled();

    db.failing.on = undefined;
    expect(namesIn(await see(server, admin))).toEqual(["Nisha Shah"]);
    expect(namesIn(await addPerson(server, admin, "Bina Shah"))).toEqual(["Nisha Shah", "Bina Shah"]);
  });

  it("gives each Family Code to one family only", async () => {
    const [one, two] = [startServer(), startServer()];
    const both = await Promise.all([create(one), create(two)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await create(one, DEMO_FAMILY_CODE)).status).toBe(409);
    expect((await signUp(one.app, "NOBODY-1", "Asha Shah")).status).toBe(404);
  });

  it("finds the family from the username alone", async () => {
    const server = startServer();
    await create(server);
    const logInAs = (username: string, password = PASSWORD) =>
      request(server.app).post("/api/families/login").send({ username, password });
    expect((await logInAs("Nisha.Shah")).body.session.familyCode).toBe(CODE);
    expect((await logInAs("demo-admin", "samaj-demo")).body.session.familyCode).toBe(DEMO_FAMILY_CODE);
    const wrong = [await logInAs("nisha.shah", "wrong-password"), await logInAs("nobody.here"), await logInAs("")];
    expect(wrong.map((r) => r.status)).toEqual([403, 403, 403]);
    expect(new Set(wrong.map((r) => r.body.error)).size).toBe(1);
  });

  it("gives each username to one person only, in sample families too", async () => {
    const [one, two] = [startServer(), startServer()];
    const both = await Promise.all([create(one, "SHAH-1", "same.name"), create(two, "SHAH-2", "same.name")]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await count("families")).toBe(1);

    const admin = cookieOf(await create(one));
    expect((await signUp(one.app, CODE, "Asha Shah", PASSWORD, "same.name")).status).toBe(409);
    expect((await signUp(one.app, CODE, "Asha Shah", PASSWORD, "demo-admin")).status).toBe(409);
    expect((await signUp(one.app, DEMO_FAMILY_CODE, "Asha Shah", PASSWORD, "same.name")).status).toBe(409);
    expect((await see(two, admin)).body.state.users).toHaveLength(1);

    const asha = await signUp(one.app, CODE, "Asha Shah");
    expect(asha.status).toBe(201);
    await request(two.app)
      .delete(`/api/families/${CODE}/users/${asha.body.session.user.id}`)
      .set("Cookie", admin);
    expect((await logIn(one.app, CODE, "Asha Shah", PASSWORD)).status).toBe(403);
    expect((await signUp(two.app, CODE, "Another Asha", PASSWORD, "asha.shah")).status).toBe(201);
  });

  it("ends logins everywhere and never stores the login itself", async () => {
    const [one, two] = [startServer(), startServer()];
    const first = cookieOf(await create(one));
    const second = cookieOf(await logIn(two.app, CODE, "Nisha Shah", PASSWORD));
    const { rows } = await db.database.query("select token_hash from sessions");
    expect(rows.map((r) => r.token_hash)).not.toContain(first.split("=")[1]);

    const changed = await request(one.app)
      .post("/api/session/password")
      .set("Cookie", first)
      .send({ currentPassword: PASSWORD, newPassword: "another-good-one" });
    expect(changed.status).toBe(200);
    expect((await see(two, second)).status).toBe(401);
    const current = cookieOf(changed);
    expect((await see(two, current)).status).toBe(200);

    await request(two.app).delete("/api/session").set("Cookie", current);
    expect((await see(one, current)).status).toBe(401);
    expect(await count("sessions")).toBe(0);
  });

  it("refuses logins that are too old", async () => {
    const server = startServer();
    const admin = cookieOf(await create(server));
    await db.database.query("update sessions set expires_at = now() - interval '1 minute'");
    expect((await see(server, admin)).status).toBe(401);
    const session = await request(server.app).get("/api/session").set("Cookie", admin);
    expect(session.body).toEqual({ session: null });
  });

  it("still opens the sample families when the database is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.failing.on = /./;
    const server = startServer();
    const sample = cookieOf(await logIn(server.app, DEMO_FAMILY_CODE, "Harishbhai Patel"));
    expect((await request(server.app).get("/api/session").set("Cookie", sample)).body.session).toBeTruthy();
    expect((await create(server)).status).toBe(503);

    db.failing.on = undefined;
    expect((await create(server)).status).toBe(201);
  });
});
