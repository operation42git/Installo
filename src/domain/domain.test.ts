import { describe, expect, it } from "vitest";
import { estimateKw, effectiveKw, r32Check, stepKw } from "./sizing";
import { DEFAULT_CONDITIONS, extraLines, isStandard } from "./conditions";
import { summarise, estimateDuration, type QuoteSettings } from "./quote";
import { gross, net } from "./tax";
import { formatMoney } from "./money";
import { DEFAULT_MATERIAL_SETTINGS } from "./materials";

const settings: QuoteSettings = {
  installPrice: 35000,
  extras: { crane: 16000, rope: 22000, pipePerMetre: 3000, pump: 12000, oldUnitRemoval: 8000, thickWall: 6000, newCircuit: 15000 },
  distributorDiscountBp: 1800,
  installCostBp: 4500,
  materials: { ...DEFAULT_MATERIAL_SETTINGS, onQuote: "included" }, // keeps these totals free of material
};
const prices: Record<string, number> = { "a:3.5": 150000, "b:3.5": 77000, "a:2.5": 125000 };
const lookup = (s: string, kw: number) => prices[`${s}:${kw}`];

describe("sizing", () => {
  it("estimates 100 W/m² rounded up to a class", () => {
    expect(estimateKw(14)).toBe(2.0);
    expect(estimateKw(24)).toBe(2.5);
    expect(estimateKw(32)).toBe(3.5);
    expect(estimateKw(200)).toBe(7.1);
  });
  it("steps within the class range", () => {
    expect(stepKw(2.0, -1)).toBe(2.0);
    expect(stepKw(7.1, 1)).toBe(7.1);
    expect(stepKw(2.5, 1)).toBe(3.5);
  });
  it("adds a class for sunny rooms and main heating", () => {
    expect(effectiveKw(2.5, { sunny: true })).toBe(3.5);
    expect(effectiveKw(2.5, { sunny: true, mainHeating: true })).toBe(5.0);
  });
  it("checks R32 minimum area", () => {
    expect(r32Check(7.1, 8)).toEqual({ ok: false, minM2: 9 });
    expect(r32Check(3.5, 10)?.ok).toBe(true);
    expect(r32Check(3.5, null)).toBeNull();
  });
});

describe("conditions", () => {
  it("is standard by default with no extra lines", () => {
    expect(isStandard(DEFAULT_CONDITIONS)).toBe(true);
    expect(extraLines(DEFAULT_CONDITIONS, settings.extras)).toEqual([]);
  });
  it("prices each exception", () => {
    const c = { ...DEFAULT_CONDITIONS, access: "crane" as const, pipeOver: true, pipeExtraMetres: 5, oldUnit: true, oldUnitCount: 2 };
    const L = extraLines(c, settings.extras);
    expect(L.map((l) => [l.key, l.amount])).toEqual([["crane", 16000], ["pipe", 15000], ["oldUnit", 16000]]);
  });
});

describe("quote", () => {
  const rooms = [
    { id: "1", name: "Dnevni", kw: 3.5, offered: ["a", "b"], chosen: null },
    { id: "2", name: "Spavaća", kw: 2.5, offered: ["a"], chosen: null },
    { id: "3", name: "Prazna", kw: 2.5, offered: [] },
  ];
  it("gives a min-max range over offered options plus extras", () => {
    const q = summarise(rooms, { ...DEFAULT_CONDITIONS, condensatePump: true }, settings, lookup, {});
    expect(q.rooms).toHaveLength(2);
    expect(q.min).toBe(77000 + 35000 + 125000 + 35000 + 12000);
    expect(q.max).toBe(150000 + 35000 + 125000 + 35000 + 12000);
    expect(q.chosenTotal).toBeNull();
  });
  it("totals the customer's choice once every room is chosen", () => {
    const chosen = rooms.map((r) => ({ ...r, chosen: r.offered[r.offered.length - 1] ?? null }));
    const q = summarise(chosen, DEFAULT_CONDITIONS, settings, lookup, {});
    expect(q.allChosen).toBe(true);
    expect(q.chosenTotal).toBe(77000 + 35000 + 125000 + 35000);
  });
  it("estimates duration", () => {
    expect(estimateDuration(2)).toBe("half");
    expect(estimateDuration(3)).toBe("full");
    expect(estimateDuration(5)).toBe("two");
  });
});

describe("tax and money", () => {
  it("round-trips VAT", () => {
    expect(gross(100000, 2500)).toBe(125000);
    expect(net(125000, 2500)).toBe(100000);
  });
  it("formats per locale and currency", () => {
    expect(formatMoney({ amount: 418000, currency: "EUR" }, "hr-HR")).toMatch(/4\.180\s?€/);
  });
});
