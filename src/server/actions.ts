"use server";
import { and, eq, max } from "drizzle-orm";
import { nanoid } from "nanoid";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { appointments, companies, projects, rooms, technicians, type CompanySettings } from "@/db/schema";
import { canBook, DURATIONS, SLOTS, addDays } from "@/domain/schedule";
import { DEFAULT_CONDITIONS, type Conditions } from "@/domain/conditions";
import { MATERIAL_KEYS, materialSettings, type MaterialEdits } from "@/domain/materials";
import { OUTDOOR_PLACES } from "@/domain/outdoor";
import { estimateKw, stepKw } from "@/domain/sizing";
import { suggest } from "@/domain/suggest";
import { extractContact, extractRooms } from "@/ai/extract";
import { keepStoredPrices } from "@/domain/hide-prices";
import { canApprove, canManageCompany, canManageCrews, canSeePrices, canSendQuote } from "@/domain/roles";
import { currentCompany, currentUser, visibleProject } from "./company";
import { getCatalog, listAppointments } from "./queries";

/**
 * Every action re-reads the current company and scopes writes to it, so the
 * same code is safe once real login and many companies exist.
 */
async function ownProject(id: string) {
  const [company, user, p] = await Promise.all([currentCompany(), currentUser(), visibleProject(id)]);
  if (!p) throw new Error("Project not found");
  return { company, user, db: await getDb(), project: p };
}

async function touch(id: string, patch: Partial<typeof projects.$inferInsert> = {}) {
  const db = await getDb();
  await db.update(projects).set({ ...patch, updatedAt: new Date() }).where(eq(projects.id, id));
}

/* ---------- project ---------- */

export async function createProject() {
  const [company, user] = await Promise.all([currentCompany(), currentUser()]);
  const db = await getDb();
  const id = nanoid(10);
  await db.insert(projects).values({ id, companyId: company.id, createdBy: user.id, conditions: DEFAULT_CONDITIONS });
  redirect(`/projekti/${id}/kontakt`);
}

const ContactInput = z.object({
  customerName: z.string().trim().max(200),
  customerPhone: z.string().trim().max(50),
  customerEmail: z.string().trim().max(200),
  siteAddress: z.string().trim().max(300),
});

export async function saveContact(id: string, input: z.infer<typeof ContactInput>, next?: string) {
  await ownProject(id);
  const data = ContactInput.parse(input);
  await touch(id, { ...data, aiPending: {}, lastStep: next ? "uvjeti" : "kontakt" });
  revalidatePath("/projekti");
  if (next) redirect(next);
}

export async function aiContact(text: string) {
  if (!text.trim()) return { data: {}, source: "local" as const };
  return extractContact(text.slice(0, 4000));
}

/* ---------- conditions ---------- */

const ConditionsInput = z.object({
  heatingUse: z.enum(["cooling", "supplementary", "main"]),
  access: z.enum(["ground", "crane", "rope"]),
  outdoorPlace: z.enum(OUTDOOR_PLACES),
  outdoorHeightM: z.number().min(0).max(200),
  pipeOver: z.boolean(),
  pipeExtraMetres: z.number().int().min(1).max(100),
  thickWall: z.boolean(),
  condensatePump: z.boolean(),
  newCircuit: z.boolean(),
  oldUnit: z.boolean(),
  oldUnitCount: z.number().int().min(1).max(20),
  multiSplit: z.boolean(),
});

export async function saveConditions(id: string, c: Conditions, note: string) {
  await ownProject(id);
  await touch(id, { conditions: ConditionsInput.parse(c), note: note.slice(0, 2000), lastStep: "uvjeti" });
}

/* ---------- rooms ---------- */

async function defaultOffer(projectId: string, kw: number) {
  const { company, project } = await ownProject(projectId);
  const { series } = await getCatalog(company);
  const cands = series
    .map((s) => ({ ...s, price: s.units.find((u) => u.kw === kw)?.price ?? 0 }))
    .filter((s) => s.price > 0);
  return suggest(cands, project.conditions.heatingUse, company.settings.brands).map((x) => x.id);
}

async function nextSort(projectId: string) {
  const db = await getDb();
  const [r] = await db.select({ m: max(rooms.sort) }).from(rooms).where(eq(rooms.projectId, projectId));
  return (r?.m ?? -1) + 1;
}

