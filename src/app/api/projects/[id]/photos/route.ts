import { and, count, eq, max } from "drizzle-orm";
import { nanoid } from "nanoid";
import { getDb } from "@/db/client";
import { photos, projects, rooms } from "@/db/schema";
import { isJpeg, isPhotoKind, PHOTO_LIMITS } from "@/domain/photos";
import { currentUserOrNull } from "@/server/company";
import { toView } from "@/server/photos";
import { deleteFiles, putFile } from "@/server/storage";

/**
 * Upload one photo to a project. The browser has already shrunk it and made
 * the thumbnail (both JPEG), so the server only checks and stores them.
 * A route handler rather than a server action: it takes a file body.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/projects/[id]/photos">) {
  const { id } = await ctx.params;
  const user = await currentUserOrNull();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const db = await getDb();
  const [project] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, id), eq(projects.companyId, user.companyId)));
  if (!project) return Response.json({ error: "not_found" }, { status: 404 });

  const form = await req.formData().catch(() => null);
  const full = form?.get("full"), thumb = form?.get("thumb");
  if (!(full instanceof Blob) || !(thumb instanceof Blob)) return Response.json({ error: "bad_request" }, { status: 400 });
  if (full.size > PHOTO_LIMITS.maxBytes || thumb.size > PHOTO_LIMITS.maxBytes) return Response.json({ error: "too_large" }, { status: 413 });
  const fullBytes = new Uint8Array(await full.arrayBuffer()), thumbBytes = new Uint8Array(await thumb.arrayBuffer());
  if (!isJpeg(fullBytes) || !isJpeg(thumbBytes)) return Response.json({ error: "format" }, { status: 415 });

  const width = Math.round(Number(form!.get("width"))), height = Math.round(Number(form!.get("height")));
  if (!(width > 0 && height > 0 && width <= 10000 && height <= 10000)) return Response.json({ error: "bad_request" }, { status: 400 });
  const kindRaw = form!.get("kind");
  const kind = isPhotoKind(kindRaw) ? kindRaw : "other";
  const roomRaw = form!.get("roomId");
  let roomId: string | null = null;
  if (typeof roomRaw === "string" && roomRaw) {
    const [r] = await db.select({ id: rooms.id }).from(rooms).where(and(eq(rooms.id, roomRaw), eq(rooms.projectId, id)));
    roomId = r?.id ?? null;
  }

  const [{ n }] = await db.select({ n: count() }).from(photos).where(eq(photos.projectId, id));
  if (n >= PHOTO_LIMITS.maxPerProject) return Response.json({ error: "limit" }, { status: 409 });
  const [{ last }] = await db.select({ last: max(photos.sort) }).from(photos).where(eq(photos.projectId, id));

  const photoId = nanoid(12);
  const base = `photos/${user.companyId}/${id}/${photoId}`;
  const storageKey = `${base}.jpg`, thumbKey = `${base}_t.jpg`;
  try {
    await putFile(db, storageKey, fullBytes, "image/jpeg");
    await putFile(db, thumbKey, thumbBytes, "image/jpeg");
  } catch (e) {
    console.error("[photos] upload failed", e);
    await deleteFiles(db, [storageKey, thumbKey]).catch(() => {});
    return Response.json({ error: "storage" }, { status: 502 });
  }
  const [row] = await db.insert(photos).values({
    id: photoId, companyId: user.companyId, projectId: id, roomId, kind, storageKey, thumbKey, width, height,
    bytes: fullBytes.length, sort: (last ?? 0) + 1, createdBy: user.id,
  }).returning();
  await db.update(projects).set({ updatedAt: new Date() }).where(eq(projects.id, id));
  return Response.json({ photo: toView(row) });
}
