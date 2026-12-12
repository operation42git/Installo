"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, FolderKanban, Plus, Settings } from "lucide-react";
import { useTranslations } from "next-intl";
import { createProject } from "@/server/actions";
import { cn } from "@/lib/utils";

const items = [
  { href: "/projekti", icon: FolderKanban, key: "projects" },
  { href: "/raspored", icon: CalendarDays, key: "schedule" },
  { href: "/postavke", icon: Settings, key: "settings" },
] as const;

export function SidebarLinks() {
  const t = useTranslations("nav");
  const path = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, icon: Icon, key }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100",
            path.startsWith(href) && "bg-zinc-100 text-zinc-900",
          )}
        >
          <Icon className="size-4" />
          {t(key)}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const t = useTranslations("nav");
  const path = usePathname();
  if (/^\/projekti\/[^/]+\//.test(path)) return null; // flow screens have their own action bar
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <Link href="/projekti" className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-500", path.startsWith("/projekti") && "text-primary")}>
        <FolderKanban className="size-5" />
        {t("projects")}
      </Link>
      <Link href="/raspored" className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-500", path.startsWith("/raspored") && "text-primary")}>
        <CalendarDays className="size-5" />
        {t("schedule")}
      </Link>
      <form action={createProject} className="flex items-center justify-center">
        <button type="submit" aria-label={t("newQuote")} className="flex size-11 items-center justify-center rounded-full bg-primary text-white shadow-md">
          <Plus className="size-6" />
        </button>
      </form>
      <Link href="/postavke" className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-zinc-500", path.startsWith("/postavke") && "text-primary")}>
        <Settings className="size-5" />
        {t("settings")}
      </Link>
    </nav>
  );
}
