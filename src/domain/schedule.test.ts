import { describe, expect, it } from "vitest";
import { canBook, isBusy, isFullDay, spanDays, todayIn, weekStart, workDaysAfter, type Booking } from "./schedule";

// 2026-12-12 is a Saturday, 2026-12-13 a Sunday, 2026-12-14 a Monday.
const b = (id: string, date: string, slot: Booking["slot"], duration: Booking["duration"], technicianId: string | null = "ivo"): Booking =>
  ({ id, date, slot, duration, technicianId });

describe("schedule", () => {
  it("finds the Monday of a week", () => {
    expect(weekStart("2026-12-12")).toBe("2026-12-07");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
  });
  it("skips Sundays for working days and two-day jobs", () => {
    expect(workDaysAfter("2026-12-11", 3)).toEqual(["2026-12-12", "2026-12-14", "2026-12-15"]);
    expect(spanDays({ date: "2026-12-12", duration: "two" })).toEqual(["2026-12-12", "2026-12-14"]);
  });
  it("blocks only the slot of a half-day job, all slots of a full day", () => {
    const list = [b("1", "2026-12-15", "08:00", "half"), b("2", "2026-12-16", "12:00", "full")];
    expect(isBusy(list, "2026-12-15", "08:00", "ivo")).toBe(true);
    expect(isBusy(list, "2026-12-15", "12:00", "ivo")).toBe(false);
    expect(isFullDay(list, "2026-12-16", "ivo")).toBe(true);
  });
  it("lets another technician work in parallel", () => {
    const list = [b("1", "2026-12-15", "08:00", "full", "ivo")];
    expect(isBusy(list, "2026-12-15", "08:00", "luka")).toBe(false);
    expect(isBusy(list, "2026-12-15", "08:00", null)).toBe(true);
  });
  it("checks every day and slot a new booking needs", () => {
    const list = [b("1", "2026-12-14", "15:00", "half")];
    expect(canBook(list, "2026-12-12", "08:00", "two", "ivo")).toBe(false); // runs into Monday 15:00
    expect(canBook(list, "2026-12-12", "08:00", "full", "ivo")).toBe(true);
    expect(canBook(list, "2026-12-13", "08:00", "half", "ivo")).toBe(false); // Sunday
    expect(canBook(list, "2026-12-14", "15:00", "half", "ivo", "1")).toBe(true); // moving itself
  });
  it("gives today's date in a time zone", () => {
    expect(todayIn("Europe/Zagreb", new Date("2026-12-12T23:30:00Z"))).toBe("2026-12-13");
  });
});
