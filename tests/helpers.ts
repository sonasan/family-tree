import request, { type Response } from "supertest";
import type { createApp } from "../server/app.js";
import { DEMO_PASSWORD } from "../server/seed.js";

type App = ReturnType<typeof createApp>["app"];

export function logIn(app: App, code: string, displayName: string, password = DEMO_PASSWORD) {
  return request(app).post("/api/families/login").send({ code, displayName, password });
}

export function signUp(app: App, code: string, displayName: string, password = "a-good-password") {
  return request(app).post("/api/families/signup").send({ code, displayName, password });
}

/** The login cookie from a response, ready to send back. */
export function cookieOf(res: Response): string {
  const [cookie] = (res.headers["set-cookie"] ?? []) as unknown as string[];
  if (!cookie) throw new Error(`No login cookie (${res.status}): ${res.text}`);
  return cookie.split(";")[0];
}
