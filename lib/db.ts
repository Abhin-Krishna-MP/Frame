import { AsyncLocalStorage } from "node:async_hooks";
import type { InferSchemaType, QueryFilter, Model, mongo } from "mongoose";
import { characterPairings } from "./character-pairings";
import { challenges, defaultEvent, legacyChallengeSlugs, updateChallengeRules } from "./seed";
import { eventFromMongo, eventToMongo } from "./mongo-models";
import { connectMongo, prepareMongo, type MongoStore } from "./mongodb";
import type { Entry } from "./model";

const globals = globalThis as typeof globalThis & { frameMongo?: Promise<MongoStore> };
const context = new AsyncLocalStorage<mongo.ClientSession>();

async function openStore() {
  const store = await connectMongo();
  try {
    const { models } = store;
    if (await models.migration.exists({ _id: "sqlite", verified: false })) throw new Error("Complete the SQLite import before starting FRAME.");
    if (!await models.event.exists({ _id: 1 })) {
      if (process.env.FRAME_MONGODB_INIT !== "seed") throw new Error("Initialize the MongoDB database before starting FRAME.");
      const collections = await store.connection.db!.listCollections({}, { nameOnly: true }).toArray();
      if (collections.some(collection => !collection.name.startsWith("system."))
        && (await Promise.all(collections.filter(collection => !collection.name.startsWith("system."))
          .map(collection => store.connection.db!.collection(collection.name).findOne({}, { projection: { _id: 1 } })))).some(Boolean)) {
        throw new Error("Seeding requires an empty MongoDB database.");
      }
      await prepareMongo(store);
      await store.connection.transaction(async session => {
        await models.event.create([{ _id: 1, data: eventToMongo(defaultEvent()), characterLineup: true, characterKit: true }], { session });
        await models.challenges.insertMany(challenges.map(data => ({ _id: data.slug, data })), { session });
      }).catch(async error => {
        // A second worker can finish the same explicit first-run seed.
        if (!await models.event.exists({ _id: 1 })) throw error;
      });
    }
    if (!await models.event.exists({ _id: 1, characterLineup: true })) {
      await store.connection.transaction(async session => {
        const previous = await models.event.findOneAndUpdate(
          { _id: 1, characterLineup: { $ne: true } },
          { $set: { characterLineup: true }, $inc: { writeVersion: 1 } },
          { session }
        );
        if (!previous) return;
        await models.challenges.bulkWrite(challenges.map(data => ({
          updateOne: { filter: { _id: data.slug }, update: { $setOnInsert: { data } }, upsert: true }
        })), { session });
        await models.challenges.updateMany({ _id: { $in: legacyChallengeSlugs } }, { $set: { "data.hidden": true } }, { session });
        const rules = updateChallengeRules(previous.data.rules);
        if (rules !== previous.data.rules) await models.event.updateOne({ _id: 1 }, { $set: { "data.rules": rules } }, { session });
      });
    }
    if (!await models.event.exists({ _id: 1, characterKit: true })) {
      await store.connection.transaction(async session => {
        const result = await models.event.updateOne(
          { _id: 1, characterKit: { $ne: true } },
          { $set: { characterKit: true }, $inc: { writeVersion: 1 } },
          { session }
        );
        if (!result.modifiedCount) return;
        await models.challenges.bulkWrite(characterPairings.map(pairing => ({
          updateOne: {
            filter: { _id: pairing.slug, "data.palette": { $eq: [...pairing.previousPalette] } },
            update: { $set: { "data.palette": [...pairing.palette] } }
          }
        })), { session });
      });
    }
    return store;
  } catch (error) {
    await store.connection.destroy().catch(() => {});
    throw error;
  }
}

export function db() {
  return globals.frameMongo ??= openStore().catch(error => {
    delete globals.frameMongo;
    throw error;
  });
}
export async function closeDb() {
  if (globals.frameMongo) await (await globals.frameMongo).connection.destroy();
  delete globals.frameMongo;
}

