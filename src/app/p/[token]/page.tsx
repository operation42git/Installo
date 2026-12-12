import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { getDb } from "@/db/client";
import { quotePhotos } from "@/server/photos";
import { loadPublicQuote } from "@/server/public-quote";
import { CustomerHeader } from "./customer-header";
import { Picker, type PickerRoom } from "./picker";

export const metadata = { robots: { index: false } };

export default async function CustomerQuotePage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const [t, tm, tp, format, locale] = await Promise.all([getTranslations("customer"), getTranslations("materials"), getTranslations("photos"), getFormatter(), getLocale()]);
  const { project, company, country, catalog, q, validUntil } = await loadPublicQuote(token);
  const photos = await quotePhotos(await getDb(), project.id);
  const rooms: PickerRoom[] = q.rooms.map(({ room, options }) => ({
    id: room.id, name: room.name, kw: room.kw, chosen: room.chosen ?? null,
    options: options.map((o) => {
      const s = catalog.series.find((x) => x.id === o.seriesId)!;
      return { seriesId: o.seriesId, brand: s.brand, name: s.name, tagline: s.tagline?.[locale] ?? s.tagline?.hr ?? "", imageUrl: s.imageUrl, total: o.total };
    }),
  }));
  const first = project.customerName.split(" ")[0] || "";
  return (
    <div className="min-h-dvh bg-zinc-50">
      <CustomerHeader company={company.name} sub={t("validUntil", { n: project.quoteNumber ?? "", date: format.dateTime(validUntil, { dateStyle: "medium" }) })} />
      <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pb-36 pt-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">{t("hello", { name: first })}</h1>
          <p className="text-sm text-muted-foreground">{q.materials.itemised && q.materials.total > 0 ? tm("customerIntro") : t("intro")}</p>
        </div>
        <Picker
          token={token}
          rooms={rooms}
          extras={q.extras}
          extrasTotal={q.extrasTotal}
          materials={q.materials.itemised ? { lines: q.materials.lines, total: q.materials.total } : { lines: [], total: 0 }}
          currency={company.currency}
          intlLocale={country.locale}
          contact={{ name: company.contactName ?? company.name, phone: company.phone ?? "" }}
        />
        {photos.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{tp("customerTitle")}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((p) => {
                const label = [project.rooms.find((r) => r.id === p.roomId)?.name, p.caption || tp(`kind.${p.kind}`)].filter(Boolean).join(" · ");
                return (
                  <a key={p.id} href={`/p/${token}/photos/${p.id}`} target="_blank" rel="noreferrer" className="flex flex-col gap-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- served only for photos on this quote */}
                    <img src={`/p/${token}/photos/${p.id}?v=thumb`} alt={label} loading="lazy" className="aspect-[4/3] w-full rounded-md border bg-white object-cover" />
                    <span className="truncate text-xs text-zinc-600">{label}</span>
                  </a>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
