"""Unit tests for deterministic FSRS-4.5 scheduler."""

import pytest

from backend.core.fsrs import FSRSState, next_interval, retrievability, schedule_review


def test_fsrs_initial_ratings_monotonic():
    s_again = schedule_review(FSRSState(), rating=1)
    s_hard = schedule_review(FSRSState(), rating=2)
    s_good = schedule_review(FSRSState(), rating=3)
    s_easy = schedule_review(FSRSState(), rating=4)

    assert s_again.stability < s_hard.stability < s_good.stability < s_easy.stability
    assert s_again.difficulty > s_hard.difficulty > s_good.difficulty > s_easy.difficulty
    assert s_again.lapses == 1
    assert s_good.lapses == 0
    assert s_again.scheduled_days == 1
    assert s_easy.scheduled_days >= s_good.scheduled_days


def test_fsrs_progression_and_lapse():
    state = FSRSState()
    state = schedule_review(state, rating=3, elapsed_days=0)
    first_ivl = state.scheduled_days
    state2 = schedule_review(state, rating=3, elapsed_days=first_ivl)
    assert state2.stability > state.stability
    assert state2.scheduled_days > state.scheduled_days
    assert state2.reps == 2

    # Lapse should drop stability and reset interval to 1 day
    lapsed = schedule_review(state2, rating=1, elapsed_days=state2.scheduled_days)
    assert lapsed.lapses == 1
    assert lapsed.scheduled_days == 1
    assert lapsed.stability < state2.stability


def test_fsrs_retrievability_and_invalid_rating():
    assert retrievability(0, 10.0) == 1.0
    r_half = retrievability(10.0, 10.0)
    assert 0.85 < r_half < 0.95
    assert next_interval(10.0, 0.9) == 10
    with pytest.raises(ValueError):
        schedule_review(FSRSState(), rating=5)
