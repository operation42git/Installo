/**
 * For installers no amounts leave the server. Each unit price becomes its
 * rank within the power class (1 = cheapest), which keeps the suggestions
 * (cheapest, recommended, premium) and the sort order the same.
 */
export function pricesToRanks<S extends { id: string; units: U[] }, U extends { kw: number; price: number }>(series: S[]): S[] {
  const rank = new Map<string, number>();
  for (const kw of new Set(series.flatMap((s) => s.units.map((u) => u.kw)))) {
    series
      .flatMap((s) => s.units.filter((u) => u.kw === kw).map((u) => ({ id: s.id, price: u.price })))
      .sort((a, b) => a.price - b.price)
      .forEach((x, i) => rank.set(`${x.id}:${kw}`, i + 1));
  }
  return series.map((s) => ({ ...s, units: s.units.map((u) => ({ ...u, price: rank.get(`${s.id}:${u.kw}`) ?? 1 })) }));
}
