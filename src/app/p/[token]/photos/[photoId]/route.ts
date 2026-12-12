import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { photos } from "@/db/schema";
import { photoResponse } from "@/server/photo-file";
import { getProjectByToken } from "@/server/queries";

/** A photo the installer put on the quote, for the customer's link. Other photos stay private. */
export async function GET(req: Request, ctx: RouteContext<"/p/[token]/photos/[photoId]">) {
  const { token, photoId } = await ctx.params;
  const project = await getProjectByToken(token);
  if (!project || project.status === "draft") return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [photo] = await db.select().from(photos).where(and(eq(photos.id, photoId), eq(photos.projectId, project.id), eq(photos.inQuote, true)));
  if (!photo) return new Response("Not found", { status: 404 });
  return photoResponse(db, photo, req);
}
