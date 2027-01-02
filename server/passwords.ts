import crypto from "node:crypto";

const KEY_BYTES = 32;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password.normalize("NFKC"), salt, KEY_BYTES);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, key] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !key) return false;
  const actual = crypto.scryptSync(password.normalize("NFKC"), Buffer.from(salt, "hex"), KEY_BYTES);
  return crypto.timingSafeEqual(actual, Buffer.from(key, "hex"));
}

/** Session tokens and reset codes are long and random, so a fast hash is enough to store them. */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
