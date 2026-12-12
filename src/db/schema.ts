import { boolean, customType, index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { Conditions, ExtraPrices } from "@/domain/conditions";
import type { MaterialEdits, MaterialSettings } from "@/domain/materials";
import type { CountryCode } from "@/domain/tax";
import type { Currency } from "@/domain/money";
import type { Duration, Slot } from "@/domain/schedule";
import type { Role } from "@/domain/roles";
import type { PhotoKind } from "@/domain/photos";

/**
 * Schema notes
 * - Every business row carries company_id: one database, many installer firms.
 * - Money is integer cents; currency lives on the company / price list.
 * - Rows have created/updated timestamps so an offline sync layer can be
 *   added later without a schema rewrite. IDs are client-generatable text.
 */
const ts = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

export type CompanySettings = {
  installPrice: number;
  extras: ExtraPrices;
  distributorDiscountBp: number;
  installCostBp: number;
  brands: string[];
  quoteValidDays: number;
  /** Optional: rows saved before material existed get defaults (materialSettings()). */
  materials?: MaterialSettings;
  /** Pipe metres per indoor unit covered by the standard installation price. */
  includedPipeM?: number;
};

export const companies = pgTable("companies", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  taxId: text("tax_id"), // OIB in Croatia
  contactName: text("contact_name"),
  phone: text("phone"),
  email: text("email"),
  country: text("country").$type<CountryCode>().notNull().default("HR"),
  currency: text("currency").$type<Currency>().notNull().default("EUR"),
  locale: text("locale").notNull().default("hr"),
  settings: jsonb("settings").$type<CompanySettings>().notNull(),
  quoteSeq: integer("quote_seq").notNull().default(0),
  ...ts,
});

/**
 * People who sign in. One user belongs to one company. A solo installer is
 * one owner; a team adds office staff and installers (src/domain/roles.ts).
 * An installer can belong to one crew (a calendar lane in technicians).
 * Login itself (demo button now, real sign-in later) only resolves a user id.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").$type<Role | "member">().notNull().default("owner"),
  canApprove: boolean("can_approve").notNull().default(false), // office staff only; owners always can
  crewId: text("crew_id"), // technicians.id; plain text, technicians is declared below
  active: boolean("active").notNull().default(true),
  isDemo: boolean("is_demo").notNull().default(false),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  ...ts,
});

/** Catalog: product series (shared across companies, maintained by Installo). */
export const series = pgTable("series", {
  id: text("id").primaryKey(),
  brand: text("brand").notNull(),
  name: text("name").notNull(),
  energyClass: text("energy_class"),
  noiseDb: integer("noise_db"),
  wifi: boolean("wifi").notNull().default(false),
  warrantyYears: integer("warranty_years"),
  tagline: jsonb("tagline").$type<Record<string, string>>(), // per locale
  colors: jsonb("colors").$type<string[]>().notNull().default([]),
  goodForHeating: boolean("good_for_heating").notNull().default(false),
  imageUrl: text("image_url"),
  ...ts,
});

/** Catalog: one indoor unit (set) of a series at one capacity class. */
export const units = pgTable(
  "units",
  {
    id: text("id").primaryKey(),
    seriesId: text("series_id").notNull().references(() => series.id),
    kw: real("kw").notNull(),
    heatKw: real("heat_kw"),
    model: text("model").notNull(),
    r32MinM2: real("r32_min_m2"),
    // Installation limits from the manufacturer's data; null = not known yet.
    minPipeM: real("min_pipe_m"),
    maxPipeM: real("max_pipe_m"),
    maxHeightOutAboveM: real("max_height_out_above_m"), // outdoor unit higher than indoor
    maxHeightOutBelowM: real("max_height_out_below_m"), // outdoor unit lower than indoor
    ...ts,
  },
  (t) => [uniqueIndex("units_series_kw").on(t.seriesId, t.kw)],
);

/**
 * Price lists: Installo keeps central list prices per currency; a company can
 * override any price (own deals). company_id null = central list.
 */
export const prices = pgTable(
  "prices",
  {
    id: text("id").primaryKey(),
    unitId: text("unit_id").notNull().references(() => units.id),
    companyId: text("company_id").references(() => companies.id),
    currency: text("currency").$type<Currency>().notNull(),
    grossPrice: integer("gross_price").notNull(),
    ...ts,
  },
  (t) => [uniqueIndex("prices_unit_company_cur").on(t.unitId, t.companyId, t.currency)],
);

