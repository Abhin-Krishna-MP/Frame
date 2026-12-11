import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import sharp from "sharp";
import { z } from "zod";
import { adminAction, demand, evaluate, login, Problem, rate, register, requireRole, teamAction } from "@/lib/actions";
import { clientKey, endSession, getActor, validOrigin } from "@/lib/auth";
import { getTeam, mediaReference, publicChallenges, publicEvent, publicProject, publicProjects, teamWritable, workspace } from "@/lib/competition";
import { all, config, count, entryById, one, run, transaction } from "@/lib/db";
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
  console.error("FRAME request failed", error);
  return json({ error: "FRAME could not complete this request." }, 500);
}

export async function GET(_request: Request, context: Context) {
  try {
    const [action, id, extra] = (await context.params).action;
    demand(!extra, "Not found.", 404);
    if (action === "event" && !id) return json(publicEvent());
    if (action === "gallery") {
      if (!id) return json({ open: publicEvent().galleryOpen, projects: publicProjects() });
      const project = publicProject(id);
      demand(project, "Project not found.", 404);
      return json(project);
    }
    const actor = await getActor();
    if (action === "workspace" && !id) return json(workspace(requireRole(actor)));
    if (action === "media" && id) {
      demand(z.uuid().safeParse(id).success, "Artwork not found.", 404);
      const image = one<{ owner: string; bytes: Uint8Array }>("SELECT owner,bytes FROM media WHERE id=?", id);
      demand(image, "Artwork not found.", 404);
      const canView = image.owner === actor?.id || actor?.role === "admin" ||
        publicChallenges().some(challenge => challenge.art === "/api/media/" + id) ||
        publicProjects().some(project => mediaReference(project, id)) ||
        (actor?.role === "judge" && all<{ entry: string }>("SELECT entry FROM assignments WHERE judge=?", actor.id).some(({ entry }) => {
          const final = entryById(entry)?.finalData;
          return final && mediaReference(final, id);
        }));
      demand(canView, "Artwork not found.", 404);
      return new Response(Buffer.from(image.bytes), { headers: { ...noStore, "Content-Type": "image/webp", "Content-Disposition": "inline" } });
    }
    throw new Problem(404, "Not found.");
  } catch (error) { return failure(error); }
}

async function upload(request: Request, actor: Actor) {
  demand(actor.role === "admin" || actor.role === "team", "Upload is restricted.", 403);
  const team = actor.teamId ? getTeam(actor.teamId) : undefined;
  if (actor.role === "team") demand(team && teamWritable(config(), team), "The submission window is closed.", 409);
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
  return transaction(() => {
    if (team) demand(teamWritable(config(), getTeam(team.id)!), "The submission window is closed.", 409);
    demand(count("SELECT count(*) n FROM media WHERE owner=?", actor.id) < (actor.role === "admin" ? 500 : 60), "This account has reached its upload allowance.", 409);
    const id = randomUUID();
    run("INSERT INTO media VALUES (?,?,?,?)", id, actor.id, bytes, new Date().toISOString());
    return { id };
  });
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
      if (publicProject(id)) {
        const day = new Date().toISOString().slice(0, 10);
        const key = createHash("sha256").update(visitor + day).digest("hex");
        if (!one("SELECT 1 FROM views WHERE project=? AND visitor=? AND day=?", id, key, day)) {
          rate("analytics:" + client, 180, 60_000);
          run("INSERT OR IGNORE INTO views VALUES (?,?,?)", id, key, day);
        }
      }
      return json({});
    }
    if (action === "logout") { await endSession(); return json({}); }
    const actor = requireRole(await getActor());
    rate("account:" + actor.id, 100, 60_000);
    if (action === "media") return json(await upload(request, actor), 201);
    if (action === "team" || action === "choose" || action === "submission") return json(teamAction(action, requireRole(actor, "team"), input));
    if (action === "evaluation") return json(evaluate(requireRole(actor, "judge"), input));
    if (action.startsWith("admin-")) return json(await adminAction(action, requireRole(actor, "admin"), input));
    throw new Problem(404, "Not found.");
  } catch (error) { return failure(error); }
}
