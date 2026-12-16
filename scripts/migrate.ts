import { createHash, randomUUID } from "node:crypto";
import { chmodSync, existsSync, linkSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { backup, DatabaseSync, type SQLOutputValue } from "node:sqlite";
import { parseArgs } from "node:util";
import { createConnection } from "mongoose";
import { bindModels, eventToMongo, nameKey } from "../lib/mongo-models";
import { connectMongo, databaseError, prepareMongo, type MongoStore } from "../lib/mongodb";
import { blobId, storeImage, streamImage } from "../lib/media";

const tables = ["event", "challenges", "teams", "accounts", "sessions", "entries", "revisions", "assignments", "evaluations", "winners", "media", "announcements", "audit", "views", "rate"] as const;
type Table = typeof tables[number];
type SqlRow = Record<string, SQLOutputValue>;
type Document = Record<string, unknown>;
const keys: Record<Table, string[]> = {
  event: ["id"], challenges: ["slug"], teams: ["id"], accounts: ["id"], sessions: ["token"],
  entries: ["id"], revisions: ["entry", "version"], assignments: ["judge", "entry"], evaluations: ["judge", "entry"],
  winners: ["key"], media: ["id"], announcements: ["id"], audit: ["id"], views: ["project", "visitor", "day"], rate: ["key"]
};
const specialIds = new Set<Table>(["revisions", "assignments", "evaluations", "views"]);
const legacyDate = (value: SQLOutputValue) => {
  if (typeof value !== "number" && typeof value !== "string") throw new Issue("A record has a missing date.");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Issue("A record has an invalid date.");
  return date;
};
const parse = (value: SQLOutputValue) => JSON.parse(String(value));
const checksum = (value: Uint8Array | string) => createHash("sha256").update(value).digest("hex");
class Issue extends Error {}

function convert(table: Table, row: SqlRow) {
  const document: Document = {};
  for (const [field, value] of Object.entries(row)) {
    if (field === "bytes") continue;
    if (!specialIds.has(table) && field === keys[table][0]) document._id = value;
    else if (field === "data" || field === "finalData") document[field] = value === null ? null : parse(value);
    else if (["exceptionUntil", "submittedAt", "updatedAt", "date", "createdAt", "expires", "day"].includes(field)) document[field] = value === null ? null : legacyDate(value);
    else document[field] = value;
  }
  if (table === "event") {
    document.data = eventToMongo(document.data as Parameters<typeof eventToMongo>[0]);
    document.writeVersion = 0;
  }
  if (table === "teams") document.nameKey = nameKey(String(document.name));
  if (table === "accounts") document.emailKey = nameKey(String(document.email));
  const filter = specialIds.has(table) ? Object.fromEntries(keys[table].map(key => [key, document[key]])) : { _id: document._id };
  return { document, filter, bytes: row.bytes instanceof Uint8Array ? row.bytes : undefined };
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  const entries = Object.entries(value).sort(([a], [b]) => a.localeCompare(b, "en"));
  return Object.fromEntries(entries.map(([key, data]) => [key, canonical(data)]));
}
const digest = (value: unknown) => JSON.stringify(canonical(value));

function snapshot(path: string) {
  const source = new DatabaseSync(path, { readOnly: true });
  source.exec("PRAGMA query_only = ON; PRAGMA busy_timeout = 5000; BEGIN");
  return source;
}
function rows(source: DatabaseSync, table: Table) {
  return source.prepare(`SELECT * FROM ${table} ORDER BY ${keys[table].join(", ")}`).iterate();
}
function checkSource(source: DatabaseSync) {
  const integrity = source.prepare("PRAGMA integrity_check").all();
  if (integrity.length !== 1 || integrity[0].integrity_check !== "ok") throw new Issue("SQLite integrity check failed.");
  if (source.prepare("PRAGMA foreign_key_check").get()) throw new Issue("SQLite foreign key check failed.");
  const sourceTables = source.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
  if (sourceTables.length !== tables.length || !tables.every(table => sourceTables.some(row => row.name === table))) throw new Issue("Unexpected SQLite schema. Inventory the source before proceeding.");
  const checks = [
    ["event singleton", "SELECT 1 WHERE (SELECT count(*) FROM event WHERE id=1) <> 1"],
    ["team accounts", "SELECT 1 FROM teams t LEFT JOIN accounts a ON a.teamId=t.id AND a.role='team' WHERE a.id IS NULL"],
    ["account roles", "SELECT 1 FROM accounts WHERE (role='team') <> (teamId IS NOT NULL)"],
    ["judge assignments", "SELECT 1 FROM assignments s JOIN accounts a ON a.id=s.judge JOIN entries e ON e.id=s.entry WHERE a.role<>'judge' OR e.submittedAt IS NULL"],
    ["submission snapshots", "SELECT 1 FROM entries e WHERE (e.submittedAt IS NULL) <> (e.finalData IS NULL) OR (e.finalData IS NOT NULL AND NOT EXISTS (SELECT 1 FROM revisions r WHERE r.entry=e.id AND r.data=e.finalData AND r.date=e.submittedAt AND r.version=(SELECT max(version) FROM revisions WHERE entry=e.id)))"],
    ["revision numbering", "SELECT 1 FROM revisions GROUP BY entry HAVING min(version)<>1 OR max(version)<>count(*)"],
    ["view project links", "SELECT 1 FROM views v LEFT JOIN entries e ON e.id=v.project WHERE e.id IS NULL"]
  ];
  for (const [name, query] of checks) {
    if (source.prepare(query).get()) throw new Issue(`SQLite relationship check failed for ${name}.`);
  }
}
function checkReferences(source: DatabaseSync, table: Table, row: SqlRow) {
  if (table === "challenges") {
    const { slug, art } = parse(row.data);
    if (slug !== row.slug) throw new Issue("A challenge slug differs from its public ID.");
    if (typeof art === "string" && art.startsWith("/api/media/")) {
      if (!source.prepare("SELECT 1 FROM media m JOIN accounts a ON a.id=m.owner WHERE m.id=? AND a.role='admin'").get(art.split("/").pop()!)) {
        throw new Issue("Challenge artwork has no administrator-owned upload.");
      }
    }
  }
  if (table === "teams" && parse(row.data).name !== row.name) throw new Issue("A team name differs from its saved profile.");
  if (table !== "entries" && table !== "revisions") return;
  const teamId = table === "entries" ? row.teamId : source.prepare("SELECT teamId FROM entries WHERE id=?").get(row.entry)?.teamId;
  for (const value of [row.data, row.finalData].filter(value => typeof value === "string")) {
    const project = parse(value);
    if (!source.prepare("SELECT 1 FROM challenges WHERE slug=?").get(project.challenge)) throw new Issue("A project references an unknown challenge.");
    for (const id of [project.thumbnail, ...(project.screenshots ?? [])].filter(Boolean)) {
      if (!source.prepare("SELECT 1 FROM media m JOIN accounts a ON a.id=m.owner WHERE m.id=? AND a.teamId=?").get(id, teamId!)) {
        throw new Issue("A project image has no upload owned by its team.");
      }
    }
  }
}
async function inspect(source: DatabaseSync) {
  checkSource(source);
  const detached = createConnection();
  const models = bindModels(detached);
  const hash = createHash("sha256");
  const counts: Record<string, number> = {};
  try {
    for (const table of tables) {
      counts[table] = 0;
      hash.update(table + "\n");
      const Model = models[table];
      for (const row of rows(source, table)) {
        const { document, bytes } = convert(table, row);
        await new Model(document).validate().catch(() => { throw new Issue(`A SQLite record does not match the MongoDB schema for ${table}.`); });
        checkReferences(source, table, row);
        if (table === "media" && !bytes?.byteLength) throw new Issue("An upload is missing its file content.");
        hash.update(digest(document) + (bytes ? " " + checksum(bytes) : "") + "\n");
        counts[table]++;
      }
    }
  } finally {
    await detached.destroy();
  }
  return { hash: hash.digest("hex"), counts };
}

async function hashImage(store: MongoStore, id: string) {
  const hash = createHash("sha256");
  for await (const chunk of streamImage(store, id)) hash.update(chunk);
  return hash.digest("hex");
}
async function importImage(store: MongoStore, id: string, bytes: Uint8Array) {
  const db = store.connection.db!;
  const blob = blobId(id);
  const file = await db.collection("media_files.files").findOne({ _id: blob }, { projection: { _id: 1, filename: 1 } });
  if (file) {
    if (file.filename !== id || await hashImage(store, id) !== checksum(bytes)) throw new Issue("An existing target upload differs from the snapshot.");
    return;
  }
  // A stopped import may leave chunks before GridFS publishes the file record.
  await db.collection("media_files.chunks").deleteMany({ files_id: blob });
  await storeImage(store, id, bytes);
}

const expiryTables = new Set<Table>(["sessions", "rate"]);
const batchSize = 200;
async function transfer(store: MongoStore, source: DatabaseSync, importing: boolean, renew: () => Promise<void>) {
  const db = store.connection.db!;
  const report: Record<string, { verified: number; expired?: number }> = {};
  let uploadChunks = 0;
  for (const table of tables) {
    const collection = db.collection<Document>(table);
    let batch: ReturnType<typeof convert>[] = [];
    let verified = 0;
    let expired = 0;
    async function flush() {
      if (!batch.length) return;
      await renew();
      if (importing) {
        if (table === "media") {
          for (const { document, bytes } of batch) await importImage(store, String(document._id), bytes!);
        }
        await collection.bulkWrite(batch.map(({ filter, document }) => (
          { updateOne: { filter, update: { $setOnInsert: document }, upsert: true } }
        )), { ordered: true });
      }
      const actual = await collection.find({ $or: batch.map(({ filter }) => filter) }).toArray();
      const key = (document: Document) => digest(keys[table].map(field => document[specialIds.has(table) ? field : "_id"]));
      const records = new Map(actual.map(document => [key(document), document]));
      for (const { document, bytes } of batch) {
        if (expiryTables.has(table) && (document.expires as Date).getTime() <= Date.now()) {
          expired++;
          continue;
        }
        const candidate = records.get(key(document));
        if (!candidate) throw new Issue(`MongoDB verification found a missing record in ${table}.`);
        const comparable: Document = { ...candidate };
        if (specialIds.has(table)) delete comparable._id;
        if (digest(comparable) !== digest(document)) throw new Issue(`MongoDB verification found a different record in ${table}.`);
        if (bytes) {
          const id = String(document._id);
          const file = await db.collection("media_files.files").findOne({ _id: blobId(id) });
          if (!file || file.filename !== id || file.length !== bytes.byteLength || await hashImage(store, id) !== checksum(bytes)) {
            throw new Issue("GridFS verification found a missing or different file.");
          }
          uploadChunks += Math.ceil(file.length / file.chunkSize);
        }
        verified++;
      }
      batch = [];
    }
    for (const row of rows(source, table)) {
      const mapped = convert(table, row);
      if (expiryTables.has(table) && (mapped.document.expires as Date).getTime() <= Date.now()) {
        expired++;
        continue;
      }
      batch.push(mapped);
      if (batch.length === (table === "media" ? 1 : batchSize)) await flush();
    }
    await flush();
    if (expiryTables.has(table)) {
      // Recompute expected live counts for the same time used by the target count.
      const now = new Date();
      const live = Number(source.prepare(`SELECT count(*) AS count FROM ${table} WHERE expires>?`).get(now.getTime())!.count);
      if (await collection.countDocuments({ expires: { $gt: now } }) !== live) throw new Issue(`MongoDB verification found a count mismatch in ${table}.`);
    } else if (await collection.countDocuments() !== verified) throw new Issue(`MongoDB verification found a count mismatch in ${table}.`);
    report[table] = expiryTables.has(table) ? { verified, expired } : { verified };
  }
  if (await db.collection("media_files.files").countDocuments() !== report.media.verified ||
      await db.collection("media_files.chunks").countDocuments() !== uploadChunks) throw new Issue("GridFS verification found unexpected file data.");
  return report;
}

async function backupSource(sourcePath: string, output: string) {
  if (resolve(sourcePath) === resolve(output) || existsSync(output)) throw new Issue("Choose a new snapshot filename.");
  const work = mkdtempSync(join(dirname(resolve(output)), ".frame-backup-"));
  const temporary = join(work, "source.sqlite");
  let source: DatabaseSync | undefined;
  try {
    source = new DatabaseSync(sourcePath, { readOnly: true });
    source.exec("PRAGMA query_only = ON; PRAGMA busy_timeout = 5000");
    await backup(source, temporary);
    chmodSync(temporary, 0o600);
    const copy = snapshot(temporary);
    try { checkSource(copy); } finally { copy.close(); }
    linkSync(temporary, output);
    console.log("SQLite snapshot created and checked.");
  } finally {
    source?.close();
    rmSync(work, { recursive: true, force: true });
  }
}

async function migrate(mode: string, path: string, target?: string) {
  const source = snapshot(path);
  let store: MongoStore | undefined;
  try {
    const state = await inspect(source);
    if (mode === "dry-run") {
      console.log(JSON.stringify({ snapshot: state.hash, records: state.counts, sourceValidation: "passed" }, null, 2));
      return;
    }
    if (!target || target !== process.env.MONGODB_DB) throw new Issue("Pass --target with the exact MONGODB_DB value.");
    store = await connectMongo();
    const db = store.connection.db!;
    const hello = await db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") throw new Issue("A MongoDB replica set or sharded deployment is required.");
    const migration = store.models.migration;
    const existing = await migration.findById("sqlite").lean();
    if (!existing) {
      if (mode === "verify") throw new Issue("The target has no SQLite migration record.");
      const collections = await db.listCollections({}, { nameOnly: true }).toArray();
      for (const { name } of collections) {
        if (!name.startsWith("system.") && await db.collection(name).findOne({}, { projection: { _id: 1 } })) {
          throw new Issue("The target database already contains data. Choose an empty database.");
        }
      }
      await migration.updateOne({ _id: "sqlite" }, { $setOnInsert: { snapshot: state.hash, cutoff: new Date(), verified: false } }, { upsert: true });
    }
    const marker = await migration.findById("sqlite").lean();
    if (!marker || marker.snapshot !== state.hash) throw new Issue("The target belongs to a different SQLite snapshot.");
    let importing = mode === "import" && !marker.verified;
    const token = randomUUID();
    const leaseTime = 15 * 60_000;
    if (importing) {
      const lock = await migration.updateOne({ _id: "sqlite", verified: false, leaseUntil: { $not: { $gt: new Date() } } }, { $set: { lease: token, leaseUntil: new Date(Date.now() + leaseTime) } });
      if (!lock.matchedCount) {
        if ((await migration.findById("sqlite").lean())?.verified) importing = false;
        else throw new Issue("Another import holds the target lease. Wait for it to finish or for its lease to expire.");
      }
    }
    const renew = async () => {
      if (!importing) return;
      const result = await migration.updateOne({ _id: "sqlite", lease: token }, { $set: { leaseUntil: new Date(Date.now() + leaseTime) } });
      if (!result.matchedCount) throw new Issue("The import lost its target lease.");
    };
    try {
      if (importing) await prepareMongo(store);
      if (mode === "verify" && !marker.verified) throw new Issue("The import is incomplete. Resume import with the original snapshot.");
      const records = await transfer(store, source, importing, renew);
      if (importing) {
        const complete = await migration.updateOne({ _id: "sqlite", lease: token }, { $set: { verified: true }, $unset: { lease: "", leaseUntil: "" } });
        if (!complete.matchedCount) throw new Issue("The import lost its target lease before completion.");
      }
      console.log(JSON.stringify({ snapshot: state.hash, target, verification: "passed", records }, null, 2));
    } finally {
      if (importing) await migration.updateOne({ _id: "sqlite", lease: token }, { $unset: { lease: "", leaseUntil: "" } }).catch(() => {});
    }
  } finally {
    source.close();
    await store?.connection.destroy();
  }
}

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const { positionals: [mode, ...rest], values } = parseArgs({
    allowPositionals: true, options: { source: { type: "string" }, snapshot: { type: "string" }, target: { type: "string" } }
  });
  if (mode === "backup" && !rest.length && values.source && values.snapshot && !values.target) {
    return backupSource(values.source, values.snapshot);
  }
  if (["dry-run", "import", "verify"].includes(mode) && !rest.length && values.snapshot && !values.source) {
    return migrate(mode, values.snapshot, values.target);
  }
  throw new Issue("Usage: npm run db:migrate -- backup --source PATH --snapshot PATH | dry-run --snapshot PATH | import|verify --snapshot PATH --target DB");
}

main().catch(error => {
  console.error("FRAME migration failed.", error instanceof Issue ? error.message : databaseError(error));
  process.exitCode = 1;
});
