import Link from "next/link";
import { ClipboardCheck, Plus } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { createProject } from "@/server/actions";
import { currentActor } from "@/server/company";
import { canApprove, canSeePrices } from "@/domain/roles";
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
  const { user, company, approvalOn } = await currentActor();
  const [projects, catalog] = await Promise.all([listProjects(company.id, user), getCatalog(company)]);
  const seePrices = canSeePrices(user), approver = canApprove(user);
  const country = countryOf(company);
  const fmt = makeFmt(company.currency, country.locale);
  const qs = quoteSettings(company);
  const today = todayIn(country.timeZone);
  const dayOf = (d: Date) => todayIn(country.timeZone, d);
  const short = (iso: string) => format.dateTime(new Date(`${iso}T12:00:00`), { day: "numeric", month: "numeric" });

  const rows: ProjectRow[] = projects.map((p) => {
    const q = summarise(p.rooms, p.conditions, qs, catalog.lookup, p.materials);
    const amount = !seePrices ? "" : q.chosenTotal != null ? fmt(q.chosenTotal) : q.rooms.length ? (q.max > q.min ? `${fmt(q.min)} – ${fmt(q.max)}` : fmt(q.min)) : "—";
    const next =
      p.status === "draft" ? (p.reviewNote ? t("returned") : t("continue", { step: ts(p.lastStep as "kontakt") }))
      : p.status === "review" ? (p.submittedAt ? t("submittedOn", { date: short(dayOf(p.submittedAt)) }) : "")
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
      href: p.status === "draft" && !p.reviewNote ? `/projekti/${p.id}/${p.lastStep}` : `/projekti/${p.id}/ponuda`,
    };
  });

  const status = (PROJECT_STATUSES as readonly string[]).includes(String(sp.status)) ? (sp.status as ProjectStatus) : null;
  const waiting = rows.filter((r) => r.status === "review").length;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";

  return (
    <Page wide>
      <PageHeader title={t("title")} subtitle={t("subtitle", { n: rows.length })}>
        <form action={createProject}>
          <Button type="submit"><Plus />{tn("newQuote")}</Button>
        </form>
      </PageHeader>
      {approver && waiting > 0 && status !== "review" && (
        <Link href="/projekti?status=review" className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm hover:bg-amber-100/60">
          <ClipboardCheck className="size-4 shrink-0 text-warning" />
          <span className="flex-1 font-medium">{t("waitingApproval", { n: waiting })}</span>
          <span className="text-primary">{t("review")}</span>
        </Link>
      )}
      <ProjectList rows={rows} initialStatus={status} initialQuery={q} approvalOn={approvalOn} approver={approver} showAmount={seePrices} />
    </Page>
  );
}
