import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { characterArtwork } from "./character-artwork";
import { passwordHash, startSession, verifyPassword } from "./auth";
import { getTeam, judgingOpen, teamProfileWritable, teamWritable } from "./competition";
import { all, config, count, db, entryById, entryFor, exists, insert, one, remove, transaction, update, type Row } from "./db";
import { hasValidProjectUrl } from "./display";
import { duplicateKey, eventToMongo, nameKey } from "./mongo-models";
import { accountSchema, challengeSchema, eventSchema, eventState, eventTimelineSchema, projectSchema, teamSchema, type Actor, type Role, type Team } from "./model";

export class Problem extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "Problem";
  }
}
export const demand: (condition: unknown, message: string, status?: number) => asserts condition = (condition, message, status = 400) => {
  if (!condition) throw new Problem(status, message);
};
export async function rate(key: string, max: number, duration: number) {
  const collection = (await db()).connection.db!.collection<Row<"rate">>("rate");
  const reset = { $lte: [{ $ifNull: ["$expires", new Date(0)] }, "$$NOW"] };
  const increment = () => collection.findOneAndUpdate({ _id: key }, [{ $set: {
    count: { $cond: [reset, 1, { $min: [max + 1, { $add: ["$count", 1] }] }] },
    expires: { $cond: [reset, { $add: ["$$NOW", duration] }, "$expires"] }
  } }], { upsert: true, returnDocument: "after" });
  const row = await increment().catch(error => {
    if (!duplicateKey(error)) throw error;
    return increment();
  });
  demand(row && row.count <= max, "Too many requests. Wait a moment and try again.", 429);
}
const uuid = z.uuid();
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(70);
const stamp = () => new Date().toISOString();
const encode = JSON.stringify;
async function audit(actor: Actor, message: string) {
  const last = await one("audit", {}, { sort: { _id: -1 }, projection: { _id: 1 } });
  await insert("audit", { _id: (last?._id ?? 0) + 1, actor: actor.id, message, date: new Date() });
}
const challengeFor = async (id: string) => (await one("challenges", { _id: id }))?.data;
const emailAvailable = async (email: string) => !await exists("accounts", { emailKey: nameKey(email) });
const teamNameAvailable = async (name: string, id = "") => !await exists("teams", { nameKey: nameKey(name), _id: { $ne: id } });
export async function assertActive(actor: Actor) {
  demand(await exists("accounts", { _id: actor.id, active: 1, role: actor.role }), "Sign in to continue.", 401);
}
async function addTeam(account: z.infer<typeof accountSchema>, team: Team, password: string) {
  demand(await emailAvailable(account.email), "An account already uses this email.", 409);
  demand(await teamNameAvailable(team.name), "This team name is already registered.", 409);
  const id = randomUUID();
  const accountId = randomUUID();
  await insert("teams", { _id: id, name: team.name, nameKey: nameKey(team.name), data: team });
  await insert("accounts", { _id: accountId, email: account.email, emailKey: nameKey(account.email), password, role: "team", teamId: id });
  return { id, accountId };
}
function checkTeamSize(team: Team, event: Awaited<ReturnType<typeof config>>) {
  demand(team.members.length + 1 >= event.minTeam && team.members.length + 1 <= event.maxTeam, `Enter between ${event.minTeam} and ${event.maxTeam} people, including the team leader.`);
}
export function requireRole(actor: Actor | undefined, role?: Role): Actor {
  demand(actor, "Sign in to continue.", 401);
  demand(!role || actor.role === role, "This action is restricted.", 403);
  return actor;
}

export async function login(body: unknown, client: string) {
  const { email, password } = accountSchema.parse(body);
  await rate("login:" + client, 100, 15 * 60000);
  await rate("login-email:" + email, 8, 15 * 60000);
  const account = await one("accounts", { emailKey: nameKey(email) });
  const matches = await verifyPassword(password, account?.password);
  demand(matches && account?.active, "Email or password is incorrect.", 401);
  demand(await startSession(account._id), "Email or password is incorrect.", 401);
  return { role: account.role };
}

const registrationBody = z.object({ account: accountSchema, team: teamSchema });
export async function register(body: unknown, client: string) {
  await rate("register:" + client, 18, 60 * 60000);
  const { account, team } = registrationBody.parse(body);
  demand(eventState(await config()).registration, "Registration is closed.", 409);
  const password = await passwordHash(account.password);
  const created = await transaction(async () => {
    const event = await config();
    demand(eventState(event).registration, "Registration is closed.", 409);
    checkTeamSize(team, event);
    return addTeam(account, team, password);
  });
  await startSession(created.accountId);
  return created;
}

