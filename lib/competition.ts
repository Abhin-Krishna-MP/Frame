import { cache } from "react";
import { challenges as seededChallenges, defaultPrizePool } from "./seed";
import { all, config, entryFor, exists, listChallenges, one, parseEntry, publicEventSummary, readSnapshot } from "./db";
import { eventState, type Actor, type Event, type PublicEvent, type PublicProject, type Workspace } from "./model";

type TeamRow = NonNullable<Awaited<ReturnType<typeof findTeam>>>;
const findTeam = (id: string) => one("teams", { _id: id });
export async function getTeam(id: string) {
  const row = await findTeam(id);
  return row ? teamFrom(row) : undefined;
}
function teamFrom(row: TeamRow) {
  return { ...row.data, id: row._id, selected: row.selected, exceptionUntil: row.exceptionUntil?.toISOString() ?? null };
}
export function teamWritable(event: Event, team: { exceptionUntil: string | null }, now = new Date().toISOString()) {
  return eventState(event, now).open || !!(event.submissionsEnabled && team.exceptionUntil && team.exceptionUntil > now && now >= event.deadline && now < event.judgingAt && !eventState(event, now).galleryOpen);
}
export function teamProfileWritable(event: Event, team: { exceptionUntil: string | null }, now = new Date().toISOString()) {
  return now < event.deadline || teamWritable(event, team, now);
}
export function judgingOpen(event: Event, now = new Date().toISOString()) {
  return now >= event.judgingAt && now < event.judgingClose && !event.resultsPublished;
}
export const publicChallenges = cache(() => readSnapshot(async () =>
  eventState(await config()).challengesOpen ? (await listChallenges()).filter(challenge => !challenge.hidden) : []
));

const publicEntries = { visible: 1, finalData: { $ne: null }, submittedAt: { $ne: null } };
async function galleryProjects(ids?: string[]): Promise<PublicProject[]> {
  if (ids?.length === 0) return [];
  const entries = await all("entries", { ...publicEntries, ...(ids ? { _id: { $in: ids } } : {}) }, {
    sort: { submittedAt: -1, updatedAt: -1 },
    projection: {
      teamId: 1, submittedAt: 1, "finalData.title": 1, "finalData.challenge": 1, "finalData.customUniverse": 1,
      "finalData.scenario": 1, "finalData.description": 1, "finalData.live": 1, "finalData.repo": 1,
      "finalData.video": 1, "finalData.commit": 1, "finalData.technologies": 1, "finalData.thumbnail": 1, "finalData.screenshots": 1
    }
  });
  if (!entries.length) return [];
  const teams = await all("teams", { _id: { $in: entries.map(entry => entry.teamId) } }, { projection: { name: 1 } });
  const challenges = await all("challenges", { _id: { $in: entries.map(entry => entry.finalData!.challenge) } }, { projection: { "data.name": 1 } });
  const names = new Map(teams.map(team => [team._id, team.name]));
  const universes = new Map(challenges.map(challenge => [challenge._id, challenge.data.name]));
  return entries.map(entry => {
    const data = entry.finalData!;
    return {
      id: entry._id, team: names.get(entry.teamId)!,
      universe: data.customUniverse || universes.get(data.challenge) || "Cinema × Code",
      title: data.title, challenge: data.challenge, customUniverse: data.customUniverse, scenario: data.scenario,
      description: data.description, live: data.live, repo: data.repo, video: data.video, commit: data.commit,
      technologies: data.technologies, thumbnail: data.thumbnail, screenshots: data.screenshots ?? [], submittedAt: entry.submittedAt!.toISOString()
    };
  });
}
export function publicGallery() {
  return readSnapshot(async () => {
    const open = eventState(await config()).galleryOpen;
    return { open, projects: open ? await galleryProjects() : [] };
  });
}
export const publicProject = cache((id: string) => readSnapshot(async () =>
  eventState(await config()).galleryOpen ? (await galleryProjects([id]))[0] : undefined
));
export async function canViewMedia(id: string, owner: string, actor: Actor | undefined) {
  if (owner === actor?.id || actor?.role === "admin") return true;
  const state = eventState(await config());
  if (state.challengesOpen && await exists("challenges", { "data.hidden": false, "data.art": "/api/media/" + id })) return true;
  const reference = { $or: [{ "finalData.thumbnail": id }, { "finalData.screenshots": id }] };
  if (state.galleryOpen && await exists("entries", { ...publicEntries, ...reference })) return true;
  if (actor?.role !== "judge") return false;
  const assignments = await all("assignments", { judge: actor.id }, { projection: { entry: 1 } });
  return assignments.length > 0 && await exists("entries", { _id: { $in: assignments.map(assignment => assignment.entry) }, ...reference });
}

