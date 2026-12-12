/**
 * Installation scheduling. Days are ISO dates (YYYY-MM-DD) in the company's
 * time zone; a day has three start slots. Sundays are not working days.
 * A half-day job takes its slot; a full day takes all three; two days take
 * all slots on two working days.
 */
export const SLOTS = ["08:00", "12:00", "15:00"] as const;
export type Slot = (typeof SLOTS)[number];
export const DURATIONS = ["half", "full", "two"] as const;
export type Duration = (typeof DURATIONS)[number];

export type Booking = { id: string; date: string; slot: Slot; duration: Duration; technicianId: string | null };

const parse = (iso: string) => new Date(`${iso}T12:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => { const d = parse(iso); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
export const weekday = (iso: string) => parse(iso).getUTCDay(); // 0 = Sunday
export const isWorkDay = (iso: string) => weekday(iso) !== 0;

/** Monday of the week containing the date. */
export const weekStart = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));

/** The next n working days after `from` (not including it). */
export function workDaysAfter(from: string, n: number) {
  const out: string[] = [];
  let d = from;
  while (out.length < n) { d = addDays(d, 1); if (isWorkDay(d)) out.push(d); }
  return out;
}

export function nextWorkDay(iso: string) {
  let d = addDays(iso, 1);
  while (!isWorkDay(d)) d = addDays(d, 1);
  return d;
}

/** Days a booking occupies. */
export const spanDays = (b: Pick<Booking, "date" | "duration">) => (b.duration === "two" ? [b.date, nextWorkDay(b.date)] : [b.date]);

/** Slots a booking occupies on each of its days. */
export const slotsOf = (b: Pick<Booking, "slot" | "duration">): readonly Slot[] => (b.duration === "half" ? [b.slot] : SLOTS);

export const occupies = (b: Booking, date: string, slot: Slot) => spanDays(b).includes(date) && slotsOf(b).includes(slot);

/**
 * Is this slot taken? With a technician, only that person's jobs count
 * (a team can run jobs in parallel). Without one, any job counts, which is
 * right for a solo installer. `ignoreId` skips the booking being moved.
 */
export function isBusy(bookings: Booking[], date: string, slot: Slot, technicianId: string | null, ignoreId?: string) {
  return bookings.some(
    (b) => b.id !== ignoreId && (technicianId === null || b.technicianId === null || b.technicianId === technicianId) && occupies(b, date, slot),
  );
}

/** Can a new booking start here without clashing on any day/slot it needs? */
export function canBook(bookings: Booking[], date: string, slot: Slot, duration: Duration, technicianId: string | null, ignoreId?: string) {
  if (!isWorkDay(date)) return false;
  const probe = { date, slot, duration };
  return spanDays(probe).every((d) => slotsOf(probe).every((s) => !isBusy(bookings, d, s, technicianId, ignoreId)));
}

export const isFullDay = (bookings: Booking[], date: string, technicianId: string | null, ignoreId?: string) =>
  SLOTS.every((s) => isBusy(bookings, date, s, technicianId, ignoreId));

/** Today's ISO date in a time zone (e.g. the company's). */
export function todayIn(timeZone: string, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
