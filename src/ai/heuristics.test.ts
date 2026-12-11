import { describe, expect, it } from "vitest";
import { parseContact, parseRooms } from "./heuristics";

describe("local parsers", () => {
  it("pulls contact fields from a pasted message", () => {
    const c = parseContact("Pozdrav, Ana Novak ovdje. Ulica lipa 12, 10000 Zagreb. Mob 091 234 5678, ana.novak@primjer.hr");
    expect(c.name).toBe("Ana Novak");
    expect(c.phone).toBe("091 234 5678");
    expect(c.email).toBe("ana.novak@primjer.hr");
    expect(c.address).toContain("Ulica lipa 12");
  });
  it("splits dictated rooms with areas", () => {
    expect(parseRooms("dnevni boravak 30 kvadrata, spavaća 14 i dječja soba 11 m2")).toEqual([
      { name: "Dnevni boravak", m2: 30 },
      { name: "Spavaća", m2: 14 },
      { name: "Dječja soba", m2: 11 },
    ]);
  });
});
