/**
 * Analysis of Competing Hypotheses (ACH), after Richards Heuer, "Psychology of Intelligence
 * Analysis" (CIA, 1999), chapter 8. Pure functions, no React or DB.
 *
 * The core idea: you can't prove a hypothesis by piling up consistent evidence, because the
 * same evidence is often consistent with several hypotheses. So ACH ranks hypotheses by how
 * much evidence is INCONSISTENT with each. The one with least inconsistency survives.
 * Evidence that is consistent with every hypothesis is "non-diagnostic": it feels important
 * but tells you nothing about which hypothesis is true.
 */
import { z } from "zod";

/** CC very consistent, C consistent, N neutral, I inconsistent, II very inconsistent, NA not applicable. */
export const RATINGS = ["CC", "C", "N", "I", "II", "NA"] as const;
export const Rating = z.enum(RATINGS);
export type Rating = z.infer<typeof Rating>;

export const RATING_LABEL: Record<Rating, string> = {
  CC: "Very consistent", C: "Consistent", N: "Neutral", I: "Inconsistent", II: "Very inconsistent", NA: "Not applicable",
};

/** Heuer weighs the source: credible, relevant evidence should count for more. */
export const Weight = z.enum(["low", "medium", "high"]);
export type Weight = z.infer<typeof Weight>;
const WEIGHT_FACTOR: Record<Weight, number> = { low: 0.5, medium: 1, high: 1.5 };

/** Only inconsistency counts toward the score; consistency is shown but not scored. */
const INCONSISTENCY: Record<Rating, number> = { CC: 0, C: 0, N: 0, I: 1, II: 2, NA: 0 };
/** Direction for comparing two analysts' ratings: did they read the item the same way? */
export function direction(r: Rating | undefined): -1 | 0 | 1 | null {
  if (!r || r === "NA") return null;
  return r === "CC" || r === "C" ? 1 : r === "N" ? 0 : -1;
}

export const EvidenceItem = z.object({
  id: z.string().regex(/^e\d+$/),
  /** Inject this item came from, if pinned from the inbox. */
  inject: z.string().optional(),
  text: z.string().min(1).max(400),
  weight: Weight.default("medium"),
  /** Optional free tags, e.g. "assumption", "gap", "claim". */
  tags: z.array(z.string().max(24)).max(6).default([]),
});
export type EvidenceItem = z.infer<typeof EvidenceItem>;

export const Hypothesis = z.object({
  id: z.string().regex(/^h[a-z0-9]+$/),
  label: z.string().min(1).max(160),
  custom: z.boolean().default(false),
});
export type Hypothesis = z.infer<typeof Hypothesis>;

/** The whole analysis for one run, stored as one validated JSON document. */
export const Analysis = z.object({
  evidence: z.array(EvidenceItem).max(60).default([]),
  hypotheses: z.array(Hypothesis).max(8).default([]),
  /** cells[evidenceId][hypothesisId] = rating */
  cells: z.record(z.string(), z.record(z.string(), Rating)).default({}),
});
export type Analysis = z.infer<typeof Analysis>;

export function emptyAnalysis(hypotheses: { id: string; label: string }[] = []): Analysis {
  return { evidence: [], hypotheses: hypotheses.map((h) => ({ ...h, custom: false })), cells: {} };
}

export interface HypothesisScore {
  id: string;
  label: string;
  /** Weighted inconsistency. Lower is better. */
  inconsistency: number;
  /** How many items were rated against this hypothesis. */
  rated: number;
}

/** Rank hypotheses, least inconsistent first (Heuer step 5). */
export function scoreHypotheses(a: Analysis): HypothesisScore[] {
  return a.hypotheses
    .map((h) => {
      let inconsistency = 0;
      let rated = 0;
      for (const e of a.evidence) {
        const r = a.cells[e.id]?.[h.id];
        if (!r) continue;
        rated++;
        inconsistency += INCONSISTENCY[r] * WEIGHT_FACTOR[e.weight];
      }
      return { id: h.id, label: h.label, inconsistency, rated };
    })
    .sort((x, y) => x.inconsistency - y.inconsistency || x.id.localeCompare(y.id));
}

/**
 * An item is diagnostic when it counts AGAINST some hypotheses more than others. Since only
 * inconsistency is scored, an item that is consistent or neutral with everything can't move the
 * ranking (Heuer step 3: drop or discount it). Returns null until rated against two hypotheses.
 */
function diagnosticOf(ratings: (Rating | undefined)[]): boolean | null {
  const scored = ratings.filter((r): r is Rating => r !== undefined && r !== "NA");
  if (scored.length < 2) return null;
  return new Set(scored.map((r) => INCONSISTENCY[r])).size > 1;
}

export function isDiagnostic(a: Analysis, evidenceId: string): boolean | null {
  return diagnosticOf(a.hypotheses.map((h) => a.cells[evidenceId]?.[h.id]));
}

/**
 * Sensitivity (Heuer step 6): which single items, if they turned out wrong or deceptive,
 * would change the leading hypothesis? Those are the ones to double-check first.
 */
export function sensitiveItems(a: Analysis): string[] {
  const [lead, runnerUp] = scoreHypotheses(a);
  // No clear leader yet (a tie), so nothing can "flip" it.
  if (!lead || !runnerUp || runnerUp.inconsistency === lead.inconsistency) return [];
  return a.evidence
    .filter((e) => {
      const without = { ...a, evidence: a.evidence.filter((x) => x.id !== e.id) };
      const [top, second] = scoreHypotheses(without);
      // Changed leader, or now tied for first.
      return top !== undefined && (top.id !== lead.id || (second !== undefined && second.inconsistency === top.inconsistency));
    })
    .map((e) => e.id);
}

/** Next free id for an evidence item or custom hypothesis. */
export function nextId(prefix: "e" | "hc", existing: { id: string }[]): string {
  let n = 1;
  const ids = new Set(existing.map((x) => x.id));
  while (ids.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export interface ReferenceRow {
  inject: string;
  ratings: Record<string, Rating>;
  note: string;
}

export interface ReferenceComparison {
  inject: string;
  note: string;
  /** Was this inject on the player's board at all? */
  onBoard: boolean;
  /** Cells where both rated; how many matched in direction. */
  agreed: number;
  compared: number;
  /** The reference treats it as diagnostic (reads differently across hypotheses). */
  diagnostic: boolean;
}

/**
 * Compare the player's matrix with the scenario's reference matrix (a senior analyst's
 * reading of the key evidence). Direction-level agreement only: C vs CC is a matter of
 * taste, C vs I is a different reading of the evidence.
 */
export function compareToReference(a: Analysis, reference: ReferenceRow[]): ReferenceComparison[] {
  return reference.map((row) => {
    const items = a.evidence.filter((e) => e.inject === row.inject);
    let agreed = 0;
    let compared = 0;
    for (const [h, ref] of Object.entries(row.ratings)) {
      // If the player pinned the inject more than once, any matching reading counts.
      const mine = items.map((e) => direction(a.cells[e.id]?.[h])).filter((d) => d !== null);
      const theirs = direction(ref);
      if (mine.length === 0 || theirs === null) continue;
      compared++;
      if (mine.includes(theirs)) agreed++;
    }
    return { inject: row.inject, note: row.note, onBoard: items.length > 0, agreed, compared, diagnostic: diagnosticOf(Object.values(row.ratings)) === true };
  });
}
