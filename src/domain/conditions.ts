/**
 * "Uvjeti montaže": everything is standard by default; the installer taps only
 * the exceptions. Each exception becomes a priced line on the quote.
 * Prices come from the company's settings (gross, in cents).
 */
import type { OutdoorPlace } from "./outdoor";

export type HeatingUse = "cooling" | "supplementary" | "main";

export type ExtraPrices = {
  crane: number;
  rope: number;
  pipePerMetre: number;
  pump: number;
  oldUnitRemoval: number;
  thickWall: number;
  newCircuit: number;
};

export type Conditions = {
  heatingUse: HeatingUse;
  access: "ground" | "crane" | "rope";
  /** Where the outdoor unit goes and its height above the ground (m). */
  outdoorPlace: OutdoorPlace;
  outdoorHeightM: number;
  /** Legacy: one total of extra pipe for the project. Pipe now lives per room. */
  pipeOver: boolean;
  pipeExtraMetres: number;
  thickWall: boolean;
  condensatePump: boolean;
  newCircuit: boolean;
  oldUnit: boolean;
  oldUnitCount: number;
  multiSplit: boolean;
};

export const DEFAULT_CONDITIONS: Conditions = {
  heatingUse: "supplementary",
  access: "ground",
  outdoorPlace: "wall",
  outdoorHeightM: 0,
  pipeOver: false,
  pipeExtraMetres: 3,
  thickWall: false,
  condensatePump: false,
  newCircuit: false,
  oldUnit: false,
  oldUnitCount: 1,
  multiSplit: false,
};

/** Line keys are translated in the UI (messages: extras.*). */
export type ExtraLine = { key: string; qty: number; unitPrice: number; amount: number };

/** Projects saved before a field existed get its default. */
export const withDefaults = (c: Partial<Conditions> | null | undefined): Conditions => ({ ...DEFAULT_CONDITIONS, ...c });

/** roomPipeExtraM: metres beyond the included run, summed over the rooms. */
export function extraLines(c: Conditions, p: ExtraPrices, roomPipeExtraM = 0): ExtraLine[] {
  const L: ExtraLine[] = [];
  const add = (key: string, qty: number, unitPrice: number) =>
    L.push({ key, qty, unitPrice, amount: qty * unitPrice });
  if (c.access === "crane") add("crane", 1, p.crane);
  if (c.access === "rope") add("rope", 1, p.rope);
  const pipe = roomPipeExtraM + (c.pipeOver ? Math.max(1, c.pipeExtraMetres) : 0);
  if (pipe > 0) add("pipe", pipe, p.pipePerMetre);
  if (c.thickWall) add("thickWall", 1, p.thickWall);
  if (c.condensatePump) add("pump", 1, p.pump);
  if (c.newCircuit) add("newCircuit", 1, p.newCircuit);
  if (c.oldUnit) add("oldUnit", Math.max(1, c.oldUnitCount), p.oldUnitRemoval);
  return L;
}

export const isStandard = (c: Conditions) =>
  c.access === "ground" && !c.pipeOver && !c.thickWall && !c.condensatePump &&
  !c.newCircuit && !c.oldUnit && !c.multiSplit;