import type { ProjectStatus } from "@/domain/status";
export { PROJECT_STATUSES, type ProjectStatus } from "@/domain/status";
/** Which fields were filled by AI and not yet confirmed by the installer. */
export type AiPending = Record<string, boolean>;

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull().references(() => companies.id),
  status: text("status").$type<ProjectStatus>().notNull().default("draft"),
  lastStep: text("last_step").notNull().default("kontakt"),
  customerName: text("customer_name").notNull().default(""),
  customerPhone: text("customer_phone").notNull().default(""),
  customerEmail: text("customer_email").notNull().default(""),
  siteAddress: text("site_address").notNull().default(""),
  aiPending: jsonb("ai_pending").$type<AiPending>().notNull().default({}),
  conditions: jsonb("conditions").$type<Conditions>().notNull(),
  note: text("note").notNull().default(""),
  /** Installer's changes to the proposed installation material (see domain/materials). */
  materials: jsonb("materials").$type<MaterialEdits>().notNull().default({}),
  quoteNumber: text("quote_number"),
  shareToken: text("share_token").unique(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  sentVia: text("sent_via"),
  chosenAt: timestamp("chosen_at", { withTimezone: true }),
  createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
  // approval: an installer's quote waits ("review") until an approver sends it
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  approvedBy: text("approved_by").references(() => users.id, { onDelete: "set null" }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  reviewNote: text("review_note"), // why an approver sent it back
  ...ts,
});

export const rooms = pgTable("rooms", {
  id: text("id").primaryKey(),
  projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  sort: integer("sort").notNull().default(0),
  name: text("name").notNull(),
  kw: real("kw").notNull().default(2.5),
  m2: real("m2"),
  sunny: boolean("sunny").notNull().default(false),
  // Refrigerant run to the outdoor unit. pipe_m null = standard (within the
  // company's included metres). height_m: + outdoor unit higher, - lower.
  pipeM: real("pipe_m"),
  heightM: real("height_m"),
  aiPending: boolean("ai_pending").notNull().default(false),
  offered: jsonb("offered").$type<string[]>().notNull().default([]),
  chosen: text("chosen"),
  ...ts,
});

/**
 * Crews: who does installations, one lane each in the calendar. A crew can
 * be one person or a team (installers link to it with users.crewId). A solo
 * installer has just themselves (isSelf). A crew member may never sign in.
 */
export const technicians = pgTable("technicians", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  isSelf: boolean("is_self").notNull().default(false),
  sort: integer("sort").notNull().default(0),
  active: boolean("active").notNull().default(true),
  ...ts,
});

/**
 * A booked job in the calendar. Installations link to their project; other
 * jobs (service, inspection) carry their own title and address.
 */
export const appointments = pgTable("appointments", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull().references(() => companies.id),
  projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind").$type<"install" | "service" | "other">().notNull().default("install"),
  title: text("title").notNull().default(""),
  address: text("address").notNull().default(""),
  date: text("date").notNull(), // ISO date in the company's time zone
  slot: text("slot").$type<Slot>().notNull(),
  duration: text("duration").$type<Duration>().notNull(),
  technicianId: text("technician_id").references(() => technicians.id, { onDelete: "set null" }),
  note: text("note").notNull().default(""),
  notifiedVia: text("notified_via"),
  ...ts,
});

/**
 * Photos that help with a quote: the wall, the outdoor spot, the fuse box,
 * the old unit's label. Per project, optionally tied to one room. The image
 * bytes live in object storage (DigitalOcean Spaces) under storage_key and
 * thumb_key; only the photos marked in_quote go on the PDF and customer link.
 */
export const photos = pgTable(
  "photos",
  {
    id: text("id").primaryKey(),
    companyId: text("company_id").notNull().references(() => companies.id),
    projectId: text("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    roomId: text("room_id").references(() => rooms.id, { onDelete: "set null" }),
    kind: text("kind").$type<PhotoKind>().notNull().default("other"),
    caption: text("caption").notNull().default(""),
    storageKey: text("storage_key").notNull(),
    thumbKey: text("thumb_key").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    bytes: integer("bytes").notNull(),
    inQuote: boolean("in_quote").notNull().default(false),
    sort: integer("sort").notNull().default(0),
    createdBy: text("created_by").references(() => users.id, { onDelete: "set null" }),
    ...ts,
  },
  (t) => [index("photos_project").on(t.projectId)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v)),
});

/**
 * Fallback file store when no object storage is configured (local
 * development, or a demo before the Spaces bucket exists). Same keys as the
 * bucket, so switching to Spaces only changes where new files go.
 */
export const fileBlobs = pgTable("file_blobs", {
  key: text("key").primaryKey(),
  contentType: text("content_type").notNull(),
  data: bytea("data").notNull(),
  createdAt: ts.createdAt,
});

export type Company = typeof companies.$inferSelect;
export type Technician = typeof technicians.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type Series = typeof series.$inferSelect;
export type Photo = typeof photos.$inferSelect;
