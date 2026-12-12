"""4 Deterministic Verification Gates for ThreatRamp.

Gate 1: Historical Date-Window & Canonical ID Gate
Gate 2: Lab Solvability & Non-Triviality Gate
Gate 3: Pivot-Lab Ground-Truth Gate
Gate 4: Provenance Gate
"""

from __future__ import annotations

import re
from collections import deque
from datetime import date, timedelta
from urllib.parse import urlparse

from backend.core.evaluators import evaluate_sigma_lab, evaluate_yara_lab
from backend.core.models import (
    FSRSCard,
    GateCheckResult,
    PivotLab,
    SigmaLab,
    TimelineEvent,
    VerificationReport,
    YaraLab,
)

CVE_RE = re.compile(r"^CVE-(1999|20\d{2})-\d{4,}$")
CWE_RE = re.compile(r"^CWE-\d{1,5}$")
ATTACK_RE = re.compile(r"^T\d{4}(\.\d{3})?$")

ALLOWED_PROVENANCE_DOMAINS: tuple[str, ...] = (
    "cisa.gov",
    "nvd.nist.gov",
    "attack.mitre.org",
    "mitre.org",
    "abuse.ch",
    "threatfox.abuse.ch",
    "bazaar.abuse.ch",
    "urlhaus.abuse.ch",
    "feodotracker.abuse.ch",
    "first.org",
    "thedfirreport.com",
    "blog.talosintelligence.com",
    "talosintelligence.com",
    "unit42.paloaltonetworks.com",
    "isc.sans.edu",
    "cve.org",
    "oasis-open.github.io",
)

# Naive overbroad rules used by Gate 2 to ensure benign fixtures catch trivial rules.
NAIVE_SIGMA_RULE = """
title: Naive Overbroad Rule
logsource:
  category: process_creation
detection:
  selection:
    - ""
  condition: selection
"""

NAIVE_YARA_RULE = """
rule Naive_Overbroad_Rule {
    condition:
        filesize > 0
}
"""


def compute_lookback_window(
    reference_date: date, lookback_months: int = 14
) -> tuple[date, date]:
    """Compute [window_start, reference_date] for an N-month rolling lookback."""
    year = reference_date.year
    month = reference_date.month - lookback_months
    while month <= 0:
        month += 12
        year -= 1
    # Clamp day to valid calendar day in target month
    day = min(reference_date.day, 28)
    start = date(year, month, day)
    return start, reference_date


