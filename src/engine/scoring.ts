/**
 * Calibration scoring.
 *
 * The Brier score is the squared gap between the probability you stated and
 * what happened (1 if true, 0 if false). 0 is perfect, 1 is maximally wrong.
 * Saying 50% on everything always scores 0.25, so 0.25 is the "no skill" line:
 * below it your probabilities carried information, above it they misled.
 */
import type { KeyJudgment } from "./scenario-schema";
import { wordFor } from "./estimative";

export function brier(probability: number, outcome: boolean): number {
  if (probability < 0 || probability > 1 || Number.isNaN(probability)) {
    throw new RangeError(`probability must be in [0, 1], got ${probability}`);
  }
  const o = outcome ? 1 : 0;
  return (probability - o) ** 2;
}

export function meanBrier(items: { probability: number; outcome: boolean }[]): number | null {
  if (items.length === 0) return null;
  return items.reduce((sum, i) => sum + brier(i.probability, i.outcome), 0) / items.length;
}

export type Direction = "overconfident" | "underconfident" | "on_target";

export interface JudgmentScore {
  id: string;
  statement: string;
  stated: number;
  statedWord: string;
  outcome: boolean;
  target: number;
  targetWord: string;
  brier: number;
  /** Stated minus target: how far you were from what the evidence supported. */
  gapToTarget: number;
  /**
   * Over- vs under-confidence relative to the evidence, not the outcome.
   * Overconfident = you pushed further from 50% than the evidence justified.
   */
  direction: Direction;
}

/** Tolerance: within one band-width of the target counts as on target. */
const ON_TARGET = 0.1;

export function scoreJudgment(kj: KeyJudgment, stated: number): JudgmentScore {
  const gap = stated - kj.target_probability;
  let direction: Direction = "on_target";
  if (Math.abs(gap) > ON_TARGET) {
    // "Extremity" = distance from 50%, i.e. how sure you sounded.
    const statedExtremity = Math.abs(stated - 0.5);
    const targetExtremity = Math.abs(kj.target_probability - 0.5);
    const sameSide = Math.sign(stated - 0.5) === Math.sign(kj.target_probability - 0.5);
    // Less sure than the evidence allowed, on the right side: underconfident.
    // Surer than the evidence allowed, or leaning the wrong way: overconfident.
    direction = sameSide && statedExtremity < targetExtremity ? "underconfident" : "overconfident";
  }
  return {
    id: kj.id,
    statement: kj.statement,
    stated,
    statedWord: wordFor(stated),
    outcome: kj.outcome,
    target: kj.target_probability,
    targetWord: wordFor(kj.target_probability),
    brier: brier(stated, kj.outcome),
    gapToTarget: gap,
    direction,
  };
}

export interface CalibrationBucket {
  /** Bucket label, e.g. "60-80%". */
  label: string;
  meanStated: number;
  observedRate: number;
  count: number;
}

/**
 * Groups judgments by stated probability and compares with how often they came true.
 * A calibrated analyst's 70% calls come true about 70% of the time.
 */
export function calibrationBuckets(
  items: { probability: number; outcome: boolean }[],
  edges: number[] = [0, 0.2, 0.4, 0.6, 0.8, 1.0001],
): CalibrationBucket[] {
  const buckets: CalibrationBucket[] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i]!;
    const hi = edges[i + 1]!;
    const inB = items.filter((x) => x.probability >= lo && x.probability < hi);
    if (inB.length === 0) continue;
    buckets.push({
      label: `${Math.round(lo * 100)}-${Math.min(100, Math.round(hi * 100))}%`,
      meanStated: inB.reduce((s, x) => s + x.probability, 0) / inB.length,
      observedRate: inB.filter((x) => x.outcome).length / inB.length,
      count: inB.length,
    });
  }
  return buckets;
}