type Models = MongoStore["models"];
type Collection = keyof Models;
export type Row<T extends Collection> = InferSchemaType<Models[T]["schema"]>;
type Filter<T extends Collection> = QueryFilter<Row<T>>;
type Projection = Record<string, 0 | 1>;
type ReadOptions = { sort?: Record<string, 1 | -1>; limit?: number; projection?: Projection };
async function collection<T extends Collection>(name: T) {
  return (await db()).models[name] as unknown as Model<Row<T>>;
}
export async function one<T extends Collection>(name: T, filter: Filter<T>, options: ReadOptions = {}): Promise<Row<T> | null> {
  return (await collection(name)).findOne(filter, options.projection, { sort: options.sort, session: context.getStore() }).lean<Row<T>>().exec();
}
export async function all<T extends Collection>(name: T, filter: Filter<T> = {}, options: ReadOptions = {}): Promise<Row<T>[]> {
  return (await collection(name)).find(filter, options.projection, { sort: options.sort, limit: options.limit, session: context.getStore() }).lean<Row<T>[]>().exec();
}
export async function exists<T extends Collection>(name: T, filter: Filter<T>) {
  return !!await (await collection(name)).exists(filter).session(context.getStore() ?? null);
}
export async function count<T extends Collection>(name: T, filter: Filter<T> = {}) {
  return (await collection(name)).countDocuments(filter).session(context.getStore() ?? null).exec();
}
export async function insert<T extends Collection>(name: T, values: Partial<Row<T>>) {
  const Model = await collection(name);
  await new Model(values).save({ session: context.getStore() });
}
export async function update<T extends Collection>(name: T, filter: Filter<T>, values: Partial<Row<T>>, upsert = false) {
  return (await collection(name)).updateOne(filter, { $set: values }, { upsert, runValidators: true, session: context.getStore() }).exec();
}
export async function remove<T extends Collection>(name: T, filter: Filter<T>) {
  await (await collection(name)).deleteMany(filter, { session: context.getStore() }).exec();
}
export async function config() {
  return eventFromMongo((await one("event", { _id: 1 }))!.data);
}
export async function listChallenges() {
  return (await all("challenges")).map(row => row.data).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}
export function parseEntry(row: Row<"entries">): Entry {
  const { _id, teamId, visible, data, finalData, submittedAt, updatedAt } = row;
  return { id: _id, teamId, data, finalData, submittedAt: submittedAt?.toISOString() ?? null, updatedAt: updatedAt.toISOString(), visible };
}
export async function entryFor(teamId: string) {
  const row = await one("entries", { teamId });
  return row ? parseEntry(row) : undefined;
}
export async function entryById(id: string) {
  const row = await one("entries", { _id: id });
  return row ? parseEntry(row) : undefined;
}
export async function publicEventSummary(challengesOpen: boolean) {
  const { models } = await db();
  const counts = [
    { from: "accounts", as: "teams", filter: { role: "team", active: 1, teamId: { $type: "string" } } },
    { from: "entries", as: "submissions", filter: { submittedAt: { $ne: null } } },
    { from: "views", as: "views", filter: {} },
    ...(challengesOpen ? [{ from: "challenges", as: "challenges", filter: { "data.hidden": false } }] : [])
  ];
  type Summary = Record<"teams" | "submissions" | "views" | "challenges", { total: number }[]> & { announcements: Row<"announcements">[] };
  const [summary] = await models.event.aggregate<Summary>([
    { $match: { _id: 1 } },
    ...counts.map(({ from, as, filter }) => ({
      $lookup: { from, as, pipeline: [{ $match: filter }, { $count: "total" }] }
    })),
    { $lookup: { from: "announcements", as: "announcements", pipeline: [{ $sort: { _id: -1 } }, { $limit: 20 }] } },
    { $project: { _id: 0, teams: 1, submissions: 1, views: 1, challenges: 1, announcements: 1 } }
  ]).option({ session: context.getStore() });
  return {
    teams: summary.teams[0]?.total ?? 0,
    submissions: summary.submissions[0]?.total ?? 0,
    views: summary.views[0]?.total ?? 0,
    challenges: summary.challenges?.[0]?.total ?? 0,
    announcements: summary.announcements
  };
}
export async function transaction<T>(work: () => Promise<T>): Promise<T> {
  const { models, connection } = await db();
  return connection.transaction(async session => {
    // Recreate SQLite's write ordering for multi-document changes and event gates.
    await models.event.updateOne({ _id: 1 }, { $inc: { writeVersion: 1 } }, { session });
    return context.run(session, work);
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
}

// Public visibility gates and the records they protect must come from the same snapshot.
export async function readSnapshot<T>(work: () => Promise<T>): Promise<T> {
  if (context.getStore()) return work();
  const { connection } = await db();
  return connection.transaction(session => context.run(session, work), { readConcern: { level: "snapshot" } });
}