export async function addRoom(projectId: string, name: string) {
  await ownProject(projectId);
  const db = await getDb();
  const kw = 2.5;
  await db.insert(rooms).values({
    id: nanoid(10), projectId, name: name.slice(0, 80), kw, sort: await nextSort(projectId),
    offered: await defaultOffer(projectId, kw),
  });
  await touch(projectId, { lastStep: "radovi" });
  revalidatePath(`/projekti/${projectId}/radovi`);
}

export async function aiRooms(projectId: string, text: string) {
  await ownProject(projectId);
  const { data, source } = await extractRooms(text.slice(0, 4000));
  const db = await getDb();
  let sort = await nextSort(projectId);
  for (const r of data) {
    const kw = r.m2 ? estimateKw(r.m2) : 2.5;
    await db.insert(rooms).values({
      id: nanoid(10), projectId, name: r.name.slice(0, 80), kw, m2: r.m2 ?? null, sort: sort++,
      aiPending: true, offered: await defaultOffer(projectId, kw),
    });
  }
  await touch(projectId, { lastStep: "radovi" });
  revalidatePath(`/projekti/${projectId}/radovi`);
  return { count: data.length, source };
}

const RoomPatch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  kw: z.number().optional(),
  m2: z.number().min(0).max(10000).nullable().optional(),
  sunny: z.boolean().optional(),
  pipeM: z.number().min(0).max(200).nullable().optional(),
  heightM: z.number().min(-100).max(100).nullable().optional(),
  offered: z.array(z.string()).max(12).optional(),
  aiPending: z.boolean().optional(),
});

export async function updateRoom(projectId: string, roomId: string, patch: z.infer<typeof RoomPatch>) {
  await ownProject(projectId);
  const p = RoomPatch.parse(patch);
  if (p.kw !== undefined) p.kw = stepKw(p.kw, 0);
  const db = await getDb();
  await db.update(rooms).set({ ...p, updatedAt: new Date() }).where(and(eq(rooms.id, roomId), eq(rooms.projectId, projectId)));
  await touch(projectId, { lastStep: "radovi" });
  revalidatePath(`/projekti/${projectId}/radovi`);
}

export async function deleteRoom(projectId: string, roomId: string) {
  await ownProject(projectId);
  const db = await getDb();
  await db.delete(rooms).where(and(eq(rooms.id, roomId), eq(rooms.projectId, projectId)));
  revalidatePath(`/projekti/${projectId}/radovi`);
}

export async function confirmRooms(projectId: string) {
  await ownProject(projectId);
  const db = await getDb();
  await db.update(rooms).set({ aiPending: false }).where(eq(rooms.projectId, projectId));
  revalidatePath(`/projekti/${projectId}/radovi`);
}

/** Main heating: one class up for every room. */
export async function bumpAllRooms(projectId: string) {
  await ownProject(projectId);
  const db = await getDb();
  const rs = await db.select().from(rooms).where(eq(rooms.projectId, projectId));
  for (const r of rs) await db.update(rooms).set({ kw: stepKw(r.kw, 1) }).where(eq(rooms.id, r.id));
  revalidatePath(`/projekti/${projectId}/radovi`);
}

/* ---------- quote ---------- */

/**
 * Sends (or resends) the quote. Only someone who sees prices may send; a
 * quote waiting for approval needs an approver, and sending it approves it.
 */
export async function sendQuote(projectId: string, via: string) {
  const { company, project, db, user } = await ownProject(projectId);
  if (!canSendQuote(user)) throw new Error("Not allowed to send quotes");
  if (project.status === "review" && !canApprove(user)) throw new Error("Not allowed to approve quotes");
  const approval = project.status === "review" ? { approvedBy: user.id, approvedAt: new Date(), reviewNote: null } : {};
  let { quoteNumber, shareToken } = project;
  if (!quoteNumber) {
    const seq = company.quoteSeq + 1;
    await db.update(companies).set({ quoteSeq: seq }).where(eq(companies.id, company.id));
    quoteNumber = `P-${new Date().getFullYear()}-${String(seq).padStart(3, "0")}`;
  }
  shareToken ??= nanoid(12);
  await touch(projectId, {
    quoteNumber, shareToken, sentVia: via, sentAt: new Date(), lastStep: "ponuda", ...approval,
    status: project.status === "draft" || project.status === "review" ? "sent" : project.status,
  });
  revalidatePath(`/projekti/${projectId}/ponuda`);
  revalidatePath("/projekti");
  return { shareToken, quoteNumber };
}

