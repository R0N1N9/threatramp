import pytest

from backend.core.fsrs import FSRS_WEIGHTS, FSRSState, next_interval, retrievability, schedule_review
from backend.evals_support import scheduler_check


def test_first_review_uses_fsrs45_initial_values():
    for rating in (1, 2, 3, 4):
        st = schedule_review(FSRSState(), rating)
        assert st.stability == FSRS_WEIGHTS[rating - 1] and st.lapses == 0
    assert schedule_review(FSRSState(), 3).difficulty == pytest.approx(FSRS_WEIGHTS[4], abs=1e-4)
    assert schedule_review(FSRSState(), 1).difficulty > schedule_review(FSRSState(), 4).difficulty


def test_progression_lapse_and_bounds():
    assert scheduler_check()["passed"]
    s = schedule_review(FSRSState(), 3)
    early = schedule_review(s, 3, elapsed_days=0)
    assert early.stability == s.stability  # reviewing with no time elapsed earns nothing
    easy = schedule_review(s, 4, elapsed_days=s.scheduled_days)
    hard = schedule_review(s, 2, elapsed_days=s.scheduled_days)
    assert easy.stability > hard.stability
    lapse = schedule_review(easy, 1, elapsed_days=easy.scheduled_days)
    assert lapse.lapses == 1 and lapse.scheduled_days == 1


def test_curve_and_validation():
    assert retrievability(0, 10) == 1.0
    assert retrievability(10, 10) == pytest.approx(0.9)
    assert next_interval(10.0) == 10 and next_interval(0) == 1 and next_interval(10_000) == 365
    with pytest.raises(ValueError):
        schedule_review(FSRSState(), 5)
