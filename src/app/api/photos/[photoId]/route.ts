import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { photos } from "@/db/schema";
import { currentUserOrNull } from "@/server/company";
import { photoResponse } from "@/server/photo-file";

/** A project photo for the signed-in company. */
export async function GET(req: Request, ctx: RouteContext<"/api/photos/[photoId]">) {
  const { photoId } = await ctx.params;
  const user = await currentUserOrNull();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const db = await getDb();
  const [photo] = await db.select().from(photos).where(and(eq(photos.id, photoId), eq(photos.companyId, user.companyId)));
  if (!photo) return new Response("Not found", { status: 404 });
  return photoResponse(db, photo, req);
}
