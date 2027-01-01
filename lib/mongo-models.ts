import { Schema, type Connection } from "mongoose";
import { z } from "zod";
import { challengeSchema, eventSchema, projectSchema, teamSchema, type Challenge, type Evaluation, type Event, type Project, type Role, type Team } from "./model";

export const eventDates = ["registrationOpen", "registrationClose", "revealAt", "developmentAt", "submissionOpen", "deadline", "galleryAt", "judgingAt", "judgingClose", "resultsAt"] as const;
type EventDate = typeof eventDates[number];
type StoredEvent = Omit<Event, EventDate> & Record<EventDate, Date>;
export function eventToMongo(event: Event) {
  return { ...event, ...(Object.fromEntries(eventDates.map(key => [key, new Date(event[key])])) as Record<EventDate, Date>) };
}
export function eventFromMongo(event: StoredEvent) {
  return { ...event, ...(Object.fromEntries(eventDates.map(key => [key, event[key].toISOString()])) as Record<EventDate, string>) };
}

// Match the ASCII-only NOCASE collation used for SQLite email and team names.
export const nameKey = (value: string) => value.replace(/[A-Z]/g, letter => letter.toLowerCase());
export const duplicateKey = (error: unknown) => (error as { code?: number } | null)?.code === 11000;
const requiredText = { type: String, required: true };
const requiredDate = { type: Date, required: true };
const countField = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const flag = { type: Number, enum: [0, 1], required: true };
const nullableText = { type: String, default: null };
const nullableDate = { type: Date, default: null };
const payload = (schema: z.ZodType) => ({ type: Schema.Types.Mixed, required: true, validate: (value: unknown) => schema.safeParse(value).success });
const options = { versionKey: false, minimize: false, strict: "throw" } as const;
const evaluationSchema = z.object({ scores: z.record(z.string(), z.number().int().nonnegative()), feedback: z.string().max(4500), final: z.boolean() });
type Assignment = { judge: string; entry: string };