export function teamAction(action: string, actor: Actor, input: unknown) {
  return transaction(async () => {
    await assertActive(actor);
    const team = actor.teamId ? await getTeam(actor.teamId) : undefined;
    demand(team, "Your account is missing a team.", 404);
    const event = await config();
    const now = stamp();
    const writable = teamWritable(event, team, now);
    const entry = await entryFor(team.id);
    const assigned = entry?.finalData?.challenge ?? team.selected ?? entry?.data.challenge;
    if (action === "spin") {
      if (assigned) return { slug: assigned };
      demand(now < event.deadline || writable, "The character draw has closed.", 409);
      const options = Object.values(characterArtwork);
      const slug = options[randomInt(options.length)];
      await update("teams", { _id: team.id }, { selected: slug });
      return { slug };
    }
    if (action === "team") {
      demand(teamProfileWritable(event, team, now), "Team information is read-only after the deadline.", 409);
      const data = teamSchema.parse(input);
      checkTeamSize(data, event);
      demand(await teamNameAvailable(data.name, team.id), "This team name is already registered.", 409);
      await update("teams", { _id: team.id }, { name: data.name, nameKey: nameKey(data.name), data });
      return {};
    }
    demand(writable, "The submission window is closed for your team.", 409);
    const body = z.object({ project: projectSchema, final: z.boolean(), updatedAt: z.iso.datetime({offset:true}).nullable().optional() }).parse(input);
    const project = body.project;
    demand(assigned, "Spin the wheel to receive your team’s character pair.", 409);
    demand(project.challenge === assigned, "Your team’s assigned character pair is fixed.", 409);
    const challenge = await challengeFor(assigned);
    demand(challenge, "The assigned challenge is unavailable.", 404);
    const images = [...new Set([project.thumbnail, ...project.screenshots].filter(Boolean))];
    if (images.length) demand(await count("media", { _id: { $in: images }, owner: actor.id }) === images.length, "Upload your own screenshots.");
    const sameData = encode(project);
    demand(!project.repo || hasValidProjectUrl(project.repo, true), "Enter a public GitHub repository URL (https://github.com/owner/repo).");
    if (body.final) {
      demand(project.title && project.description && project.live && project.thumbnail && project.agreed, "Enter a project title, description, website URL and thumbnail, then agree to the rules.");
      demand(!challenge.custom || (project.customUniverse && project.scenario), "Describe your custom universe and fictional scenario.");
      demand(!event.requireRepo || project.repo, "Add your public GitHub repository URL.");
      if (entry?.finalData && encode(entry.finalData) === sameData && encode(entry.data) === sameData) return { id: entry.id, submittedAt: entry.submittedAt, updatedAt: entry.updatedAt };
    }
    if (body.updatedAt !== undefined) demand(body.updatedAt === (entry?.updatedAt ?? null), "This draft changed elsewhere. Reload the dashboard before saving.", 409);
    const id = entry?.id ?? randomUUID();
    const updatedAt = entry && entry.updatedAt >= now ? new Date(Date.parse(entry.updatedAt) + 1).toISOString() : now;
    const finalChanged = body.final && (!entry?.finalData || encode(entry.finalData) !== sameData);
    const draft = { data: project, updatedAt: new Date(updatedAt) };
    const fields = finalChanged ? { ...draft, finalData: project, submittedAt: new Date(now) } : draft;
    if (entry) await update("entries", { _id: id }, fields);
    else await insert("entries", { _id: id, teamId: team.id, ...fields });
    if (finalChanged) {
      const version = await count("revisions", { entry: id }) + 1;
      await insert("revisions", { entry: id, version, data: project, date: new Date(now) });
    }
    const saved = (await entryById(id))!;
    return { id, submittedAt: saved.submittedAt, updatedAt };
  });
}

