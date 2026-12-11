import { count } from "drizzle-orm";
import { DEFAULT_CONDITIONS } from "@/domain/conditions";
import * as s from "./schema";
import type { DB } from "./client";

export const DEMO_COMPANY_ID = "demo-company";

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

export async function seed(db: DB) {
  const [{ n }] = await db.select({ n: count() }).from(s.companies);
  if (n > 0) return;

  await db.insert(s.companies).values({
    id: DEMO_COMPANY_ID,
    name: "Klima Horvat d.o.o.",
    taxId: "12345678901",
    contactName: "Marko Horvat",
    phone: "098 111 2233",
    email: "info@klima-horvat.example",
    country: "HR",
    currency: "EUR",
    locale: "hr",
    settings: {
      installPrice: 35000,
      extras: { crane: 16000, rope: 22000, pipePerMetre: 3000, pump: 12000, oldUnitRemoval: 8000, thickWall: 6000, newCircuit: 15000 },
      distributorDiscountBp: 1800,
      installCostBp: 4500,
      brands: ["Daikin", "Mitsubishi Electric", "Samsung", "Gree"],
      quoteValidDays: 15,
    },
  });

  for (const x of SERIES) {
    await db.insert(s.series).values({
      id: x.id, brand: x.brand, name: x.name, energyClass: x.cls, noiseDb: x.db, wifi: x.wifi,
      warrantyYears: x.war, tagline: x.tagline, colors: x.colors, goodForHeating: x.heat,
    });
    for (const kw of [2, 2.5, 3.5, 5, 7.1]) {
      const unitId = `${x.id}-${k10(kw)}`;
      await db.insert(s.units).values({
        id: unitId, seriesId: x.id, kw, heatKw: Math.min(8.5, Math.round((kw * 1.15 + 0.2) * 10) / 10),
        model: x.model(kw), r32MinM2: R32[kw],
      });
      await db.insert(s.prices).values({
        id: `${unitId}-eur`, unitId, companyId: null, currency: "EUR",
        grossPrice: Math.round((x.base * KF[kw]) / 10) * 10 * 100,
      });
    }
  }

  // One finished example project so the list is not empty.
  await db.insert(s.projects).values({
    id: "demo-kovacic",
    companyId: DEMO_COMPANY_ID,
    status: "sent",
    lastStep: "ponuda",
    customerName: "Ivan Kovačić",
    customerPhone: "098 765 4321",
    siteAddress: "Žnjan 5, 21000 Split",
    conditions: { ...DEFAULT_CONDITIONS, access: "crane" },
    quoteNumber: "P-2026-001",
    shareToken: "demo7Kq2",
    sentAt: new Date(),
    sentVia: "whatsapp",
  });
  await db.insert(s.rooms).values([
    { id: "demo-r1", projectId: "demo-kovacic", sort: 0, name: "Dnevni boravak", kw: 3.5, m2: 32, offered: ["daikin-perfera", "gree-pular", "mitsubishi-ln"] },
    { id: "demo-r2", projectId: "demo-kovacic", sort: 1, name: "Spavaća soba", kw: 2.5, m2: 14, offered: ["daikin-perfera", "gree-pular"] },
  ]);
  await db.update(s.companies).set({ quoteSeq: 1 });
}
