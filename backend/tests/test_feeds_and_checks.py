import copy
import json
from datetime import date
from pathlib import Path

from backend.briefing import build_briefing, kev_theme
from backend.build_curriculum import build, inject_feed_facts
from backend.core.verifier import (
    check_detection_labs,
    check_feed_consistency,
    check_links,
    check_pivot_labs,
    link_ok,
)
from backend.curriculum_labs_detection import build_sigma_labs, build_yara_labs
from backend.curriculum_labs_pivot import build_pivot_labs
from backend.curriculum_triage_and_fsrs import build_fsrs_cards, build_triage_drills
from backend.ingest.feeds import (
    clean_attack_text,
    compare_snapshots,
    load_snapshot,
    months_before,
    reduce_attack,
    reduce_kev,
)

SNAPSHOT = load_snapshot()


def _consistency(snapshot=SNAPSHOT, drills=None, cards=None, briefing=None):
    drills = drills or inject_feed_facts(build_triage_drills(), snapshot)
    return check_feed_consistency(
        snapshot,
        briefing if briefing is not None else build_briefing(snapshot),
        build_sigma_labs(),
        build_yara_labs(),
        build_pivot_labs(),
        drills,
        cards or build_fsrs_cards(),
    )


def test_full_build_passes_and_is_deterministic(tmp_path: Path):
    first = build(tmp_path, Path("curriculum/feeds/snapshot.json"))
    assert first["overall_passed"], [c for c in first["checks"] if not c["passed"]]
    before = (tmp_path / "briefing.json").read_text()
    build(tmp_path, Path("curriculum/feeds/snapshot.json"))
    assert (tmp_path / "briefing.json").read_text() == before
    assert first["counts"]["kev_items"] == len(SNAPSHOT["kev"]["entries"])


def test_committed_build_matches_snapshot(tmp_path: Path):
    build(tmp_path, Path("curriculum/feeds/snapshot.json"))
    for name in ("briefing.json", "labs/triage_drills.json", "build_report.json"):
        assert (tmp_path / name).read_text() == Path("curriculum", name).read_text(), (
            f"curriculum/{name} is stale: run python -m backend.build_curriculum"
        )


def test_months_before_handles_month_ends():
    assert months_before(date(2026, 3, 31), 1) == date(2026, 2, 28)
    assert months_before(date(2026, 12, 12), 14) == date(2025, 10, 12)
    assert months_before(date(2024, 3, 31), 1) == date(2024, 2, 29)
    assert months_before(date(2026, 1, 15), 24) == date(2024, 1, 15)


def test_reduce_kev_rejects_truncated_feed_and_filters_by_floor():
    try:
        reduce_kev({"vulnerabilities": []}, date(2025, 1, 1))
        raise AssertionError("expected a truncated-feed error")
    except ValueError:
        pass
    row = {
        "cveID": "CVE-2025-0001", "vendorProject": "V", "product": "P", "vulnerabilityName": "N",
        "dateAdded": "2025-06-01", "shortDescription": "D", "knownRansomwareCampaignUse": "Known",
        "cwes": ["CWE-79", "NVD-CWE-noinfo"],
    }
    old = {**row, "cveID": "CVE-2020-0001", "dateAdded": "2020-01-01"}
    out = reduce_kev({"vulnerabilities": [row] + [old] * 1000}, date(2025, 1, 1))
    assert [e["cve"] for e in out["entries"]] == ["CVE-2025-0001"]
    assert out["entries"][0]["ransomware"] is True and out["entries"][0]["cwes"] == ["CWE-79"]
    assert "CVE-2020-0001" in out["all_cve_ids"]


def test_reduce_attack_tracks_retired_techniques():
    def tech(i, ext, name, **extra):
        return {
            "type": "attack-pattern", "id": f"attack-pattern--{i}", "name": name,
            "created": "2026-01-01T00:00:00Z", "modified": "2026-01-02T00:00:00Z",
            "external_references": [{"source_name": "mitre-attack", "external_id": ext, "url": f"https://attack.mitre.org/techniques/{ext}"}],
            "kill_chain_phases": [{"kill_chain_name": "mitre-attack", "phase_name": "execution"}],
            "description": "Does [things](https://x) (Citation: Y).", **extra,
        }
    objs = [tech(i, f"T{2000 + i}", f"Tech {i}") for i in range(400)]
    objs.append(tech(900, "T9000", "Old", revoked=True))
    objs.append({"type": "relationship", "id": "relationship--1", "relationship_type": "revoked-by", "source_ref": "attack-pattern--900", "target_ref": "attack-pattern--1"})
    out = reduce_attack({"objects": objs}, date(2025, 1, 1))
    assert out["retired_techniques"] == {"T9000": "T2001"}
    assert "T9000" not in out["techniques"] and out["new_objects"][0]["description"] == "Does things ."


