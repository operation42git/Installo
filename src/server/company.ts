import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { companies } from "@/db/schema";
import { DEMO_COMPANY_ID } from "@/db/seed";

/**
 * The signed-in installer's company. Until login exists (next slice, Supabase
 * Auth) everyone works in the demo company. Every query and action goes
 * through this function, so adding auth is a change in one place.
 */
export async function currentCompany() {
  const db = await getDb();
  const [c] = await db.select().from(companies).where(eq(companies.id, DEMO_COMPANY_ID));
  if (!c) throw new Error("Company not found");
  return c;
}
