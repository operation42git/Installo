import "server-only";
import { eq, inArray } from "drizzle-orm";
import type { DB } from "@/db/client";
import { fileBlobs } from "@/db/schema";
import { s3ConfigFromEnv, s3Delete, s3Get, s3Put } from "./s3";

/**
 * Where uploaded files live.
 * - S3_* set (DigitalOcean Spaces in production) -> the bucket, private objects
 * - otherwise -> the file_blobs table, so local development and a demo
 *   without a bucket still work. The app server's own disk is never used:
 *   App Platform wipes it on every deploy.
 * Files are always served through the app, which checks who may see them.
 */
export const storageDriver = () => (s3ConfigFromEnv() ? "s3" : "database");

export async function putFile(db: DB, key: string, body: Uint8Array, contentType: string) {
  const cfg = s3ConfigFromEnv();
  if (cfg) return s3Put(cfg, key, body, contentType);
  await db.insert(fileBlobs).values({ key, contentType, data: Buffer.from(body) });
}

export async function getFile(db: DB, key: string): Promise<{ body: Buffer; contentType: string } | null> {
  const cfg = s3ConfigFromEnv();
  if (cfg) return s3Get(cfg, key);
  const [row] = await db.select().from(fileBlobs).where(eq(fileBlobs.key, key));
  return row ? { body: row.data, contentType: row.contentType } : null;
}

export async function deleteFiles(db: DB, keys: string[]) {
  if (!keys.length) return;
  const cfg = s3ConfigFromEnv();
  if (cfg) {
    // A file left behind costs a little storage; a failed delete must not block the user.
    await Promise.all(keys.map((k) => s3Delete(cfg, k).catch((e) => console.warn("[storage] delete failed", k, e))));
  } else {
    await db.delete(fileBlobs).where(inArray(fileBlobs.key, keys));
  }
}