function schemas() {
  const event = new Schema<{ _id: number; data: StoredEvent; writeVersion: number; characterLineup?: boolean; characterKit?: boolean }>({
    _id: { type: Number, enum: [1] },
    data: { type: Schema.Types.Mixed, required: true, validate: (data: StoredEvent) =>
      eventDates.every(key => data[key] instanceof Date && Number.isFinite(data[key].getTime())) && eventSchema.safeParse(eventFromMongo(data)).success },
    writeVersion: { type: Number, default: 0 },
    characterLineup: Boolean,
    characterKit: Boolean
  }, options);
  const challenges = new Schema<{ _id: string; data: Challenge }>({ _id: requiredText, data: payload(challengeSchema) }, options);
  const teams = new Schema<{ _id: string; name: string; nameKey: string; data: Team; selected: string | null; exceptionUntil: Date | null }>({
    _id: requiredText, name: requiredText, nameKey: { ...requiredText, unique: true }, data: payload(teamSchema),
    selected: nullableText, exceptionUntil: nullableDate
  }, options);
  const accounts = new Schema<{ _id: string; email: string; emailKey: string; password: string; role: Role; teamId: string | null; active: number }>({
    _id: requiredText, email: requiredText, emailKey: { ...requiredText, unique: true }, password: { ...requiredText, match: /^[\da-f]+:[\da-f]{128}$/ },
    role: { ...requiredText, enum: ["admin", "judge", "team"] }, teamId: nullableText, active: { ...flag, default: 1 }
  }, options);
  accounts.index({ teamId: 1 }, { unique: true, partialFilterExpression: { teamId: { $type: "string" } } });
  accounts.index({ role: 1, active: 1 });
  const sessions = new Schema<{ _id: string; account: string; expires: Date }>({
    _id: { ...requiredText, match: /^[\da-f]{64}$/ }, account: { ...requiredText, index: true }, expires: requiredDate
  }, options);
  sessions.index({ expires: 1 }, { expireAfterSeconds: 0 });
  const entries = new Schema<{ _id: string; teamId: string; data: Project; finalData: Project | null; submittedAt: Date | null; updatedAt: Date; visible: number }>({
    _id: requiredText, teamId: { ...requiredText, unique: true }, data: payload(projectSchema),
    finalData: { ...payload(projectSchema), required: false, default: null, validate: (value: unknown) => value === null || projectSchema.safeParse(value).success },
    submittedAt: nullableDate, updatedAt: requiredDate, visible: { ...flag, default: 1 }
  }, options);
  entries.index({ visible: 1, submittedAt: -1, updatedAt: -1 });
  entries.index({ submittedAt: -1, updatedAt: -1 });
  const revisions = new Schema<{ entry: string; version: number; data: Project; date: Date }>({
    entry: requiredText, version: countField, data: payload(projectSchema), date: requiredDate
  }, options);
  revisions.index({ entry: 1, version: -1 }, { unique: true });
  const assignments = new Schema<Assignment>({ judge: requiredText, entry: requiredText }, options);
  assignments.index({ judge: 1, entry: 1 }, { unique: true });
  assignments.index({ entry: 1, judge: 1 });
  const evaluations = new Schema<Assignment & { data: Evaluation }>({ judge: requiredText, entry: requiredText, data: payload(evaluationSchema) }, options);
  evaluations.index({ judge: 1, entry: 1 }, { unique: true });
  const winners = new Schema<{ _id: string; entry: string }>({ _id: requiredText, entry: { ...requiredText, index: true } }, options);
  const media = new Schema<{ _id: string; owner: string; createdAt: Date }>({
    _id: requiredText, owner: { ...requiredText, index: true }, createdAt: requiredDate
  }, options);
  const announcements = new Schema<{ _id: number; title: string; message: string; date: Date }>({
    _id: countField, title: { ...requiredText, maxlength: 100 }, message: { ...requiredText, maxlength: 3000 }, date: requiredDate
  }, options);
  const audit = new Schema<{ _id: number; actor: string; message: string; date: Date }>({
    _id: countField, actor: requiredText, message: requiredText, date: requiredDate
  }, options);
  const views = new Schema<{ project: string; visitor: string; day: Date }>({
    project: requiredText, visitor: { ...requiredText, match: /^[\da-f]{64}$/ }, day: requiredDate
  }, options);
  views.index({ project: 1, visitor: 1, day: 1 }, { unique: true });
  const rate = new Schema<{ _id: string; count: number; expires: Date }>({ _id: requiredText, count: countField, expires: requiredDate }, options);
  rate.index({ expires: 1 }, { expireAfterSeconds: 0 });
  const migration = new Schema<{ _id: string; snapshot: string; cutoff: Date; verified: boolean; lease?: string; leaseUntil?: Date }>({
    _id: requiredText, snapshot: requiredText, cutoff: requiredDate, verified: { type: Boolean, required: true }, lease: String, leaseUntil: Date
  }, options);
  return { event, challenges, teams, accounts, sessions, entries, revisions, assignments, evaluations, winners, media, announcements, audit, views, rate, migration };
}

export function bindModels(connection: Connection) {
  const schema = schemas();
  return {
    event: connection.model("Event", schema.event, "event"),
    challenges: connection.model("Challenge", schema.challenges, "challenges"),
    teams: connection.model("Team", schema.teams, "teams"),
    accounts: connection.model("Account", schema.accounts, "accounts"),
    sessions: connection.model("Session", schema.sessions, "sessions"),
    entries: connection.model("Entry", schema.entries, "entries"),
    revisions: connection.model("Revision", schema.revisions, "revisions"),
    assignments: connection.model("Assignment", schema.assignments, "assignments"),
    evaluations: connection.model("Evaluation", schema.evaluations, "evaluations"),
    winners: connection.model("Winner", schema.winners, "winners"),
    media: connection.model("Media", schema.media, "media"),
    announcements: connection.model("Announcement", schema.announcements, "announcements"),
    audit: connection.model("Audit", schema.audit, "audit"),
    views: connection.model("View", schema.views, "views"),
    rate: connection.model("Rate", schema.rate, "rate"),
    migration: connection.model("Migration", schema.migration, "migration")
  };
}
