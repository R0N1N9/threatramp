"""Offline-safe deterministic benchmark & 4-gate verifier harness.

Usage:
    python -m evals.run_benchmarks --offline
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path

from backend.core.fsrs import FSRSState, next_interval, retrievability, schedule_review
from backend.core.models import (
    FSRSCard,
    PivotLab,
    SigmaLab,
    TimelineEvent,
    TriageDrill,
    YaraLab,
)
from backend.core.verifier import run_all_gates


def verify_fsrs_determinism() -> dict:
    """Verify FSRS-4.5 interval, stability, difficulty, and forgetting-curve invariants."""
    errors: list[str] = []
    # Reproducibility check
    s1 = schedule_review(FSRSState(), rating=3, elapsed_days=0)
    s1_repeat = schedule_review(FSRSState(), rating=3, elapsed_days=0)
    if s1 != s1_repeat:
        errors.append("FSRS initial Good review is non-deterministic")

    # Monotonic progression across consecutive Good ratings
    s2 = schedule_review(s1, rating=3, elapsed_days=s1.scheduled_days)
    s3 = schedule_review(s2, rating=3, elapsed_days=s2.scheduled_days)
    if not (s1.stability < s2.stability < s3.stability):
        errors.append("FSRS stability did not increase monotonically on Good reviews")
    if not (s1.scheduled_days < s2.scheduled_days < s3.scheduled_days):
        errors.append("FSRS scheduled_days did not increase monotonically on Good reviews")

    # Lapse decreases stability and resets interval to 1
    lapsed = schedule_review(s3, rating=1, elapsed_days=s3.scheduled_days)
    if lapsed.scheduled_days != 1 or lapsed.stability >= s3.stability:
        errors.append("FSRS lapse failed to reduce stability and reset interval to 1 day")

    # Retrievability check
    r0 = retrievability(0.0, s2.stability)
    r_at_s = retrievability(s2.stability, s2.stability)
    if r0 != 1.0 or not (0.85 <= r_at_s <= 0.95):
        errors.append(f"FSRS retrievability out of expected bounds: r0={r0}, r(S)={r_at_s}")

    if next_interval(10.0, 0.9) != 10:
        errors.append("FSRS next_interval(10.0, 0.9) did not equal 10")

    return {
        "passed": len(errors) == 0,
        "checks": 5,
        "errors": errors,
        "sample_trajectory": [
            {"rep": 1, "stability": s1.stability, "days": s1.scheduled_days},
            {"rep": 2, "stability": s2.stability, "days": s2.scheduled_days},
            {"rep": 3, "stability": s3.stability, "days": s3.scheduled_days},
            {"rep": 4, "rating": "Again", "stability": lapsed.stability, "days": lapsed.scheduled_days},
        ],
    }


def verify_triage_drills(drills: list[TriageDrill]) -> dict:
    errors: list[str] = []
    for d in drills:
        if len(d.items) < 6:
            errors.append(f"{d.id}: expected at least 6 triage items, got {len(d.items)}")
        priorities = {item.ground_truth_priority for item in d.items}
        if "P0" not in priorities or "Noise" not in priorities:
            errors.append(f"{d.id}: drill must include both P0 incidents and Noise decoys")
    return {
        "passed": len(errors) == 0,
        "drill_count": len(drills),
        "total_items": sum(len(d.items) for d in drills),
        "errors": errors,
    }


def run_benchmarks(curriculum_dir: Path, write_report: bool = True) -> dict:
    timeline_raw = json.loads((curriculum_dir / "timeline.json").read_text(encoding="utf-8"))
    kev_raw = json.loads((curriculum_dir / "kev_14m.json").read_text(encoding="utf-8"))
    atk_raw = json.loads((curriculum_dir / "attack_delta.json").read_text(encoding="utf-8"))

    events = [TimelineEvent(**e) for e in timeline_raw["events"]]
    sigma_labs = [
        SigmaLab(**x)
        for x in json.loads((curriculum_dir / "labs" / "sigma_labs.json").read_text(encoding="utf-8"))
    ]
    yara_labs = [
        YaraLab(**x)
        for x in json.loads((curriculum_dir / "labs" / "yara_labs.json").read_text(encoding="utf-8"))
    ]
    pivot_labs = [
        PivotLab(**x)
        for x in json.loads((curriculum_dir / "labs" / "pivot_labs.json").read_text(encoding="utf-8"))
    ]
    triage_drills = [
        TriageDrill(**x)
        for x in json.loads((curriculum_dir / "labs" / "triage_drills.json").read_text(encoding="utf-8"))
    ]
    fsrs_cards = [
        FSRSCard(**x)
        for x in json.loads((curriculum_dir / "decks" / "fsrs_cards.json").read_text(encoding="utf-8"))
    ]

    window_start = date.fromisoformat(timeline_raw["window_start_utc"])
    window_end = date.fromisoformat(timeline_raw["window_end_utc"])
    canonical_cves = set(kev_raw.get("canonical_cves", []))
    canonical_attack = set(atk_raw.get("canonical_attack_ids", []))

    gate_report = run_all_gates(
        events=events,
        sigma_labs=sigma_labs,
        yara_labs=yara_labs,
        pivot_labs=pivot_labs,
        cards=fsrs_cards,
        window_start=window_start,
        window_end=window_end,
        canonical_cves=canonical_cves,
        canonical_attack_ids=canonical_attack,
    )
    triage_check = verify_triage_drills(triage_drills)
    fsrs_check = verify_fsrs_determinism()

    # Minimum curriculum thresholds
    coverage_errors: list[str] = []
    if len(sigma_labs) + len(yara_labs) < 12:
        coverage_errors.append("Expected >= 12 Sigma/YARA labs")
    if len(pivot_labs) < 8:
        coverage_errors.append("Expected >= 8 Pivot labs")
    if len(triage_drills) < 6:
        coverage_errors.append("Expected >= 6 Triage drills")
    if len(fsrs_cards) < 60:
        coverage_errors.append("Expected >= 60 FSRS cards")

    overall_passed = (
        gate_report.all_passed
        and triage_check["passed"]
        and fsrs_check["passed"]
        and len(coverage_errors) == 0
    )

    summary = {
        "overall_passed": overall_passed,
        "window_start_utc": gate_report.window_start_utc,
        "window_end_utc": gate_report.window_end_utc,
        "generated_at_utc": gate_report.generated_at_utc,
        "counts": {
            "timeline_events": len(events),
            "sigma_labs": len(sigma_labs),
            "yara_labs": len(yara_labs),
            "pivot_labs": len(pivot_labs),
            "triage_drills": len(triage_drills),
            "fsrs_cards": len(fsrs_cards),
        },
        "gates": [g.model_dump() for g in gate_report.gates],
        "triage_eval": triage_check,
        "fsrs_eval": fsrs_check,
        "coverage_errors": coverage_errors,
    }

    if write_report:
        (curriculum_dir / "benchmarks_report.json").write_text(
            json.dumps(summary, indent=2) + "\n", encoding="utf-8"
        )

    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run ThreatRamp offline verification benchmarks")
    parser.add_argument("--curriculum-dir", type=Path, default=Path("curriculum"))
    parser.add_argument("--offline", action="store_true", help="Offline CI verification mode")
    args = parser.parse_args()

    report = run_benchmarks(args.curriculum_dir, write_report=True)
    print(json.dumps(report, indent=2))
    if not report["overall_passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
