"use client";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { LogOut, RotateCcw } from "lucide-react";
import { resetDemoData, signOut } from "@/server/auth-actions";
import { cn } from "@/lib/utils";

export function UserMenu({ name, isDemo, compact }: { name: string; isDemo: boolean; compact?: boolean }) {
  const t = useTranslations("auth");
  const [pending, start] = useTransition();
  const item = "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50";
  return (
    <div className={cn("flex flex-col gap-1", compact && "rounded-lg border bg-white p-2")}>
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700">
          {name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
        {isDemo && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">{t("demoBadge")}</span>}
      </div>
      {isDemo && (
        <button type="button" className={item} disabled={pending} onClick={() => confirm(t("resetConfirm")) && start(() => resetDemoData())}>
          <RotateCcw className="size-4" />{t("resetDemo")}
        </button>
      )}
      <button type="button" className={item} disabled={pending} onClick={() => start(() => signOut())}>
        <LogOut className="size-4" />{t("signOut")}
      </button>
    </div>
  );
}
