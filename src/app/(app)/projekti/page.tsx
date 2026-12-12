import Link from "next/link";
import { CalendarPlus, ChevronRight, FileText, Plus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { createProject } from "@/server/actions";
import { currentCompany } from "@/server/company";
import { countryOf, getCatalog, listProjects, quoteSettings } from "@/server/queries";
import { summarise } from "@/domain/quote";
import { makeFmt } from "@/lib/format";

export const metadata = { title: "Projekti" };

export default async function ProjectsPage() {
  const [t, ts, tn, format] = await Promise.all([getTranslations("projects"), getTranslations("steps"), getTranslations("nav"), getFormatter()]);
  const company = await currentCompany();
  const [projects, catalog] = await Promise.all([listProjects(company.id), getCatalog(company)]);
  const fmt = makeFmt(company.currency, countryOf(company).locale);
  const qs = quoteSettings(company);

  const rows = projects.map((p) => {
    const q = summarise(p.rooms, p.conditions, qs, catalog.lookup);
    const amount = q.chosenTotal ?? (q.rooms.length ? (q.max > q.min ? `${fmt(q.min)} – ${fmt(q.max)}` : fmt(q.min)) : "—");
    return { p, amount: typeof amount === "number" ? fmt(amount) : amount };
  });

  return (
    <Page wide>
      <PageHeader title={t("title")} subtitle={t("subtitle")}>
        <form action={createProject} className="hidden md:block">
          <Button type="submit"><Plus />{tn("newQuote")}</Button>
        </form>
      </PageHeader>

      <form action={createProject} className="md:hidden">
        <button type="submit" className="flex w-full items-center gap-3 rounded-lg border bg-card p-4 text-left shadow-sm">
          <span className="flex size-10 items-center justify-center rounded-md bg-blue-50 text-primary"><Plus className="size-5" /></span>
          <span className="flex flex-1 flex-col">
            <span className="text-sm font-medium">{tn("newQuote")}</span>
            <span className="text-xs text-muted-foreground">{t("newHint")}</span>
          </span>
          <ChevronRight className="size-4 text-zinc-400" />
        </button>
      </form>

      {rows.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">{t("empty")}</Card>
      ) : (
        <Card className="divide-y overflow-hidden">
          {rows.map(({ p, amount }) => {
            const resume = p.status === "draft" ? `/projekti/${p.id}/${p.lastStep}` : `/projekti/${p.id}/ponuda`;
            return (
              <div key={p.id} className="flex flex-col gap-2 p-4 hover:bg-zinc-50/60 md:flex-row md:items-center md:gap-4">
                <Link href={resume} className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{p.customerName || t("noName")}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {[p.siteAddress, t("rooms", { n: p.rooms.length })].filter(Boolean).join(" · ")}
                  </span>
                </Link>
                <div className="flex flex-wrap items-center gap-2 md:w-72">
                  <StatusBadge status={p.status} />
                  {p.status === "draft" && <span className="text-xs text-muted-foreground">{t("continue", { step: ts(p.lastStep as "kontakt") })}</span>}
                  {p.appointment && (
                    <span className="text-xs text-muted-foreground">
                      {format.dateTime(new Date(`${p.appointment.date}T12:00:00`), { weekday: "short", day: "numeric", month: "numeric" })} {p.appointment.slot}
                    </span>
                  )}
                </div>
                <span className="tabular text-sm font-medium md:w-40 md:text-right">{amount}</span>
                <div className="flex gap-2 md:w-auto">
                  {p.status !== "draft" && (
                    <Button asChild variant="outline" size="sm"><Link href={`/projekti/${p.id}/ponuda`}><FileText />{t("quote")}</Link></Button>
                  )}
                  {(p.status === "chosen" || p.status === "scheduled") && (
                    <Button asChild size="sm" variant={p.status === "scheduled" ? "outline" : "default"}>
                      <Link href={`/projekti/${p.id}/montaza`}><CalendarPlus />{p.status === "scheduled" ? t("reschedule") : t("schedule")}</Link>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
