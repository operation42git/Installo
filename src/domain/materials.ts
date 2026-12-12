/**
 * Installation material: copper pipe, interconnect cable, condensate hose,
 * brackets... Installo proposes a list from the job (rooms, their capacity,
 * the conditions); the installer can change any quantity or price, remove a
 * line or add their own. Only the installer's edits are stored, so the list
 * follows the rooms until the installer overrides a line.
 *
 * Amounts are gross cents in the company currency, like the rest of the quote.
 */
import type { Conditions } from "./conditions";

export const MATERIAL_KEYS = [
  "pipeS", "pipeM", "pipeL", "cable", "condensate", "trunking",
  "bracket", "pads", "smallParts", "powerCable", "breaker",
] as const;
export type MaterialKey = (typeof MATERIAL_KEYS)[number];
export type MaterialUnit = "m" | "pcs";

/** Copper pair sizes (liquid + gas line) by indoor unit capacity, a common split rule. */
export const PIPE_SIZES = { pipeS: '1/4" + 3/8"', pipeM: '1/4" + 1/2"', pipeL: '1/4" + 5/8"' } as const;
export function pipeKey(kw: number): "pipeS" | "pipeM" | "pipeL" {
  return kw <= 3.5 ? "pipeS" : kw <= 5 ? "pipeM" : "pipeL";
}

export const MATERIAL_UNIT: Record<MaterialKey, MaterialUnit> = {
  pipeS: "m", pipeM: "m", pipeL: "m", cable: "m", condensate: "m", trunking: "m",
  bracket: "pcs", pads: "pcs", smallParts: "pcs", powerCable: "m", breaker: "pcs",
};

/** Cable from the distribution board when the job needs a new circuit. */
export const NEW_CIRCUIT_CABLE_M = 15;

export type MaterialSettings = {
  /** How the customer sees material: own section added to the total, or inside the installation price. */
  onQuote: "itemised" | "included";
  /** Extra on lengths for cut-offs and waste, basis points (500 = 5 %). Pieces get none. */
  allowanceBp: number;
  /** Installer's markup on material, basis points; cost = price / (1 + markup). */
  markupBp: number;
  prices: Record<MaterialKey, number>;
};

export const DEFAULT_MATERIAL_SETTINGS: MaterialSettings = {
  onQuote: "itemised",
  allowanceBp: 500,
  markupBp: 3000,
  prices: Object.fromEntries(MATERIAL_KEYS.map((k) => [k, 0])) as Record<MaterialKey, number>,
};

/** Fills what an older company row does not have yet. */
export function materialSettings(s?: Partial<MaterialSettings> | null): MaterialSettings {
  return { ...DEFAULT_MATERIAL_SETTINGS, ...s, prices: { ...DEFAULT_MATERIAL_SETTINGS.prices, ...s?.prices } };
}

export type CustomMaterial = { id: string; name: string; unit: MaterialUnit; qty: number; unitPrice: number };
export type MaterialOverride = { qty?: number; unitPrice?: number; removed?: boolean };
/** What the installer changed on one project. Empty = all proposed. */
export type MaterialEdits = {
  allowanceBp?: number;
  lines?: Partial<Record<MaterialKey, MaterialOverride>>;
  custom?: CustomMaterial[];
};

export type MaterialLine = {
  /** A MaterialKey for proposed lines (translated in the UI), the custom line's id otherwise. */
  key: string;
  custom: boolean;
  name?: string; // custom lines only
  unit: MaterialUnit;
  /** Proposed quantity before the allowance (0 for custom lines). */
  baseQty: number;
  qty: number;
  unitPrice: number;
  amount: number;
  edited: boolean;
  removed: boolean;
};

/** pipeM: the room's measured run; null/undefined = a standard run (the included metres). */
type Room = { kw: number; offered: string[]; pipeM?: number | null };

/** Quantities Installo proposes for the job, before allowance and edits. */
export function proposeQuantities(rooms: Room[], c: Conditions, includedPipeM: number) {
  const units = rooms.filter((r) => r.offered.length);
  const q: Partial<Record<MaterialKey, number>> = {};
  const add = (k: MaterialKey, n: number) => { if (n > 0) q[k] = (q[k] ?? 0) + n; };
  if (!units.length) return q;
  const extra = c.pipeOver ? Math.max(1, c.pipeExtraMetres) : 0;
  units.forEach((r, i) => {
    // Legacy projects carry one figure of extra metres for the job: put it on the first run.
    const run = Math.ceil(r.pipeM || includedPipeM) + (i === 0 ? extra : 0);
    add(pipeKey(r.kw), run);
    add("cable", run + 1); // a metre for connecting at both ends
    add("condensate", run);
    add("trunking", run);
    add("smallParts", 1);
  });
  const outdoor = c.multiSplit ? 1 : units.length;
  add("bracket", outdoor);
  add("pads", outdoor);
  if (c.newCircuit) {
    add("powerCable", NEW_CIRCUIT_CABLE_M);
    add("breaker", 1);
  }
  return q;
}

export const withAllowance = (qty: number, bp: number) => Math.ceil((qty * (10000 + bp)) / 10000 - 1e-9);

export function materialLines(rooms: Room[], c: Conditions, s: MaterialSettings, includedPipeM: number, e: MaterialEdits = {}): MaterialLine[] {
  const bp = e.allowanceBp ?? s.allowanceBp;
  const proposed = proposeQuantities(rooms, c, includedPipeM);
  const lines: MaterialLine[] = [];
  for (const key of MATERIAL_KEYS) {
    const base = proposed[key] ?? 0;
    const o = e.lines?.[key];
    if (!base && o?.qty === undefined) continue; // not needed for this job and not added by hand
    const unit = MATERIAL_UNIT[key];
    const qty = o?.qty ?? (unit === "m" ? withAllowance(base, bp) : base);
    const unitPrice = o?.unitPrice ?? s.prices[key];
    const removed = !!o?.removed;
    lines.push({
      key, custom: false, unit, baseQty: base, qty, unitPrice, removed,
      amount: removed ? 0 : Math.round(qty * unitPrice),
      edited: o?.qty !== undefined || o?.unitPrice !== undefined,
    });
  }
  for (const m of e.custom ?? []) {
    lines.push({
      key: m.id, custom: true, name: m.name, unit: m.unit, baseQty: 0, qty: m.qty, unitPrice: m.unitPrice,
      amount: Math.round(m.qty * m.unitPrice), edited: true, removed: false,
    });
  }
  return lines;
}

export function summariseMaterials(rooms: Room[], c: Conditions, s: MaterialSettings, includedPipeM: number, e: MaterialEdits = {}) {
  const all = materialLines(rooms, c, s, includedPipeM, e);
  const lines = all.filter((l) => !l.removed && l.qty > 0);
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const cost = Math.round((total * 10000) / (10000 + s.markupBp));
  return { all, lines, total, cost, itemised: s.onQuote === "itemised", allowanceBp: e.allowanceBp ?? s.allowanceBp };
}
