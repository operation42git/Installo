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

import { parseBooking } from "./schedule-parse";
describe("booking parser", () => {
  const days = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"];
  const techs = [{ id: "l", name: "Luka" }, { id: "i", name: "Ivo" }];
  it("reads day, time and crew", () => {
    expect(parseBooking("petak ujutro, Luka", days, techs)).toEqual({ date: "2026-12-18", slot: "08:00", technicianId: "l" });
    expect(parseBooking("srijeda popodne", days, techs)).toEqual({ date: "2026-12-16", slot: "15:00", technicianId: undefined });
    expect(parseBooking("sutra u podne, Ivo", days, techs)).toEqual({ date: "2026-12-14", slot: "12:00", technicianId: "i" });
  });
});