def _domain_allowed(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        return False
    host = parsed.netloc.lower().split(":")[0]
    return any(
        host == allowed or host.endswith(f".{allowed}")
        for allowed in ALLOWED_PROVENANCE_DOMAINS
    )


def check_gate_1_historical_and_canonical(
    events: list[TimelineEvent],
    window_start: date,
    window_end: date,
    canonical_cves: set[str] | None = None,
    canonical_attack_ids: set[str] | None = None,
) -> GateCheckResult:
    """Gate 1: Every CVE, CWE, ATT&CK ID and UTC date must be canonical and in-window."""
    errors: list[str] = []
    # Allow 1-day UTC boundary tolerance on end date
    max_date = window_end + timedelta(days=1)

    for ev in events:
        ev_date = date.fromisoformat(ev.date_utc)
        if not (window_start <= ev_date <= max_date):
            errors.append(
                f"{ev.id}: date_utc {ev.date_utc} outside [{window_start.isoformat()}, {window_end.isoformat()}]"
            )
        for cve in ev.cve_ids:
            if not CVE_RE.match(cve):
                errors.append(f"{ev.id}: invalid CVE format '{cve}'")
            elif canonical_cves is not None and cve not in canonical_cves:
                errors.append(f"{ev.id}: CVE '{cve}' not found in official feed registry")
        for cwe in ev.cwe_ids:
            if not CWE_RE.match(cwe):
                errors.append(f"{ev.id}: invalid CWE format '{cwe}'")
        for tid in ev.attack_ids:
            if not ATTACK_RE.match(tid):
                errors.append(f"{ev.id}: invalid ATT&CK ID format '{tid}'")
            elif canonical_attack_ids is not None and tid not in canonical_attack_ids:
                errors.append(f"{ev.id}: ATT&CK ID '{tid}' not in official STIX registry")

    return GateCheckResult(
        gate="Gate 1: Historical Date-Window & Canonical ID Gate",
        passed=len(errors) == 0,
        checked_count=len(events),
        failure_count=len(errors),
        errors=errors,
    )


def check_gate_2_lab_solvability(
    sigma_labs: list[SigmaLab],
    yara_labs: list[YaraLab],
) -> GateCheckResult:
    """Gate 2: Reference rules must achieve 100% TP, 0% FP; naive rules must trigger FP."""
    errors: list[str] = []
    checked = 0

    for lab in sigma_labs:
        checked += 1
        ref_eval = evaluate_sigma_lab(lab)
        if not ref_eval.valid_syntax:
            errors.append(f"{lab.id}: reference Sigma rule syntax error: {ref_eval.syntax_error}")
            continue
        if ref_eval.tp_matched != ref_eval.tp_total:
            errors.append(
                f"{lab.id}: reference Sigma rule missed TPs ({ref_eval.tp_matched}/{ref_eval.tp_total})"
            )
        if ref_eval.fp_triggered > 0:
            errors.append(
                f"{lab.id}: reference Sigma rule triggered {ref_eval.fp_triggered} benign FPs"
            )
        naive_eval = evaluate_sigma_lab(lab, rule_yaml=NAIVE_SIGMA_RULE)
        if naive_eval.fp_triggered == 0:
            errors.append(f"{lab.id}: naive overbroad Sigma rule did not trigger any benign FPs")

    for lab in yara_labs:
        checked += 1
        ref_eval = evaluate_yara_lab(lab)
        if not ref_eval.valid_syntax:
            errors.append(f"{lab.id}: reference YARA rule syntax error: {ref_eval.syntax_error}")
            continue
        if ref_eval.tp_matched != ref_eval.tp_total:
            errors.append(
                f"{lab.id}: reference YARA rule missed TPs ({ref_eval.tp_matched}/{ref_eval.tp_total})"
            )
        if ref_eval.fp_triggered > 0:
            errors.append(
                f"{lab.id}: reference YARA rule triggered {ref_eval.fp_triggered} benign FPs"
            )
        naive_eval = evaluate_yara_lab(lab, rule_text=NAIVE_YARA_RULE)
        if naive_eval.fp_triggered == 0:
            errors.append(f"{lab.id}: naive overbroad YARA rule did not trigger any benign FPs")

    return GateCheckResult(
        gate="Gate 2: Lab Solvability & Non-Triviality Gate",
        passed=len(errors) == 0,
        checked_count=checked,
        failure_count=len(errors),
        errors=errors,
    )


def check_gate_3_pivot_ground_truth(pivot_labs: list[PivotLab]) -> GateCheckResult:
    """Gate 3: Pivot paths must be deterministically reachable from seed with disjoint benign decoys."""
    errors: list[str] = []

    for lab in pivot_labs:
        node_map = {n.id: n for n in lab.nodes}
        if lab.seed_ioc_id not in node_map:
            errors.append(f"{lab.id}: seed_ioc_id '{lab.seed_ioc_id}' missing from nodes")
            continue

        # Build undirected adjacency for pivoting traversal
        adj: dict[str, set[str]] = {n.id: set() for n in lab.nodes}
        for edge in lab.edges:
            if edge.source not in node_map or edge.target not in node_map:
                errors.append(
                    f"{lab.id}: edge ({edge.source} -> {edge.target}) references unknown node"
                )
                continue
            adj[edge.source].add(edge.target)
            adj[edge.target].add(edge.source)

        # BFS from seed_ioc_id
        visited: set[str] = {lab.seed_ioc_id}
        q: deque[str] = deque([lab.seed_ioc_id])
        while q:
            curr = q.popleft()
            for nxt in adj[curr]:
                if nxt not in visited:
                    visited.add(nxt)
                    q.append(nxt)

        for mal_id in lab.expected_malicious_node_ids:
            if mal_id not in node_map:
                errors.append(f"{lab.id}: expected malicious node '{mal_id}' not found")
            elif mal_id not in visited:
                errors.append(f"{lab.id}: malicious node '{mal_id}' unreachable from seed")
            elif not node_map[mal_id].is_malicious:
                errors.append(f"{lab.id}: expected malicious node '{mal_id}' not flagged is_malicious")

        decoy_set = set(lab.expected_decoy_node_ids)
        mal_set = set(lab.expected_malicious_node_ids)
        overlap = decoy_set & mal_set
        if overlap:
            errors.append(f"{lab.id}: nodes cannot be both malicious and decoy: {sorted(overlap)}")

        if not decoy_set:
            errors.append(f"{lab.id}: must contain at least one benign decoy")
        for dec_id in decoy_set:
            if dec_id not in node_map:
                errors.append(f"{lab.id}: decoy node '{dec_id}' not found")
            elif not node_map[dec_id].is_decoy:
                errors.append(f"{lab.id}: decoy node '{dec_id}' not flagged is_decoy")

        for tid in lab.expected_attack_ids:
            if not ATTACK_RE.match(tid):
                errors.append(f"{lab.id}: invalid ATT&CK ID '{tid}'")

    return GateCheckResult(
        gate="Gate 3: Pivot-Lab Ground-Truth Gate",
        passed=len(errors) == 0,
        checked_count=len(pivot_labs),
        failure_count=len(errors),
        errors=errors,
    )


def check_gate_4_provenance(
    events: list[TimelineEvent],
    cards: list[FSRSCard] | None = None,
) -> GateCheckResult:
    """Gate 4: Every timeline card and FSRS card must link to an official HTTPS primary source."""
    errors: list[str] = []
    checked = 0

    for ev in events:
        checked += 1
        if not _domain_allowed(ev.source_url):
            errors.append(
                f"{ev.id}: source_url '{ev.source_url}' is not an allowlisted official HTTPS domain"
            )

    for card in cards or []:
        checked += 1
        if not _domain_allowed(card.source_url):
            errors.append(
                f"{card.id}: source_url '{card.source_url}' is not an allowlisted official HTTPS domain"
            )

    return GateCheckResult(
        gate="Gate 4: Provenance Gate",
        passed=len(errors) == 0,
        checked_count=checked,
        failure_count=len(errors),
        errors=errors,
    )


def run_all_gates(
    events: list[TimelineEvent],
    sigma_labs: list[SigmaLab],
    yara_labs: list[YaraLab],
    pivot_labs: list[PivotLab],
    cards: list[FSRSCard],
    window_start: date,
    window_end: date,
    canonical_cves: set[str] | None = None,
    canonical_attack_ids: set[str] | None = None,
) -> VerificationReport:
    """Execute all 4 deterministic verification gates and return a structured report."""
    gates = [
        check_gate_1_historical_and_canonical(
            events,
            window_start=window_start,
            window_end=window_end,
            canonical_cves=canonical_cves,
            canonical_attack_ids=canonical_attack_ids,
        ),
        check_gate_2_lab_solvability(sigma_labs, yara_labs),
        check_gate_3_pivot_ground_truth(pivot_labs),
        check_gate_4_provenance(events, cards),
    ]
    return VerificationReport(
        window_start_utc=window_start.isoformat(),
        window_end_utc=window_end.isoformat(),
        all_passed=all(g.passed for g in gates),
        gates=gates,
    )
