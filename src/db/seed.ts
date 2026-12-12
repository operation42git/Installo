import { and, count, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { DEFAULT_CONDITIONS, type Conditions } from "@/domain/conditions";
import { addDays, nextWorkDay, todayIn, type Duration, type Slot } from "@/domain/schedule";
import { COUNTRIES } from "@/domain/tax";
import * as s from "./schema";
import type { DB } from "./client";

export const DEMO_COMPANY_ID = "demo-company";
export const DEMO_USER_ID = "demo-user";
const T = { marko: "demo-tech-marko", ivo: "demo-tech-ivo", luka: "demo-tech-luka" };
export const DEMO_USER_IDS = () => DEMO_USERS.map((u) => u.id!);
const U = { ivo: "demo-user-ivo", luka: "demo-user-luka", ana: "demo-user-ana" };

/**
 * One demo company with a person in every role, so a tester can switch role
 * from the user menu: Marko owns it, Ana runs the office, Ivo and Luka install.
 */
const DEMO_USERS: (typeof s.users.$inferInsert)[] = [
  { id: DEMO_USER_ID, name: "Marko Horvat", email: "demo@installo.example", role: "owner" as const, crewId: T.marko },
  { id: U.ana, name: "Ana Kolar", email: "ana.demo@installo.example", role: "office" as const },
  { id: U.ivo, name: "Ivo Babić", email: "ivo.demo@installo.example", role: "installer" as const, crewId: T.ivo },
  { id: U.luka, name: "Luka Novak", email: "luka.demo@installo.example", role: "installer" as const, crewId: T.luka },
].map((u) => ({ ...u, companyId: DEMO_COMPANY_ID, isDemo: true }));

/**
 * SAMPLE catalog taken from the simple prototype (v0.4). Prices are gross
 * (incl. 25 % PDV) list prices in EUR and are NOT real distributor prices.
 * The real catalog is filled from manufacturer/distributor data (see
 * /hvac-data-sources in project memory).
 */
const KF: Record<number, number> = { 2: 0.92, 2.5: 1, 3.5: 1.2, 5: 1.65, 7.1: 2.2 };
const BTU: Record<number, string> = { 2: "07", 2.5: "09", 3.5: "12", 5: "18", 7.1: "24" };
const R32: Record<number, number> = { 2: 0, 2.5: 0, 3.5: 0, 5: 4, 7.1: 9 };
const k10 = (k: number) => String(Math.round(k * 10)).padStart(2, "0");

const SERIES = [
  { id: "daikin-perfera", brand: "Daikin", name: "Perfera", model: (k: number) => `FTXM${k10(k)}A`, base: 1250, cls: "A+++", db: 19, wifi: true, war: 5, heat: true,
    tagline: { hr: "Vrlo tiha, štedljiva, Wi-Fi u kompletu", en: "Very quiet, efficient, Wi-Fi included" }, colors: ["Bijela"] },
  { id: "daikin-comfora", brand: "Daikin", name: "Comfora", model: (k: number) => `FTXP${k10(k)}N`, base: 860, cls: "A++", db: 21, wifi: false, war: 3, heat: false,
    tagline: { hr: "Pouzdana osnovna Daikin jedinica", en: "Reliable entry-level Daikin unit" }, colors: ["Bijela"] },
  { id: "mitsubishi-ln", brand: "Mitsubishi Electric", name: "Kirigamine Style", model: (k: number) => `MSZ-LN${k10(k)}VG`, base: 1690, cls: "A+++", db: 19, wifi: true, war: 5, heat: true,
    tagline: { hr: "Dizajnerska, više boja, senzor prisutnosti", en: "Designer unit, several colours, presence sensor" }, colors: ["Oniks crna", "Biserno bijela", "Rubin crvena", "Srebrna"] },
  { id: "mitsubishi-ay", brand: "Mitsubishi Electric", name: "MSZ-AY", model: (k: number) => `MSZ-AY${k10(k)}VGK`, base: 990, cls: "A+++", db: 19, wifi: true, war: 5, heat: true,
    tagline: { hr: "Kompaktna, tiha, Wi-Fi ugrađen", en: "Compact, quiet, built-in Wi-Fi" }, colors: ["Bijela"] },
  { id: "samsung-windfree", brand: "Samsung", name: "WindFree Comfort", model: (k: number) => `AR${BTU[k]}TXFCAWKN`, base: 1080, cls: "A++", db: 21, wifi: true, war: 3, heat: false,
    tagline: { hr: "Hladi bez propuha kroz mikrorupice", en: "Draught-free cooling through micro holes" }, colors: ["Bijela"] },
  { id: "gree-pular", brand: "Gree", name: "Pular", model: (k: number) => `GWH${BTU[k]}AGA`, base: 640, cls: "A++", db: 22, wifi: true, war: 3, heat: false,
    tagline: { hr: "Najniža cijena, Wi-Fi modul", en: "Lowest price, Wi-Fi module" }, colors: ["Bijela"] },
];

/**
 * SAMPLE installation limits per series: [small classes up to 3.5 kW, 5.0 kW and up],
 * each [min pipe, max pipe, max height difference] in metres. Shaped like
 * manufacturer data for single splits (same height limit in both directions);
 * real values per model come with the catalog fill.
 */
const LIMITS: Record<string, [[number, number, number], [number, number, number]]> = {
  "daikin-perfera": [[1.5, 20, 15], [1.5, 30, 20]],
  "daikin-comfora": [[1.5, 15, 12], [1.5, 20, 15]],
  "mitsubishi-ln": [[2, 20, 12], [2, 30, 15]],
  "mitsubishi-ay": [[2, 20, 12], [2, 30, 15]],
  "samsung-windfree": [[3, 15, 8], [3, 30, 20]],
  "gree-pular": [[3, 15, 10], [3, 25, 10]],
};
const limitsFor = (seriesId: string, kw: number) => {
  const l = LIMITS[seriesId]?.[kw <= 3.5 ? 0 : 1];
  return l ? { minPipeM: l[0], maxPipeM: l[1], maxHeightOutAboveM: l[2], maxHeightOutBelowM: l[2] } : {};
};

/** Databases seeded before units had limits get the sample values once. */
async function backfillLimits(db: DB) {
  const missing = await db.select({ id: s.units.id, seriesId: s.units.seriesId, kw: s.units.kw }).from(s.units).where(isNull(s.units.maxPipeM));
  for (const u of missing) {
    const l = limitsFor(u.seriesId, u.kw);
    if (Object.keys(l).length) await db.update(s.units).set(l).where(eq(s.units.id, u.id));
  }
}

const DEMO_SETTINGS: s.CompanySettings = {
  installPrice: 35000,
  extras: { crane: 16000, rope: 22000, pipePerMetre: 1500, pump: 12000, oldUnitRemoval: 8000, thickWall: 6000, newCircuit: 15000 },
  distributorDiscountBp: 1800,
  installCostBp: 4500,
  brands: ["Daikin", "Mitsubishi Electric", "Samsung", "Gree"],
  quoteValidDays: 15,
  // SAMPLE gross prices in EUR for the demo company, not supplier prices.
  materials: {
    onQuote: "itemised", allowanceBp: 500, markupBp: 3000,
    prices: {
      pipeS: 1100, pipeM: 1350, pipeL: 1650, cable: 220, condensate: 120, trunking: 450,
      bracket: 3500, pads: 900, smallParts: 1500, powerCable: 180, breaker: 1400,
    },
  },
  includedPipeM: 4,
};

/** Runs on every start: creates whatever is missing, never overwrites. */
export async function seed(db: DB) {
  const [{ n: seriesCount }] = await db.select({ n: count() }).from(s.series);
  if (seriesCount === 0) await seedCatalog(db);
  else await backfillLimits(db);

  const [company] = await db.select().from(s.companies).where(eq(s.companies.id, DEMO_COMPANY_ID));
  if (!company) {
    await db.insert(s.companies).values({
      id: DEMO_COMPANY_ID, name: "Klima Horvat d.o.o.", taxId: "12345678901", contactName: "Marko Horvat",
      phone: "098 111 2233", email: "info@klima-horvat.example", country: "HR", currency: "EUR", locale: "hr",
      settings: DEMO_SETTINGS,
    });
    await seedDemoUsers(db, false); // projects name their author
    await seedDemoProjects(db);
  }
  else {
    const crew = await db.select({ id: s.technicians.id }).from(s.technicians).where(eq(s.technicians.companyId, DEMO_COMPANY_ID));
    if (!crew.length) await seedDemoSchedule(db); // databases created before the calendar existed
    if (!company.settings.materials) { // databases created before installation material existed
      await db.update(s.companies).set({ settings: { ...company.settings, materials: DEMO_SETTINGS.materials } }).where(eq(s.companies.id, DEMO_COMPANY_ID));
    }
  }
  await seedDemoUsers(db, false);
  // databases created before teams existed: add the project waiting for approval
  const [review] = await db.select({ id: s.projects.id }).from(s.projects).where(eq(s.projects.id, "demo-vukovic"));
  if (!review) {
    await insertDemoProject(db, DEMO.find((d) => d.id === "demo-vukovic")!, null);
    await db.update(s.projects).set({ createdBy: U.ivo }).where(and(eq(s.projects.id, "demo-maric"), eq(s.projects.companyId, DEMO_COMPANY_ID)));
  }
}

/** Creates missing demo people; with reset, also puts their role and crew back. */
async function seedDemoUsers(db: DB, reset: boolean) {
  for (const u of DEMO_USERS) {
    const [have] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.id, u.id!));
    if (!have) await db.insert(s.users).values(u);
    else if (reset) await db.update(s.users).set({ ...u, active: true, canApprove: false, updatedAt: new Date() }).where(eq(s.users.id, u.id!));
  }
}

