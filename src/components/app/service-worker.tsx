"use client";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
// Loaded on every page so the browser's one-time install event is never missed.
import "./install-app";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
const EVERY_MS = 5 * 60 * 1000;

/** True while the person is typing into a field with something in it. */
function busyTyping() {
  const el = document.activeElement;
  return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value !== "" && el.type !== "search";
}

/**
 * Registers the service worker and keeps the app on the latest deploy.
 * It asks the server for its build id when the app opens, when it comes
 * back to the foreground, when the network returns and every 5 minutes.
 * On a new build: if the app was in the background (or nothing is being
 * typed), it reloads at once; otherwise it shows a small "new version" bar
 * and reloads the next time the app comes back to the foreground.
 */
export function ServiceWorker() {
  const t = useTranslations("common");
  const [stale, setStale] = useState(false);
  const staleRef = useRef(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let reg: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((r) => { reg = r; }).catch(() => {});
    }

    const reload = async () => {
      try { await reg?.update(); } catch { /* offline or blocked: reload anyway */ }
      window.location.reload();
    };

    let checking = false;
    const check = async (returning: boolean) => {
      if (checking || !navigator.onLine) return;
      checking = true;
      try {
        if (staleRef.current) { if (returning && !busyTyping()) await reload(); return; }
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { build } = (await res.json()) as { build?: string };
        if (!build || build === BUILD) return;
        if ((returning || document.visibilityState === "hidden" || performance.now() < 4000) && !busyTyping()) await reload();
        else { staleRef.current = true; setStale(true); }
      } catch { /* network error: try again later */ } finally { checking = false; }
    };

    check(true);
    const onVisible = () => { if (document.visibilityState === "visible") check(true); };
    const onOnline = () => check(false);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onVisible);
    const timer = setInterval(() => check(false), EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onVisible);
      clearInterval(timer);
    };
  }, []);

  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-sm items-center gap-3 rounded-lg border bg-zinc-900 px-4 py-3 text-sm text-white shadow-lg md:bottom-6">
      <RefreshCw className="size-4 shrink-0" />
      <span className="flex-1">{t("newVersion")}</span>
      <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 hover:bg-zinc-100">
        {t("refresh")}
      </button>
    </div>
  );
}
