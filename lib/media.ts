import { createHash } from "node:crypto";
import { mongo } from "mongoose";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import type { MongoStore } from "./mongodb";

export const blobId = (id: string) => new mongo.ObjectId(createHash("sha256").update(id).digest("hex").slice(0, 24));

export function storeImage({ bucket }: MongoStore, id: string, bytes: Uint8Array) {
  return pipeline(Readable.from([bytes]), bucket.openUploadStreamWithId(blobId(id), id));
}

export function streamImage({ bucket }: MongoStore, id: string) {
  return bucket.openDownloadStream(blobId(id));
}
