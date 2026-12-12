import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users, type User } from "@/db/schema";
import { roleOf } from "@/domain/roles";
import { demoLoginEnabled } from "./session";

export type SwitchChoice = { id: string; name: string; role: ReturnType<typeof roleOf> };

/**
 * The people a demo tester can switch to from the user menu, to see how each
 * role sees the app: the demo company's active demo accounts. Empty for real
 * accounts and when demo login is off.
 */
export async function demoSwitchChoices(user: Pick<User, "isDemo" | "companyId">): Promise<SwitchChoice[]> {
  if (!user.isDemo || !demoLoginEnabled()) return [];
  const db = await getDb();
  const rows = await db.select().from(users).where(and(eq(users.companyId, user.companyId), eq(users.isDemo, true), eq(users.active, true)));
  const order = { owner: 0, office: 1, installer: 2 } as const;
  return rows.map((u) => ({ id: u.id, name: u.name, role: roleOf(u) })).sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name));
}
