"use client";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Camera, FileCheck2, ImagePlus, Images, Loader2, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fitWithin, PHOTO_KINDS, PHOTO_LIMITS, type PhotoKind } from "@/domain/photos";
import { cn } from "@/lib/utils";
import { deletePhoto, updatePhoto } from "@/server/photo-actions";
import type { PhotoView } from "@/server/photos";

/**
 * Photos that help with the quote. Take one with the phone camera or pick
 * several; each is shrunk in the browser (no location or other metadata
 * survives the re-encode), then uploaded with a small thumbnail.
 * variant "quote" leads with which photos go on the PDF and customer link.
 */
type Room = { id: string; name: string };
type Pending = { key: string; preview: string };

async function decode(file: File): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Older Safari: createImageBitmap may not read the file, an <img> does.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function encode(src: CanvasImageSource, w: number, h: number, edge: number, quality: number) {
  const size = fitWithin(w, h, edge);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // transparent PNGs become white, not black
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(src, 0, 0, size.width, size.height);
  return new Promise<{ blob: Blob; width: number; height: number }>((res, rej) =>
    canvas.toBlob((b) => (b ? res({ blob: b, ...size }) : rej(new Error("encode"))), "image/jpeg", quality),
  );
}

export function ProjectPhotos({ projectId, photos: initial, rooms, variant = "survey" }: {
  projectId: string;
  photos: PhotoView[];
  rooms: Room[];
  variant?: "survey" | "quote";
}) {
  const t = useTranslations("photos");
  const tc = useTranslations("common");
  const router = useRouter();
  const [photos, setPhotos] = useState(initial);
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [, start] = useTransition();
  const [syncedFrom, setSyncedFrom] = useState(initial);
  if (initial !== syncedFrom) {
    // The server re-rendered (another step saved): take its list.
    setSyncedFrom(initial);
    setPhotos(initial);
  }

  const inQuoteCount = photos.filter((p) => p.inQuote).length;
  const open = photos.find((p) => p.id === openId) ?? null;

  async function uploadOne(file: File) {
    const key = `${file.name}-${file.size}-${Math.random()}`;
    const preview = URL.createObjectURL(file);
    setPending((l) => [...l, { key, preview }]);
    try {
      let img;
      try {
        img = await decode(file);
      } catch {
        throw new Error("format");
      }
      const full = await encode(img, img.width, img.height, PHOTO_LIMITS.fullEdge, PHOTO_LIMITS.fullQuality);
      const thumb = await encode(img, img.width, img.height, PHOTO_LIMITS.thumbEdge, PHOTO_LIMITS.thumbQuality);
      if ("close" in img && typeof img.close === "function") img.close();
      const body = new FormData();
      body.set("full", full.blob, "photo.jpg");
      body.set("thumb", thumb.blob, "thumb.jpg");
      body.set("width", String(full.width));
      body.set("height", String(full.height));
      body.set("kind", "other");
      const res = await fetch(`/api/projects/${projectId}/photos`, { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { photo?: PhotoView; error?: string };
      if (!res.ok || !json.photo) throw new Error(json.error ?? "generic");
      setPhotos((l) => [...l, json.photo!]);
    } finally {
      URL.revokeObjectURL(preview);
      setPending((l) => l.filter((p) => p.key !== key));
    }
  }

  async function onFiles(list: FileList | null) {
    if (!list?.length) return;
    setError(null);
    const files = [...list].slice(0, Math.max(0, PHOTO_LIMITS.maxPerProject - photos.length));
    if (files.length < list.length) setError(t("error.limit", { n: PHOTO_LIMITS.maxPerProject }));
    // One at a time: phones run out of memory decoding several 12 MP photos at once.
    for (const f of files) {
      try {
        await uploadOne(f);
      } catch (e) {
        const code = e instanceof Error ? e.message : "generic";
        setError(code === "limit" ? t("error.limit", { n: PHOTO_LIMITS.maxPerProject }) : t(`error.${["format", "too_large", "storage"].includes(code) ? code : "generic"}` as "error.generic"));
      }
    }
    router.refresh();
  }

  function patch(id: string, p: Partial<PhotoView>) {
    setPhotos((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
    start(async () => {
      await updatePhoto(id, p);
    });
  }

  function remove(id: string) {
    setPhotos((l) => l.filter((x) => x.id !== id));
    setOpenId(null);
    start(async () => {
      await deletePhoto(id);
      router.refresh();
    });
  }

  const label = (p: PhotoView) => p.caption || (p.kind === "room" && p.roomId ? rooms.find((r) => r.id === p.roomId)?.name : null) || t(`kind.${p.kind}`);

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-zinc-100"><Images className="size-4 text-zinc-500" /></span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold leading-tight">
            {t("title")}
            {photos.length > 0 && <span className="ml-2 text-sm font-normal text-muted-foreground">{t("count", { n: photos.length })}</span>}
          </span>
          <span className="text-xs text-muted-foreground">
            {variant === "quote" ? t("quoteSubtitle", { n: PHOTO_LIMITS.maxInPdf }) : t("subtitle")}
          </span>
        </div>
      </div>

      {(photos.length > 0 || pending.length > 0) && (
        <div className={cn("grid grid-cols-3 gap-2", variant === "survey" && "sm:grid-cols-4 lg:grid-cols-5")}>
          {photos.map((p) => (
            <div key={p.id} className="group relative">
              <button
                type="button"
                onClick={() => setOpenId(p.id)}
                className={cn("block aspect-square w-full overflow-hidden rounded-md border bg-zinc-100", p.inQuote && "ring-2 ring-primary ring-offset-1")}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked image route */}
                <img src={`/api/photos/${p.id}?v=thumb`} alt={label(p)} loading="lazy" className="size-full object-cover" />
              </button>
              <button
                type="button"
                onClick={() => patch(p.id, { inQuote: !p.inQuote })}
                disabled={!p.inQuote && inQuoteCount >= PHOTO_LIMITS.maxInPdf}
                aria-pressed={p.inQuote}
                title={p.inQuote ? t("removeFromQuote") : t("addToQuote")}
                className={cn(
                  "absolute right-1 top-1 flex size-8 items-center justify-center rounded-full border shadow-sm disabled:opacity-40",
                  p.inQuote ? "border-primary bg-primary text-white" : "bg-white/90 text-zinc-500",
                )}
              >
                <FileCheck2 className="size-4" />
              </button>
              <span className="mt-1 block truncate text-xs text-zinc-600">{label(p)}</span>
            </div>
          ))}
          {pending.map((p) => (
            <div key={p.key} className="relative aspect-square overflow-hidden rounded-md border bg-zinc-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a file being uploaded */}
              <img src={p.preview} alt="" className="size-full object-cover opacity-50" />
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs font-medium text-zinc-700">
                <Loader2 className="size-5 animate-spin" />{t("uploading")}
              </span>
            </div>
          ))}
        </div>
      )}
      {photos.length === 0 && pending.length === 0 && <p className="text-sm text-muted-foreground">{t("empty")}</p>}

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-sm text-amber-900">
          <TriangleAlert className="size-4 shrink-0" />{error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => camera.current?.click()} disabled={photos.length >= PHOTO_LIMITS.maxPerProject}>
          <Camera />{t("take")}
        </Button>
        <Button type="button" variant="outline" onClick={() => gallery.current?.click()} disabled={photos.length >= PHOTO_LIMITS.maxPerProject}>
          <ImagePlus />{t("pick")}
        </Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        {open && (
          <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader><DialogTitle>{t("edit")}</DialogTitle></DialogHeader>
            <PhotoEditor
              key={open.id}
              photo={open}
              rooms={rooms}
              canAddToQuote={open.inQuote || inQuoteCount < PHOTO_LIMITS.maxInPdf}
              onChange={(p) => patch(open.id, p)}
              onDelete={() => remove(open.id)}
              onClose={() => setOpenId(null)}
              closeLabel={tc("done")}
            />
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}

function PhotoEditor({ photo, rooms, canAddToQuote, onChange, onDelete, onClose, closeLabel }: {
  photo: PhotoView;
  rooms: Room[];
  canAddToQuote: boolean;
  onChange: (p: Partial<PhotoView>) => void;
  onDelete: () => void;
  onClose: () => void;
  closeLabel: string;
}) {
  const t = useTranslations("photos");
  const [caption, setCaption] = useState(photo.caption);
  const [confirming, setConfirming] = useState(false);
  const saveCaption = () => caption.trim() !== photo.caption && onChange({ caption: caption.trim() });

  return (
    <div className="flex flex-col gap-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- private, auth-checked image route */}
      <img src={`/api/photos/${photo.id}`} alt={photo.caption} className="max-h-[50dvh] w-full rounded-md bg-zinc-100 object-contain" />

      <div className="flex flex-col gap-2">
        <Label>{t("kindLabel")}</Label>
        <div className="flex flex-wrap gap-1.5">
          {PHOTO_KINDS.map((k: PhotoKind) => (
            <button
              key={k}
              type="button"
              onClick={() => onChange({ kind: k })}
              aria-pressed={photo.kind === k}
              className={cn("min-h-9 rounded-full border px-3 text-sm", photo.kind === k ? "border-primary bg-blue-50 font-medium text-primary" : "bg-white text-zinc-700")}
            >
              {t(`kind.${k}`)}
            </button>
          ))}
        </div>
      </div>

      {rooms.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="photo-room">{t("room")}</Label>
          <select
            id="photo-room"
            value={photo.roomId ?? ""}
            onChange={(e) => onChange({ roomId: e.target.value || null })}
            className="h-10 rounded-md border bg-white px-3 text-sm"
          >
            <option value="">{t("noRoom")}</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="photo-caption">{t("caption")}</Label>
        <Textarea
          id="photo-caption"
          value={caption}
          maxLength={PHOTO_LIMITS.captionLength}
          rows={2}
          placeholder={t("captionPlaceholder")}
          onChange={(e) => setCaption(e.target.value)}
          onBlur={saveCaption}
        />
      </div>

      <label className={cn("flex items-center gap-3 rounded-md border p-3 text-sm", !canAddToQuote && "opacity-50")}>
        <input type="checkbox" className="size-4 accent-primary" checked={photo.inQuote} disabled={!canAddToQuote} onChange={(e) => onChange({ inQuote: e.target.checked })} />
        <span className="flex-1">{t("addToQuote")}</span>
        <FileCheck2 className="size-4 text-zinc-500" />
      </label>
      <p className="text-xs text-muted-foreground">{t("privacy")}</p>

      <div className="flex flex-wrap items-center gap-2">
        {confirming ? (
          <Button type="button" variant="destructive" onClick={onDelete}><Trash2 />{t("deleteConfirm")}</Button>
        ) : (
          <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}><Trash2 />{t("delete")}</Button>
        )}
        <span className="flex-1" />
        <Button type="button" onClick={() => { saveCaption(); onClose(); }}>{closeLabel}</Button>
      </div>
    </div>
  );
}
