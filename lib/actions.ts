import { randomUUID } from "node:crypto";
import { z } from "zod";
import { passwordHash, startSession, verifyPassword } from "./auth";
import { getTeam, judgingOpen, teamWritable } from "./competition";
import { all, config, count, encode, entryById, entryFor, listChallenges, one, run, transaction } from "./db";
import { accountSchema, challengeSchema, eventSchema, eventState, projectSchema, teamSchema, type Actor, type Role, type Team } from "./model";

export class Problem extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "Problem";
  }
}
export const demand: (condition: unknown, message: string, status?: number) => asserts condition = (condition, message, status = 400) => {
  if (!condition) throw new Problem(status, message);
};
export function rate(key: string, max: number, duration: number) {
  const now = Date.now();
  run("DELETE FROM rate WHERE expires<=?", now);
  const row = one<{ count: number }>(
    "INSERT INTO rate VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count", key, now + duration
  );
  demand(row && row.count <= max, "Too many requests. Wait a moment and try again.", 429);
}
const uuid = z.uuid();
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(70);
const stamp = () => new Date().toISOString();
const audit = (actor: Actor, message: string) => run("INSERT INTO audit(actor,message,date) VALUES (?,?,?)", actor.id, message, stamp());
const challengeFor = (slug: string) => listChallenges().find(challenge => challenge.slug === slug);
const bootstrapped = (email: string) => !one("SELECT 1 FROM accounts WHERE email=?", email);
const teamNameAvailable = (name: string, id = "") => !one("SELECT 1 FROM teams WHERE name=? AND id<>?", name, id);
function addTeam(account: z.infer<typeof accountSchema>, team: Team, password: string) {
  demand(bootstrapped(account.email), "An account already uses this email.", 409);
  demand(teamNameAvailable(team.name), "This team name is already registered.", 409);
  const id = randomUUID();
  const accountId = randomUUID();
  run("INSERT INTO teams(id,name,data) VALUES (?,?,?)", id, team.name, encode(team));
  run("INSERT INTO accounts(id,email,password,role,teamId) VALUES (?,?,?,'team',?)", accountId, account.email, password, id);
  return { id, accountId };
}
function checkTeamSize(team: Team) {
  const event = config();
  demand(team.members.length + 1 >= event.minTeam && team.members.length + 1 <= event.maxTeam, `Enter between ${event.minTeam} and ${event.maxTeam} people, including the team leader.`);
}
export function requireRole(actor: Actor | undefined, role?: Role): Actor {
  demand(actor, "Sign in to continue.", 401);
  demand(!role || actor.role === role, "This action is restricted.", 403);
  return actor;
}

export async function login(body: unknown, client: string) {
  const { email, password } = accountSchema.parse(body);
  rate("login:" + client, 100, 15 * 60000);
  rate("login-email:" + email, 8, 15 * 60000);
  const account = one<{ id: string; password: string; active: number; role: Role }>("SELECT id,password,active,role FROM accounts WHERE email=?", email);
  const matches = await verifyPassword(password, account?.password);
  demand(matches && account?.active, "Email or password is incorrect.", 401);
  await startSession(account.id);
  return { role: account.role };
}

const registrationBody = z.object({ account: accountSchema, team: teamSchema });
export async function register(body: unknown, client: string) {
  rate("register:" + client, 18, 60 * 60000);
  const { account, team } = registrationBody.parse(body);
  demand(eventState(config()).registration, "Registration is closed.", 409);
  const password = await passwordHash(account.password);
  const created = transaction(() => {
    demand(eventState(config()).registration, "Registration is closed.", 409);
    checkTeamSize(team);
    return addTeam(account, team, password);
  });
  await startSession(created.accountId);
  return created;
}

