import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { challenges, defaultEvent } from "./seed";
import type { Challenge, Entry, Event } from "./model";

const globals = globalThis as typeof globalThis & { frameDb?: DatabaseSync };

export function db() {
  if (globals.frameDb) return globals.frameDb;
  const path = resolve(/* turbopackIgnore: true */ process.env.FRAME_DB_PATH || "data/frame.sqlite");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const connection = new DatabaseSync(path);
  connection.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS event (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS challenges (slug TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE, data TEXT NOT NULL, selected TEXT REFERENCES challenges(slug), exceptionUntil TEXT);
    CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, email TEXT NOT NULL COLLATE NOCASE UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','judge','team')), teamId TEXT UNIQUE REFERENCES teams(id), active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, teamId TEXT NOT NULL UNIQUE REFERENCES teams(id), data TEXT NOT NULL, finalData TEXT, submittedAt TEXT, updatedAt TEXT NOT NULL, visible INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS revisions (entry TEXT NOT NULL REFERENCES entries(id), version INTEGER NOT NULL, data TEXT NOT NULL, date TEXT NOT NULL, PRIMARY KEY(entry,version));
    CREATE TABLE IF NOT EXISTS assignments (judge TEXT NOT NULL REFERENCES accounts(id), entry TEXT NOT NULL REFERENCES entries(id), PRIMARY KEY(judge,entry));
    CREATE TABLE IF NOT EXISTS evaluations (judge TEXT NOT NULL, entry TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(judge,entry), FOREIGN KEY(judge,entry) REFERENCES assignments(judge,entry) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS winners (key TEXT PRIMARY KEY, entry TEXT NOT NULL REFERENCES entries(id));
    CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES accounts(id), bytes BLOB NOT NULL, createdAt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS announcements (id INTEGER PRIMARY KEY, title TEXT NOT NULL, message TEXT NOT NULL, date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, actor TEXT NOT NULL REFERENCES accounts(id), message TEXT NOT NULL, date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS views (project TEXT NOT NULL, visitor TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(project,visitor,day));
    CREATE TABLE IF NOT EXISTS rate (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    CREATE INDEX IF NOT EXISTS rate_expiry ON rate(expires);
    CREATE INDEX IF NOT EXISTS entries_public ON entries(visible,submittedAt);
  `);
  connection.exec("BEGIN IMMEDIATE");
  try {
    if (!connection.prepare("SELECT 1 FROM event").get()) {
      connection.prepare("INSERT INTO event VALUES (1, ?)").run(JSON.stringify(defaultEvent()));
      const insert = connection.prepare("INSERT INTO challenges VALUES (?, ?)");
      for (const challenge of challenges) insert.run(challenge.slug, JSON.stringify(challenge));
    }
    connection.exec("COMMIT");
  } catch (error) {
    connection.exec("ROLLBACK");
    connection.close();
    throw error;
  }
  globals.frameDb = connection;
  return connection;
}

type Sql = string | number | null | Uint8Array;
export function one<T>(sql: string, ...values: Sql[]) {
  const row = db().prepare(sql).get(...values);
  return row ? { ...row } as T : undefined;
}
export const all = <T>(sql: string, ...values: Sql[]) => db().prepare(sql).all(...values).map(row => ({ ...row } as T));
export const run = (sql: string, ...values: Sql[]) => db().prepare(sql).run(...values);
export const count = (sql: string, ...values: Sql[]) => one<{ n: number }>(sql, ...values)?.n ?? 0;
export const json = <T>(value: string) => JSON.parse(value) as T;
export const encode = JSON.stringify;
export const config = () => json<Event>(one<{data:string}>("SELECT data FROM event WHERE id=1")!.data);
export const listChallenges = () => all<{ data: string }>("SELECT data FROM challenges").map(row => json<Challenge>(row.data)).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
type EntryRow = Omit<Entry, "data" | "finalData"> & { data: string; finalData: string | null };
export const parseEntry = (row: EntryRow): Entry => ({ ...row, data: json(row.data), finalData: row.finalData ? json(row.finalData) : null });
export const entryFor = (team: string) => {
  const row = one<EntryRow>("SELECT * FROM entries WHERE teamId=?", team);
  return row ? parseEntry(row) : undefined;
};
export const entryById = (id: string) => {
  const row = one<EntryRow>("SELECT * FROM entries WHERE id=?", id);
  return row ? parseEntry(row) : undefined;
};
export const listEntries = () => all<EntryRow & { team: string }>("SELECT entries.*, teams.name AS team FROM entries JOIN teams ON teams.id=entries.teamId ORDER BY submittedAt DESC, updatedAt DESC").map(row => ({ ...parseEntry(row), team: row.team }));
export function transaction<T>(work: () => T): T {
  const connection = db();
  connection.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    connection.exec("COMMIT");
    return result;
  } catch (error) {
    try { connection.exec("ROLLBACK"); } catch {}
    throw error;
  }
}