async function seedCatalog(db: DB) {
  for (const x of SERIES) {
    await db.insert(s.series).values({
      id: x.id, brand: x.brand, name: x.name, energyClass: x.cls, noiseDb: x.db, wifi: x.wifi,
      warrantyYears: x.war, tagline: x.tagline, colors: x.colors, goodForHeating: x.heat,
    });
    for (const kw of [2, 2.5, 3.5, 5, 7.1]) {
      const unitId = `${x.id}-${k10(kw)}`;
      await db.insert(s.units).values({
        id: unitId, seriesId: x.id, kw, heatKw: Math.min(8.5, Math.round((kw * 1.15 + 0.2) * 10) / 10),
        model: x.model(kw), r32MinM2: R32[kw], ...limitsFor(x.id, kw),
      });
      await db.insert(s.prices).values({
        id: `${unitId}-eur`, unitId, companyId: null, currency: "EUR",
        grossPrice: Math.round((x.base * KF[kw]) / 10) * 10 * 100,
      });
    }
  }
}

/* ---------- demo projects: one in every state, dates relative to today ---------- */

const day = 86_400_000;
const ago = (days: number, hours = 0) => new Date(Date.now() - days * day - hours * 3_600_000);
const P = ["daikin-perfera", "gree-pular", "mitsubishi-ln"];
const H = ["daikin-perfera", "mitsubishi-ay", "mitsubishi-ln"];

