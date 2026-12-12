import "server-only";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import { companies } from "@/db/schema";
import { summarise } from "@/domain/quote";
import { countryOf, getCatalog, getProjectByToken, quoteSettings } from "./queries";

/** The customer's view of a quote, by its share token. No login. */
export async function loadPublicQuote(token: string) {
  const project = await getProjectByToken(token);
  if (!project || project.status === "draft") notFound();
  const db = await getDb();
  const [company] = await db.select().from(companies).where(eq(companies.id, project.companyId));
  const catalog = await getCatalog(company);
  const q = summarise(project.rooms, project.conditions, quoteSettings(company), catalog.lookup, project.materials);
  const validUntil = new Date((project.sentAt ?? new Date()).getTime() + company.settings.quoteValidDays * 86400000);
  return { project, company, country: countryOf(company), catalog, q, validUntil };
}
