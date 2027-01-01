import { z } from "zod";
import { characterArtwork } from "./character-artwork";

const text = (max: number) => z.string().trim().max(max);
const date = z.iso.datetime({ offset: true }).transform(value => new Date(value).toISOString());
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(70);
const id = z.uuid();
export const web = z.url({ protocol: /^https?$/ }).refine(value => {
  const url = new URL(value);
  return !url.username && !url.password;
}, "Remove credentials from the URL").transform(value => new URL(value).href);
const optionalUrl = z.union([z.literal(""), web]);
export const artNames = [...Object.values(characterArtwork), "custom", "sherlock", "wick", "interstellar", "inception", "avengers"] as const;
const art = z.union([z.enum(artNames), z.string().regex(/^\/api\/media\/[0-9a-f-]{36}$/)]);

export const challengeSchema = z.object({
  slug, name: text(80).min(1), shortName: text(80).min(1).optional(), summary: text(170).min(1), scenario: text(2800).min(1),
  objectives: text(2500).min(1), features: text(2500).min(1), requirements: text(2500).min(1),
  art, palette: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).length(4).optional(), order: z.number().int().min(0).max(1000), hidden: z.boolean(), custom: z.boolean()
});
export type Challenge = z.infer<typeof challengeSchema>;

const eventFields = z.object({
  name: text(80).min(1), timezone: text(80).refine(value => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
  }),
  registrationOpen: date, registrationClose: date, revealAt: date, developmentAt: date,
  submissionOpen: date, deadline: date, galleryAt: date, judgingAt: date, judgingClose: date, resultsAt: date,
  registration: z.boolean(), challengesPublished: z.boolean(), submissionsEnabled: z.boolean(),
  galleryEnabled: z.boolean(), resultsPublished: z.boolean(), minTeam: z.number().int().min(1).max(30),
  maxTeam: z.number().int().min(1).max(30), requireRepo: z.boolean(), contact: z.union([z.literal(""), z.email()]),
  rules: text(6000).min(1), awards: z.array(z.object({ key: slug, label: text(80).min(1), amount: z.number().int().min(0).max(100000000) })).min(1).max(20),
  criteria: z.array(z.object({ key: slug, label: text(80).min(1), max: z.number().int().min(1).max(1000) })).min(1).max(20)
});

export const eventTimelineSchema = eventFields.pick({
  registrationOpen: true, registrationClose: true, revealAt: true, developmentAt: true, submissionOpen: true,
  deadline: true, galleryAt: true, judgingAt: true, judgingClose: true, resultsAt: true
});

export const eventSchema = eventFields.superRefine((event, context) => {
  const order = ["registrationOpen", "revealAt", "developmentAt", "submissionOpen", "deadline", "judgingAt", "judgingClose", "resultsAt"] as const;
  for (let index = 1; index < order.length; index++) {
    if (event[order[index]] < event[order[index - 1]]) context.addIssue({ code: "custom", path: [order[index]], message: "Set this after the preceding milestone" });
  }
  if (event.registrationClose <= event.registrationOpen) context.addIssue({ code: "custom", path: ["registrationClose"], message: "Registration must close after it opens" });
  if (event.galleryAt < event.deadline) context.addIssue({ code: "custom", path: ["galleryAt"], message: "Gallery release must follow the submission deadline" });
  if (event.maxTeam < event.minTeam) context.addIssue({ code: "custom", path: ["maxTeam"], message: "Maximum team size must be at least the minimum" });
  for (const key of ["criteria", "awards"] as const) {
    if (new Set(event[key].map(item => item.key)).size !== event[key].length) context.addIssue({ code: "custom", path: [key], message: "Keys must be unique" });
  }
});
export type Event = z.infer<typeof eventSchema>;

export const accountSchema = z.object({ email: z.email().trim().toLowerCase().max(254), password: z.string().min(12).max(128) });
export const teamSchema = z.object({
  name: text(90).min(2), leader: text(90).min(2), members: z.array(text(90).min(1)).max(29), institution: text(140), description: text(2000).optional()
});
export type Team = z.infer<typeof teamSchema>;