type DemoRoom = { name: string; kw: number; m2?: number; sunny?: boolean; offered?: string[]; chosen?: string; pipeM?: number; heightM?: number };
type DemoProject = {
  id: string; name: string; phone: string; email?: string; address: string; status: s.ProjectStatus; lastStep: string;
  updated: Date; conditions?: Partial<Conditions>; rooms: DemoRoom[]; note?: string;
  sentDaysAgo?: number;
  by?: string; // who created it (default: the owner)
  submittedHoursAgo?: number;
};

const DEMO: DemoProject[] = [
  {
    id: "demo-kovacic", name: "Ivan Kovačić", phone: "098 765 4321", email: "ivan.kovacic@primjer.hr", address: "Žnjan 5, 21000 Split",
    status: "sent", lastStep: "ponuda", updated: ago(2), sentDaysAgo: 2, conditions: { access: "crane", outdoorPlace: "roof", outdoorHeightM: 3 },
    note: "Kuća, vanjske jedinice na krovu garaže.",
    rooms: [
      { name: "Dnevni boravak", kw: 3.5, m2: 32, offered: P },
      { name: "Spavaća soba", kw: 2.5, m2: 14, offered: ["daikin-perfera", "gree-pular"], pipeM: 7, heightM: -2.5 },
      { name: "Dječja soba", kw: 2.0, m2: 11, offered: ["daikin-perfera", "gree-pular"], pipeM: 8, heightM: -2.5 },
    ],
  },
  {
    id: "demo-babic", name: "Marija Babić", phone: "095 112 2334", address: "Trnjanska 40, 10000 Zagreb",
    status: "chosen", lastStep: "ponuda", updated: ago(0, 3), sentDaysAgo: 3,
    rooms: [{ name: "Dnevni boravak", kw: 3.5, m2: 28, offered: P, chosen: "daikin-perfera" }],
  },
  {
    id: "demo-peric", name: "Tomislav Perić", phone: "091 556 7788", email: "tperic@primjer.hr", address: "Perkovčeva 12, 10430 Samobor",
    status: "scheduled", lastStep: "ponuda", updated: ago(1), sentDaysAgo: 6,
    rooms: [
      { name: "Dnevni boravak", kw: 5.0, m2: 40, sunny: true, offered: P, chosen: "mitsubishi-ln", pipeM: 8 },
      { name: "Spavaća soba", kw: 2.5, m2: 15, offered: P, chosen: "mitsubishi-ln" },
    ],
  },
  {
    id: "demo-juric", name: "Petra Jurić", phone: "099 321 4455", email: "petra@juric-ured.example", address: "Zagrebačka 77, 10410 Velika Gorica",
    status: "draft", lastStep: "radovi", updated: ago(0, 1), conditions: { heatingUse: "main", newCircuit: true, outdoorPlace: "roof" },
    note: "Poslovni prostor, grijanje zimi glavno. Vanjske jedinice na krovu zgrade, 4 kata iznad.",
    rooms: [
      { name: "Ured", kw: 3.5, m2: 22, offered: H, pipeM: 18, heightM: 13 },
      { name: "Sala za sastanke", kw: 5.0, m2: 35, offered: [] },
    ],
  },
  {
    id: "demo-maric", name: "Luka Marić", phone: "092 445 9900", address: "Korzo 3, 51000 Rijeka",
    status: "draft", lastStep: "kontakt", updated: ago(0, 0.2), rooms: [], by: U.ivo,
  },
  {
    id: "demo-vukovic", name: "Dario Vuković", phone: "091 778 1122", address: "Ulica Ivana Gundulića 9, 31000 Osijek",
    status: "review", lastStep: "ponuda", updated: ago(0, 1), by: U.ivo, submittedHoursAgo: 1,
    note: "Stan na 3. katu, vanjska jedinica na balkonu.",
    rooms: [
      { name: "Dnevni boravak", kw: 3.5, m2: 30, offered: P },
      { name: "Spavaća soba", kw: 2.5, m2: 13, offered: ["daikin-perfera", "gree-pular"] },
    ],
  },
  {
    id: "demo-horvat", name: "Ana Horvat", phone: "098 223 3445", email: "ana.horvat@primjer.hr", address: "Put Bokanjca 18, 23000 Zadar",
    status: "sent", lastStep: "ponuda", updated: ago(6), sentDaysAgo: 6,
    conditions: { access: "rope", outdoorPlace: "wall", outdoorHeightM: 9, oldUnit: true, oldUnitCount: 2, condensatePump: true },
    rooms: [
      { name: "Dnevni boravak", kw: 5.0, m2: 45, offered: P },
      { name: "Kuhinja", kw: 2.5, m2: 16, offered: ["gree-pular", "daikin-comfora"] },
      { name: "Spavaća soba", kw: 2.5, m2: 14, offered: ["daikin-perfera", "gree-pular"] },
      { name: "Potkrovlje", kw: 3.5, m2: 24, sunny: true, offered: ["daikin-perfera", "mitsubishi-ay"] },
    ],
  },
];