export const publicEvent = cache(() => readSnapshot(loadPublicEvent));

async function loadPublicEvent(): Promise<PublicEvent> {
  const event = await config();
  const state = eventState(event);
  const winners = state.results ? await all("winners") : [];
  const { announcements, ...stats } = await publicEventSummary(state.challengesOpen);
  const published = await galleryProjects(winners.map(winner => winner.entry));
  const allocatedPrizes = event.awards.reduce((sum, award) => sum + award.amount, 0);
  return {
    ...state, name: event.name, deadline: event.deadline, galleryAt: event.galleryAt, resultsAt: event.resultsAt,
    timezone: event.timezone, rules: event.rules, contact: event.contact, minTeam: event.minTeam, maxTeam: event.maxTeam, requireRepo: event.requireRepo,
    stats: { ...stats, prize: allocatedPrizes || defaultPrizePool },
    milestones: [
      { date: event.registrationOpen, label: "Registration Open" }, { date: event.revealAt, label: "Challenge Reveal" }, { date: event.developmentAt, endDate: event.deadline, label: "Development Phase" }, { date: event.deadline, label: "Submission Deadline" },
      { date: event.judgingAt, endDate: event.judgingClose, label: "Judging & Evaluation" }, { date: event.resultsAt, label: "Winners Announcement" }
    ],
    awards: event.awards.map(award => ({ ...award, project: published.find(project => project.id === winners.find(winner => winner._id === award.key)?.entry) })),
    announcements: announcements.map(({ title, message, date }) => ({ title, message, date: date.toISOString() }))
  };
}

