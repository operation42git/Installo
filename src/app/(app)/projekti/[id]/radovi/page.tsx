import { getLocale, getTranslations } from "next-intl/server";
import { StepBar } from "@/components/flow/step-bar";
import { loadProjectWithCatalog } from "@/server/load";
import { RoomsEditor, type SeriesView } from "./rooms-editor";

export async function generateMetadata() {
  return { title: (await getTranslations("steps"))("radovi") };
}

export default async function RadoviPage({ params }: PageProps<"/projekti/[id]/radovi">) {
  const { id } = await params;
  const locale = await getLocale();
  const { project, company, country, catalog, can } = await loadProjectWithCatalog(id);
  const visible: SeriesView[] = catalog.series
    .filter((s) => company.settings.brands.includes(s.brand))
    .map((s) => ({
      id: s.id, brand: s.brand, name: s.name, energyClass: s.energyClass, noiseDb: s.noiseDb, wifi: s.wifi,
      warrantyYears: s.warrantyYears, goodForHeating: s.goodForHeating, imageUrl: s.imageUrl, colors: s.colors,
      tagline: s.tagline?.[locale] ?? s.tagline?.hr ?? "",
      units: s.units.filter((u) => u.price !== undefined).map((u) => ({ kw: u.kw, heatKw: u.heatKw, model: u.model, price: u.price!, r32MinM2: u.r32MinM2 })),
    }));
  const series = can.seePrices ? visible : withoutPrices(visible);
  return (
    <>
      <StepBar projectId={id} current="radovi" customer={project.customerName} />
      <RoomsEditor
        projectId={id}
        rooms={project.rooms.map((r) => ({ id: r.id, name: r.name, kw: r.kw, m2: r.m2, sunny: r.sunny, aiPending: r.aiPending, offered: r.offered }))}
        series={series}
        heatingUse={project.conditions.heatingUse}
        installPrice={can.seePrices ? company.settings.installPrice : 0}
        hidePrices={!can.seePrices}
        currency={company.currency}
        intlLocale={country.locale}
      />
    </>
  );
}

/**
 * For installers: no amounts leave the server. Each price becomes its rank
 * within the power class (1 = cheapest), which keeps the suggestions
 * (cheapest, recommended, premium) and the sort order the same.
 */
function withoutPrices(series: SeriesView[]): SeriesView[] {
  const rank = new Map<string, number>();
  for (const kw of new Set(series.flatMap((s) => s.units.map((u) => u.kw)))) {
    series
      .flatMap((s) => s.units.filter((u) => u.kw === kw).map((u) => ({ id: s.id, price: u.price })))
      .sort((a, b) => a.price - b.price)
      .forEach((x, i) => rank.set(`${x.id}:${kw}`, i + 1));
  }
  return series.map((s) => ({ ...s, units: s.units.map((u) => ({ ...u, price: rank.get(`${s.id}:${u.kw}`) ?? 1 })) }));
}
