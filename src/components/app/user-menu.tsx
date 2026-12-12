"use client";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { Check, LogOut, RotateCcw, Users } from "lucide-react";
import { resetDemoData, signOut, switchDemoUser } from "@/server/auth-actions";
import { roleOf, type Role } from "@/domain/roles";
import { cn } from "@/lib/utils";

type Choice = { id: string; name: string; role: Role };

/**
 * Account block: name, role, demo reset, sign out. In the demo it also lists
 * the demo company's people so a tester can switch role in one tap.
 */
export function UserMenu({ name, role, isDemo, compact, meId, switchTo = [] }: {
  name: string; role: Role | "member"; isDemo: boolean; compact?: boolean; meId?: string; switchTo?: Choice[];
}) {
  const t = useTranslations("auth");
  const tr = useTranslations("team.roles");
  const [pending, start] = useTransition();
  const item = "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50";
  return (
    <div className={cn("flex flex-col gap-1", compact && "rounded-lg border bg-white p-2")}>
      <div className="flex items-center gap-2 px-2.5 py-1.5">
        <span className="flex size-7 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700">
          {name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </span>
        <span className="flex min-w-0 flex-1 flex-col leading-tight">
          <span className="truncate text-sm">{name}</span>
          <span className="truncate text-xs text-muted-foreground">{tr(roleOf({ role }))}</span>
        </span>
        {isDemo && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">{t("demoBadge")}</span>}
      </div>
      {switchTo.length > 1 && (
        <div className="flex flex-col gap-0.5 rounded-md border border-dashed p-1" role="group" aria-label={t("switchRole")}>
          <span className="flex items-center gap-1.5 px-1.5 pb-0.5 pt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground"><Users className="size-3" />{t("switchRole")}</span>
          {switchTo.map((c) => (
            <button key={c.id} type="button" disabled={pending || c.id === meId} aria-current={c.id === meId}
              onClick={() => start(() => switchDemoUser(c.id))}
              className={cn("flex h-8 items-center gap-2 rounded px-1.5 text-left text-sm hover:bg-zinc-100 disabled:hover:bg-transparent", c.id === meId && "font-medium text-zinc-900")}>
              <span className="min-w-0 flex-1 truncate">{tr(c.role)} <span className="text-muted-foreground">· {c.name}</span></span>
              {c.id === meId && <Check className="size-3.5 text-primary" />}
            </button>
          ))}
        </div>
      )}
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
