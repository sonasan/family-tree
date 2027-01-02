/**
 * Makes a password link from the server, for a family whose only admin forgot their password.
 * Stop the app first: it keeps the data in memory and would overwrite the change.
 *
 *   npm run reset-link -- PATEL-2026 "Kush Patel" https://your-site.example
 */
import { buildResetLink } from "../shared/resetLink.js";
import { LocalStore } from "./localStore.js";

const [code, name, site = "http://localhost:5173"] = process.argv.slice(2);
if (!code || !name) {
  console.error('Usage: npm run reset-link -- FAMILY-CODE "Full Name" [site address]');
  process.exit(1);
}

const store = new LocalStore();
const family = store.getFamilyRecord(code);
const wanted = name.trim().toLowerCase();
const user = family.users.find((u) => u.displayName.toLowerCase() === wanted);
if (!user) {
  console.error(`No account called "${name}" in ${family.code}.`);
  process.exit(1);
}
const { resetCode } = store.createResetCode(family, user.id);
console.log(
  buildResetLink({ familyCode: family.code, displayName: user.displayName, resetCode }, site.replace(/\/$/, ""))
);