export function teamAction(action: string, actor: Actor, input: unknown) {
  return transaction(() => {
    const team = getTeam(actor.teamId!)!;
    const event = config();
    const now = stamp();
    demand(teamWritable(event, team, now), "The submission window is closed for your team.", 409);
    if (action === "team") {
      const data = teamSchema.parse(input);
      checkTeamSize(data);
      demand(teamNameAvailable(data.name, team.id), "This team name is already registered.", 409);
      run("UPDATE teams SET name=?,data=? WHERE id=?", data.name, encode(data), team.id);
      return {};
    }
    if (action === "choose") {
      const { challenge } = z.object({ challenge: slug }).parse(input);
      demand(challengeFor(challenge)?.hidden === false, "This challenge is unavailable.", 404);
      run("UPDATE teams SET selected=? WHERE id=?", challenge, team.id);
      return {};
    }
    const body = z.object({ project: projectSchema, final: z.boolean(), updatedAt: z.iso.datetime({offset:true}).nullable().optional() }).parse(input);
    const project = body.project;
    const entry = entryFor(team.id);
    const challenge = challengeFor(project.challenge);
    demand(challenge && (!challenge.hidden || entry?.finalData?.challenge === challenge.slug), "Choose an available challenge.");
    for (const image of new Set([project.thumbnail, ...project.screenshots].filter(Boolean))) {
      demand(one("SELECT 1 FROM media WHERE id=? AND owner=?", image, actor.id), "Upload your own screenshots.");
    }
    const sameData = encode(project);
    if (project.repo) {
      let host = "";
      try { host = new URL(project.repo).hostname.toLowerCase(); } catch { host = ""; }
      demand(host === "github.com" || host === "www.github.com", "Enter a valid public GitHub repository URL (https://github.com/...).");
    }
    if (body.final) {
      demand(project.title && project.description && project.live && project.thumbnail && project.agreed, "Enter a project title, description, website URL and thumbnail, then agree to the rules.");
      demand(!challenge.custom || (project.customUniverse && project.scenario), "Describe your custom universe and fictional scenario.");
      demand(project.repo, "Add your public GitHub repository URL.");
      if (entry?.finalData && encode(entry.finalData) === sameData && encode(entry.data) === sameData) return { id: entry.id, submittedAt: entry.submittedAt, updatedAt: entry.updatedAt };
    }
    if (body.updatedAt !== undefined) demand(body.updatedAt === (entry?.updatedAt ?? null), "This draft changed elsewhere. Reload the dashboard before saving.", 409);
    const id = entry?.id ?? randomUUID();
    const updatedAt = entry && entry.updatedAt >= now ? new Date(Date.parse(entry.updatedAt) + 1).toISOString() : now;
    if (entry) run("UPDATE entries SET data=?,updatedAt=? WHERE id=?", sameData, updatedAt, id);
    else run("INSERT INTO entries(id,teamId,data,updatedAt) VALUES (?,?,?,?)", id, team.id, sameData, updatedAt);
    run("UPDATE teams SET selected=? WHERE id=?", challenge.slug, team.id);
    if (body.final) {
      if (!entry?.finalData || encode(entry.finalData) !== sameData) {
        run("UPDATE entries SET finalData=?,submittedAt=? WHERE id=?", sameData, now, id);
        const version = count("SELECT count(*) n FROM revisions WHERE entry=?", id) + 1;
        run("INSERT INTO revisions VALUES (?,?,?,?)", id, version, sameData, now);
      }
    }
    const saved = entryById(id)!;
    return { id, submittedAt: saved.submittedAt, updatedAt };
  });
}

export function evaluate(actor: Actor, input: unknown) {
  const body = z.object({ entry: uuid, scores: z.record(slug, z.number().int().nonnegative()), feedback: z.string().trim().max(4500), final: z.boolean() }).parse(input);
  return transaction(() => {
    const event = config();
    demand(judgingOpen(event), "Judging is currently closed.", 409);
    demand(one("SELECT 1 FROM assignments WHERE judge=? AND entry=?", actor.id, body.entry), "This project is not assigned to your account.", 403);
    const previous = one<{ data: string }>("SELECT data FROM evaluations WHERE judge=? AND entry=?", actor.id, body.entry);
    demand(!previous || !JSON.parse(previous.data).final, "This evaluation has already been finalised.", 409);
    const scores: Record<string, number> = {};
    for (const criterion of event.criteria) {
      const score = body.scores[criterion.key];
      demand(score !== undefined || !body.final, "Score every criterion before submitting.");
      if (score === undefined) continue;
      demand(score <= criterion.max, `${criterion.label} must be between 0 and ${criterion.max}.`);
      scores[criterion.key] = score;
    }
    run("INSERT INTO evaluations VALUES (?,?,?) ON CONFLICT(judge,entry) DO UPDATE SET data=excluded.data", actor.id, body.entry, encode({ scores, feedback: body.feedback, final: body.final }));
    return {};
  });
}

