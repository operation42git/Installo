import { extraLines, type Conditions, type ExtraPrices } from "./conditions";
import { summariseMaterials, type MaterialEdits, type MaterialSettings } from "./materials";
import { DEFAULT_INCLUDED_PIPE_M, extraPipeMetres } from "./outdoor";

/**
 * Quote maths. All amounts are gross (VAT included) cents in the company's
 * currency, because Croatian B2C quotes show prices with PDV.
 */
export type UnitPrice = { seriesId: string; kw: number; listPrice: number };

export type QuoteRoom = {
  id: string;
  name: string;
  kw: number;
  offered: string[];
  chosen?: string | null;
  pipeM?: number | null;
};

export type QuoteSettings = {
  installPrice: number; // standard installation per indoor unit
  extras: ExtraPrices;
  distributorDiscountBp: number; // installer's purchase discount on list price
  installCostBp: number; // share of install price that is the installer's cost
  materials: MaterialSettings;
  includedPipeM?: number; // pipe metres per indoor unit inside installPrice
};

export type PriceLookup = (seriesId: string, kw: number) => number | undefined;

export function optionTotal(lookup: PriceLookup, s: QuoteSettings, seriesId: string, kw: number) {
  const equipment = lookup(seriesId, kw);
  if (equipment === undefined) return undefined;
  return { equipment, install: s.installPrice, total: equipment + s.installPrice };
}

export function summarise(rooms: QuoteRoom[], c: Conditions, s: QuoteSettings, lookup: PriceLookup, edits: MaterialEdits) {
  const includedPipeM = s.includedPipeM ?? DEFAULT_INCLUDED_PIPE_M;
  const pipeExtra = extraPipeMetres(rooms.filter((r) => r.offered.length), includedPipeM);
  // The "longer pipe" line is the work on the extra metres; their copper is in the material list.
  const extras = extraLines(c, s.extras, pipeExtra);
  const materials = summariseMaterials(rooms, c, s.materials, includedPipeM, edits);
  // Itemised material is charged on top; otherwise it sits inside the installation price.
  const materialsCharged = materials.itemised ? materials.total : 0;
  const extrasTotal = extras.reduce((a, x) => a + x.amount, 0) + materialsCharged;
  const priced = rooms
    .filter((r) => r.offered.length)
    .map((r) => {
      const options = r.offered
        .map((id) => ({ seriesId: id, ...optionTotal(lookup, s, id, r.kw) }))
        .filter((o): o is { seriesId: string; equipment: number; install: number; total: number } => o.total !== undefined);
      return { room: r, options };
    })
    .filter((r) => r.options.length);

  const min = priced.reduce((a, r) => a + Math.min(...r.options.map((o) => o.total)), 0) + extrasTotal;
  const max = priced.reduce((a, r) => a + Math.max(...r.options.map((o) => o.total)), 0) + extrasTotal;

  const allChosen = priced.length > 0 && priced.every((r) => r.room.chosen);
  const chosenTotal = allChosen
    ? priced.reduce((a, r) => a + (r.options.find((o) => o.seriesId === r.room.chosen)?.total ?? 0), 0) + extrasTotal
    : null;

  // Installer's margin (never shown to the customer): equipment discount
  // plus the labour share of the standard installation, at the top option.
  // Material adds its markup when charged, and costs its full price when included.
  const maxMargin = priced.reduce((a, r) => {
    const top = Math.max(...r.options.map((o) => o.equipment));
    return a + Math.round((top * s.distributorDiscountBp) / 10000) + Math.round((s.installPrice * (10000 - s.installCostBp)) / 10000);
  }, 0) + (priced.length ? materialsCharged - materials.cost : 0);

  return { rooms: priced, extras, extrasTotal, materials, min, max, chosenTotal, allChosen, maxMargin };
}

/** Estimated duration of the installation from the number of indoor units. */
export function estimateDuration(units: number): "half" | "full" | "two" {
  return units <= 2 ? "half" : units <= 4 ? "full" : "two";
}
