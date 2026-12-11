import type { HeatingUse } from "./conditions";

export type SuggestTag = "recommended" | "cheapest" | "premium" | "heating";
export type CandidateSeries = {
  id: string;
  brand: string;
  energyClass: string | null;
  noiseDb: number | null;
  wifi: boolean;
  goodForHeating: boolean;
  price: number; // gross price at the room's class
};

const classRank = (c: string | null) => (c ? c.split("+").length - 1 : 0);

/**
 * Three suggestions per room, rule based (the installer can always change):
 * cheapest, premium (most expensive) and a recommended middle option with the
 * best efficiency and noise. For main heating only heating-capable series
 * are considered.
 */
export function suggest(all: CandidateSeries[], use: HeatingUse, brands?: string[]) {
  let pool = all.filter((s) => !brands?.length || brands.includes(s.brand));
  if (use === "main") {
    const heat = pool.filter((s) => s.goodForHeating);
    if (heat.length >= 2) pool = heat;
  }
  if (!pool.length) return [] as { id: string; tag: SuggestTag }[];
  const byPrice = [...pool].sort((a, b) => a.price - b.price);
  const cheapest = byPrice[0];
  const premium = byPrice[byPrice.length - 1];
  const middle = byPrice
    .filter((s) => s.id !== cheapest.id && s.id !== premium.id)
    .sort((a, b) => classRank(b.energyClass) - classRank(a.energyClass) || Number(b.wifi) - Number(a.wifi) || (a.noiseDb ?? 99) - (b.noiseDb ?? 99) || b.price - a.price)[0];
  const out: { id: string; tag: SuggestTag }[] = [];
  if (middle) out.push({ id: middle.id, tag: use === "main" ? "heating" : "recommended" });
  out.push({ id: cheapest.id, tag: "cheapest" });
  if (premium.id !== cheapest.id) out.push({ id: premium.id, tag: "premium" });
  return out;
}
