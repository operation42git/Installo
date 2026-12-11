import { boolean, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import type { Conditions, ExtraPrices } from "@/domain/conditions";
import type { CountryCode } from "@/domain/tax";
import type { Currency } from "@/domain/money";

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
 * People who sign in. One user belongs to one company for now (solo
 * installer = one user; teams add more users and roles later). Login itself
 * (demo button now, Supabase Auth later) only has to resolve to a user id.
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  companyId: text("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").$type<"owner" | "member">().notNull().default("owner"),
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

export type ProjectStatus = "draft" | "sent" | "chosen" | "scheduled";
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
  quoteNumber: text("quote_number"),
  shareToken: text("share_token").unique(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  sentVia: text("sent_via"),
  chosenAt: timestamp("chosen_at", { withTimezone: true }),
  installDate: text("install_date"), // ISO date
  installSlot: text("install_slot"), // "08:00" | "12:00" | "15:00"
  installDuration: text("install_duration"), // half | full | two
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
  aiPending: boolean("ai_pending").notNull().default(false),
  offered: jsonb("offered").$type<string[]>().notNull().default([]),
  chosen: text("chosen"),
  ...ts,
});

export type Company = typeof companies.$inferSelect;
export type User = typeof users.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Room = typeof rooms.$inferSelect;
export type Series = typeof series.$inferSelect;
