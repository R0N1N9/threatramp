/**
 * Deterministic in-browser FSRS-4.5 scheduler.
 * Mirrors `backend/core/fsrs.py` for exact reproducibility.
 */

export const FSRS_WEIGHTS = [
  0.4072, 1.1829, 3.1262, 15.4722, 7.2102, 0.5316, 1.0651, 0.0234, 1.616,
  0.1544, 1.0824, 1.9813, 0.0953, 0.2975, 2.2042, 0.2407, 2.9466,
] as const;

const FACTOR = 19.0 / 81.0;
const DECAY = -0.5;

export interface FSRSCardState {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  scheduled_days: number;
  last_review_iso?: string;
  due_iso?: string;
}

export const INITIAL_FSRS_STATE: FSRSCardState = {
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

export function nextInterval(
  stability: number,
  requestRetention = 0.9
): number {
  if (stability <= 0) return 1;
  const raw =
    (stability / FACTOR) * (Math.pow(requestRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.min(365, Math.round(raw)));
}

function clampDifficulty(d: number): number {
  return Math.max(1.0, Math.min(10.0, d));
}

function initDifficulty(rating: 1 | 2 | 3 | 4): number {
  return clampDifficulty(
    FSRS_WEIGHTS[4] - Math.exp(FSRS_WEIGHTS[5] * (rating - 1)) + 1.0
  );
}

function initStability(rating: 1 | 2 | 3 | 4): number {
  return Math.max(0.1, FSRS_WEIGHTS[rating - 1]);
}

export function scheduleReview(
  state: FSRSCardState,
  rating: 1 | 2 | 3 | 4,
  elapsedDays = 0,
  requestRetention = 0.9,
  now = new Date()
): FSRSCardState {
  const w = FSRS_WEIGHTS;
  let nextS: number;
  let nextD: number;
  let ivl: number;
  let lapses = state.lapses;

  if (state.reps === 0) {
    nextS = initStability(rating);
    nextD = initDifficulty(rating);
    ivl = rating === 1 ? 1 : nextInterval(nextS, requestRetention);
    lapses = rating === 1 ? 1 : 0;
  } else {
    const r = retrievability(elapsedDays, state.stability);
    const d0Good = initDifficulty(3);
    const rawD = state.difficulty - w[6] * (rating - 3);
    nextD = clampDifficulty(w[7] * d0Good + (1 - w[7]) * rawD);

    if (rating === 1) {
      nextS =
        w[11] *
        Math.pow(state.difficulty, -w[12]) *
        (Math.pow(state.stability + 1, w[13]) - 1) *
        Math.exp(w[14] * (1 - r));
      nextS = Math.max(0.1, Math.min(state.stability, nextS));
      ivl = 1;
      lapses = state.lapses + 1;
    } else {
      const hardPenalty = rating === 2 ? w[15] : 1.0;
      const easyBonus = rating === 4 ? w[16] : 1.0;
      nextS =
        state.stability *
        (1 +
          Math.exp(w[8]) *
            (11 - nextD) *
            Math.pow(state.stability, -w[9]) *
            (Math.exp(w[10] * (1 - r)) - 1) *
            hardPenalty *
            easyBonus);
      nextS = Math.max(0.1, nextS);
      ivl = nextInterval(nextS, requestRetention);
    }
  }

  const due = new Date(now.getTime() + ivl * 86400_000);
  return {
    stability: Number(nextS.toFixed(4)),
    difficulty: Number(nextD.toFixed(4)),
    reps: state.reps + 1,
    lapses,
    scheduled_days: ivl,
    last_review_iso: now.toISOString(),
    due_iso: due.toISOString(),
  };
}