export async function adminAction(action: string, actor: Actor, input: unknown) {
  if (action === "admin-team-create") {
    const records = z.object({ teams: z.array(registrationBody).min(1).max(50) }).parse(input).teams;
    const hashes: string[] = [];
    for (const record of records) hashes.push(await passwordHash(record.account.password));
    return transaction(() => {
      records.forEach(({ account, team }, index) => {
        checkTeamSize(team);
        addTeam(account, team, hashes[index]);
      });
      audit(actor, `Created ${records.length} team account(s)`);
      return {};
    });
  }
  if (action === "admin-judge-create") {
    const account = accountSchema.parse(input);
    const password = await passwordHash(account.password);
    return transaction(() => {
      demand(bootstrapped(account.email), "An account already uses this email.", 409);
      run("INSERT INTO accounts(id,email,password,role) VALUES (?,?,?,'judge')", randomUUID(), account.email, password);
      audit(actor, `Created judge ${account.email}`);
      return {};
    });
  }
  return transaction(() => {
    const event = config();
    const now = stamp();
    if (action === "admin-event") {
      const body = z.object({ event: eventSchema, confirm: z.boolean() }).parse(input);
      const next = body.event;
      const oldState = eventState(event, now);
      const nextState = eventState(next, now);
      demand(body.confirm || (["registration", "challengesPublished", "submissionsEnabled", "galleryEnabled", "resultsPublished"] as const).every(key => next[key] === event[key]) && oldState.phase === nextState.phase && oldState.galleryOpen === nextState.galleryOpen && oldState.results === nextState.results, "Confirm this change to public access or competition phase.");
      demand(!event.resultsPublished || !next.resultsPublished || (
        encode(event.awards) === encode(next.awards) && (["deadline", "galleryAt", "judgingAt", "judgingClose", "resultsAt", "galleryEnabled", "submissionsEnabled"] as const).every(key => event[key] === next[key])
      ), "Unpublish results before changing the award plan or release gates.", 409);
      demand(!count("SELECT count(*) n FROM evaluations") || encode(event.criteria) === encode(next.criteria), "The rubric is locked after the first evaluation.", 409);
      if (next.resultsPublished && !event.resultsPublished) {
        demand(now >= event.judgingClose && next.galleryEnabled, "Close judging and enable the gallery before scheduling results.", 409);
        demand(next.awards.some(award => one("SELECT 1 FROM winners WHERE key=?", award.key)), "Select at least one winner before publishing.");
      }
      run("UPDATE event SET data=? WHERE id=1", encode(next));
      audit(actor, `Updated event configuration (${oldState.phase} → ${nextState.phase})`);
      return {};
    }
    if (action === "admin-challenge") {
      const challenge = challengeSchema.parse(input);
      if (challenge.art.startsWith("/api/media/")) demand(one("SELECT 1 FROM media m JOIN accounts a ON a.id=m.owner WHERE m.id=? AND a.role='admin'", challenge.art.split("/").pop()!), "Upload the challenge artwork first.");
      run("INSERT INTO challenges VALUES (?,?) ON CONFLICT(slug) DO UPDATE SET data=excluded.data", challenge.slug, encode(challenge));
      audit(actor, `Saved challenge ${challenge.slug}`);
      return {};
    }
    if (action === "admin-team") {
      const body = z.object({ id: uuid, team: teamSchema, active: z.boolean(), exceptionUntil: z.union([z.literal(""), z.iso.datetime({ offset: true })]) }).parse(input);
      demand(getTeam(body.id), "Team not found.", 404);
      checkTeamSize(body.team);
      demand(teamNameAvailable(body.team.name, body.id), "This team name is already registered.", 409);
      const exception = body.exceptionUntil ? new Date(body.exceptionUntil).toISOString() : null;
      if (exception) demand(exception <= event.judgingAt && (exception <= event.galleryAt || !event.galleryEnabled) && exception > event.deadline, "An exception must end after the deadline and before gallery release or judging.");
      run("UPDATE teams SET name=?,data=?,exceptionUntil=? WHERE id=?", body.team.name, encode(body.team), exception, body.id);
      run("UPDATE accounts SET active=? WHERE teamId=?", Number(body.active), body.id);
      if (!body.active) run("DELETE FROM sessions WHERE account IN (SELECT id FROM accounts WHERE teamId=?)", body.id);
      audit(actor, `Updated team ${body.id}${exception ? " · deadline exception until " + exception : ""}`);
      return {};
    }
    if (action === "admin-judge") {
      const body = z.object({ judge: uuid, active: z.boolean() }).parse(input);
      demand(one("SELECT 1 FROM accounts WHERE id=? AND role='judge'", body.judge), "Judge not found.", 404);
      demand(!event.resultsPublished, "Unpublish results before changing judge access.", 409);
      run("UPDATE accounts SET active=? WHERE id=?", Number(body.active), body.judge);
      if (!body.active) run("DELETE FROM sessions WHERE account=?", body.judge);
      audit(actor, `Updated judge access ${body.judge}`);
      return {};
    }
    if (action === "admin-assign") {
      const body = z.object({ judge: uuid, entry: uuid, assigned: z.boolean() }).parse(input);
      demand(!event.resultsPublished, "Unpublish results before changing assignments.", 409);
      demand(one("SELECT 1 FROM accounts WHERE id=? AND role='judge' AND active=1", body.judge) && entryById(body.entry)?.finalData, "Choose an active judge and a final submission.");
      if (body.assigned) run("INSERT OR IGNORE INTO assignments VALUES (?,?)", body.judge, body.entry);
      else {
        demand(!one("SELECT 1 FROM evaluations WHERE judge=? AND entry=?", body.judge, body.entry), "This assignment already has an evaluation.", 409);
        run("DELETE FROM assignments WHERE judge=? AND entry=?", body.judge, body.entry);
      }
      audit(actor, `${body.assigned ? "Assigned" : "Unassigned"} judge ${body.judge} to ${body.entry}`);
      return {};
    }
    if (action === "admin-moderate") {
      const body = z.object({ entry: uuid, visible: z.boolean() }).parse(input);
      demand(entryById(body.entry)?.finalData, "Final submission not found.", 404);
      demand(body.visible || !event.resultsPublished || !one("SELECT 1 FROM winners WHERE entry=?", body.entry), "Unpublish results before hiding a winning project.", 409);
      run("UPDATE entries SET visible=? WHERE id=?", Number(body.visible), body.entry);
      audit(actor, `${body.visible ? "Approved" : "Hid"} gallery entry ${body.entry}`);
      return {};
    }
    if (action === "admin-award") {
      const body = z.object({ key: slug, entry: z.union([z.literal(""), uuid]) }).parse(input);
      demand(!event.resultsPublished, "Unpublish results before changing winners.", 409);
      demand(event.awards.some(award => award.key === body.key), "Award not found.", 404);
      if (body.entry) {
        const entry = entryById(body.entry);
        demand(entry?.finalData && entry.visible, "Choose an approved final submission.");
        run("INSERT INTO winners VALUES (?,?) ON CONFLICT(key) DO UPDATE SET entry=excluded.entry", body.key, body.entry);
      } else run("DELETE FROM winners WHERE key=?", body.key);
      audit(actor, `Updated winner for ${body.key}`);
      return {};
    }
    if (action === "admin-announce") {
      const body = z.object({ title: z.string().trim().min(1).max(100), message: z.string().trim().min(1).max(3000) }).parse(input);
      run("INSERT INTO announcements(title,message,date) VALUES (?,?,?)", body.title, body.message, now);
      audit(actor, "Published announcement " + body.title);
      return {};
    }
    if (action === "admin-history") {
      const body = z.object({ entry: uuid }).parse(input);
      return all<{ version: number; date: string; data: string }>("SELECT version,date,data FROM revisions WHERE entry=? ORDER BY version DESC", body.entry).map(row => ({ ...row, data: JSON.parse(row.data) }));
    }
    throw new Problem(404, "Action not found.");
  });
}