def test_clean_attack_text():
    assert clean_attack_text("See [APT1](https://a.b/c) now (Citation: Foo Bar).") == "See APT1 now ."


def test_theme_sorting():
    assert kev_theme("Cisco", "IOS and IOS XE") == "edge_network"
    assert kev_theme("Cisco", "Identity Services Engine") == "identity_access"
    assert kev_theme("SmarterTools", "SmarterMail") == "servers_apps"
    assert kev_theme("Microsoft", "Windows") == "endpoint_os"


def test_consistency_catches_a_cve_wrongly_shown_as_kev():
    drills = inject_feed_facts(build_triage_drills(), SNAPSHOT)
    item = next(i for d in drills for i in d.items if i.cve_id == "CVE-2025-29927")
    assert item.kev_listed is False  # the feed, not the author, decides
    item.kev_listed = True
    result = _consistency(drills=drills)
    assert not result.passed and any("CVE-2025-29927" in e or item.id in e for e in result.errors)


def test_consistency_catches_wrong_epss_and_retired_technique():
    drills = inject_feed_facts(build_triage_drills(), SNAPSHOT)
    item = next(i for d in drills for i in d.items if i.cve_id)
    item.epss_score = 0.5
    assert any("EPSS" in e for e in _consistency(drills=drills).errors)

    retired = next(iter(SNAPSHOT["attack"]["retired_techniques"]))
    cards = build_fsrs_cards()
    cards[0].attack_ids = [retired]
    assert any("revoked or deprecated" in e for e in _consistency(cards=cards).errors)
    cards[0].attack_ids = ["T9999"]
    assert any("does not exist" in e for e in _consistency(cards=cards).errors)


def test_consistency_catches_edited_briefing_item():
    briefing = build_briefing(SNAPSHOT)
    kev = next(i for i in briefing if i.kind == "kev")
    kev.date = "2025-01-01" if kev.date != "2025-01-01" else "2025-01-02"
    assert any("dateAdded" in e for e in _consistency(briefing=briefing).errors)


def test_compare_snapshots_reports_drift():
    live = copy.deepcopy(SNAPSHOT)
    assert compare_snapshots(SNAPSHOT, live) == []
    live["kev"]["entries"][0]["date_added"] = "1999-01-01"
    tid = next(iter(live["attack"]["techniques"]))
    del live["attack"]["techniques"][tid]
    problems = compare_snapshots(SNAPSHOT, live)
    assert len(problems) == 2 and any(tid in p for p in problems)


def test_links_must_be_specific_pages():
    assert link_ok("https://attack.mitre.org/techniques/T1190/")
    assert not link_ok("https://thedfirreport.com/")
    assert not link_ok("https://www.cisa.gov/")
    assert not link_ok("http://nvd.nist.gov/vuln/detail/CVE-2025-0282")
    assert not link_ok("https://evil.example/cisa.gov/x")
    assert check_links(build_briefing(SNAPSHOT), build_fsrs_cards()).passed


def test_detection_labs_reject_a_solved_starter():
    labs = build_sigma_labs()
    assert check_detection_labs(labs, build_yara_labs()).passed
    labs[0].starter_rule = labs[0].reference_rule
    assert not check_detection_labs(labs, []).passed


def test_pivot_check_rejects_unreachable_and_mismatched_nodes():
    labs = build_pivot_labs()
    assert check_pivot_labs(labs).passed
    lab = labs[0]
    target = lab.expected_malicious_node_ids[-1]
    lab.edges = [e for e in lab.edges if target not in (e.source, e.target)]
    assert any("unreachable" in e for e in check_pivot_labs([lab]).errors)
    lab2 = build_pivot_labs()[1]
    lab2.nodes[-1].is_malicious = not lab2.nodes[-1].is_malicious
    assert any("disagree" in e for e in check_pivot_labs([lab2]).errors)


def test_grader_vectors_cover_every_lab():
    vectors = json.loads(Path("curriculum/labs/grader_vectors.json").read_text())
    labs = {v["lab_id"] for v in vectors}
    assert len(labs) == 12
    assert all(v["passed"] for v in vectors[:1])
