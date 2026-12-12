import "server-only";
import type { DB } from "@/db/client";
import type { Photo } from "@/db/schema";
import { getFile } from "./storage";

/** The image response for a photo: ?v=thumb for the small one, the full photo otherwise. */
export async function photoResponse(db: DB, photo: Photo, req: Request) {
  const thumb = new URL(req.url).searchParams.get("v") === "thumb";
  const file = await getFile(db, thumb ? photo.thumbKey : photo.storageKey);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.body), {
    headers: {
      "Content-Type": file.contentType,
      // Keys never change for a photo id, so the browser may keep it; private: never in a shared cache.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
