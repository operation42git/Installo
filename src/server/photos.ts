import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { PHOTO_LIMITS } from "@/domain/photos";
import type { DB } from "@/db/client";
import { photos, type Photo } from "@/db/schema";
import { deleteFiles, getFile } from "./storage";

/** What the screens get for one photo; storage keys stay on the server. */
export type PhotoView = Pick<Photo, "id" | "roomId" | "kind" | "caption" | "width" | "height" | "inQuote">;

export const toView = (p: Photo): PhotoView => ({ id: p.id, roomId: p.roomId, kind: p.kind, caption: p.caption, width: p.width, height: p.height, inQuote: p.inQuote });

export async function listPhotos(db: DB, companyId: string, projectId: string) {
  return db.select().from(photos)
    .where(and(eq(photos.companyId, companyId), eq(photos.projectId, projectId)))
    .orderBy(asc(photos.sort), asc(photos.createdAt));
}

/** Deletes the rows and their files. Used by photo delete and the demo reset. */
export async function removePhotos(db: DB, rows: Pick<Photo, "id" | "storageKey" | "thumbKey">[]) {
  if (!rows.length) return;
  for (const r of rows) await db.delete(photos).where(eq(photos.id, r.id));
  await deleteFiles(db, rows.flatMap((r) => [r.storageKey, r.thumbKey]));
}

export async function removeCompanyPhotos(db: DB, companyId: string) {
  await removePhotos(db, await db.select().from(photos).where(eq(photos.companyId, companyId)));
}

/** The photos marked for the quote, in order (at most PHOTO_LIMITS.maxInPdf). */
export async function quotePhotos(db: DB, projectId: string) {
  return db.select().from(photos)
    .where(and(eq(photos.projectId, projectId), eq(photos.inQuote, true)))
    .orderBy(asc(photos.sort), asc(photos.createdAt))
    .limit(PHOTO_LIMITS.maxInPdf);
}

export type PdfPhoto = PhotoView & { body: Buffer };

/** Quote photos with their image bytes, for the PDF. A missing file is skipped, not fatal. */
export async function quotePhotosForPdf(db: DB, projectId: string): Promise<PdfPhoto[]> {
  const rows = await quotePhotos(db, projectId);
  const files = await Promise.all(rows.map((r) => getFile(db, r.storageKey).catch(() => null)));
  return rows.flatMap((r, i) => (files[i] ? [{ ...toView(r), body: files[i]!.body }] : []));
}
