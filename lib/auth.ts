import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { one, run } from "./db";
import type { Actor } from "./model";

const derive = promisify(scrypt);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const cookie = "frame_session";
const lifetime = 7 * 86400;
const secure = () => process.env.FRAME_COOKIE_SECURE !== "false" && (process.env.FRAME_ORIGIN?.startsWith("https:") ?? process.env.NODE_ENV === "production");

export async function passwordHash(password: string, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + (await derive(password, salt, 64) as Buffer).toString("hex");
}
export async function verifyPassword(password: string, stored?: string) {
  const candidate = await passwordHash(password, stored?.split(":")[0] ?? "213863f984332ccd35047ef2a738ea29");
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(stored ?? "0".repeat(candidate.length))) && !!stored;
}

export async function getActor() {
  const value = (await cookies()).get(cookie)?.value;
  if (!value || !/^[\da-f]{64}$/.test(value)) return undefined;
  return one<Actor>("SELECT a.id,a.email,a.role,a.teamId FROM sessions s JOIN accounts a ON a.id=s.account WHERE s.token=? AND s.expires>? AND a.active=1", hash(value), Date.now());
}

export async function startSession(account: string) {
  const jar = await cookies();
  const previous = jar.get(cookie)?.value;
  if (previous) run("DELETE FROM sessions WHERE token=?", hash(previous));
  run("DELETE FROM sessions WHERE expires<=?", Date.now());
  const token = randomBytes(32).toString("hex");
  run("INSERT INTO sessions VALUES (?,?,?)", hash(token), account, Date.now() + lifetime * 1000);
  jar.set(cookie, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: lifetime });
}

export async function endSession() {
  const jar = await cookies();
  const value = jar.get(cookie)?.value;
  if (value) run("DELETE FROM sessions WHERE token=?", hash(value));
  jar.delete(cookie);
}

export function clientKey(request: Request) {
  const header = process.env.FRAME_CLIENT_IP_HEADER;
  return hash((header && request.headers.get(header)?.split(",")[0].trim()) || "frame-anonymous");
}
export function validOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    if (process.env.FRAME_ORIGIN) return new URL(origin).origin === new URL(process.env.FRAME_ORIGIN).origin;
    const host = request.headers.get("host");
    return new URL(origin).host === host;
  } catch { return false; }
}
