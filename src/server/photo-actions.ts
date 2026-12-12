"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { photos, rooms } from "@/db/schema";
import { PHOTO_KINDS, PHOTO_LIMITS } from "@/domain/photos";
import { currentCompany } from "./company";
import { removePhotos } from "./photos";

/** Photo edits, scoped to the signed-in company like every other action. */
async function ownPhoto(photoId: string) {
  const company = await currentCompany();
  const db = await getDb();
  const [p] = await db.select().from(photos).where(and(eq(photos.id, photoId), eq(photos.companyId, company.id)));
  if (!p) throw new Error("Photo not found");
  return { db, photo: p };
}

const PhotoPatch = z.object({
  caption: z.string().trim().max(PHOTO_LIMITS.captionLength).optional(),
  kind: z.enum(PHOTO_KINDS).optional(),
  roomId: z.string().max(40).nullable().optional(),
  inQuote: z.boolean().optional(),
});

export async function updatePhoto(photoId: string, patch: z.infer<typeof PhotoPatch>) {
  const { db, photo } = await ownPhoto(photoId);
  const data = PhotoPatch.parse(patch);
  if (data.roomId) {
    const [r] = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.id, data.roomId), eq(rooms.projectId, photo.projectId)));
    if (!r) data.roomId = null;
  }
  await db.update(photos).set({ ...data, updatedAt: new Date() }).where(eq(photos.id, photoId));
  revalidatePath(`/projekti/${photo.projectId}`, "layout");
}

export async function deletePhoto(photoId: string) {
  const { db, photo } = await ownPhoto(photoId);
  await removePhotos(db, [photo]);
  revalidatePath(`/projekti/${photo.projectId}`, "layout");
}
