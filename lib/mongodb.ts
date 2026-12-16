import mongoose, { mongo } from "mongoose";
import { bindModels } from "./mongo-models";

export async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri?.match(/^mongodb(?:\+srv)?:\/\//) || !dbName?.match(/^[A-Za-z0-9_-]{1,63}$/)) {
    throw new Error("Set MONGODB_URI and a valid MONGODB_DB.");
  }
  const connection = mongoose.createConnection(uri, {
    dbName, maxPoolSize: 20, maxIdleTimeMS: 60_000, serverSelectionTimeoutMS: 8000,
    autoIndex: false, autoCreate: false, writeConcern: { w: "majority" }
  });
  try {
    await connection.asPromise();
    return { connection, models: bindModels(connection), bucket: new mongo.GridFSBucket(connection.db!, { bucketName: "media_files" }) };
  } catch (error) {
    await connection.destroy().catch(() => {});
    throw error;
  }
}

export type MongoStore = Awaited<ReturnType<typeof connectMongo>>;
export async function prepareMongo(store: MongoStore) {
  for (const model of Object.values(store.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
  const db = store.connection.db!;
  await db.collection("media_files.files").createIndex({ filename: 1, uploadDate: 1 });
  await db.collection("media_files.chunks").createIndex({ files_id: 1, n: 1 }, { unique: true });
}

export function databaseError(error: unknown) {
  const value = error as { name?: string; code?: string | number };
  const name = Object.getPrototypeOf(error ?? {})?.constructor?.name;
  return {
    type: typeof name === "string" && /^(?:Mongo[A-Za-z]*Error|ValidationError|Error|TypeError|RangeError)$/.test(name) ? name : "UnknownError",
    code: typeof value?.code === "number" || (typeof value?.code === "string" && /^[A-Z0-9_]+$/.test(value.code)) ? value.code : undefined
  };
}
