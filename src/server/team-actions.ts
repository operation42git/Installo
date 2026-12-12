"use server";
import { and, eq, ne } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { technicians, users } from "@/db/schema";
import { canManageCompany, ROLES } from "@/domain/roles";
import { currentUser } from "./company";

/**
 * Team administration: the owner adds people, sets their role and crew, and
 * removes them. Every write is scoped to the owner's company. Removing keeps
 * the row (inactive) so projects keep their author.
 */
async function owner() {
  const u = await currentUser();
  if (!canManageCompany(u)) throw new Error("Only the owner manages the team");
  return u;
}

async function checkCrew(companyId: string, crewId: string | null) {
  if (!crewId) return null;
  const db = await getDb();
  const [t] = await db.select().from(technicians).where(and(eq(technicians.id, crewId), eq(technicians.companyId, companyId)));
  if (!t) throw new Error("Unknown crew");
  return crewId;
}

const MemberInput = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  role: z.enum(ROLES),
  crewId: z.string().nullable(),
  canApprove: z.boolean(),
});

export async function addMember(input: z.infer<typeof MemberInput>) {
  const me = await owner();
  const m = MemberInput.parse(input);
  const db = await getDb();
  const values = {
    name: m.name, role: m.role, crewId: m.role === "installer" ? await checkCrew(me.companyId, m.crewId) : null,
    canApprove: m.role === "office" && m.canApprove,
  };
  const [taken] = await db.select().from(users).where(eq(users.email, m.email));
  if (taken && (taken.active || taken.companyId !== me.companyId)) return { ok: false as const, error: "emailTaken" as const };
  if (taken) await db.update(users).set({ ...values, active: true, updatedAt: new Date() }).where(eq(users.id, taken.id)); // re-adding someone removed earlier
  else await db.insert(users).values({ id: nanoid(10), companyId: me.companyId, email: m.email, isDemo: me.isDemo, ...values });
  revalidatePath("/postavke");
  return { ok: true as const };
}

const MemberPatch = MemberInput.pick({ role: true, crewId: true, canApprove: true }).partial();

export async function updateMember(id: string, patch: z.infer<typeof MemberPatch>) {
  const me = await owner();
  const p = MemberPatch.parse(patch);
  const db = await getDb();
  const [u] = await db.select().from(users).where(and(eq(users.id, id), eq(users.companyId, me.companyId), eq(users.active, true)));
  if (!u) throw new Error("Unknown team member");
  const role = p.role ?? u.role;
  if (u.role === "owner" && role !== "owner" && !(await otherOwner(me.companyId, id))) return { ok: false as const, error: "lastOwner" as const };
  await db.update(users).set({
    role,
    crewId: role === "installer" ? (p.crewId !== undefined ? await checkCrew(me.companyId, p.crewId) : u.crewId) : null,
    canApprove: role === "office" && (p.canApprove ?? u.canApprove),
    updatedAt: new Date(),
  }).where(eq(users.id, id));
  revalidatePath("/", "layout");
  return { ok: true as const };
}

async function otherOwner(companyId: string, notId: string) {
  const db = await getDb();
  const [o] = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.companyId, companyId), eq(users.role, "owner"), eq(users.active, true), ne(users.id, notId)));
  return !!o;
}

export async function removeMember(id: string) {
  const me = await owner();
  if (id === me.id) return { ok: false as const, error: "self" as const };
  const db = await getDb();
  await db.update(users).set({ active: false, updatedAt: new Date() }).where(and(eq(users.id, id), eq(users.companyId, me.companyId)));
  revalidatePath("/postavke");
  return { ok: true as const };
}
