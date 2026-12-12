import { describe, expect, it } from "vitest";
import { canApprove, canManageCompany, canSeePrices, canSeeProject, canSendQuote, roleOf, teamNeedsApproval } from "./roles";

const owner = { id: "o", role: "owner" as const };
const office = { id: "f", role: "office" as const };
const officeApprover = { ...office, canApprove: true };
const installer = { id: "i", role: "installer" as const, crewId: "crew-1" };

describe("roles", () => {
  it("lets only owner and office see prices and send quotes", () => {
    expect(canSeePrices(owner)).toBe(true);
    expect(canSeePrices(office)).toBe(true);
    expect(canSeePrices(installer)).toBe(false);
    expect(canSendQuote(installer)).toBe(false);
  });
  it("lets office approve only when the owner allowed it", () => {
    expect(canApprove(owner)).toBe(true);
    expect(canApprove(office)).toBe(false);
    expect(canApprove(officeApprover)).toBe(true);
    expect(canApprove({ ...installer, canApprove: true })).toBe(false);
  });
  it("keeps team and settings with the owner", () => {
    expect(canManageCompany(owner)).toBe(true);
    expect(canManageCompany(officeApprover)).toBe(false);
  });
  it("shows an installer their own and their crew's projects only", () => {
    expect(canSeeProject(installer, { createdBy: "i" })).toBe(true);
    expect(canSeeProject(installer, { createdBy: "o", crewIds: ["crew-1"] })).toBe(true);
    expect(canSeeProject(installer, { createdBy: "o", crewIds: ["crew-2"] })).toBe(false);
    expect(canSeeProject(installer, { createdBy: null })).toBe(false);
    expect(canSeeProject(office, { createdBy: null })).toBe(true);
  });
  it("treats legacy members as installers", () => {
    expect(roleOf({ role: "member" })).toBe("installer");
  });
  it("needs the approval step only when the team has an installer", () => {
    expect(teamNeedsApproval([owner])).toBe(false);
    expect(teamNeedsApproval([owner, office])).toBe(false);
    expect(teamNeedsApproval([owner, installer])).toBe(true);
  });
});

describe("pricesToRanks", () => {
  it("replaces amounts with the rank per power class and keeps the order", async () => {
    const { pricesToRanks } = await import("./hide-prices");
    const out = pricesToRanks([
      { id: "a", units: [{ kw: 2.5, price: 125000 }, { kw: 3.5, price: 150000 }] },
      { id: "b", units: [{ kw: 2.5, price: 64000 }, { kw: 3.5, price: 77000 }] },
      { id: "c", units: [{ kw: 2.5, price: 99000 }] },
    ]);
    expect(out.find((s) => s.id === "a")!.units).toEqual([{ kw: 2.5, price: 3 }, { kw: 3.5, price: 2 }]);
    expect(out.find((s) => s.id === "b")!.units).toEqual([{ kw: 2.5, price: 1 }, { kw: 3.5, price: 1 }]);
    expect(out.find((s) => s.id === "c")!.units).toEqual([{ kw: 2.5, price: 2 }]);
  });
});

describe("keepStoredPrices", () => {
  it("lets an installer change quantities but not prices", async () => {
    const { keepStoredPrices } = await import("./hide-prices");
    const stored = { lines: { copper: { unitPrice: 900 } }, custom: [{ id: "x", name: "Nosač", unit: "pcs" as const, qty: 1, unitPrice: 2500 }] };
    const next = {
      lines: { copper: { qty: 12, unitPrice: 1 }, cable: { qty: 3, unitPrice: 5 } },
      custom: [{ id: "x", name: "Nosač", unit: "pcs" as const, qty: 2, unitPrice: 1 }, { id: "y", name: "Pumpa", unit: "pcs" as const, qty: 1, unitPrice: 99999 }],
    };
    expect(keepStoredPrices(next, stored)).toEqual({
      lines: { copper: { qty: 12, unitPrice: 900 }, cable: { qty: 3 } },
      custom: [{ id: "x", name: "Nosač", unit: "pcs", qty: 2, unitPrice: 2500 }, { id: "y", name: "Pumpa", unit: "pcs", qty: 1, unitPrice: 0 }],
    });
  });
});