export function evaluate(actor: Actor, input: unknown) {
  const body = z.object({ entry: uuid, scores: z.record(slug, z.number().int().nonnegative()), feedback: z.string().trim().max(4500), final: z.boolean() }).parse(input);
  return transaction(async () => {
    const event = await config();
    await assertActive(actor);
    demand(judgingOpen(event), "Judging is currently closed.", 409);
    demand(await exists("assignments", { judge: actor.id, entry: body.entry }), "This project is not assigned to your account.", 403);
    const previous = await one("evaluations", { judge: actor.id, entry: body.entry });
    demand(!previous || !previous.data.final, "This evaluation has already been finalised.", 409);
    const scores: Record<string, number> = {};
    for (const criterion of event.criteria) {
      const score = body.scores[criterion.key];
      demand(score !== undefined || !body.final, "Score every criterion before submitting.");
      if (score === undefined) continue;
      demand(score <= criterion.max, `${criterion.label} must be between 0 and ${criterion.max}.`);
      scores[criterion.key] = score;
    }
    await update("evaluations", { judge: actor.id, entry: body.entry }, { data: { scores, feedback: body.feedback, final: body.final } }, true);
    return {};
  });
}

export async function adminAction(action: string, actor: Actor, input: unknown) {
  if (action === "admin-history") {
    await assertActive(actor);
    const body = z.object({ entry: uuid }).parse(input);
    return (await all("revisions", { entry: body.entry }, { sort: { version: -1 } })).map(({ version, date, data }) => ({ version, date: date.toISOString(), data }));
  }
  if (action === "admin-team-create") {
    const records = z.object({ teams: z.array(registrationBody).min(1).max(50) }).parse(input).teams;
    const hashes: string[] = [];
    for (const record of records) hashes.push(await passwordHash(record.account.password));
    return transaction(async () => {
      await assertActive(actor);
      const event = await config();
      for (const [index, { account, team }] of records.entries()) {
        checkTeamSize(team, event);
        await addTeam(account, team, hashes[index]);
      }
      await audit(actor, `Created ${records.length} team account(s)`);
      return {};
    });
  }
  if (action === "admin-judge-create") {
    const account = accountSchema.parse(input);
    const password = await passwordHash(account.password);
    return transaction(async () => {
      await assertActive(actor);
      demand(await emailAvailable(account.email), "An account already uses this email.", 409);
      await insert("accounts", { _id: randomUUID(), email: account.email, emailKey: nameKey(account.email), password, role: "judge" });
      await audit(actor, `Created judge ${account.email}`);
      return {};
    });
  }
  return transaction(async () => {
    await assertActive(actor);
    const event = await config();
    const now = stamp();
    if (action === "admin-event" || action === "admin-timeline" || action === "admin-gallery") {
      const body = action === "admin-event"
        ? z.object({ event: eventSchema, confirm: z.boolean() }).parse(input)
        : action === "admin-timeline"
          ? { event: eventSchema.parse({ ...event, ...eventTimelineSchema.parse(input), registration: true, challengesPublished: true, submissionsEnabled: true }), confirm: true }
          : { event: { ...event, galleryEnabled: z.object({ enabled: z.boolean() }).parse(input).enabled }, confirm: true };
      const next = body.event;
      const oldState = eventState(event, now);
      const nextState = eventState(next, now);
      demand(body.confirm || (["registration", "challengesPublished", "submissionsEnabled", "galleryEnabled", "resultsPublished"] as const).every(key => next[key] === event[key]) && oldState.phase === nextState.phase && oldState.galleryOpen === nextState.galleryOpen && oldState.results === nextState.results, "Confirm this change to public access or competition phase.");
      demand(!event.resultsPublished || !next.resultsPublished || (
        encode(event.awards) === encode(next.awards) && (["deadline", "galleryAt", "judgingAt", "judgingClose", "resultsAt", "galleryEnabled", "submissionsEnabled"] as const).every(key => event[key] === next[key])
      ), "Unpublish results before changing the award plan or release gates.", 409);
      demand(!await exists("evaluations", {}) || encode(event.criteria) === encode(next.criteria), "The rubric is locked after the first evaluation.", 409);
      if (next.resultsPublished && !event.resultsPublished) {
        demand(now >= event.judgingClose && next.galleryEnabled, "Close judging and enable the gallery before scheduling results.", 409);
        demand(await exists("winners", { _id: { $in: next.awards.map(award => award.key) } }), "Select at least one winner before publishing.");
      }
      await update("event", { _id: 1 }, { data: eventToMongo(next) });
      await audit(actor, `Updated event configuration (${oldState.phase} → ${nextState.phase})`);
      return {};
    }
    if (action === "admin-challenge") {
      const challenge = challengeSchema.parse(input);
      if (challenge.art.startsWith("/api/media/")) {
        const image = await one("media", { _id: challenge.art.split("/").pop()! });
        demand(image && await exists("accounts", { _id: image.owner, role: "admin" }), "Upload the challenge artwork first.");
      }
      await update("challenges", { _id: challenge.slug }, { data: challenge }, true);
      await audit(actor, `Saved challenge ${challenge.slug}`);
      return {};
    }
    if (action === "admin-team") {
      const body = z.object({ id: uuid, team: teamSchema, active: z.boolean(), exceptionUntil: z.union([z.literal(""), z.iso.datetime({ offset: true })]).optional() }).parse(input);
      demand(await getTeam(body.id), "Team not found.", 404);
      checkTeamSize(body.team, event);
      demand(await teamNameAvailable(body.team.name, body.id), "This team name is already registered.", 409);
      const exception = body.exceptionUntil ? new Date(body.exceptionUntil).toISOString() : null;
      if (exception) demand(exception <= event.judgingAt && (exception <= event.galleryAt || !event.galleryEnabled) && exception > event.deadline, "An exception must end after the deadline and before gallery release or judging.");
      await update("teams", { _id: body.id }, { name: body.team.name, nameKey: nameKey(body.team.name), data: body.team, ...(body.exceptionUntil !== undefined ? { exceptionUntil: exception ? new Date(exception) : null } : {}) });
      const account = await one("accounts", { teamId: body.id }, { projection: { _id: 1 } });
      if (account) {
        await update("accounts", { _id: account._id }, { active: Number(body.active) });
        if (!body.active) await remove("sessions", { account: account._id });
      }
      await audit(actor, `Updated team ${body.id}${exception ? " · deadline exception until " + exception : ""}`);
      return {};
    }
    if (action === "admin-judge") {
      const body = z.object({ judge: uuid, active: z.boolean() }).parse(input);
      demand(await exists("accounts", { _id: body.judge, role: "judge" }), "Judge not found.", 404);
      demand(!event.resultsPublished, "Unpublish results before changing judge access.", 409);
      await update("accounts", { _id: body.judge }, { active: Number(body.active) });
      if (!body.active) await remove("sessions", { account: body.judge });
      await audit(actor, `Updated judge access ${body.judge}`);
      return {};
    }
    if (action === "admin-assign") {
      const body = z.object({ judge: uuid, entry: uuid, assigned: z.boolean() }).parse(input);
      demand(!event.resultsPublished, "Unpublish results before changing assignments.", 409);
      demand(await exists("accounts", { _id: body.judge, role: "judge", active: 1 }) && (await entryById(body.entry))?.finalData, "Choose an active judge and a final submission.");
      const assignment = { judge: body.judge, entry: body.entry };
      if (body.assigned) await update("assignments", assignment, assignment, true);
      else {
        demand(!await exists("evaluations", assignment), "This assignment already has an evaluation.", 409);
        await remove("assignments", assignment);
      }
      await audit(actor, `${body.assigned ? "Assigned" : "Unassigned"} judge ${body.judge} to ${body.entry}`);
      return {};
    }
    if (action === "admin-moderate") {
      const body = z.object({ entry: uuid, visible: z.boolean() }).parse(input);
      demand((await entryById(body.entry))?.finalData, "Final submission not found.", 404);
      demand(body.visible || !event.resultsPublished || !await exists("winners", { entry: body.entry }), "Unpublish results before hiding a winning project.", 409);
      await update("entries", { _id: body.entry }, { visible: Number(body.visible) });
      await audit(actor, `${body.visible ? "Approved" : "Hid"} gallery entry ${body.entry}`);
      return {};
    }
    if (action === "admin-award") {
      const body = z.object({ key: slug, entry: z.union([z.literal(""), uuid]) }).parse(input);
      demand(!event.resultsPublished, "Unpublish results before changing winners.", 409);
      demand(event.awards.some(award => award.key === body.key), "Award not found.", 404);
      if (body.entry) {
        const entry = await entryById(body.entry);
        demand(entry?.finalData && entry.visible, "Choose an approved final submission.");
        await update("winners", { _id: body.key }, { entry: body.entry }, true);
      } else await remove("winners", { _id: body.key });
      await audit(actor, `Updated winner for ${body.key}`);
      return {};
    }
    if (action === "admin-announce") {
      const body = z.object({ title: z.string().trim().min(1).max(100), message: z.string().trim().min(1).max(3000) }).parse(input);
      const last = await one("announcements", {}, { sort: { _id: -1 }, projection: { _id: 1 } });
      await insert("announcements", { _id: (last?._id ?? 0) + 1, ...body, date: new Date(now) });
      await audit(actor, "Published announcement " + body.title);
      return {};
    }
    throw new Problem(404, "Action not found.");
  });
}
