import type { Slot } from "@/domain/schedule";

/**
 * Local parser for a dictated booking like "petak ujutro, Luka" or
 * "Friday afternoon Ivo". Picks the first matching day from `days`.
 * The result is always shown for confirmation.
 */
const WEEKDAYS: Record<string, number> = {
  ponedjelj: 1, utor: 2, srijed: 3, četvrt: 4, cetvrt: 4, petak: 5, petk: 5, subot: 6,
  monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};
const SLOT_WORDS: [RegExp, Slot][] = [
  [/ujutro|jutr|morning|osam|8/i, "08:00"],
  [/podne|noon|dvanaest|12/i, "12:00"],
  [/popodne|poslijepodne|afternoon|tri|15/i, "15:00"],
];

export function parseBooking(text: string, days: string[], techs: { id: string; name: string }[]) {
  const lower = text.toLowerCase();
  let date: string | undefined;
  if (/sutra|tomorrow/.test(lower)) date = days[0];
  for (const [word, wd] of Object.entries(WEEKDAYS)) {
    if (lower.includes(word)) { date = days.find((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === wd); break; }
  }
  // "popodne" contains "podne": test afternoon first
  const slot = /popodne|poslijepodne|afternoon/i.test(lower) ? "15:00" : SLOT_WORDS.find(([re]) => re.test(lower))?.[1];
  const tech = techs.find((t) => lower.includes(t.name.toLowerCase()));
  return { date, slot, technicianId: tech?.id };
}
