/**
 * Quote photos: what a photo shows, and the size rules shared by the browser
 * (which shrinks photos before upload) and the server (which checks them).
 */
export const PHOTO_KINDS = ["outdoor", "wall", "panel", "unit", "room", "other"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export const PHOTO_LIMITS = {
  /** Longest edge of the stored photo, in pixels. Enough for an A4 print. */
  fullEdge: 1600,
  /** Longest edge of the thumbnail shown in lists. */
  thumbEdge: 360,
  fullQuality: 0.82,
  thumbQuality: 0.7,
  /** Largest file the server accepts after the browser shrank it. */
  maxBytes: 4 * 1024 * 1024,
  maxPerProject: 40,
  /** Photos printed on one quote PDF. */
  maxInPdf: 12,
  captionLength: 200,
} as const;

/** Scales width x height down so the longest edge is at most `edge`; never up. */
export function fitWithin(width: number, height: number, edge: number) {
  const long = Math.max(width, height);
  if (long <= edge) return { width, height };
  const k = edge / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** True when the bytes start like a JPEG file (SOI marker followed by a segment marker). */
export function isJpeg(b: Uint8Array) {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export const isPhotoKind = (v: unknown): v is PhotoKind => typeof v === "string" && (PHOTO_KINDS as readonly string[]).includes(v);
