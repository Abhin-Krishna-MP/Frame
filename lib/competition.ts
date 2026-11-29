import { all, config, count, entryById, entryFor, json, listChallenges, listEntries, one } from "./db";
import { eventState, type Actor, type Evaluation, type Event, type PublicEvent, type PublicProject, type Team, type Workspace } from "./model";

type TeamRow = { id: string; data: string; selected: string | null; exceptionUntil: string | null };
export function getTeam(id: string) {
  const row = one<TeamRow>("SELECT id,data,selected,exceptionUntil FROM teams WHERE id=?", id);
  return row && teamFrom(row);
}
function teamFrom(row: TeamRow) {
  return { ...json<Team>(row.data), id: row.id, selected: row.selected, exceptionUntil: row.exceptionUntil };
}
export function teamWritable(event: Event, team: { exceptionUntil: string | null }, now = new Date().toISOString()) {
  return eventState(event, now).open || !!(event.submissionsEnabled && team.exceptionUntil && team.exceptionUntil > now && now >= event.deadline && now < event.judgingAt && !eventState(event, now).galleryOpen);
}
export function judgingOpen(event: Event, now = new Date().toISOString()) {
  return now >= event.judgingAt && now < event.judgingClose && !event.resultsPublished;
}
export const publicChallenges = () => eventState(config()).challengesOpen ? listChallenges().filter(challenge => !challenge.hidden) : [];

function projectFrom(entry: ReturnType<typeof listEntries>[number]): PublicProject {
  const data = entry.finalData!;
  return {
    id: entry.id, team: entry.team, universe: data.customUniverse || listChallenges().find(value => value.slug === data.challenge)?.name || "Cinematic Universe",
    title: data.title, challenge: data.challenge, customUniverse: data.customUniverse, scenario: data.scenario,
    description: data.description, live: data.live, repo: data.repo, video: data.video, commit: data.commit,
    technologies: data.technologies, thumbnail: data.thumbnail, screenshots: data.screenshots, submittedAt: entry.submittedAt!
  };
}

export const publicProjects = () => eventState(config()).galleryOpen
  ? listEntries().filter(entry => entry.visible && entry.finalData && entry.submittedAt).map(projectFrom) : [];
export const publicProject = (id: string) => publicProjects().find(project => project.id === id);
export const mediaReference = (project: { thumbnail: string; screenshots: string[] }, id: string) => project.thumbnail === id || project.screenshots.includes(id);

export function publicEvent(): PublicEvent {
  const event = config();
  const state = eventState(event);
  const winners = state.results ? all<{ key: string; entry: string }>("SELECT * FROM winners") : [];
  const published = winners.length ? publicProjects() : [];
  return {
    ...state, name: event.name, deadline: event.deadline, galleryAt: event.galleryAt, resultsAt: event.resultsAt,
    timezone: event.timezone, rules: event.rules, contact: event.contact, minTeam: event.minTeam, maxTeam: event.maxTeam, requireRepo: event.requireRepo,
    stats: {
      teams: count("SELECT count(*) n FROM teams JOIN accounts ON teams.id=accounts.teamId WHERE accounts.active=1"),
      submissions: count("SELECT count(*) n FROM entries WHERE submittedAt IS NOT NULL"),
      views: count("SELECT count(*) n FROM views"), challenges: state.challengesOpen ? listChallenges().filter(challenge => !challenge.hidden).length : 0,
      prize: event.awards.reduce((sum, award) => sum + award.amount, 0)
    },
    milestones: [
      { date: event.registrationOpen, label: "Registration Open" }, { date: event.revealAt, label: "Challenge Reveal" },
      { date: event.developmentAt, endDate: event.deadline, label: "Development Phase" }, { date: event.deadline, label: "Submission Deadline" },
      { date: event.judgingAt, endDate: event.judgingClose, label: "Judging & Evaluation" }, { date: event.resultsAt, label: "Winners Announcement" }
    ],
    awards: event.awards.map(award => ({ ...award, project: published.find(project => project.id === winners.find(winner => winner.key === award.key)?.entry) })),
    announcements: all("SELECT title,message,date FROM announcements ORDER BY id DESC LIMIT 20")
  };
}

export function workspace(actor: Actor): Workspace {
  const event = config();
  const view: Workspace = { actor, event: publicEvent(), challenges: actor.role === "admin" ? listChallenges() : publicChallenges() };
  if (actor.role === "team" && actor.teamId) {
    view.team = getTeam(actor.teamId);
    view.entry = entryFor(actor.teamId);
    view.editable = view.team ? teamWritable(event, view.team) : false;
    view.revisions = view.entry ? all("SELECT version,date FROM revisions WHERE entry=? ORDER BY version DESC", view.entry.id) : [];
  }
  if (actor.role === "judge") {
    view.criteria = event.criteria;
    view.editable = judgingOpen(event);
    view.assignments = all<{ entry: string; team: string; data: string | null }>(
      "SELECT a.entry,t.name team,e.data FROM assignments a JOIN entries s ON s.id=a.entry JOIN teams t ON t.id=s.teamId LEFT JOIN evaluations e ON e.judge=a.judge AND e.entry=a.entry WHERE a.judge=? AND s.submittedAt IS NOT NULL", actor.id
    ).map(row => {
      const entry = entryById(row.entry)!;
      const finalData = entry.finalData!;
      return { entry: { ...entry, data: finalData }, team: row.team, evaluation: row.data ? json<Evaluation>(row.data) : null };
    });
  }
  if (actor.role === "admin") {
    const evaluations = all<{ judge: string; entry: string; data: string }>("SELECT * FROM evaluations").map(row => ({ ...row, data: json<Evaluation>(row.data) }));
    const assignments = all<{ judge: string; entry: string }>("SELECT a.* FROM assignments a JOIN accounts j ON j.id=a.judge WHERE j.active=1");
    const entries = listEntries().map(entry => {
      const judges = assignments.filter(assignment => assignment.entry === entry.id);
      const completed = evaluations.filter(evaluation => evaluation.entry === entry.id && evaluation.data.final && judges.some(judge => judge.judge === evaluation.judge));
      const total = completed.reduce((sum, evaluation) => sum + event.criteria.reduce((points, criterion) => points + (evaluation.data.scores[criterion.key] ?? 0), 0), 0);
      const average = judges.length && completed.length === judges.length ? total / completed.length : null;
      return { ...entry, average, finished: completed.length, assigned: judges.length, rank: null as number | null };
    });
    for (const entry of entries) {
      if (entry.average !== null) entry.rank = 1 + entries.filter(other => other.average !== null && other.average > entry.average!).length;
    }
    view.admin = {
      event, entries, assignments, evaluations,
      judges: all("SELECT id,email,active FROM accounts WHERE role='judge' ORDER BY email"),
      teams: all<TeamRow & { email: string; active: number }>("SELECT t.*,a.email,a.active FROM teams t JOIN accounts a ON a.teamId=t.id ORDER BY t.name").map(row => ({ ...teamFrom(row), email: row.email, active: row.active })),
      awards: Object.fromEntries(all<{ key: string; entry: string }>("SELECT * FROM winners").map(row => [row.key, row.entry])),
      audit: all("SELECT a.message || ' · ' || u.email message,a.date FROM audit a JOIN accounts u ON u.id=a.actor ORDER BY a.id DESC LIMIT 100")
    };
  }
  return view;
}
