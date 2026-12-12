"""Deterministic FSRS-4.5 spaced-repetition scheduler.

Mirrors `frontend/src/lib/fsrs.ts` for exact cross-platform reproducibility.
Ratings: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

# Default FSRS-4.5 weights (w0..w16)
FSRS_WEIGHTS: tuple[float, ...] = (
    0.4072,
    1.1829,
    3.1262,
    15.4722,
    7.2102,
    0.5316,
    1.0651,
    0.0234,
    1.616,
    0.1544,
    1.0824,
    1.9813,
    0.0953,
    0.2975,
    2.2042,
    0.2407,
    2.9466,
)

FACTOR = 19.0 / 81.0
DECAY = -0.5


@dataclass(frozen=True)
class FSRSState:
    stability: float = 0.0
    difficulty: float = 5.0
    reps: int = 0
    lapses: int = 0
    scheduled_days: int = 0


def retrievability(elapsed_days: float, stability: float) -> float:
    """Forgetting curve R(t, S) = (1 + FACTOR * t / S)^DECAY."""
    if stability <= 0.0:
        return 0.0
    if elapsed_days <= 0.0:
        return 1.0
    return (1.0 + FACTOR * elapsed_days / stability) ** DECAY


def next_interval(stability: float, request_retention: float = 0.9) -> int:
    """Compute optimal integer day interval for target retention."""
    if stability <= 0.0:
        return 1
    raw = (stability / FACTOR) * (request_retention ** (1.0 / DECAY) - 1.0)
    return max(1, min(365, round(raw)))


def _clamp_difficulty(d: float) -> float:
    return max(1.0, min(10.0, d))


def _init_difficulty(rating: int) -> float:
    w = FSRS_WEIGHTS
    return _clamp_difficulty(w[4] - math.exp(w[5] * (rating - 1)) + 1.0)


def _init_stability(rating: int) -> float:
    return max(0.1, FSRS_WEIGHTS[rating - 1])


def schedule_review(
    state: FSRSState,
    rating: int,
    elapsed_days: float = 0.0,
    request_retention: float = 0.9,
) -> FSRSState:
    """Advance an FSRS card state deterministically given rating in {1, 2, 3, 4}."""
    if rating not in (1, 2, 3, 4):
        raise ValueError("FSRS rating must be 1 (Again), 2 (Hard), 3 (Good), or 4 (Easy)")

    w = FSRS_WEIGHTS

    if state.reps == 0:
        s = _init_stability(rating)
        d = _init_difficulty(rating)
        ivl = 1 if rating == 1 else next_interval(s, request_retention)
        return FSRSState(
            stability=round(s, 4),
            difficulty=round(d, 4),
            reps=1,
            lapses=1 if rating == 1 else 0,
            scheduled_days=ivl,
        )

    r = retrievability(elapsed_days, state.stability)
    d0_good = _init_difficulty(3)
    next_d = state.difficulty - w[6] * (rating - 3)
    # Mean reversion toward initial Good difficulty
    next_d = _clamp_difficulty(w[7] * d0_good + (1.0 - w[7]) * next_d)

    if rating == 1:
        # Lapse: forget stability formula
        next_s = (
            w[11]
            * (state.difficulty ** -w[12])
            * (((state.stability + 1.0) ** w[13]) - 1.0)
            * math.exp(w[14] * (1.0 - r))
        )
        next_s = max(0.1, min(state.stability, next_s))
        ivl = 1
        lapses = state.lapses + 1
    else:
        hard_penalty = w[15] if rating == 2 else 1.0
        easy_bonus = w[16] if rating == 4 else 1.0
        next_s = state.stability * (
            1.0
            + math.exp(w[8])
            * (11.0 - next_d)
            * (state.stability ** -w[9])
            * (math.exp(w[10] * (1.0 - r)) - 1.0)
            * hard_penalty
            * easy_bonus
        )
        next_s = max(0.1, next_s)
        ivl = next_interval(next_s, request_retention)
        lapses = state.lapses

    return FSRSState(
        stability=round(next_s, 4),
        difficulty=round(next_d, 4),
        reps=state.reps + 1,
        lapses=lapses,
        scheduled_days=ivl,
    )
