import { DatabaseSync } from "node:sqlite";
import { randomBytes, randomUUID, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const { FRAME_ADMIN_EMAIL, FRAME_ADMIN_PASSWORD, FRAME_DB_PATH } = process.env;
if (!FRAME_ADMIN_EMAIL || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(FRAME_ADMIN_EMAIL) || !FRAME_ADMIN_PASSWORD || FRAME_ADMIN_PASSWORD.length < 12 || FRAME_ADMIN_PASSWORD.length > 128) {
  console.error("Set FRAME_ADMIN_EMAIL and a 12–128 character FRAME_ADMIN_PASSWORD before running npm run admin.");
  process.exit(1);
}
const path = resolve(FRAME_DB_PATH || "data/frame.sqlite");
if (!existsSync(path)) {
  console.error("Start FRAME and load / once to initialise the database.");
  process.exit(1);
}
const db = new DatabaseSync(path);
db.exec("PRAGMA busy_timeout = 5000");
const email = FRAME_ADMIN_EMAIL.trim().toLowerCase();
const salt = randomBytes(16).toString("hex");
const hash = salt + ":" + scryptSync(FRAME_ADMIN_PASSWORD, salt, 64).toString("hex");
const result = db.prepare("INSERT INTO accounts(id,email,password,role) VALUES (?,?,?,'admin') ON CONFLICT(email) DO NOTHING").run(randomUUID(), email, hash);
if (!result.changes) {
  console.error("An account already uses that address. Choose an unused administrator email.");
  process.exitCode = 1;
} else console.log("Administrator account created.");
db.close();
