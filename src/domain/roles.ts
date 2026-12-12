/**
 * Who may do what in a company. Pure rules, used by the server actions (to
 * refuse) and by the pages (to hide). A solo installer is one owner, so every
 * rule below is "yes" for them and the app looks exactly as before.
 */
export const ROLES = ["owner", "office", "installer"] as const;
export type Role = (typeof ROLES)[number];

export type Actor = { id: string; role: Role | "member"; canApprove?: boolean };

/** Legacy "member" rows (before roles existed) count as installers. */
export const roleOf = (a: Pick<Actor, "role">): Role => (a.role === "member" ? "installer" : a.role);

/** Prices, margins and totals: owner and office only. */
export const canSeePrices = (a: Actor) => roleOf(a) !== "installer";

/** Sending a quote to the customer needs someone who sees the prices. */
export const canSendQuote = canSeePrices;

/** Approving an installer's quote: the owner, or office staff the owner allowed. */
export const canApprove = (a: Actor) => roleOf(a) === "owner" || (roleOf(a) === "office" && !!a.canApprove);

/** Team, company settings and price settings. */
export const canManageCompany = (a: Actor) => roleOf(a) === "owner";

/** Crews used by the calendar: owner and office. */
export const canManageCrews = (a: Actor) => roleOf(a) !== "installer";

/** Installers see the projects they created and the ones booked for their crew. */
export const seesAllProjects = (a: Actor) => roleOf(a) !== "installer";

export function canSeeProject(a: Actor & { crewId?: string | null }, p: { createdBy: string | null; crewIds?: (string | null)[] }) {
  if (seesAllProjects(a)) return true;
  if (p.createdBy === a.id) return true;
  return !!a.crewId && (p.crewIds ?? []).includes(a.crewId);
}

/** A team needs the approval step only once someone works without prices. */
export const teamNeedsApproval = (team: Pick<Actor, "role">[]) => team.some((u) => roleOf(u) === "installer");
