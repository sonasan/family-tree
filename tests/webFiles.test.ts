import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";

describe("Serving the built website", () => {
  let tmpDir: string;
  let appBundle: ReturnType<typeof createApp>;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "samaj-web-"));
    const webDir = path.join(tmpDir, "dist");
    fs.mkdirSync(path.join(webDir, "assets"), { recursive: true });
    fs.writeFileSync(path.join(webDir, "index.html"), "<!doctype html><title>Family Tree</title>");
    fs.writeFileSync(path.join(webDir, "assets", "TreeView3D-new.js"), "export {};");
    appBundle = createApp({ storePath: path.join(tmpDir, "store.json"), webDir });
  });

  afterEach(() => {
    appBundle.sse.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("sends scripts as JavaScript and the page for any other address", async () => {
    const script = await request(appBundle.app).get("/assets/TreeView3D-new.js");
    expect(script.status).toBe(200);
    expect(script.headers["content-type"]).toContain("javascript");

    const page = await request(appBundle.app).get("/some/page");
    expect(page.status).toBe(200);
    expect(page.text).toContain("Family Tree");
  });

  it("answers 404 for a script from an earlier deploy, not the page", async () => {
    const res = await request(appBundle.app).get("/assets/TreeView3D-old.js");
    expect(res.status).toBe(404);
    expect(res.text).not.toContain("Family Tree");
  });
});
