import type { CardState } from "./fsrs";

const STORAGE_KEY = "threatramp_progress_v2";
const LEGACY_KEY = "threatramp_progress_v1";

export interface UserProgress {
  version: 2;
  /** First day of the user's time away (YYYY-MM-DD). Null until they set it. */
  awayStart: string | null;
  caughtUp: string[];
  reviewQueue: string[];
  sigmaDone: string[];
  yaraDone: string[];
  pivotDone: string[];
  triageScores: Record<string, number>;
  cards: Record<string, CardState>;
  ruleDrafts: Record<string, string>;
}

export const DEFAULT_PROGRESS: UserProgress = {
  version: 2,
  awayStart: null,
  caughtUp: [],
  reviewQueue: [],
  sigmaDone: [],
  yaraDone: [],
  pivotDone: [],
  triageScores: {},
  cards: {},
  ruleDrafts: {},
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const stringList = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string"))] : [];

const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

const isoOrUndefined = (v: unknown): string | undefined =>
  typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : undefined;

function cardStates(v: unknown): Record<string, CardState> {
  if (!isRecord(v)) return {};
  const out: Record<string, CardState> = {};
  for (const [id, raw] of Object.entries(v)) {
    if (!isRecord(raw)) continue;
    out[id] = {
      stability: Math.max(0, num(raw.stability, 0)),
      difficulty: Math.min(10, Math.max(1, num(raw.difficulty, 5))),
      reps: Math.max(0, Math.round(num(raw.reps, 0))),
      lapses: Math.max(0, Math.round(num(raw.lapses, 0))),
      scheduled_days: Math.max(0, Math.round(num(raw.scheduled_days, 0))),
      last_review_iso: isoOrUndefined(raw.last_review_iso),
      due_iso: isoOrUndefined(raw.due_iso),
    };
  }
  return out;
}

/**
 * Build a valid progress object out of anything: an old save, a hand-edited backup,
 * or garbage. Unknown or wrongly-typed fields fall back to defaults, so a bad
 * import can never leave the app unable to render.
 */
export function sanitizeProgress(input: unknown): UserProgress {
  if (!isRecord(input)) throw new Error("This file is not a ThreatRamp backup.");
  const v1 = input.version === 1 || "completedSigmaLabs" in input;
  const scores: Record<string, number> = {};
  if (isRecord(input.triageScores)) {
    for (const [id, s] of Object.entries(input.triageScores)) {
      if (typeof s === "number" && Number.isFinite(s)) scores[id] = Math.min(100, Math.max(0, Math.round(s)));
    }
  }
  const drafts: Record<string, string> = {};
  if (isRecord(input.ruleDrafts)) {
    for (const [id, d] of Object.entries(input.ruleDrafts)) {
      if (typeof d === "string" && d.length < 20_000) drafts[id] = d;
    }
  }
  const away =
    typeof input.awayStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.awayStart)
      ? input.awayStart
      : null;
  return {
    version: 2,
    awayStart: away,
    // v1 event ids came from the old hand-written timeline and no longer exist.
    caughtUp: v1 ? [] : stringList(input.caughtUp),
    reviewQueue: v1 ? [] : stringList(input.reviewQueue),
    sigmaDone: stringList(v1 ? input.completedSigmaLabs : input.sigmaDone),
    yaraDone: stringList(v1 ? input.completedYaraLabs : input.yaraDone),
    pivotDone: stringList(v1 ? input.completedPivotLabs : input.pivotDone),
    triageScores: scores,
    cards: cardStates(v1 ? input.fsrsStates : input.cards),
    ruleDrafts: drafts,
  };
}

export function loadProgress(): UserProgress {
  if (typeof window === "undefined") return DEFAULT_PROGRESS;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_KEY);
    return raw ? sanitizeProgress(JSON.parse(raw)) : DEFAULT_PROGRESS;
  } catch {
    return DEFAULT_PROGRESS;
  }
}

/** Returns false when the browser refused the write (private mode, quota). */
export function saveProgress(progress: UserProgress): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function parseBackup(raw: string): UserProgress {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  return sanitizeProgress(parsed);
}
