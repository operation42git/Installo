import { loadPublicQuote } from "@/server/public-quote";
import { getDb } from "@/db/client";
import { quotePhotosForPdf } from "@/server/photos";
import { renderQuotePdf } from "@/server/quote-pdf";

export async function GET(_req: Request, ctx: RouteContext<"/p/[token]/pdf">) {
  const { token } = await ctx.params;
  const { project, company, country, catalog, q } = await loadPublicQuote(token);
  const photos = await quotePhotosForPdf(await getDb(), project.id);
  const pdf = await renderQuotePdf({ company, country, q, series: catalog.series, photos, project: { ...project, multiSplit: project.conditions.multiSplit } });
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${project.quoteNumber ?? "ponuda"}.pdf"` },
  });
}
