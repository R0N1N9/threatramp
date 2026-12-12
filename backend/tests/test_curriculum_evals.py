"""End-to-end pytest coverage for the full curriculum and 4-gate eval harness."""

from pathlib import Path

from evals.run_benchmarks import run_benchmarks


def test_full_curriculum_passes_all_benchmarks():
    report = run_benchmarks(Path("curriculum"), write_report=False)
    assert report["overall_passed"], f"Benchmark failures: {report}"
    assert report["counts"]["sigma_labs"] >= 6
    assert report["counts"]["yara_labs"] >= 6
    assert report["counts"]["pivot_labs"] >= 8
    assert report["counts"]["triage_drills"] >= 6
    assert report["counts"]["fsrs_cards"] >= 60
    for gate in report["gates"]:
        assert gate["passed"], f"Gate failed: {gate}"
