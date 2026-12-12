import { CircleCheck, FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getLocale, getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { UnitPicture } from "@/components/unit-picture";
import { fmtKw, makeFmt } from "@/lib/format";
import { loadPublicQuote } from "@/server/public-quote";
import { CustomerHeader } from "../customer-header";

export default async function ThanksPage({ params }: PageProps<"/p/[token]/hvala">) {
  const { token } = await params;
  const [t, te, tq] = await Promise.all([getTranslations("customer"), getTranslations("extras"), getTranslations("quote")]);
  await getLocale();
  const { project, company, country, catalog, q } = await loadPublicQuote(token);
  const fmt = makeFmt(company.currency, country.locale);
  return (
    <div className="min-h-dvh bg-zinc-50">
      <CustomerHeader company={company.name} />
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-emerald-50"><CircleCheck className="size-7 text-success" /></span>
          <h1 className="text-xl font-semibold">{t("thanks", { name: project.customerName.split(" ")[0] || "" })}</h1>
          <p className="text-sm text-muted-foreground">{t("thanksText", { company: company.name })}</p>
        </div>
        <Card className="divide-y overflow-hidden">
          {q.rooms.map(({ room, options }) => {
            const o = options.find((x) => x.seriesId === room.chosen);
            const s = catalog.series.find((x) => x.id === room.chosen);
            if (!o || !s) return null;
            return (
              <div key={room.id} className="flex items-center gap-3 p-3">
                <UnitPicture seriesId={s.id} imageUrl={s.imageUrl} className="h-10 w-16 shrink-0 p-1" />
                <div className="flex flex-1 flex-col leading-tight"><span className="text-sm font-medium">{s.brand} {s.name}</span><span className="text-xs text-muted-foreground">{room.name} · {fmtKw(room.kw, country.locale)}</span></div>
                <span className="tabular text-sm font-medium">{fmt(o.total)}</span>
              </div>
            );
          })}
          {q.extras.map((x) => (
            <div key={x.key} className="flex justify-between p-3 text-sm text-zinc-600"><span>{te(x.key as "crane", { qty: x.qty })}</span><span className="tabular">{fmt(x.amount)}</span></div>
          ))}
          <div className="flex justify-between p-3 font-semibold"><span>{t("totalVat")}</span><span className="tabular">{q.chosenTotal !== null ? fmt(q.chosenTotal) : "—"}</span></div>
        </Card>
        <Button asChild variant="outline" size="lg"><a href={`/p/${token}/pdf`} target="_blank" rel="noreferrer"><FileDown />{tq("pdfDownload")}</a></Button>
      </main>
    </div>
  );
}
