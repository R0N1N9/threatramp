"""Unit tests for 14-month ingestion pipeline and 4-gate verifier."""

from datetime import date
from pathlib import Path

import pytest

from backend.core.models import (
    DiamondModelSummary,
    PivotEdge,
    PivotLab,
    PivotNode,
    TimelineEvent,
)
from backend.core.verifier import (
    check_gate_1_historical_and_canonical,
    check_gate_3_pivot_ground_truth,
    check_gate_4_provenance,
    compute_lookback_window,
)
from backend.ingest.pipeline import build_14m_delta


def test_lookback_window_14_months():
    start, end = compute_lookback_window(date(2026, 3, 1), 14)
    assert start == date(2025, 1, 1)
    assert end == date(2026, 3, 1)


@pytest.mark.asyncio
async def test_offline_pipeline_generates_verified_artifacts(tmp_path: Path):
    meta = await build_14m_delta(output_dir=tmp_path, lookback_months=14, offline=True)
    assert meta["total_events"] >= 20
    assert (tmp_path / "timeline.json").exists()
    assert (tmp_path / "kev_14m.json").exists()
    assert (tmp_path / "attack_delta.json").exists()
    assert (tmp_path / "malware_shifts.json").exists()


def test_gate_1_rejects_out_of_window_and_bad_cve():
    bad_event = TimelineEvent(
        id="bad-1",
        title="Fabricated Old Event",
        date_utc="2020-01-01",
        category="edge_vpn",
        source_type="cisa_kev",
        cve_ids=["CVE-FAKE-999"],
        attack_ids=["BAD-ID"],
        summary="Test",
        why_it_matters="Test",
        source_url="https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
    )
    res = check_gate_1_historical_and_canonical(
        [bad_event], window_start=date(2025, 1, 1), window_end=date(2026, 3, 1)
    )
    assert not res.passed
    assert res.failure_count == 3


def test_gate_3_rejects_unreachable_malicious_node():
    lab = PivotLab(
        id="pivot-broken",
        day=4,
        title="Broken Pivot",
        difficulty="senior",
        scenario="Test",
        seed_ioc_id="n1",
        nodes=[
            PivotNode(id="n1", type="ip", value="198.51.100.1", label="Seed", is_malicious=True),
            PivotNode(id="n2", type="domain", value="bad.example", label="Unreachable", is_malicious=True),
            PivotNode(id="n3", type="ip", value="8.8.8.8", label="Google DNS", is_decoy=True),
            PivotNode(id="n4", type="asn", value="AS64512", label="VPS ASN", is_malicious=False),
        ],
        edges=[
            PivotEdge(source="n1", target="n4", relation="hosted_on"),
            PivotEdge(source="n1", target="n3", relation="resolves_to"),
            PivotEdge(source="n4", target="n3", relation="routes"),
        ],
        expected_malicious_node_ids=["n1", "n2"],
        expected_decoy_node_ids=["n3"],
        expected_malware_family="TestMalware",
        expected_attack_ids=["T1071"],
        diamond_model=DiamondModelSummary(
            adversary="Cluster-1",
            capability="Loader",
            infrastructure="AS64512",
            victim="Enterprise",
        ),
        explanation="Test",
    )
    res = check_gate_3_pivot_ground_truth([lab])
    assert not res.passed
    assert any("unreachable" in err for err in res.errors)


def test_gate_4_rejects_untrusted_provenance():
    ev = TimelineEvent(
        id="ev-untrusted",
        title="Random Blog",
        date_utc="2025-06-01",
        category="edge_vpn",
        source_type="advisory",
        summary="Test",
        why_it_matters="Test",
        source_url="http://untrusted-blog.example.com/post",
    )
    res = check_gate_4_provenance([ev])
    assert not res.passed
