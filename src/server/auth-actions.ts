"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { DEMO_USER_ID, DEMO_USER_IDS, resetDemo } from "@/db/seed";
import { currentUser } from "./company";
import { clearSession, demoLoginEnabled, setSession } from "./session";

export async function signInDemo() {
  if (!demoLoginEnabled()) throw new Error("Demo login is turned off");
  const db = await getDb();
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, DEMO_USER_ID));
  await setSession(DEMO_USER_ID);
  redirect("/projekti");
}

/**
 * Demo only: become another person of the demo company (owner, office,
 * installer) to see how that role sees the app. Real accounts cannot switch.
 */
export async function switchDemoUser(userId: string) {
  if (!demoLoginEnabled()) throw new Error("Demo login is turned off");
  const me = await currentUser();
  if (!me.isDemo) throw new Error("Only demo accounts can switch");
  const db = await getDb();
  const [to] = await db.select().from(users)
    .where(and(eq(users.id, userId), eq(users.companyId, me.companyId), eq(users.isDemo, true), eq(users.active, true)));
  if (!to) throw new Error("Unknown demo user");
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, to.id));
  await setSession(to.id);
  revalidatePath("/", "layout");
  redirect("/projekti");
}

export async function signOut() {
  await clearSession();
  redirect("/prijava");
}

/** Only the demo account can reset, and only its own company. */
export async function resetDemoData() {
  const u = await currentUser();
  if (!u.isDemo) throw new Error("Only the demo account can be reset");
  await resetDemo(await getDb());
  if (!DEMO_USER_IDS().includes(u.id)) await setSession(DEMO_USER_ID); // a person the tester added is gone now
  revalidatePath("/", "layout");
  redirect("/projekti");
}
