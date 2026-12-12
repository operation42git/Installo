import { summarise } from "@/domain/quote";
import { loadProjectWithCatalog } from "@/server/load";
import { renderQuotePdf } from "@/server/quote-pdf";

export async function GET(_req: Request, ctx: RouteContext<"/projekti/[id]/ponuda/pdf">) {
  const { id } = await ctx.params;
  const { project, company, country, settings, catalog } = await loadProjectWithCatalog(id);
  const q = summarise(project.rooms, project.conditions, settings, catalog.lookup, project.materials);
  const pdf = await renderQuotePdf({ company, country, q, series: catalog.series, project: { ...project, multiSplit: project.conditions.multiSplit } });
  const name = `${project.quoteNumber ?? "ponuda"}-${project.customerName || "kupac"}`.replace(/[^\p{L}\p{N}-]+/gu, "-");
  return new Response(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}.pdf` },
  });
}
