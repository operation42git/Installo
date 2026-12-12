import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { appointments, prices, projects, rooms, series, technicians, units, type Company } from "@/db/schema";
import { withDefaults } from "@/domain/conditions";
import { addDays } from "@/domain/schedule";
import { COUNTRIES } from "@/domain/tax";
import type { QuoteSettings } from "@/domain/quote";
import { canSeeProject, type Actor } from "@/domain/roles";
import { materialSettings } from "@/domain/materials";

/** A company's projects; with a viewer, only those that viewer may open. */
export async function listProjects(companyId: string, viewer?: Actor & { crewId: string | null }) {
  const db = await getDb();
  const ps = await db.select().from(projects).where(eq(projects.companyId, companyId)).orderBy(desc(projects.updatedAt));
  const ids = ps.map((p) => p.id);
  const rs = ps.length ? await db.select().from(rooms).where(inArray(rooms.projectId, ids)) : [];
  const ap = ps.length ? await db.select().from(appointments).where(inArray(appointments.projectId, ids)) : [];
  const visible = viewer
    ? ps.filter((p) => canSeeProject(viewer, { createdBy: p.createdBy, crewIds: ap.filter((a) => a.projectId === p.id).map((a) => a.technicianId) }))
    : ps;
  return visible.map((p) => ({
    ...p,
    conditions: withDefaults(p.conditions),
    rooms: rs.filter((r) => r.projectId === p.id).sort((a, b) => a.sort - b.sort),
    appointment: ap.find((a) => a.projectId === p.id && a.kind === "install") ?? null,
  }));
}

export async function getProject(companyId: string, id: string) {
  const db = await getDb();
  const [p] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.companyId, companyId)));
  if (!p) return null;
  const rs = await db.select().from(rooms).where(eq(rooms.projectId, id)).orderBy(asc(rooms.sort), asc(rooms.createdAt));
  return { ...p, conditions: withDefaults(p.conditions), rooms: rs };
}

export async function getProjectByToken(token: string) {
  const db = await getDb();
  const [p] = await db.select().from(projects).where(eq(projects.shareToken, token));
  if (!p) return null;
  const rs = await db.select().from(rooms).where(eq(rooms.projectId, p.id)).orderBy(asc(rooms.sort), asc(rooms.createdAt));
  return { ...p, conditions: withDefaults(p.conditions), rooms: rs };
}

export type CatalogSeries = Awaited<ReturnType<typeof getCatalog>>["series"][number];

/**
 * The catalog as one company sees it: series with a gross price per class in
 * the company currency; the company's own price beats the central list.
 */
export async function getCatalog(company: Company) {
  const db = await getDb();
  const ss = await db.select().from(series).orderBy(asc(series.brand), asc(series.name));
  const us = await db.select().from(units);
  const ps = await db
    .select()
    .from(prices)
    .where(and(eq(prices.currency, company.currency), or(isNull(prices.companyId), eq(prices.companyId, company.id))));
  const priceOf = new Map<string, number>();
  for (const p of ps.sort((a) => (a.companyId ? 1 : -1))) priceOf.set(p.unitId, p.grossPrice);
  const list = ss.map((s) => ({
    ...s,
    units: us
      .filter((u) => u.seriesId === s.id)
      .map((u) => ({ ...u, price: priceOf.get(u.id) }))
      .sort((a, b) => a.kw - b.kw),
  }));
  const lookup = (seriesId: string, kw: number) => list.find((s) => s.id === seriesId)?.units.find((u) => u.kw === kw)?.price;
  return { series: list, lookup };
}

export function quoteSettings(c: Company): QuoteSettings {
  return {
    installPrice: c.settings.installPrice,
    extras: c.settings.extras,
    distributorDiscountBp: c.settings.distributorDiscountBp,
    installCostBp: c.settings.installCostBp,
    materials: materialSettings(c.settings.materials),
    includedPipeM: c.settings.includedPipeM,
  };
}

export const countryOf = (c: Company) => COUNTRIES[c.country];

/* ---------- scheduling ---------- */

export async function listTechnicians(companyId: string) {
  const db = await getDb();
  return db.select().from(technicians).where(and(eq(technicians.companyId, companyId), eq(technicians.active, true))).orderBy(asc(technicians.sort), asc(technicians.createdAt));
}

/** Appointments overlapping [from, to] (ISO dates), with their project's customer. */
export async function listAppointments(companyId: string, from?: string, to?: string) {
  const db = await getDb();
  const conds = [eq(appointments.companyId, companyId)];
  // a two-day job can start the working day before `from` (up to 2 days with a Sunday)
  if (from) conds.push(gte(appointments.date, addDays(from, -2)));
  if (to) conds.push(lte(appointments.date, to));
  const rows = await db
    .select({ a: appointments, p: { id: projects.id, customerName: projects.customerName, siteAddress: projects.siteAddress, customerPhone: projects.customerPhone } })
    .from(appointments)
    .leftJoin(projects, eq(projects.id, appointments.projectId))
    .where(and(...conds))
    .orderBy(asc(appointments.date), asc(appointments.slot));
  return rows.map(({ a, p }) => ({ ...a, title: a.title || p?.customerName || "", address: a.address || p?.siteAddress || "", phone: p?.customerPhone ?? "" }));
}

export type AppointmentView = Awaited<ReturnType<typeof listAppointments>>[number];

export async function appointmentForProject(companyId: string, projectId: string) {
  const db = await getDb();
  const [a] = await db.select().from(appointments).where(and(eq(appointments.companyId, companyId), eq(appointments.projectId, projectId)));
  return a ?? null;
}
