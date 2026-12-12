import Link from "next/link";
import { Snowflake } from "lucide-react";
import { currentCompany, currentUser } from "@/server/company";
import { demoSwitchChoices } from "@/server/demo";
import { UserMenu } from "@/components/app/user-menu";
import { BottomNav, SidebarLinks } from "@/components/app/nav-links";
import { LocaleSwitch } from "@/components/app/locale-switch";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const [user, company] = await Promise.all([currentUser(), currentCompany()]);
  const switchTo = await demoSwitchChoices(user);
  return (
    <div className="min-h-dvh md:pl-60">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r bg-background p-3 md:flex">
        <div className="mb-4 flex items-center gap-2 px-2 py-1.5">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-white">
            <Snowflake className="size-4" />
          </div>
          <div className="flex min-w-0 flex-col leading-tight">
            <span className="text-sm font-semibold">Installo</span>
            <span className="truncate text-xs text-muted-foreground">{company.name}</span>
          </div>
        </div>
        <SidebarLinks />
        <div className="mt-auto flex flex-col gap-3">
          <UserMenu name={user.name} role={user.role} isDemo={user.isDemo} meId={user.id} switchTo={switchTo} />
          <div className="px-2.5"><LocaleSwitch /></div>
        </div>
      </aside>
      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur md:hidden">
        <div className="flex size-7 items-center justify-center rounded-md bg-primary text-white">
          <Snowflake className="size-3.5" />
        </div>
        <span className="text-sm font-semibold">Installo</span>
        <span className="truncate text-xs text-muted-foreground">· {company.name}</span>
        <LocaleSwitch className="ml-auto" />
        <Link href="/postavke#racun" aria-label={user.name} className="flex size-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-semibold text-zinc-700">
          {user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
        </Link>
      </header>
      <main className="pb-24 md:pb-10">{children}</main>
      <BottomNav />
    </div>
  );
}