async function seedDemoProjects(db: DB) {
  let seq = 0;
  for (const d of DEMO) {
    if (d.sentDaysAgo !== undefined) seq++;
    await insertDemoProject(db, d, seq);
  }
  await db.update(s.companies).set({ quoteSeq: seq }).where(eq(s.companies.id, DEMO_COMPANY_ID));
  await seedDemoSchedule(db);
}

async function insertDemoProject(db: DB, d: DemoProject, seq: number | null) {
  {
    const sent = d.sentDaysAgo !== undefined && seq !== null;
    await db.insert(s.projects).values({
      createdBy: d.by ?? DEMO_USER_ID,
      submittedAt: d.submittedHoursAgo !== undefined ? ago(0, d.submittedHoursAgo) : null,
      id: d.id, companyId: DEMO_COMPANY_ID, status: d.status, lastStep: d.lastStep,
      customerName: d.name, customerPhone: d.phone, customerEmail: d.email ?? "", siteAddress: d.address,
      conditions: { ...DEFAULT_CONDITIONS, ...d.conditions }, note: d.note ?? "",
      quoteNumber: sent ? `P-${new Date().getFullYear()}-${String(seq).padStart(3, "0")}` : null,
      shareToken: sent ? `demo-${d.id.slice(5)}` : null,
      sentAt: sent ? ago(d.sentDaysAgo!) : null, sentVia: sent ? "whatsapp" : null,
      chosenAt: d.rooms.some((r) => r.chosen) ? ago(0, 4) : null,
      createdAt: ago((d.sentDaysAgo ?? 0) + 1), updatedAt: d.updated,
    });
    let sort = 0;
    for (const r of d.rooms) {
      await db.insert(s.rooms).values({
        id: `${d.id}-r${sort}`, projectId: d.id, sort: sort++, name: r.name, kw: r.kw, m2: r.m2 ?? null,
        sunny: r.sunny ?? false, offered: r.offered ?? [], chosen: r.chosen ?? null,
        pipeM: r.pipeM ?? null, heightM: r.heightM ?? null,
      });
    }
  }
}

