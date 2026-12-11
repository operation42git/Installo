import "server-only";
import { notFound } from "next/navigation";
import { currentCompany } from "./company";
import { countryOf, getCatalog, getProject, quoteSettings } from "./queries";

/** Everything a project step page needs, scoped to the current company. */
export async function loadProject(id: string) {
  const company = await currentCompany();
  const project = await getProject(company.id, id);
  if (!project) notFound();
  return { company, project, country: countryOf(company), settings: quoteSettings(company) };
}

export async function loadProjectWithCatalog(id: string) {
  const base = await loadProject(id);
  const catalog = await getCatalog(base.company);
  return { ...base, catalog };
}
