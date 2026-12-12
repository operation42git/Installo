import { describe, expect, it } from "vitest";
import { DEFAULT_CONDITIONS } from "./conditions";
import { DEFAULT_MATERIAL_SETTINGS, materialLines, materialSettings, pipeKey, proposeQuantities, summariseMaterials, withAllowance, type MaterialSettings } from "./materials";
import { summarise, type QuoteSettings } from "./quote";

const ms: MaterialSettings = {
  ...DEFAULT_MATERIAL_SETTINGS,
  prices: { ...DEFAULT_MATERIAL_SETTINGS.prices, pipeS: 1000, pipeM: 1300, cable: 200, bracket: 3500, smallParts: 1500 },
};
const room = (kw: number) => ({ kw, offered: ["a"] });

describe("installation material", () => {
  it("sizes the copper pair by capacity", () => {
    expect(pipeKey(2.5)).toBe("pipeS");
    expect(pipeKey(3.5)).toBe("pipeS");
    expect(pipeKey(5)).toBe("pipeM");
    expect(pipeKey(7.1)).toBe("pipeL");
  });

  it("uses each room's measured run, the included metres otherwise", () => {
    const q = proposeQuantities([{ kw: 2.5, offered: ["a"], pipeM: 7.5 }, room(2.5)], DEFAULT_CONDITIONS, 4);
    expect(q.pipeS).toBe(8 + 4);
    expect(q.cable).toBe(9 + 5);
  });

  it("puts a legacy project's extra metres on the first run", () => {
    const q = proposeQuantities([room(2.5), room(3.5), room(5)], { ...DEFAULT_CONDITIONS, pipeOver: true, pipeExtraMetres: 3 }, 4);
    expect(q.pipeS).toBe(4 + 3 + 4);
    expect(q.pipeM).toBe(4);
    expect(q.cable).toBe(5 + 3 + 5 + 5);
    expect(q.bracket).toBe(3);
    expect(q.smallParts).toBe(3);
    expect(q.powerCable).toBeUndefined();
  });

  it("uses one outdoor bracket for multi split and adds a circuit when asked", () => {
    const q = proposeQuantities([room(2.5), room(2.5)], { ...DEFAULT_CONDITIONS, multiSplit: true, newCircuit: true }, 4);
    expect(q.bracket).toBe(1);
    expect(q.pads).toBe(1);
    expect(q.powerCable).toBe(15);
    expect(q.breaker).toBe(1);
  });

  it("ignores rooms without a unit on offer", () => {
    expect(proposeQuantities([{ kw: 2.5, offered: [] }], DEFAULT_CONDITIONS, 4)).toEqual({});
  });

  it("adds the allowance to lengths only, rounded up to whole metres", () => {
    expect(withAllowance(8, 500)).toBe(9);
    expect(withAllowance(20, 500)).toBe(21);
    expect(withAllowance(20, 0)).toBe(20);
    const ls = materialLines([room(2.5), room(2.5)], DEFAULT_CONDITIONS, ms, 4);
    expect(ls.find((l) => l.key === "pipeS")?.qty).toBe(9);
    expect(ls.find((l) => l.key === "bracket")?.qty).toBe(2);
  });

  it("applies the installer's edits over the proposal", () => {
    const s = summariseMaterials([room(2.5)], DEFAULT_CONDITIONS, ms, 4, {
      allowanceBp: 0,
      lines: { pipeS: { qty: 6, unitPrice: 1200 }, trunking: { removed: true }, breaker: { qty: 1 } },
      custom: [{ id: "x", name: "Zidna konzola", unit: "pcs", qty: 2, unitPrice: 1000 }],
    });
    const by = (k: string) => s.all.find((l) => l.key === k)!;
    expect(by("pipeS")).toMatchObject({ qty: 6, unitPrice: 1200, amount: 7200, edited: true, baseQty: 4 });
    expect(by("cable").qty).toBe(5); // no allowance on this project
    expect(by("trunking").removed).toBe(true);
    expect(s.lines.some((l) => l.key === "trunking")).toBe(false);
    expect(by("breaker").qty).toBe(1); // added by hand although not proposed
    expect(by("x")).toMatchObject({ custom: true, amount: 2000 });
    // pipe 7200 + cable 5×200 + bracket 3500 + small parts 1500 + custom 2000 (rest priced 0)
    expect(s.total).toBe(7200 + 1000 + 3500 + 1500 + 2000);
  });

  it("fills settings an older company row lacks", () => {
    const s = materialSettings({ allowanceBp: 1000, prices: { pipeS: 900 } as MaterialSettings["prices"] });
    expect(s.allowanceBp).toBe(1000);
    expect(s.onQuote).toBe("itemised");
    expect(s.prices.pipeS).toBe(900);
    expect(s.prices.cable).toBe(0);
    expect(materialSettings(undefined)).toEqual(DEFAULT_MATERIAL_SETTINGS);
  });
});

describe("material on the quote", () => {
  const base: Omit<QuoteSettings, "materials"> = {
    installPrice: 35000,
    extras: { crane: 0, rope: 0, pipePerMetre: 3000, pump: 0, oldUnitRemoval: 0, thickWall: 0, newCircuit: 0 },
    distributorDiscountBp: 1000,
    installCostBp: 5000,
  };
  const lookup = () => 100000;
  const rooms = [{ id: "r", name: "Soba", kw: 2.5, offered: ["a"] }];
  const edits = { allowanceBp: 0, lines: { cable: { removed: true }, smallParts: { removed: true } } };
  // material: pipe 4 m × 10 + bracket 35 = 75.00, cost at 30 % markup = 57.69

  it("adds itemised material to the total and its markup to the margin", () => {
    const q = summarise(rooms, DEFAULT_CONDITIONS, { ...base, materials: { ...ms, onQuote: "itemised" } }, lookup, edits);
    expect(q.materials.total).toBe(7500);
    expect(q.min).toBe(100000 + 35000 + 7500);
    expect(q.maxMargin).toBe(10000 + 17500 + (7500 - 5769));
  });

  it("keeps included material out of the price and takes its cost from the margin", () => {
    const q = summarise(rooms, DEFAULT_CONDITIONS, { ...base, materials: { ...ms, onQuote: "included" } }, lookup, edits);
    expect(q.min).toBe(100000 + 35000);
    expect(q.maxMargin).toBe(10000 + 17500 - 5769);
  });
});