/** Crew and a believable two weeks of jobs around today. */
async function seedDemoSchedule(db: DB) {
  const have = await db.select().from(s.technicians).where(eq(s.technicians.companyId, DEMO_COMPANY_ID));
  if (!have.length) {
    await db.insert(s.technicians).values([
      { id: T.marko, companyId: DEMO_COMPANY_ID, name: "Marko", isSelf: true, sort: 0 },
      { id: T.ivo, companyId: DEMO_COMPANY_ID, name: "Ivo", sort: 1 },
      { id: T.luka, companyId: DEMO_COMPANY_ID, name: "Luka", sort: 2 },
    ]);
  }
  const today = todayIn(COUNTRIES.HR.timeZone);
  const wd = (n: number) => { let d = today; for (let i = 0; i < n; i++) d = nextWorkDay(d); return d; };
  const prev = (n: number) => { let d = today; let k = 0; while (k < n) { d = addDays(d, -1); if (new Date(`${d}T12:00:00Z`).getUTCDay() !== 0) k++; } return d; };
  type A = { id: string; projectId?: string; kind?: "install" | "service" | "other"; title?: string; address?: string; date: string; slot: Slot; duration: Duration; tech: string; note?: string };
  const list: A[] = [
    { id: "demo-a-peric", projectId: "demo-peric", date: wd(3), slot: "08:00", duration: "half", tech: T.marko },
    { id: "demo-a1", kind: "install", title: "Josip Matić", address: "Sesvete, Ulica 12", date: wd(1), slot: "08:00", duration: "half", tech: T.ivo, note: "1 jedinica" },
    { id: "demo-a2", kind: "service", title: "Servis: obitelj Horvat", address: "Dubrava, Zagreb", date: wd(2), slot: "12:00", duration: "half", tech: T.ivo, note: "čišćenje, 2 jedinice" },
    { id: "demo-a3", kind: "install", title: "Dental Studio Babić", address: "Ilica 120, Zagreb", date: wd(4), slot: "08:00", duration: "full", tech: T.luka, note: "4 jedinice, poslovni prostor" },
    { id: "demo-a4", kind: "install", title: "Obiteljska kuća Novak", address: "Zaprešić", date: wd(6), slot: "08:00", duration: "two", tech: T.marko, note: "multi split, 3 unutarnje" },
    { id: "demo-a5", kind: "service", title: "Servis: Kafić Korzo", address: "Rijeka", date: wd(7), slot: "15:00", duration: "half", tech: T.luka, note: "ne hladi, provjera plina" },
    { id: "demo-a6", kind: "install", title: "Stan Kolar", address: "Trešnjevka, Zagreb", date: prev(2), slot: "08:00", duration: "half", tech: T.marko, note: "1 jedinica" },
  ];
  for (const a of list) {
    await db.insert(s.appointments).values({
      id: a.id, companyId: DEMO_COMPANY_ID, projectId: a.projectId ?? null, kind: a.kind ?? "install", title: a.title ?? "",
      address: a.address ?? "", date: a.date, slot: a.slot, duration: a.duration, technicianId: a.tech, note: a.note ?? "",
    });
  }
}

/** Puts the demo company back to the seeded state (projects, crew, calendar and settings). */
export async function resetDemo(db: DB) {
  // Photos first: their files live outside the database and must go too.
  const { removeCompanyPhotos } = await import("@/server/photos");
  await removeCompanyPhotos(db, DEMO_COMPANY_ID);
  const ps = await db.select({ id: s.projects.id }).from(s.projects).where(eq(s.projects.companyId, DEMO_COMPANY_ID));
  await db.delete(s.appointments).where(eq(s.appointments.companyId, DEMO_COMPANY_ID));
  await db.delete(s.technicians).where(eq(s.technicians.companyId, DEMO_COMPANY_ID));
  if (ps.length) {
    await db.delete(s.rooms).where(inArray(s.rooms.projectId, ps.map((p) => p.id)));
    await db.delete(s.projects).where(eq(s.projects.companyId, DEMO_COMPANY_ID));
  }
  await db.update(s.companies).set({ settings: DEMO_SETTINGS, name: "Klima Horvat d.o.o." }).where(eq(s.companies.id, DEMO_COMPANY_ID));
  // people the tester added go; the seeded four come back with their roles
  await db.delete(s.users).where(and(eq(s.users.companyId, DEMO_COMPANY_ID), notInArray(s.users.id, DEMO_USERS.map((u) => u.id!))));
  await seedDemoUsers(db, true);
  await seedDemoProjects(db);
}
