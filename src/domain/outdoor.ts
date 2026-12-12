import type { Conditions } from "./conditions";

/**
 * Outdoor unit location: where it hangs, how high, and the refrigerant run
 * from each indoor unit. These decide whether the job can be done with the
 * chosen units at all (manufacturer limits) and what it costs extra.
 */
export const OUTDOOR_PLACES = ["wall", "balcony", "ground", "roof"] as const;
export type OutdoorPlace = (typeof OUTDOOR_PLACES)[number];

/** Above this height a wall-mounted outdoor unit is not done from a ladder. */
export const LADDER_MAX_M = 4;

/** Default pipe metres per indoor unit inside the standard installation price. */
export const DEFAULT_INCLUDED_PIPE_M = 4;

export type UnitLimits = {
  minPipeM: number | null;
  maxPipeM: number | null;
  maxHeightOutAboveM: number | null;
  maxHeightOutBelowM: number | null;
};

/** pipeM null = standard run; heightM + = outdoor unit higher than indoor. */
export type Run = { pipeM: number | null; heightM: number | null };

export type RunIssue =
  | { kind: "pipeLong" | "pipeShort"; value: number; limit: number }
  | { kind: "heightAbove" | "heightBelow"; value: number; limit: number };

/** Every manufacturer limit this run breaks for one unit. Unknown limits are skipped. */
export function runIssues(run: Run, l: UnitLimits | undefined): RunIssue[] {
  if (!l) return [];
  const out: RunIssue[] = [];
  const { pipeM, heightM } = run;
  if (pipeM !== null) {
    if (l.maxPipeM !== null && pipeM > l.maxPipeM) out.push({ kind: "pipeLong", value: pipeM, limit: l.maxPipeM });
    if (l.minPipeM !== null && pipeM < l.minPipeM) out.push({ kind: "pipeShort", value: pipeM, limit: l.minPipeM });
  }
  if (heightM) {
    const up = heightM > 0;
    const limit = up ? l.maxHeightOutAboveM : l.maxHeightOutBelowM;
    const value = Math.abs(heightM);
    if (limit !== null && value > limit) out.push({ kind: up ? "heightAbove" : "heightBelow", value, limit });
  }
  // A height difference needs at least that much pipe.
  if (pipeM !== null && heightM && Math.abs(heightM) > pipeM && !out.some((i) => i.kind === "pipeShort")) {
    out.push({ kind: "pipeShort", value: pipeM, limit: Math.abs(heightM) });
  }
  return out;
}

/** Metres beyond the included run, summed over rooms that have units offered. */
export function extraPipeMetres(runs: { pipeM?: number | null }[], includedM: number) {
  return runs.reduce((a, r) => a + (r.pipeM ? Math.max(0, Math.ceil(r.pipeM - includedM)) : 0), 0);
}

/** A high wall mount reached "from the ground or a ladder" is likely wrong. */
export function accessWarning(c: Pick<Conditions, "outdoorPlace" | "outdoorHeightM" | "access">) {
  return c.outdoorPlace === "wall" && c.outdoorHeightM > LADDER_MAX_M && c.access === "ground";
}
