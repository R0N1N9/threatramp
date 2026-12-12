/**
 * FSRS-4.5 spaced-repetition scheduler. Mirrors backend/core/fsrs.py.
 * Ratings: 1 Again, 2 Hard, 3 Good, 4 Easy.
 */

export const FSRS_WEIGHTS = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
  1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
] as const;

const FACTOR = 19 / 81;
const DECAY = -0.5;
export const RELEARN_MINUTES = 10;

export type Rating = 1 | 2 | 3 | 4;

export interface CardState {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  scheduled_days: number;
  last_review_iso?: string;
  due_iso?: string;
}

export const NEW_CARD: CardState = {
  stability: 0,
  difficulty: 5,
  reps: 0,
  lapses: 0,
  scheduled_days: 0,
};

export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  if (elapsedDays <= 0) return 1;
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

export function nextInterval(stability: number, requestRetention = 0.9): number {
  if (stability <= 0) return 1;
  const raw = (stability / FACTOR) * (Math.pow(requestRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.min(365, Math.round(raw)));
}

const clampDifficulty = (d: number) => Math.max(1, Math.min(10, d));
const initDifficulty = (rating: Rating) =>
  clampDifficulty(FSRS_WEIGHTS[4] - (rating - 3) * FSRS_WEIGHTS[5]);
const round4 = (n: number) => Number(n.toFixed(4));

/** Pure scheduling step. `scheduled_days` is 1 after a lapse, as in the Python version. */
export function scheduleReview(
  state: CardState,
  rating: Rating,
  elapsedDays = 0,
  requestRetention = 0.9
): CardState {
  const w = FSRS_WEIGHTS;
  if (state.reps === 0) {
    const s = Math.max(0.1, w[rating - 1]);
    return {
      stability: round4(s),
      difficulty: round4(initDifficulty(rating)),
      reps: 1,
      lapses: 0,
      scheduled_days: rating === 1 ? 1 : nextInterval(s, requestRetention),
    };
  }

  const r = retrievability(elapsedDays, state.stability);
  const nextD = clampDifficulty(
    w[7] * initDifficulty(3) + (1 - w[7]) * (state.difficulty - w[6] * (rating - 3))
  );

  if (rating === 1) {
    const forgot =
      w[11] *
      Math.pow(state.difficulty, -w[12]) *
      (Math.pow(state.stability + 1, w[13]) - 1) *
      Math.exp(w[14] * (1 - r));
    return {
      stability: round4(Math.max(0.1, Math.min(state.stability, forgot))),
      difficulty: round4(nextD),
      reps: state.reps + 1,
      lapses: state.lapses + 1,
      scheduled_days: 1,
    };
  }

  const nextS = Math.max(
    0.1,
    state.stability *
      (1 +
        Math.exp(w[8]) *
          (11 - state.difficulty) *
          Math.pow(state.stability, -w[9]) *
          (Math.exp(w[10] * (1 - r)) - 1) *
          (rating === 2 ? w[15] : 1) *
          (rating === 4 ? w[16] : 1))
  );
  return {
    stability: round4(nextS),
    difficulty: round4(nextD),
    reps: state.reps + 1,
    lapses: state.lapses,
    scheduled_days: nextInterval(nextS, requestRetention),
  };
}

/**
 * Apply a rating at a point in time and stamp when the card is next due.
 * "Again" brings the card back later in the same sitting instead of tomorrow.
 */
export function reviewAt(state: CardState, rating: Rating, now: Date): CardState {
  const elapsed = state.last_review_iso
    ? Math.max(0, (now.getTime() - new Date(state.last_review_iso).getTime()) / 86_400_000)
    : 0;
  const next = scheduleReview(state, rating, elapsed);
  const dueMs =
    rating === 1
      ? now.getTime() + RELEARN_MINUTES * 60_000
      : now.getTime() + next.scheduled_days * 86_400_000;
  return {
    ...next,
    last_review_iso: now.toISOString(),
    due_iso: new Date(dueMs).toISOString(),
  };
}

export function describeInterval(state: CardState, rating: Rating, now: Date): string {
  if (rating === 1) return `${RELEARN_MINUTES} min`;
  const days = reviewAt(state, rating, now).scheduled_days;
  if (days < 30) return `${days} d`;
  if (days < 365) return `${Math.round(days / 30)} mo`;
  return "1 yr";
}
