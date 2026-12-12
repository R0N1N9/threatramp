/**
 * Estimative language, ICD 203 style.
 *
 * US Intelligence Community Directive 203 ties each estimative word to a
 * probability band. Using the word for the band you mean is what makes a
 * judgment "calibrated language": a reader can turn your words back into a number.
 */

export interface EstimativeBand {
  word: string;
  /** Inclusive lower bound, exclusive upper bound (except the last band). */
  min: number;
  max: number;
  /** The value the slider snaps to for this word. */
  anchor: number;
}

export const ESTIMATIVE_BANDS: readonly EstimativeBand[] = [
  { word: "almost no chance", min: 0.0, max: 0.05, anchor: 0.03 },
  { word: "very unlikely", min: 0.05, max: 0.2, anchor: 0.1 },
  { word: "unlikely", min: 0.2, max: 0.45, anchor: 0.3 },
  { word: "roughly even chance", min: 0.45, max: 0.55, anchor: 0.5 },
  { word: "likely", min: 0.55, max: 0.8, anchor: 0.7 },
  { word: "very likely", min: 0.8, max: 0.95, anchor: 0.88 },
  { word: "almost certainly", min: 0.95, max: 1.0, anchor: 0.97 },
] as const;

export function wordFor(probability: number): string {
  const p = Math.min(1, Math.max(0, probability));
  const band = ESTIMATIVE_BANDS.find((b) => p >= b.min && p < b.max) ?? ESTIMATIVE_BANDS.at(-1)!;
  return band.word;
}

export function formatProbability(p: number): string {
  return `${Math.round(p * 100)}% (${wordFor(p)})`;
}
