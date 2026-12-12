import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, User, Wrench } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { addDays, spanDays, todayIn, weekStart, weekday } from "@/domain/schedule";
import { currentCompany, currentUser } from "@/server/company";
import { seesAllProjects } from "@/domain/roles";
import { countryOf, listAppointments, listProjects, listTechnicians, type AppointmentView } from "@/server/queries";
import { cn } from "@/lib/utils";

export async function generateMetadata() {
  return { title: (await getTranslations("nav"))("schedule") };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default async function RasporedPage({ searchParams }: PageProps<"/raspored">) {
  const sp = await searchParams;
  const [t, format] = await Promise.all([getTranslations("calendar"), getFormatter()]);
  const [company, user] = await Promise.all([currentCompany(), currentUser()]);
  const own = !seesAllProjects(user); // installers see their crew's lane only
  const today = todayIn(countryOf(company).timeZone);
  // On a weekend the current week is over, so the calendar opens on the coming one.
  const home = weekday(today) === 0 || weekday(today) === 6 ? addDays(weekStart(today), 7) : weekStart(today);
  const w = typeof sp.w === "string" && ISO.test(sp.w) ? sp.w : home;
  const tech = own ? user.crewId ?? "-" : typeof sp.t === "string" ? sp.t : null;
  const week = weekStart(w);
  const days = [0, 1, 2, 3, 4, 5].map((i) => addDays(week, i));
  const [appts, techs, projects] = await Promise.all([
    listAppointments(company.id, days[0], days[5]),
    listTechnicians(company.id),
    listProjects(company.id, user),
  ]);
  const shown = tech ? appts.filter((a) => a.technicianId === tech) : appts;
  const onDay = (d: string) => shown.filter((a) => spanDays(a).includes(d));
  const techName = (id: string | null) => techs.find((x) => x.id === id)?.name ?? t("nobody");
  const waiting = projects.filter((p) => p.status === "chosen");
  const dt = (d: string) => new Date(`${d}T12:00:00`);
  const href = (p: { w?: string; t?: string | null }) => {
    const q = new URLSearchParams();
    const wk = p.w ?? week;
    if (wk !== home) q.set("w", wk);
    const tt = p.t === undefined ? tech : p.t;
    if (tt) q.set("t", tt);
    const s = q.toString();
    return `/raspored${s ? `?${s}` : ""}`;
  };

  const card = (a: AppointmentView, d: string) => {
    const span = spanDays(a);
    const dur = a.duration === "half" ? "" : a.duration === "full" ? ` · ${t("fullDay")}` : ` · ${t("dayOf", { i: span.indexOf(d) + 1 })}`;
    const body = (
      <>
        <span className="flex items-center gap-1 text-xs font-medium">
          {a.kind === "service" ? <Wrench className="size-3 text-amber-600" /> : null}
          {a.slot}{dur}
        </span>
        <span className="text-sm font-medium leading-tight">{a.title}</span>
        <span className="text-xs leading-tight text-muted-foreground">{[a.address, a.note].filter(Boolean).join(" · ")}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><User className="size-3" />{techName(a.technicianId)}</span>
      </>
    );
    const cls = cn(
      "flex flex-col gap-0.5 rounded-md border-l-[3px] bg-white p-2 text-left shadow-sm ring-1 ring-zinc-200",
      a.kind === "service" ? "border-l-amber-500" : "border-l-primary",
      a.projectId && "hover:ring-primary/40",
    );
    return a.projectId ? (
      <Link key={`${a.id}-${d}`} href={`/projekti/${a.projectId}/montaza`} className={cls}>{body}</Link>
    ) : (
      <div key={`${a.id}-${d}`} className={cls}>{body}</div>
    );
  };

  const label = `${format.dateTime(dt(days[0]), { day: "numeric", month: "numeric" })} – ${format.dateTime(dt(days[5]), { day: "numeric", month: "numeric" })}`;

  return (
    <Page wide>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {waiting.length > 0 && (
        <Card className="overflow-hidden border-amber-200">
          <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5">
            <Clock className="size-4 text-warning" /><span className="text-sm font-semibold">{t("waiting")}</span>
          </div>
          <div className="divide-y">
            {waiting.map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col leading-tight">
                  <span className="truncate text-sm font-medium">{p.customerName}</span>
                  <span className="truncate text-xs text-muted-foreground">{p.siteAddress} · {t("waitingText", { n: p.rooms.filter((r) => r.chosen).length })}</span>
                </div>
                <Button asChild size="sm"><Link href={`/projekti/${p.id}/montaza`}><CalendarPlus />{t("book")}</Link></Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="icon" aria-label={t("prev")}><Link href={href({ w: addDays(week, -7) })}><ChevronLeft /></Link></Button>
        <span className="min-w-40 flex-1 text-center text-sm font-semibold md:flex-none">
          {week === weekStart(today) ? t("thisWeek") : t("week")} · {label}
        </span>
        <Button asChild variant="outline" size="icon" aria-label={t("next")}><Link href={href({ w: addDays(week, 7) })}><ChevronRight /></Link></Button>
        {week !== home && <Button asChild variant="ghost" size="sm"><Link href={href({ w: home })}>{t("today")}</Link></Button>}
        {own ? (
          <span className="w-full text-xs text-muted-foreground md:ml-auto md:w-auto">{techs.find((x) => x.id === tech)?.name ?? t("noCrew")}</span>
        ) : (
          <div className="flex w-full flex-wrap gap-1.5 md:ml-auto md:w-auto">
            {[{ id: null, name: t("allTechs") }, ...techs.map((x) => ({ id: x.id, name: x.name }))].map((x) => (
              <Link key={x.id ?? "all"} href={href({ t: x.id })}
                className={cn("rounded-full border px-3 py-1 text-xs font-medium", tech === x.id ? "border-primary bg-blue-50 text-primary" : "bg-white text-zinc-600")}>
                {x.name}
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* laptop / tablet: week grid */}
      <Card className="hidden grid-cols-6 divide-x overflow-hidden md:grid">
        {days.map((d) => (
          <div key={d} className={cn("flex min-h-72 flex-col", d === today && "bg-blue-50/40")}>
            <div className={cn("flex items-baseline gap-1.5 border-b px-3 py-2", d === today && "text-primary")}>
              <span className="text-xs uppercase text-muted-foreground">{format.dateTime(dt(d), { weekday: "short" })}</span>
              <span className="text-lg font-semibold">{dt(d).getDate()}</span>
            </div>
            <div className="flex flex-col gap-2 p-2">
              {onDay(d).map((a) => card(a, d))}
              {onDay(d).length === 0 && <span className="px-1 py-2 text-xs text-muted-foreground">{t("free")}</span>}
            </div>
          </div>
        ))}
      </Card>

      {/* phone: agenda */}
      <div className="flex flex-col gap-4 md:hidden">
        {days.map((d) => (
          <div key={d} className="flex flex-col gap-2">
            <span className={cn("text-sm font-medium capitalize", d === today ? "text-primary" : "text-zinc-600")}>
              {format.dateTime(dt(d), { weekday: "long", day: "numeric", month: "numeric" })}{d === today && ` · ${t("todayTag")}`}
            </span>
            {onDay(d).map((a) => card(a, d))}
            {onDay(d).length === 0 && <span className="text-xs text-muted-foreground">{t("free")}</span>}
          </div>
        ))}
      </div>
    </Page>
  );
}
