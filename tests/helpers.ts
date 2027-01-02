import request, { type Response } from "supertest";
import type { createApp } from "../server/app.js";
import { DEMO_PASSWORD } from "../server/seed.js";

type App = ReturnType<typeof createApp>["app"];

const DEMO_LOGINS: Record<string, string> = {
  "SAMAJ-1947 Harishbhai Patel": "demo-admin",
  "SAMAJ-1947 Priya Patel": "demo-editor",
  "SAMAJ-1947 Aarav Patel": "demo-member",
  "SAMAJ-500 Harishbhai Patel": "demo-500"
};

/** The username that people in the tests choose: "Kush Patel" is kush.patel. */
export function usernameFor(displayName: string, code = ""): string {
  const own = displayName.trim().toLowerCase().replace(/\s+/g, ".");
  return DEMO_LOGINS[`${code} ${displayName}`] ?? own;
}

export function logIn(app: App, code: string, displayName: string, password = DEMO_PASSWORD) {
  return request(app)
    .post("/api/families/login")
    .send({ username: usernameFor(displayName, code), password });
}

export function signUp(
  app: App,
  code: string,
  displayName: string,
  password = "a-good-password",
  username = usernameFor(displayName)
) {
  return request(app).post("/api/families/signup").send({ code, displayName, username, password });
}

/** The login cookie from a response, ready to send back. */
export function cookieOf(res: Response): string {
  const [cookie] = (res.headers["set-cookie"] ?? []) as unknown as string[];
  if (!cookie) throw new Error(`No login cookie (${res.status}): ${res.text}`);
  return cookie.split(";")[0];
}
