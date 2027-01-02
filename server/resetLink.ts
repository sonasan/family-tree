/**
 * Makes a password link from the server, for a family whose only admin forgot their password.
 * Uses the database in .env.local if there is one. For a family kept in the local file, stop the
 * app first: it keeps that data in memory and would overwrite the change.
 *
 *   npm run reset-link -- RAWAL-2026 "Paresh Rawal" https://your-site.example
 */
import { buildResetLink } from "../shared/resetLink.js";
import { connectDatabase } from "./database.js";
import { Families } from "./families.js";
import { LocalStore } from "./localStore.js";
import { NeonFamilies } from "./neonFamilies.js";
import { findUserByName, StoreError } from "./store.js";

const [code, name, site = "http://localhost:5173"] = process.argv.slice(2);
if (!code || !name) {
  console.error('Usage: npm run reset-link -- FAMILY-CODE "Full Name" [site address]');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
const families = new Families(
  new LocalStore(),
  databaseUrl ? new NeonFamilies(connectDatabase(databaseUrl)) : undefined
);

try {
  const link = await families.changeByCode(code, (store) => {
    const family = store.getFamilyRecord(code);
    const user = findUserByName(family, name);
    if (!user) throw new StoreError(`No account called "${name}" in ${family.code}.`, 404);
    const { resetCode } = store.createResetCode(family, user.id);
    return {
      familyCode: family.code,
      displayName: user.displayName,
      username: user.username,
      resetCode
    };
  });
  console.log(buildResetLink(link, site.replace(/\/$/, "")));
  process.exit(0);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