export const projectSchema = z.object({
  title: text(100), challenge: slug, customUniverse: text(120), scenario: text(2500), description: text(4500),
  live: optionalUrl, repo: optionalUrl, video: optionalUrl,
  commit: z.union([z.literal(""), z.string().max(64)]).optional().default(""),
  technologies: z.array(text(30).min(1)).max(15), thumbnail: z.union([z.literal(""), id]),
  screenshots: z.array(id).max(5).optional().default([]),
  demo: text(2000), agreed: z.boolean()
});
export type Project = z.infer<typeof projectSchema>;
export type Role = "team" | "judge" | "admin";
export type Actor = { id: string; email: string; role: Role; teamId: string | null };
export type Entry = { id: string; teamId: string; data: Project; finalData: Project | null; submittedAt: string | null; updatedAt: string; visible: number };
export type PublicProject = Omit<Project, "demo" | "agreed"> & { id: string; team: string; universe: string; submittedAt: string };
export type Evaluation = { scores: Record<string, number>; feedback: string; final: boolean };
export type Award = { key: string; label: string; amount: number; project?: PublicProject };
export type PublicEvent = {
  name: string; deadline: string; galleryAt: string; resultsAt: string; timezone: string; galleryOpen: boolean;
  open: boolean; registration: boolean; results: boolean; challengesOpen: boolean; phase: string; now: string;
  rules: string; contact: string; minTeam: number; maxTeam: number; requireRepo: boolean;
  stats: { teams: number; submissions: number; views: number; challenges: number; prize: number };
  milestones: { date: string; endDate?: string; label: string }[]; awards: Award[];
  announcements: { title: string; message: string; date: string }[];
};
export type Workspace = {
  actor: Actor; event: PublicEvent; challenges: Challenge[];
  team?: Team & { id: string; selected: string | null; exceptionUntil: string | null };
  spinOptions?: Pick<Challenge, "slug" | "name" | "shortName" | "art" | "palette">[];
  assignedChallenge?: Pick<Challenge, "slug" | "name" | "custom" | "palette">;
  canSpin?: boolean;
  teamProfileEditable?: boolean;
  entry?: Entry; editable?: boolean; revisions?: { version: number; date: string }[];
  criteria?: Event["criteria"]; assignments?: { entry: Entry; team: string; evaluation: Evaluation | null }[];
  admin?: {
    teams: (Team & { id: string; email: string; selected: string | null; exceptionUntil: string | null; active: number })[];
    entries: (Entry & { team: string; average: number | null; finished: number; assigned: number; rank: number | null })[];
    judges: { id: string; email: string; active: number }[];
    assignments: { judge: string; entry: string }[];
    evaluations: { judge: string; entry: string; data: Evaluation }[];
    event: Event; awards: Record<string, string>; audit: { message: string; date: string }[];
  };
};

export function eventState(event: Event, now = new Date().toISOString()) {
  const registration = event.registration && now >= event.registrationOpen && now < event.registrationClose;
  const challengesOpen = event.challengesPublished && now >= event.revealAt;
  const open = event.submissionsEnabled && challengesOpen && now >= event.submissionOpen && now < event.deadline;
  const galleryOpen = event.galleryEnabled && now >= event.deadline && now >= event.galleryAt;
  const results = event.resultsPublished && now >= event.resultsAt && galleryOpen;
  const phase = results ? "Results published" : now >= event.judgingClose ? "Results ready" :
    now >= event.judgingAt ? "Judging in progress" : galleryOpen ? "Gallery published" :
    now >= event.deadline ? "Submission closed" : open ? "Submissions open" :
    now >= event.developmentAt ? "Development in progress" : challengesOpen ? "Challenge reveal" :
    registration ? "Registration open" : "Pre-registration";
  return { now, registration, challengesOpen, open, galleryOpen, results, phase };
}
