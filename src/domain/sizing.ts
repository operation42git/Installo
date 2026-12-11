/**
 * Rough split AC sizing for a quick quote. Detailed heat-load calculation
 * (insulation, glazing, orientation) comes later if it proves necessary.
 */
export const KW_CLASSES = [2.0, 2.5, 3.5, 5.0, 7.1] as const;
export type KwClass = (typeof KW_CLASSES)[number];

/** 100 W per m², rounded up to the next class. */
export function estimateKw(m2: number): KwClass {
  const need = m2 * 0.1;
  return KW_CLASSES.find((k) => k >= need) ?? 7.1;
}

export function stepKw(kw: number, delta: number): KwClass {
  const i = KW_CLASSES.findIndex((k) => k === kw);
  const next = Math.min(KW_CLASSES.length - 1, Math.max(0, (i < 0 ? 2 : i) + delta));
  return KW_CLASSES[next];
}

/**
 * Effective class: the installer picks a base class; a sunny/top-floor room
 * and "main heating" use each add one class.
 */
export function effectiveKw(base: number, opts: { sunny?: boolean; mainHeating?: boolean }): KwClass {
  return stepKw(base, (opts.sunny ? 1 : 0) + (opts.mainHeating ? 1 : 0));
}

/**
 * R32 minimum room area by class. SAMPLE values for the prototype; real
 * values come per model from the manufacturer data (EN 378 / IEC 60335-2-40).
 */
const R32_MIN_M2: Record<number, number> = { 2: 0, 2.5: 0, 3.5: 0, 5: 4, 7.1: 9 };

export function r32Check(kw: number, m2: number | null | undefined) {
  if (!m2) return null;
  const min = R32_MIN_M2[kw] ?? 0;
  return { ok: m2 >= min, minM2: min };
}
