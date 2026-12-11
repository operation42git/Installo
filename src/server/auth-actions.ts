"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { DEMO_USER_ID, resetDemo } from "@/db/seed";
import { currentUser } from "./company";
import { clearSession, demoLoginEnabled, setSession } from "./session";

export async function signInDemo() {
  if (!demoLoginEnabled()) throw new Error("Demo login is turned off");
  const db = await getDb();
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, DEMO_USER_ID));
  await setSession(DEMO_USER_ID);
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
  revalidatePath("/", "layout");
  redirect("/projekti");
}
