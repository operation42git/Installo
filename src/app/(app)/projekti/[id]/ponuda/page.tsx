import Link from "next/link";
import { ChevronLeft, CircleCheck, ClipboardCheck, Eye, Lock, Send, Snowflake, TriangleAlert } from "lucide-react";
import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import { getTranslations } from "next-intl/server";
import { Page, PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { ProjectPhotos } from "@/components/flow/project-photos";
import { StepBar } from "@/components/flow/step-bar";
import { getDb } from "@/db/client";
import { listPhotos, toView } from "@/server/photos";
import { UnitPicture } from "@/components/unit-picture";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { accessWarning, DEFAULT_INCLUDED_PIPE_M, runIssues } from "@/domain/outdoor";
import { summarise } from "@/domain/quote";
import { fmtKw, makeFmt } from "@/lib/format";
import { loadProjectWithCatalog } from "@/server/load";
import { fmtCents, materialName, materialQty } from "@/lib/materials";
import { MaterialsEditor } from "./materials-editor";
import { withoutMaterialPrices } from "@/domain/hide-prices";
import { SendPanel } from "./send-panel";
import { ReturnButton, ReturnedNote, SubmitPanel } from "./approval-panel";

export async function generateMetadata() {
  return { title: (await getTranslations("steps"))("ponuda") };
}

export default async function PonudaPage({ params }: PageProps<"/projekti/[id]/ponuda">) {
  const { id } = await params;
  const [t, ts, te, tcu, tn, tr, tco, tm, ta] = await Promise.all([getTranslations("quote"), getTranslations("steps"), getTranslations("extras"), getTranslations("customer"), getTranslations("nav"), getTranslations("rooms"), getTranslations("conditions"), getTranslations("materials"), getTranslations("approval")]);
  const { project, company, country, settings, catalog, can } = await loadProjectWithCatalog(id);
  const money = makeFmt(company.currency, country.locale);
  const fmt = (v: number) => (can.seePrices ? money(v) : ""); // installers never get amounts
  const review = project.status === "review";
  const author = review && project.createdBy ? (await (await getDb()).select({ name: users.name }).from(users).where(eq(users.id, project.createdBy)))[0]?.name : undefined;
  const fmtDate = (d: Date) => new Intl.DateTimeFormat(country.locale, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", timeZone: country.timeZone }).format(d);
  const photos = await listPhotos(await getDb(), company.id, id);
  const q = summarise(project.rooms, project.conditions, settings, catalog.lookup, project.materials);
  const cents = fmtCents(company.currency, country.locale);
  const fmtC = (v: number) => (can.seePrices ? cents(v) : "");
  const includesArgs = { m: company.settings.includedPipeM ?? DEFAULT_INCLUDED_PIPE_M, vat: country.vatLabel, days: company.settings.quoteValidDays };
  const includes = q.materials.itemised && q.materials.total > 0 ? tm("includesItemised", includesArgs) : t("includes", includesArgs);
  const seriesOf = (sid: string) => catalog.series.find((s) => s.id === sid);
  // Installer-only warnings: offered units that cannot do the room's pipe run.
  const runIssuesOf = (room: (typeof project.rooms)[number], sid: string) =>
    runIssues(room, seriesOf(sid)?.units.find((u) => u.kw === room.kw));
  const warnings = [
    ...(accessWarning(project.conditions) ? [tco("accessWarn", { m: project.conditions.outdoorHeightM })] : []),
    ...project.rooms.flatMap((r) => r.offered.flatMap((sid) => {
      const issues = runIssuesOf(r, sid);
      const sr = seriesOf(sid);
      return issues.length ? [`${r.name}, ${sr?.brand} ${sr?.name}: ${issues.map((i) => tr(`issue.${i.kind}`, { value: i.value, limit: i.limit })).join(", ")}`] : [];
    })),
  ];

  return (
    <>
      <StepBar projectId={id} current="ponuda" customer={project.customerName} />
      <Page wide>
        <PageHeader title={t("title")} subtitle={t("subtitle")} className="hidden md:flex">
          <StatusBadge status={project.status} />
        </PageHeader>

        {project.status === "draft" && project.reviewNote && <ReturnedNote note={project.reviewNote} />}

        {review && can.seePrices && (
          <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
            <ClipboardCheck className="size-4 shrink-0 text-warning" />
            <span className="flex-1">
              <b className="font-medium">{ta("reviewBanner", { name: author ?? "—" })}</b>{project.submittedAt && <span className="text-muted-foreground"> · {fmtDate(project.submittedAt)}</span>}
              <span className="block text-xs text-muted-foreground">{can.approve ? ta("reviewHint") : ta("reviewNotYours")}</span>
            </span>
            {can.approve && <ReturnButton projectId={id} />}
          </div>
        )}

        {project.status !== "draft" && !review && (
          <div className={`flex items-center gap-3 rounded-lg border p-3 text-sm ${project.status === "sent" ? "border-blue-200 bg-blue-50" : "border-emerald-200 bg-emerald-50"}`}>
            {project.status === "sent" ? <Send className="size-4 shrink-0 text-primary" /> : <CircleCheck className="size-4 shrink-0 text-success" />}
            <span className="flex-1">{project.status === "sent" ? t("sentBanner") : t("chosenBanner")}</span>
            {project.shareToken && can.seePrices && <Button asChild size="sm" variant="outline" className="bg-white"><Link href={`/p/${project.shareToken}`} target="_blank"><Eye />{t("preview")}</Link></Button>}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="flex gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            <div className="flex flex-col gap-1">
              <b className="font-medium">{t("runWarnTitle")}</b>
              <ul className="list-disc pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              <Link href={`/projekti/${id}/radovi`} className="w-fit font-medium text-red-900 underline">{t("runWarnFix")}</Link>
            </div>
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[1fr_320px]">
          <div className="flex min-w-0 flex-col gap-4">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 border-b p-4">
              <span className="flex size-8 items-center justify-center rounded-md bg-primary text-white"><Snowflake className="size-4" /></span>
              <div className="flex min-w-0 flex-col leading-tight">
                <span className="font-semibold">{project.quoteNumber ? t("number", { n: project.quoteNumber }) : t("draftNumber")}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {t("forCustomer", { company: company.name, customer: project.customerName || "—" })}{project.siteAddress && ` · ${project.siteAddress}`}
                </span>
              </div>
            </div>
            <div className="flex flex-col gap-5 p-4">
              {q.rooms.length === 0 && <span className="text-sm text-muted-foreground">{t("empty")}</span>}
              {q.rooms.map(({ room, options }) => (
                <div key={room.id} className="flex flex-col gap-2">
                  <div className="flex items-baseline"><span className="flex-1 font-semibold">{room.name}</span><span className="text-sm text-muted-foreground">{fmtKw(room.kw, country.locale)}</span></div>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {options.map((o) => {
                      const s = seriesOf(o.seriesId);
                      const chosen = room.chosen === o.seriesId;
                      return (
                        <div key={o.seriesId} className={`flex items-center gap-3 rounded-lg border p-2 ${chosen ? "border-emerald-400 bg-emerald-50/50" : ""}`}>
                          <UnitPicture seriesId={o.seriesId} imageUrl={s?.imageUrl} className="h-12 w-20 shrink-0 p-1.5" />
                          <div className="flex min-w-0 flex-1 flex-col leading-tight">
                            <span className="text-xs text-muted-foreground">{s?.brand}</span>
                            <span className="truncate text-sm font-medium">{s?.name}</span>
                            <span className="text-xs text-muted-foreground">{s?.units.find((u) => u.kw === room.kw)?.model} · {s?.energyClass}</span>
                          </div>
                          <span className="tabular text-sm font-semibold">{fmt(o.total)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {(q.extras.length > 0 || project.conditions.multiSplit) && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{t("extras")}</span>
                  {q.extras.map((x) => (
                    <div key={x.key} className="flex justify-between text-sm text-zinc-600"><span>{te(x.key as "crane", { qty: x.qty })}</span><span className="tabular">{fmt(x.amount)}</span></div>
                  ))}
                  {project.conditions.multiSplit && <span className="text-xs text-muted-foreground">{t("multiNote")}</span>}
                </div>
              )}
              {can.seePrices && q.materials.itemised && q.materials.lines.length > 0 && q.rooms.length > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="font-semibold">{tm("title")}</span>
                  {q.materials.lines.map((l) => (
                    <div key={l.key} className="flex justify-between gap-3 text-sm text-zinc-600">
                      <span>{materialName(tm, l)} · {materialQty(tm, l, country.locale)}</span><span className="tabular">{fmtC(l.amount)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3 text-sm font-medium"><span>{tm("total")}</span><span className="tabular">{fmtC(q.materials.total)}</span></div>
                </div>
              )}
            </div>
            {can.seePrices && <div className="border-t bg-zinc-50 p-4">
              <div className="flex justify-between gap-3">
                <span className="text-sm">{q.chosenTotal !== null ? tcu("totalVat") : t("range")}</span>
                <span className="tabular text-lg font-semibold">{q.chosenTotal !== null ? fmt(q.chosenTotal) : q.rooms.length ? `${fmt(q.min)}${q.max > q.min ? ` – ${fmt(q.max)}` : ""}` : "—"}</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{includes}</p>
            </div>}
          </Card>
          {q.rooms.length > 0 && (
            <MaterialsEditor
              projectId={id}
              lines={can.seePrices ? q.materials.all : q.materials.all.map((l) => ({ ...l, unitPrice: 0, amount: 0 }))}
              edits={can.seePrices ? project.materials : withoutMaterialPrices(project.materials)}
              allowanceBp={q.materials.allowanceBp}
              hidePrices={!can.seePrices}
              total={can.seePrices ? q.materials.total : 0}
              itemised={q.materials.itemised}
              currency={company.currency}
              intlLocale={country.locale}
            />
          )}
          </div>

          <div className="flex flex-col gap-4">
            {can.seePrices ? (
              <SendPanel
                projectId={id}
                status={project.status}
                disabled={q.rooms.length === 0 || (review && !can.approve)}
                customer={{ name: project.customerName, phone: project.customerPhone, email: project.customerEmail }}
                shareToken={project.shareToken}
              />
            ) : (
              <SubmitPanel projectId={id} status={project.status} disabled={!project.rooms.some((r) => r.offered.length)} />
            )}
            <ProjectPhotos variant="quote" projectId={id} photos={photos.map(toView)} rooms={project.rooms.map((r) => ({ id: r.id, name: r.name }))} />
            {can.seePrices && <Card className="flex flex-col gap-1 p-4">
              <div className="flex items-center"><span className="flex-1 font-semibold">{t("margin")}</span><Lock className="size-3.5 text-zinc-500" /></div>
              <span className="text-xs text-muted-foreground">{t("marginNote")}</span>
              <div className="mt-1 flex justify-between text-sm"><span className="text-zinc-600">{t("upTo")}</span><span className="tabular font-medium">{fmt(q.maxMargin)}</span></div>
              <div className="flex justify-between text-sm"><span className="text-zinc-600">{t("discountInstall")}</span><Link href="/postavke" className="text-primary">{tn("settings")}</Link></div>
            </Card>}
          </div>
        </div>

        <div>
          <Button asChild variant="outline"><Link href={`/projekti/${id}/radovi`}><ChevronLeft />{ts("radovi")}</Link></Button>
        </div>
      </Page>
    </>
  );
}
