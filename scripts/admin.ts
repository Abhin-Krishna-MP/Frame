import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { closeDb, exists, insert, transaction } from "../lib/db";
import { databaseError } from "../lib/mongodb";
import { nameKey } from "../lib/mongo-models";

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const email = process.env.FRAME_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.FRAME_ADMIN_PASSWORD;
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !password || password.length < 12 || password.length > 128) {
    console.error("Set FRAME_ADMIN_EMAIL and a 12–128 character FRAME_ADMIN_PASSWORD before running npm run admin.");
    process.exitCode = 1;
    return;
  }
  const salt = randomBytes(16).toString("hex");
  const hash = salt + ":" + scryptSync(password, salt, 64).toString("hex");
  const emailKey = nameKey(email);
  const created = await transaction(async () => {
    if (await exists("accounts", { emailKey })) return false;
    await insert("accounts", { _id: randomUUID(), email, emailKey, password: hash, role: "admin" });
    return true;
  });
  if (created) console.log("Administrator account created.");
  else {
    console.error("An account already uses that address. Choose an unused administrator email.");
    process.exitCode = 1;
  }
}
main().catch(error => {
  console.error("FRAME administrator setup failed.", databaseError(error));
  process.exitCode = 1;
}).finally(closeDb);
