import { Plus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { createProject } from "@/server/actions";
import { currentCompany } from "@/server/company";
import { countryOf, getCatalog, listProjects, quoteSettings } from "@/server/queries";
import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/status";
import { summarise } from "@/domain/quote";
import { addDays, todayIn } from "@/domain/schedule";
import { makeFmt } from "@/lib/format";
import { ProjectList, type ProjectRow } from "./project-list";

export const metadata = { title: "Projekti" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projekti">) {
  const sp = await searchParams;
  const [t, ts, tn, format] = await Promise.all([getTranslations("projects"), getTranslations("steps"), getTranslations("nav"), getFormatter()]);
  const company = await currentCompany();
  const [projects, catalog] = await Promise.all([listProjects(company.id), getCatalog(company)]);
  const country = countryOf(company);
  const fmt = makeFmt(company.currency, country.locale);
  const qs = quoteSettings(company);
  const today = todayIn(country.timeZone);
  const dayOf = (d: Date) => todayIn(country.timeZone, d);
  const short = (iso: string) => format.dateTime(new Date(`${iso}T12:00:00`), { day: "numeric", month: "numeric" });

  const rows: ProjectRow[] = projects.map((p) => {
    const q = summarise(p.rooms, p.conditions, qs, catalog.lookup, p.materials);
    const amount = q.chosenTotal != null ? fmt(q.chosenTotal) : q.rooms.length ? (q.max > q.min ? `${fmt(q.min)} – ${fmt(q.max)}` : fmt(q.min)) : "—";
    const next =
      p.status === "draft" ? t("continue", { step: ts(p.lastStep as "kontakt") })
      : p.status === "sent" ? (p.sentAt ? t("sentOn", { date: short(dayOf(p.sentAt)) }) : "")
      : p.status === "chosen" ? t("waitingDate")
      : p.appointment ? `${format.dateTime(new Date(`${p.appointment.date}T12:00:00`), { weekday: "short", day: "numeric", month: "numeric" })} ${p.appointment.slot}` : "";
    const upd = dayOf(p.updatedAt);
    return {
      id: p.id,
      name: p.customerName,
      meta: [p.siteAddress, t("rooms", { n: p.rooms.length })].filter(Boolean).join(" · "),
      status: p.status,
      next,
      amount,
      updated: upd === today ? t("today") : upd === addDays(today, -1) ? t("yesterday") : short(upd),
      href: p.status === "draft" ? `/projekti/${p.id}/${p.lastStep}` : `/projekti/${p.id}/ponuda`,
    };
  });

  const status = (PROJECT_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as ProjectStatus) : null;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";

  return (
    <Page wide>
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: rows.length })}>
        <form action={createProject}>
          <Button type="submit"><Plus />{tn("newQuote")}</Button>
        </form>
      </PageHeader>
      <ProjectList rows={rows} initialStatus={status} initialQuery={q} />
    </Page>
  );
}
