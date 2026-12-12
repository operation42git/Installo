import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { appointments, companies, projects, users, type Project } from "@/db/schema";
import { canSeeProject, roleOf, teamNeedsApproval, type Actor } from "@/domain/roles";
import { sessionUserId } from "./session";

/** The signed-in user, or null. A removed team member counts as signed out. */
export async function currentUserOrNull() {
  const id = await sessionUserId();
  if (!id) return null;
  const db = await getDb();
  const [u] = await db.select().from(users).where(and(eq(users.id, id), eq(users.active, true)));
  return u ?? null;
}

/** The signed-in user; sends to the login screen when nobody is signed in. */
export async function currentUser() {
  const u = await currentUserOrNull();
  if (!u) redirect("/prijava");
  return u;
}

/**
 * The signed-in user's company. Every query and action goes through this,
 * so every read and write is scoped to one company.
 */
export async function currentCompany() {
  const u = await currentUser();
  const db = await getDb();
  const [c] = await db.select().from(companies).where(eq(companies.id, u.companyId));
  if (!c) redirect("/prijava");
  return c;
}

/** Active people of a company, owners first. */
export async function listTeam(companyId: string) {
  const db = await getDb();
  const rows = await db.select().from(users).where(and(eq(users.companyId, companyId), eq(users.active, true))).orderBy(asc(users.createdAt));
  const order = { owner: 0, office: 1, installer: 2 } as const;
  return rows.sort((a, b) => order[roleOf(a)] - order[roleOf(b)]);
}

/** User plus company plus whether this company uses the approval step. */
export async function currentActor() {
  const [user, company] = await Promise.all([currentUser(), currentCompany()]);
  const team = await listTeam(company.id);
  return { user, company, team, approvalOn: teamNeedsApproval(team) };
}

export type ActorUser = Actor & { crewId: string | null };

/** Whether this user may open this project (installers: own or their crew's). */
export async function userSeesProject(user: ActorUser, project: Pick<Project, "id" | "createdBy">) {
  const db = await getDb();
  const crew = await db.select({ t: appointments.technicianId }).from(appointments).where(eq(appointments.projectId, project.id));
  return canSeeProject(user, { createdBy: project.createdBy, crewIds: crew.map((c) => c.t) });
}

/** A project of the current company that the current user may open, or null. */
export async function visibleProject(id: string) {
  const user = await currentUser();
  const db = await getDb();
  const [p] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.companyId, user.companyId)));
  if (!p || !(await userSeesProject(user, p))) return null;
  return p;
}
