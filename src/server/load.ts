import "server-only";
import { notFound } from "next/navigation";
import { canApprove, canSeePrices } from "@/domain/roles";
import { currentCompany, currentUser, userSeesProject } from "./company";
import { countryOf, getCatalog, getProject, quoteSettings } from "./queries";

/**
 * Everything a project step page needs, scoped to the current company and
 * to what the signed-in user may see (installers: own or crew projects).
 */
export async function loadProject(id: string) {
  const [company, user] = await Promise.all([currentCompany(), currentUser()]);
  const project = await getProject(company.id, id);
  if (!project || !(await userSeesProject(user, project))) notFound();
  return {
    company, project, user, country: countryOf(company), settings: quoteSettings(company),
    can: { seePrices: canSeePrices(user), approve: canApprove(user) },
  };
}

export async function loadProjectWithCatalog(id: string) {
  const base = await loadProject(id);
  const catalog = await getCatalog(base.company);
  return { ...base, catalog };
}
