import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { companies, users } from "@/db/schema";
import { sessionUserId } from "./session";

/** The signed-in user, or null. */
export async function currentUserOrNull() {
  const id = await sessionUserId();
  if (!id) return null;
  const db = await getDb();
  const [u] = await db.select().from(users).where(eq(users.id, id));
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
