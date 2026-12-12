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

type PricedEdits = {
  allowanceBp?: number;
  lines?: Partial<Record<string, { qty?: number; unitPrice?: number; removed?: boolean }>>;
  custom?: { id: string; unitPrice: number }[];
};

/**
 * Installers edit material quantities and lines but never prices: whatever
 * unit prices arrive from them are replaced by the ones already stored (a new
 * own line starts at 0 for the owner to price).
 */
export function keepStoredPrices<E extends PricedEdits>(next: E, stored: E): E {
  const lines = next.lines && Object.fromEntries(Object.entries(next.lines).map(([k, o]) => {
    const rest = { ...o };
    delete rest.unitPrice;
    const was = stored.lines?.[k]?.unitPrice;
    return [k, was === undefined ? rest : { ...rest, unitPrice: was }];
  }));
  const custom = next.custom?.map((c) => ({ ...c, unitPrice: stored.custom?.find((s) => s.id === c.id)?.unitPrice ?? 0 }));
  return { ...next, ...(lines ? { lines } : {}), ...(custom ? { custom } : {}) };
}

/** The stored material edits with every price taken out, for an installer's browser. */
export function withoutMaterialPrices<E extends PricedEdits>(e: E): E {
  const lines = e.lines && Object.fromEntries(Object.entries(e.lines).map(([k, o]) => {
    const rest = { ...o };
    delete rest.unitPrice;
    return [k, rest];
  }));
  return { ...e, ...(lines ? { lines } : {}), ...(e.custom ? { custom: e.custom.map((c) => ({ ...c, unitPrice: 0 })) } : {}) };
}