export async function workspace(actor: Actor): Promise<Workspace> {
  const [event, publicState, challenges] = await Promise.all([
    config(), publicEvent(), actor.role === "admin" ? listChallenges() : publicChallenges()
  ]);
  const view: Workspace = { actor, event: publicState, challenges };
  if (actor.role === "team" && actor.teamId) {
    [view.team, view.entry] = await Promise.all([getTeam(actor.teamId), entryFor(actor.teamId)]);
    if (view.team) {
      view.team.selected = view.entry?.finalData?.challenge ?? view.team.selected ?? view.entry?.data.challenge ?? null;
      view.editable = teamWritable(event, view.team);
      view.teamProfileEditable = teamProfileWritable(event, view.team, publicState.now);
      view.canSpin = !view.team.selected && (publicState.now < event.deadline || view.editable);
      view.spinOptions = seededChallenges.map(({ slug, name, shortName, art, palette }) => ({ slug, name, shortName, art, palette }));
      const selected = view.team.selected;
      const assigned = selected ? (await one("challenges", { _id: selected }))?.data : undefined;
      if (assigned) {
        const { slug, name, custom, palette } = assigned;
        view.assignedChallenge = { slug, name, custom, palette };
      }
    }
    view.revisions = view.entry ? (await all("revisions", { entry: view.entry.id }, { sort: { version: -1 }, projection: { version: 1, date: 1 } }))
      .map(({ version, date }) => ({ version, date: date.toISOString() })) : [];
  }
  if (actor.role === "judge") {
    view.criteria = event.criteria;
    view.editable = judgingOpen(event);
    const [assignments, evaluations] = await Promise.all([all("assignments", { judge: actor.id }), all("evaluations", { judge: actor.id })]);
    const entries = await all("entries", { _id: { $in: assignments.map(assignment => assignment.entry) }, submittedAt: { $ne: null } }, { projection: { data: 0 } });
    const teams = await all("teams", { _id: { $in: entries.map(entry => entry.teamId) } }, { projection: { name: 1 } });
    view.assignments = entries.map(row => ({
      entry: parseEntry({ ...row, data: row.finalData! }), team: teams.find(team => team._id === row.teamId)!.name,
      evaluation: evaluations.find(evaluation => evaluation.entry === row._id)?.data ?? null
    }));
  }
  if (actor.role === "admin") {
    const [rawEvaluations, rawAssignments, rawEntries, judges, teamAccounts, teams, winners, audit] = await Promise.all([
      all("evaluations"), all("assignments"), all("entries", {}, { sort: { submittedAt: -1, updatedAt: -1 } }),
      all("accounts", { role: "judge" }, { sort: { email: 1 }, projection: { email: 1, active: 1 } }),
      all("accounts", { teamId: { $type: "string" } }, { projection: { teamId: 1, email: 1, active: 1 } }),
      all("teams"), all("winners"), all("audit", {}, { sort: { _id: -1 }, limit: 100 })
    ]);
    const activeJudges = new Set(judges.filter(judge => judge.active).map(judge => judge._id));
    const evaluations = rawEvaluations.map(({ judge, entry, data }) => ({ judge, entry, data }));
    const assignments = rawAssignments.filter(assignment => activeJudges.has(assignment.judge)).map(({ judge, entry }) => ({ judge, entry }));
    const assignmentsByEntry = new Map<string, Set<string>>();
    for (const { entry, judge } of assignments) {
      const assigned = assignmentsByEntry.get(entry) ?? new Set<string>();
      assigned.add(judge);
      assignmentsByEntry.set(entry, assigned);
    }
    const scores = new Map<string, { finished: number; total: number }>();
    for (const { entry, judge, data } of evaluations) {
      if (!data.final || !assignmentsByEntry.get(entry)?.has(judge)) continue;
      const score = scores.get(entry) ?? { finished: 0, total: 0 };
      score.finished++;
      score.total += event.criteria.reduce((total, criterion) => total + (data.scores[criterion.key] ?? 0), 0);
      scores.set(entry, score);
    }
    const teamData = new Map(teams.map(team => [team._id, team]));
    const entries = rawEntries.map(row => {
      const entry = parseEntry(row);
      const assigned = assignmentsByEntry.get(entry.id)?.size ?? 0;
      const score = scores.get(entry.id);
      const finished = score?.finished ?? 0;
      const average = score && assigned === finished ? score.total / finished : null;
      return { ...entry, team: teamData.get(row.teamId)!.name, average, finished, assigned, rank: null as number | null };
    });
    const entriesByTeam = new Map(entries.map(entry => [entry.teamId, entry]));
    const ranked = entries.flatMap(entry => entry.average === null ? [] : [entry.average]).sort((a, b) => b - a);
    const ranks = new Map<number, number>();
    ranked.forEach((score, index) => { if (!ranks.has(score)) ranks.set(score, index + 1); });
    for (const entry of entries) {
      if (entry.average !== null) entry.rank = ranks.get(entry.average)!;
    }
    const auditActors = await all("accounts", { _id: { $in: audit.map(row => row.actor) } }, { projection: { email: 1 } });
    const emails = new Map(auditActors.map(account => [account._id, account.email]));
    view.admin = {
      event, entries, assignments, evaluations,
      judges: judges.map(({ _id, email, active }) => ({ id: _id, email, active })),
      teams: teamAccounts.map(({ teamId, email, active }) => {
        const team = teamFrom(teamData.get(teamId!)!);
        const entry = entriesByTeam.get(team.id);
        return { ...team, selected: entry?.finalData?.challenge ?? team.selected ?? entry?.data.challenge ?? null, email, active };
      })
        .sort((a, b) => Buffer.compare(Buffer.from(a.name), Buffer.from(b.name))),
      awards: Object.fromEntries(winners.map(row => [row._id, row.entry])),
      audit: audit.map(row => ({ message: row.message + " · " + emails.get(row.actor), date: row.date.toISOString() }))
    };
  }
  return view;
}