/** An installer hands the finished quote to the owner (or office) for approval. */
export async function submitForApproval(projectId: string) {
  const { project, db } = await ownProject(projectId);
  if (project.status !== "draft") throw new Error("Only a draft can go for approval");
  const rs = await db.select({ offered: rooms.offered }).from(rooms).where(eq(rooms.projectId, projectId));
  if (!rs.some((r) => r.offered.length)) throw new Error("Nothing to approve yet");
  await touch(projectId, { status: "review", submittedAt: new Date(), reviewNote: null, lastStep: "ponuda" });
  revalidatePath(`/projekti/${projectId}/ponuda`);
  revalidatePath("/projekti");
}

/** An approver sends the quote back to the installer with a note. */
export async function returnQuote(projectId: string, note: string) {
  const { project, user } = await ownProject(projectId);
  if (!canApprove(user)) throw new Error("Not allowed to approve quotes");
  if (project.status !== "review") throw new Error("Quote is not waiting for approval");
  await touch(projectId, { status: "draft", reviewNote: z.string().trim().max(1000).parse(note) || null, lastStep: "radovi" });
  revalidatePath(`/projekti/${projectId}/ponuda`);
  revalidatePath("/projekti");
}

/* ---------- installation material ---------- */

const Override = z.object({
  qty: z.number().min(0).max(100000).optional(),
  unitPrice: z.number().int().min(0).max(100_000_000).optional(),
  removed: z.boolean().optional(),
});
const MaterialEditsInput = z.object({
  allowanceBp: z.number().int().min(0).max(5000).optional(),
  lines: z.partialRecord(z.enum(MATERIAL_KEYS), Override).optional(),
  custom: z.array(z.object({
    id: z.string().min(1).max(20),
    name: z.string().trim().min(1).max(120),
    unit: z.enum(["m", "pcs"]),
    qty: z.number().min(0).max(100000),
    unitPrice: z.number().int().min(0).max(100_000_000),
  })).max(50).optional(),
});

/** Stores the installer's changes to the proposed material list; {} goes back to the proposal. */
export async function saveMaterials(projectId: string, edits: MaterialEdits) {
  const { user, project } = await ownProject(projectId);
  const parsed = MaterialEditsInput.parse(edits);
  // installers change quantities and lines, never prices
  await touch(projectId, { materials: canSeePrices(user) ? parsed : keepStoredPrices(parsed, project.materials) });
  revalidatePath(`/projekti/${projectId}/ponuda`);
}

/* ---------- customer (public, by token) ---------- */

export async function customerChoose(token: string, picks: Record<string, string>) {
  const db = await getDb();
  const [p] = await db.select().from(projects).where(eq(projects.shareToken, token));
  if (!p) throw new Error("Not found");
  const rs = await db.select().from(rooms).where(eq(rooms.projectId, p.id));
  for (const r of rs) {
    const pick = picks[r.id];
    if (r.offered.length && (!pick || !r.offered.includes(pick))) throw new Error("Every room needs a choice");
    if (pick) await db.update(rooms).set({ chosen: pick }).where(eq(rooms.id, r.id));
  }
  await db.update(projects).set({ status: p.status === "scheduled" ? "scheduled" : "chosen", chosenAt: new Date(), updatedAt: new Date() }).where(eq(projects.id, p.id));
  revalidatePath("/projekti");
  redirect(`/p/${token}/hvala`);
}

/* ---------- scheduling ---------- */

const ScheduleInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(SLOTS),
  duration: z.enum(DURATIONS),
  technicianId: z.string().nullable(),
  via: z.string().max(20).nullable(),
});

