"""Structural checks on triage drills and the review scheduler."""

from __future__ import annotations

from backend.core.fsrs import FSRSState, next_interval, retrievability, schedule_review
from backend.core.models import TriageDrill


def triage_check(drills: list[TriageDrill]) -> dict:
    errors: list[str] = []
    for d in drills:
        priorities = {item.ground_truth_priority for item in d.items}
        if "P0" not in priorities or "Noise" not in priorities:
            errors.append(f"{d.id}: needs at least one P0 and one Noise item")
        for item in d.items:
            if len(set(item.ground_truth_actions)) != len(item.ground_truth_actions):
                errors.append(f"{item.id}: duplicate actions in the answer key")
    return {
        "gate": "Triage drills",
        "what": "Every drill mixes real incidents with noise, and each answer key is well formed.",
        "passed": not errors,
        "checked_count": sum(len(d.items) for d in drills),
        "failure_count": len(errors),
        "errors": errors,
    }


def scheduler_check() -> dict:
    errors: list[str] = []
    s1 = schedule_review(FSRSState(), rating=3)
    s2 = schedule_review(s1, rating=3, elapsed_days=s1.scheduled_days)
    s3 = schedule_review(s2, rating=3, elapsed_days=s2.scheduled_days)
    if not (s1.stability < s2.stability < s3.stability):
        errors.append("stability does not grow across on-time Good reviews")
    if not (s1.scheduled_days < s2.scheduled_days < s3.scheduled_days):
        errors.append("intervals do not grow across on-time Good reviews")
    lapsed = schedule_review(s3, rating=1, elapsed_days=s3.scheduled_days)
    if lapsed.scheduled_days != 1 or lapsed.stability >= s3.stability:
        errors.append("a lapse does not cut stability and reset the interval")
    if retrievability(0.0, 5.0) != 1.0 or abs(retrievability(5.0, 5.0) - 0.9) > 1e-9:
        errors.append("retrievability is not 100% at day 0 and 90% at t = stability")
    if next_interval(10.0, 0.9) != 10:
        errors.append("interval at 90% target retention should equal stability")
    return {
        "gate": "Review scheduler",
        "what": "The FSRS-4.5 scheduler grows intervals on recall, cuts them on a lapse, and "
        "schedules at 90% predicted recall.",
        "passed": not errors,
        "checked_count": 5,
        "failure_count": len(errors),
        "errors": errors,
    }
