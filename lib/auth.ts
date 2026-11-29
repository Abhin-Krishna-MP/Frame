import { cache } from "react";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { insert, one, remove, transaction } from "./db";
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
  const valid = stored?.match(/^([\da-f]+):[\da-f]{128}$/);
  const candidate = await passwordHash(password, valid?.[1] ?? "213863f984332ccd35047ef2a738ea29");
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(valid?.[0] ?? "0".repeat(candidate.length))) && !!valid;
}

export const getActor = cache(async () => {
  const value = (await cookies()).get(cookie)?.value;
  if (!value || !/^[\da-f]{64}$/.test(value)) return undefined;
  const session = await one("sessions", { _id: hash(value), expires: { $gt: new Date() } });
  if (!session) return undefined;
  const account = await one("accounts", { _id: session.account, active: 1 }, { projection: { email: 1, role: 1, teamId: 1 } });
  return account ? { id: account._id, email: account.email, role: account.role, teamId: account.teamId } satisfies Actor : undefined;
});

export async function startSession(account: string) {
  const jar = await cookies();
  const previous = jar.get(cookie)?.value;
  const token = randomBytes(32).toString("hex");
  const created = await transaction(async () => {
    if (!(await one("accounts", { _id: account, active: 1 }, { projection: { _id: 1 } }))) return;
    if (previous) await remove("sessions", { _id: hash(previous) });
    await insert("sessions", { _id: hash(token), account, expires: new Date(Date.now() + lifetime * 1000) });
    return true;
  });
  if (!created) return false;
  jar.set(cookie, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: lifetime });
  return true;
}

export async function endSession() {
  const jar = await cookies();
  const value = jar.get(cookie)?.value;
  if (value) await remove("sessions", { _id: hash(value) });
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