/** Book (or move) a project's installation. Refuses a slot that is taken. */
export async function scheduleInstall(projectId: string, input: z.infer<typeof ScheduleInput>) {
  const { company, db } = await ownProject(projectId);
  const s = ScheduleInput.parse(input);
  if (s.technicianId) {
    const [t] = await db.select().from(technicians).where(and(eq(technicians.id, s.technicianId), eq(technicians.companyId, company.id)));
    if (!t) throw new Error("Unknown technician");
  }
  const existing = await db.select().from(appointments).where(and(eq(appointments.companyId, company.id), eq(appointments.projectId, projectId)));
  const all = await listAppointments(company.id, addDays(s.date, -3), addDays(s.date, 3));
  if (!canBook(all, s.date, s.slot, s.duration, s.technicianId, existing[0]?.id)) return { ok: false as const, error: "busy" as const };
  const values = { date: s.date, slot: s.slot, duration: s.duration, technicianId: s.technicianId, notifiedVia: s.via, updatedAt: new Date() };
  if (existing[0]) await db.update(appointments).set(values).where(eq(appointments.id, existing[0].id));
  else await db.insert(appointments).values({ id: nanoid(10), companyId: company.id, projectId, kind: "install", ...values });
  await touch(projectId, { status: "scheduled" });
  revalidatePath("/projekti");
  revalidatePath("/raspored");
  return { ok: true as const };
}

/** Remove a project's booking; the project goes back to "customer chose". */
export async function cancelInstall(projectId: string) {
  const { company, db } = await ownProject(projectId);
  await db.delete(appointments).where(and(eq(appointments.companyId, company.id), eq(appointments.projectId, projectId)));
  await touch(projectId, { status: "chosen" });
  revalidatePath("/projekti");
  revalidatePath("/raspored");
}

/* ---------- crew ---------- */

async function crewManager() {
  const [company, user] = await Promise.all([currentCompany(), currentUser()]);
  if (!canManageCrews(user)) throw new Error("Not allowed to change crews");
  return company;
}

export async function addTechnician(name: string) {
  const company = await crewManager();
  const n = z.string().trim().min(1).max(60).parse(name);
  const db = await getDb();
  const [{ m }] = await db.select({ m: max(technicians.sort) }).from(technicians).where(eq(technicians.companyId, company.id));
  await db.insert(technicians).values({ id: nanoid(10), companyId: company.id, name: n, sort: (m ?? -1) + 1 });
  revalidatePath("/postavke");
}

export async function removeTechnician(id: string) {
  const company = await crewManager();
  const db = await getDb();
  await db.update(technicians).set({ active: false }).where(and(eq(technicians.id, id), eq(technicians.companyId, company.id)));
  revalidatePath("/postavke");
}

/* ---------- settings ---------- */

const SettingsInput = z.object({
  name: z.string().trim().min(1).max(200),
  taxId: z.string().trim().max(30),
  contactName: z.string().trim().max(200),
  phone: z.string().trim().max(50),
  installPrice: z.number().int().min(0),
  distributorDiscountBp: z.number().int().min(0).max(9000),
  extras: z.object({
    crane: z.number().int().min(0), rope: z.number().int().min(0), pipePerMetre: z.number().int().min(0),
    pump: z.number().int().min(0), oldUnitRemoval: z.number().int().min(0), thickWall: z.number().int().min(0),
    newCircuit: z.number().int().min(0),
  }),
  includedPipeM: z.number().min(0).max(50),
  brands: z.array(z.string()).min(1),
  materials: z.object({
    onQuote: z.enum(["itemised", "included"]),
    allowanceBp: z.number().int().min(0).max(5000),
    markupBp: z.number().int().min(0).max(50000),
    prices: z.record(z.enum(MATERIAL_KEYS), z.number().int().min(0)),
  }),
});

export async function saveSettings(input: z.infer<typeof SettingsInput>) {
  const [company, user] = await Promise.all([currentCompany(), currentUser()]);
  if (!canManageCompany(user)) throw new Error("Only the owner changes company settings");
  const s = SettingsInput.parse(input);
  const settings: CompanySettings = {
    ...company.settings, installPrice: s.installPrice, distributorDiscountBp: s.distributorDiscountBp,
    extras: s.extras, brands: s.brands, includedPipeM: s.includedPipeM, materials: materialSettings(s.materials),
  };
  const db = await getDb();
  await db.update(companies).set({ name: s.name, taxId: s.taxId, contactName: s.contactName, phone: s.phone, settings, updatedAt: new Date() }).where(eq(companies.id, company.id));
  revalidatePath("/", "layout");
}

export async function setLocale(locale: "hr" | "en") {
  const { cookies } = await import("next/headers");
  (await cookies()).set("locale", locale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
}
