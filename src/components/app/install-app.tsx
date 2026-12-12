"use client";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

/*
 * Chrome fires "beforeinstallprompt" once, often before any React screen
 * mounts, so it is caught here at module load and kept for the button.
 */
let deferred: PromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e as PromptEvent; emit(); });
  window.addEventListener("appinstalled", () => { deferred = null; installed = true; emit(); });
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

type Platform = { standalone: boolean; ios: boolean; android: boolean };
let platform: Platform | null = null;
function readPlatform(): Platform {
  if (!platform) {
    const ua = navigator.userAgent;
    platform = {
      standalone: window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
      ios: /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1),
      android: /Android/.test(ua),
    };
  }
  return platform;
}
/** Device facts; null during server rendering so the first paint matches. */
const usePlatform = () => useSyncExternalStore(subscribe, readPlatform, () => null);

/** Install card for Postavke: a real install button where the browser allows it, steps elsewhere. */
export function InstallApp({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("install");
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const done = useSyncExternalStore(subscribe, () => installed, () => false);
  const p = usePlatform();
  if (!p) return null;

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    emit();
  };

  // On the sign-in screen show only the button, and only when it works.
  if (compact) {
    if (p.standalone || !prompt) return null;
    return <Button variant="outline" onClick={install}><Download />{t("button")}</Button>;
  }

  let body: React.ReactNode;
  if (p.standalone || done) {
    body = <p className="flex items-center gap-2 text-sm text-emerald-700"><CheckCircle2 className="size-4" />{t("installed")}</p>;
  } else if (prompt) {
    body = <Button onClick={install} className="self-start"><Download />{t("button")}</Button>;
  } else if (p.ios) {
    body = <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{t("ios")} <Share className="inline size-4" /></p>;
  } else {
    body = (
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li>{t(p.android ? "android" : "desktop")}</li>
      </ul>
    );
  }
  return (
    <Card className="flex flex-col gap-3 p-5">
      <div className="flex items-start gap-3">
        <Smartphone className="mt-0.5 size-5 text-zinc-500" />
        <div>
          <h2 className="text-sm font-semibold">{t("title")}</h2>
          <p className="text-xs text-muted-foreground">{t("hint")}</p>
        </div>
      </div>
      {body}
    </Card>
  );
}
