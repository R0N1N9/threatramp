"""Build the app's data from the committed feed snapshot plus the authored labs.

Offline and deterministic: the same snapshot always produces the same files.

Usage:
    python -m backend.build_curriculum
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any

from backend.briefing import build_briefing
from backend.core.models import TriageDrill
from backend.core.verifier import run_all_checks
from backend.curriculum_labs_detection import build_sigma_labs, build_yara_labs
from backend.curriculum_labs_pivot import build_pivot_labs
from backend.curriculum_triage_and_fsrs import build_fsrs_cards, build_triage_drills
from backend.evals_support import scheduler_check, triage_check
from backend.ingest.feeds import SNAPSHOT_PATH, load_snapshot

CVE_FIND_RE = re.compile(r"CVE-\d{4}-\d{4,}")


def authored_cve_ids() -> list[str]:
    """Every CVE mentioned anywhere in authored content (so the snapshot fetches its EPSS)."""
    blobs = [
        json.dumps([x.model_dump() for x in build()])
        for build in (build_sigma_labs, build_yara_labs, build_pivot_labs, build_triage_drills, build_fsrs_cards)
    ]
    return sorted(set(CVE_FIND_RE.findall(" ".join(blobs))))


def inject_feed_facts(drills: list[TriageDrill], snapshot: dict[str, Any]) -> list[TriageDrill]:
    """Drill items never carry hand-typed KEV or EPSS values; both come from the snapshot."""
    kev_ids = set(snapshot["kev"]["all_cve_ids"])
    epss = snapshot["epss"]
    for drill in drills:
        for item in drill.items:
            if item.cve_id:
                item.kev_listed = item.cve_id in kev_ids
                item.epss_score = epss.get(item.cve_id, {}).get("score")
            else:
                item.kev_listed = False
                item.epss_score = None
    return drills


EDGE_CASE_RULES: list[tuple[str, str]] = [
    ("yara", 'rule A {\n strings:\n  $u = "URLS=https://"\n condition:\n  $u\n}'),
    ("yara", 'rule A {\n strings:\n  $u = "URLS=https://" // trailing comment\n condition:\n  $u\n}'),
    ("yara", 'rule A {\n strings:\n  $h = { 4D 5A [0-4] ?? }\n condition:\n  $h\n}'),
    ("yara", 'rule A {\n strings:\n  $h = { 4D ZZ }\n condition:\n  $h\n}'),
    ("yara", 'rule A {\n strings:\n  $a = "COUNTER" fullword nocase\n condition:\n  #a >= 1 and filesize < 10MB\n}'),
    ("yara", 'rule A {\n strings:\n  $a = "x" xor\n condition:\n  $a\n}'),
    ("yara", 'rule A {\n condition:\n  filesize > 0\n}'),
    ("yara", 'rule A {\n strings:\n  $a = "x"\n condition:\n  $b\n}'),
    ("yara", "not a rule"),
    ("sigma", "detection:\n  sel:\n    CommandLine|contains: 'http'\n  condition: sel"),
    ("sigma", "detection:\n  sel:\n    CommandLine|base64offset|contains: 'a'\n  condition: sel"),
    ("sigma", "detection:\n  sel:\n    Image|endswith:\n      - '\\\\powershell.exe'\n      - '\\\\mshta.exe'\n  condition: 1 of sel*"),
    ("sigma", "detection:\n  keywords:\n    - ''\n  condition: keywords"),
    ("sigma", "detection:\n  sel:\n    Image: '*'\n  condition: sel and not missing"),
    ("sigma", "title: nothing here"),
]


def grader_vectors(sigma_labs: list, yara_labs: list) -> list[dict[str, Any]]:
    """Rules with their expected grades, so the browser grader can be tested against this one."""
    from backend.core.evaluators import evaluate_sigma_lab, evaluate_yara_lab

    vectors: list[dict[str, Any]] = []

    def add(kind: str, lab: Any, rule: str) -> None:
        res = evaluate_sigma_lab(lab, rule) if kind == "sigma" else evaluate_yara_lab(lab, rule)
        vectors.append(
            {
                "kind": kind,
                "lab_id": lab.id,
                "rule": rule,
                "valid": res.valid_syntax,
                "tp_matched": res.tp_matched,
                "fp_triggered": res.fp_triggered,
                "passed": res.passed,
            }
        )

    for kind, labs in (("sigma", sigma_labs), ("yara", yara_labs)):
        for lab in labs:
            add(kind, lab, lab.reference_rule)
            add(kind, lab, lab.starter_rule)
            for rule_kind, rule in EDGE_CASE_RULES:
                if rule_kind == kind:
                    add(kind, lab, rule)
    return vectors


def _write(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def build(curriculum_dir: Path = Path("curriculum"), snapshot_path: Path | None = None) -> dict[str, Any]:
    snapshot = load_snapshot(snapshot_path or curriculum_dir / "feeds" / "snapshot.json")
    sigma_labs, yara_labs, pivot_labs = build_sigma_labs(), build_yara_labs(), build_pivot_labs()
    drills = inject_feed_facts(build_triage_drills(), snapshot)
    cards = build_fsrs_cards()

    practised_cves: set[str] = set()
    practised_attack: set[str] = set()
    for lab in sigma_labs:
        practised_cves.update(lab.cve_ids)
        practised_attack.update(lab.attack_ids)
    for lab in yara_labs:
        practised_attack.update(lab.attack_ids)
    for lab in pivot_labs:
        practised_attack.update(lab.expected_attack_ids)
    for drill in drills:
        for item in drill.items:
            if item.cve_id:
                practised_cves.add(item.cve_id)

    briefing = build_briefing(snapshot, practised_cves, practised_attack)
    report = run_all_checks(snapshot, briefing, sigma_labs, yara_labs, pivot_labs, drills, cards)
    triage = triage_check(drills)
    scheduler = scheduler_check()

    meta = {
        "fetched_on": snapshot["fetched_on"],
        "coverage_start": snapshot["coverage_start"],
        "coverage_end": snapshot["coverage_end"],
        "sources": snapshot["sources"],
        "kev_total_entries": snapshot["kev"]["total_entries"],
        "attack_technique_count": len(snapshot["attack"]["techniques"]),
    }
    _write(curriculum_dir / "briefing.json", {**meta, "items": [i.model_dump(exclude_defaults=True) for i in briefing]})
    _write(curriculum_dir / "labs" / "sigma_labs.json", [x.model_dump() for x in sigma_labs])
    _write(curriculum_dir / "labs" / "yara_labs.json", [x.model_dump() for x in yara_labs])
    _write(curriculum_dir / "labs" / "pivot_labs.json", [x.model_dump() for x in pivot_labs])
    _write(curriculum_dir / "labs" / "triage_drills.json", [x.model_dump() for x in drills])
    _write(curriculum_dir / "labs" / "grader_vectors.json", grader_vectors(sigma_labs, yara_labs))
    _write(curriculum_dir / "decks" / "study_notes.json", [x.model_dump() for x in cards])

    summary = {
        "overall_passed": report.all_passed and triage["passed"] and scheduler["passed"],
        **meta,
        "counts": {
            "briefing_items": len(briefing),
            "kev_items": sum(i.kind == "kev" for i in briefing),
            "attack_items": sum(i.kind != "kev" for i in briefing),
            "sigma_labs": len(sigma_labs),
            "yara_labs": len(yara_labs),
            "pivot_labs": len(pivot_labs),
            "triage_drills": len(drills),
            "study_notes": len(cards),
        },
        "checks": [g.model_dump() for g in report.gates] + [triage, scheduler],
    }
    _write(curriculum_dir / "build_report.json", summary)
    return summary


def main() -> None:
    summary = build()
    for check in summary["checks"]:
        mark = "PASS" if check["passed"] else "FAIL"
        print(f"{mark}  {check['gate']}  ({check['checked_count']} checked, {check['failure_count']} failed)")
        for err in check["errors"][:40]:
            print(f"      - {err}")
    print(json.dumps(summary["counts"]))
    if not summary["overall_passed"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
