import { Readable } from "node:stream";
import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { adminAction, assertActive, demand, evaluate, login, Problem, rate, register, requireRole, teamAction } from "@/lib/actions";
import { clientKey, endSession, getActor, validOrigin } from "@/lib/auth";
import { canViewMedia, getTeam, publicEvent, publicGallery, publicProject, teamWritable, workspace } from "@/lib/competition";
import { config, count, db, exists, insert, one, readSnapshot, transaction, update } from "@/lib/db";
import { blobId, storeImage, streamImage } from "@/lib/media";
import { databaseError } from "@/lib/mongodb";
import { duplicateKey } from "@/lib/mongo-models";
import type { Actor } from "@/lib/model";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ action: string[] }> };
const noStore = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: noStore });

function failure(error: unknown) {
  if (
    error instanceof Problem ||
    (error instanceof Error && error.name === "Problem" && typeof (error as Partial<Problem>).status === "number")
  ) {
    return json({ error: error.message }, (error as Problem).status);
  }
  if (
    error instanceof z.ZodError ||
    (error instanceof Error && error.name === "ZodError" && Array.isArray((error as z.ZodError).issues))
  ) {
    const issue = (error as z.ZodError).issues[0];
    return json({ error: `${issue?.path.join(".") || "Input"}: ${issue?.message || "Invalid input"}` }, 400);
  }
  console.error("FRAME request failed", databaseError(error));
  return json({ error: "FRAME could not complete this request." }, 500);
}

export async function GET(_request: Request, context: Context) {
  try {
    const [action, id, extra] = (await context.params).action;
    demand(!extra, "Not found.", 404);
    if (action === "event" && !id) return json(await publicEvent());
    if (action === "gallery") {
      if (!id) return json(await publicGallery());
      const project = await publicProject(id);
      demand(project, "Project not found.", 404);
      return json(project);
    }
    if (action === "workspace" && !id) return json(await workspace(requireRole(await getActor())));
    if (action === "media" && id) {
      demand(z.uuid().safeParse(id).success, "Artwork not found.", 404);
      const allowed = await readSnapshot(async () => {
        const image = await one("media", { _id: id });
        return image && await canViewMedia(id, image.owner, await getActor());
      });
      demand(allowed, "Artwork not found.", 404);
      const stream = Readable.toWeb(streamImage(await db(), id)) as ReadableStream<Uint8Array<ArrayBuffer>>;
      return new Response(stream, { headers: { ...noStore, "Content-Type": "image/webp", "Content-Disposition": "inline" } });
    }
    throw new Problem(404, "Not found.");
  } catch (error) { return failure(error); }
}

async function upload(request: Request, actor: Actor) {
  demand(actor.role === "admin" || actor.role === "team", "Upload is restricted.", 403);
  const team = actor.teamId ? await getTeam(actor.teamId) : undefined;
  if (actor.role === "team") demand(team && teamWritable(await config(), team), "The submission window is closed.", 409);
  const length = Number(request.headers.get("content-length"));
  demand(length > 0 && length <= 8 * 1024 * 1024 + 4096, "Upload an image smaller than 8 MB.", 413);
  let form: FormData;
  try { form = await request.formData(); } catch { throw new Problem(400, "Select a valid image."); }
  const file = form.get("image");
  demand(file instanceof File && file.size > 0 && file.size <= 8 * 1024 * 1024, "Select a JPEG, PNG, WebP or AVIF image smaller than 8 MB.");
  let bytes: Buffer;
  try {
    const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 32_000_000 });
    const info = await image.metadata();
    demand(info.format && ["jpeg", "png", "webp", "heif"].includes(info.format) && (info.pages ?? 1) === 1, "Select a JPEG, PNG, WebP or AVIF still image.");
    image.rotate();
    if (form.get("crop") === "true") image.resize(1440, 810, { fit: "cover", position: "centre" });
    else image.resize({ width: 1700, height: 1200, fit: "inside", withoutEnlargement: true });
    bytes = await image.webp({ quality: 84 }).toBuffer();
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400, "The image could not be decoded.");
  }
  const id = randomUUID();
  const store = await db();
  const checkAllowance = async () => {
    await assertActive(actor);
    if (team) demand(teamWritable(await config(), (await getTeam(team.id))!), "The submission window is closed.", 409);
    demand(await count("media", { owner: actor.id }) < (actor.role === "admin" ? 500 : 60), "This account has reached its upload allowance.", 409);
  };
  await checkAllowance();
  try {
    await storeImage(store, id, bytes);
    await transaction(async () => {
      await checkAllowance();
      await insert("media", { _id: id, owner: actor.id, createdAt: new Date() });
    });
  } catch (error) {
    // A failed commit can have an unknown outcome. Keep bytes unless rejection is definitive.
    if (error instanceof Problem) await store.bucket.delete(blobId(id)).catch(() => {});
    throw error;
  }
  return { id };
}

export async function POST(request: Request, context: Context) {
  try {
    demand(validOrigin(request), "This request did not originate from FRAME.", 403);
    const [action, ...rest] = (await context.params).action;
    demand(!rest.length, "Not found.", 404);
    const client = clientKey(request);
    let input: unknown;
    if (action !== "media") {
      demand(request.headers.get("content-type")?.startsWith("application/json"), "Send JSON for this request.", 415);
      const reader = request.body?.getReader();
      if (!reader) throw new Problem(400, "Request body is missing.");
      const decoder = new TextDecoder();
      let size = 0;
      let body = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 400_000) {
          await reader.cancel();
          throw new Problem(413, "Request is too large.");
        }
        body += decoder.decode(value, { stream: true });
      }
      try { input = JSON.parse(body + decoder.decode()); } catch { throw new Problem(400, "Enter valid JSON."); }
    }
    if (action === "login") return json(await login(input, client));
    if (action === "register") return json(await register(input, client), 201);
    if (action === "view") {
      const { id, visitor } = z.object({ id: z.uuid(), visitor: z.uuid() }).parse(input);
      if (await publicProject(id)) {
        const utcDay = new Date().toISOString().slice(0, 10);
        const day = new Date(utcDay);
        const key = createHash("sha256").update(visitor + utcDay).digest("hex");
        const view = { project: id, visitor: key, day };
        if (!await exists("views", view)) {
          await rate("analytics:" + client, 180, 60_000);
          await update("views", view, view, true).catch(error => {
            if (!duplicateKey(error)) throw error;
          });
        }
      }
      return json({});
    }
    if (action === "logout") { await endSession(); return json({}); }
    const actor = requireRole(await getActor());
    await rate("account:" + actor.id, 100, 60_000);
    if (action === "media") return json(await upload(request, actor), 201);
    if (action === "team" || action === "choose" || action === "submission") return json(await teamAction(action, requireRole(actor, "team"), input));
    if (action === "evaluation") return json(await evaluate(requireRole(actor, "judge"), input));
    if (action.startsWith("admin-")) return json(await adminAction(action, requireRole(actor, "admin"), input));
    throw new Problem(404, "Not found.");
  } catch (error) { return failure(error); }
}
