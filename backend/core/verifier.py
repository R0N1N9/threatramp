"""Build checks for ThreatRamp.

Check 1  Feed consistency: authored content agrees with the feed snapshot.
Check 2  Detection labs: solvable, and not solvable by the starter or a one-clause rule.
Check 3  Pivot labs: ground truth is reachable and decoys are disjoint.
Check 4  Links: every source link is HTTPS, on a known domain, and points at a page.

What these checks do NOT do: they cannot tell whether an authored scenario or study
note is a fair description of the real world. Feed items are trustworthy because they
are copied from the feeds; authored content is labelled as authored in the app.
"""

from __future__ import annotations

import re
from collections import deque
from datetime import date
from typing import Any
from urllib.parse import urlparse

import yaml

from backend.core.evaluators import evaluate_sigma_lab, evaluate_yara_lab
from backend.core.models import (
    BriefingItem,
    FSRSCard,
    GateCheckResult,
    PivotLab,
    SigmaLab,
    TriageDrill,
    VerificationReport,
    YaraLab,
)

CVE_RE = re.compile(r"^CVE-(1999|20\d{2})-\d{4,}$")
CVE_FIND_RE = re.compile(r"CVE-\d{4}-\d{4,}")
ATTACK_RE = re.compile(r"^T\d{4}(\.\d{3})?$")
ATTACK_FIND_RE = re.compile(r"\bT\d{4}(?:\.\d{3})?\b")

ALLOWED_LINK_DOMAINS: tuple[str, ...] = (
    "cisa.gov",
    "nvd.nist.gov",
    "attack.mitre.org",
    "first.org",
    "cve.org",
    "oasis-open.github.io",
)


def link_ok(url: str) -> bool:
    """HTTPS, allow-listed domain, and a real path (a bare homepage proves nothing)."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.netloc:
        return False
    host = parsed.netloc.lower().split(":")[0]
    if not any(host == d or host.endswith(f".{d}") for d in ALLOWED_LINK_DOMAINS):
        return False
    return len(parsed.path.strip("/")) > 0


def _result(gate: str, what: str, checked: int, errors: list[str]) -> GateCheckResult:
    return GateCheckResult(
        gate=gate,
        what=what,
        passed=not errors,
        checked_count=checked,
        failure_count=len(errors),
        errors=errors,
    )


def check_feed_consistency(
    snapshot: dict[str, Any],
    briefing: list[BriefingItem],
    sigma_labs: list[SigmaLab],
    yara_labs: list[YaraLab],
    pivot_labs: list[PivotLab],
    drills: list[TriageDrill],
    cards: list[FSRSCard],
) -> GateCheckResult:
    """Check 1: nothing in the app contradicts the feed snapshot."""
    errors: list[str] = []
    checked = 0
    kev_ids = set(snapshot["kev"]["all_cve_ids"])
    kev_entries = {e["cve"]: e for e in snapshot["kev"]["entries"]}
    epss = snapshot["epss"]
    techniques = snapshot["attack"]["techniques"]
    retired = snapshot["attack"]["retired_techniques"]
    new_attack = {o["attack_id"]: o for o in snapshot["attack"]["new_objects"]}
    start = date.fromisoformat(snapshot["coverage_start"])
    end = date.fromisoformat(snapshot["coverage_end"])

    def check_technique(owner: str, tid: str) -> None:
        if not ATTACK_RE.match(tid):
            errors.append(f"{owner}: malformed ATT&CK ID '{tid}'")
        elif tid in retired:
            hint = f" (replaced by {retired[tid]})" if retired[tid] else ""
            errors.append(f"{owner}: ATT&CK {tid} is revoked or deprecated{hint}")
        elif tid not in techniques:
            errors.append(f"{owner}: ATT&CK {tid} does not exist in ATT&CK v{snapshot['attack']['version']}")

    # Briefing items must be exact copies of feed records.
    for item in briefing:
        checked += 1
        if not (start <= date.fromisoformat(item.date) <= end):
            errors.append(f"{item.id}: date {item.date} outside snapshot coverage")
        if item.kind == "kev":
            src = kev_entries.get(item.cve or "")
            if src is None:
                errors.append(f"{item.id}: {item.cve} is not a KEV entry in the snapshot")
                continue
            if item.date != src["date_added"]:
                errors.append(f"{item.id}: date {item.date} != KEV dateAdded {src['date_added']}")
            if item.ransomware != src["ransomware"] or item.cwes != src["cwes"]:
                errors.append(f"{item.id}: ransomware flag or CWE list differs from KEV")
            want = epss.get(item.cve or "", {}).get("score")
            if item.epss != want:
                errors.append(f"{item.id}: EPSS {item.epss} != snapshot {want}")
        else:
            src = new_attack.get(item.attack_id or "")
            if src is None:
                errors.append(f"{item.id}: {item.attack_id} is not a new ATT&CK object in the snapshot")
            elif item.date != src["created"] or src["name"] not in item.title:
                errors.append(f"{item.id}: name or date differs from ATT&CK")

    # Authored content: every ID it cites must be real and current.
    authored: list[tuple[str, list[str], list[str], str]] = []
    for lab in sigma_labs:
        authored.append((lab.id, lab.cve_ids, lab.attack_ids, f"{lab.scenario} {lab.explanation}"))
    for lab in yara_labs:
        authored.append((lab.id, [], lab.attack_ids, f"{lab.scenario} {lab.explanation}"))
    for lab in pivot_labs:
        authored.append((lab.id, [], lab.expected_attack_ids, f"{lab.scenario} {lab.explanation}"))
    for card in cards:
        authored.append((card.id, card.cve_ids, card.attack_ids, f"{card.front} {card.back}"))
    for drill in drills:
        for it in drill.items:
            authored.append(
                (it.id, [it.cve_id] if it.cve_id else [], it.attack_ids, f"{it.title} {it.summary} {it.rationale}")
            )
            # Feed facts shown on a drill item must equal the snapshot.
            if it.cve_id:
                if it.kev_listed != (it.cve_id in kev_ids):
                    errors.append(f"{it.id}: kev_listed={it.kev_listed} but KEV says {it.cve_id in kev_ids}")
                want = epss.get(it.cve_id, {}).get("score")
                if it.epss_score != want:
                    errors.append(f"{it.id}: EPSS {it.epss_score} != snapshot {want}")
                if "KEV" in f"{it.title} {it.rationale}" and it.cve_id not in kev_ids:
                    errors.append(f"{it.id}: text calls {it.cve_id} a KEV entry but it is not in KEV")
            elif it.kev_listed or it.epss_score is not None:
                errors.append(f"{it.id}: KEV/EPSS shown without a CVE")

    for owner, cves, tids, text in authored:
        checked += 1
        for cve in {*cves, *CVE_FIND_RE.findall(text)}:
            if not CVE_RE.match(cve):
                errors.append(f"{owner}: malformed CVE '{cve}'")
            elif cve not in epss and cve not in kev_ids:
                errors.append(f"{owner}: {cve} is unknown to both KEV and EPSS")
        for tid in {*tids, *ATTACK_FIND_RE.findall(text)}:
            check_technique(owner, tid)

    return _result(
        "Feed consistency",
        "Briefing items are exact copies of feed records, and every CVE, KEV flag, EPSS score "
        "and ATT&CK ID used in labs, drills and study notes matches the feed snapshot.",
        checked,
        errors,
    )


def _single_clause_rules(reference_rule: str) -> list[str]:
    """One rule per field clause of the reference rule: the obvious lazy shortcuts."""
    try:
        parsed = yaml.safe_load(reference_rule)
    except yaml.YAMLError:
        return []
    detection = (parsed or {}).get("detection", {})
    rules: list[str] = []
    for name, sel in detection.items():
        if name == "condition" or name.lower().startswith(("filter", "exclude", "fp")):
            continue
        blocks = sel if isinstance(sel, list) else [sel]
        for block in blocks:
            if not isinstance(block, dict):
                continue
            for key, value in block.items():
                rules.append(yaml.safe_dump({"detection": {"only": {key: value}, "condition": "only"}}))
    return rules


def check_detection_labs(sigma_labs: list[SigmaLab], yara_labs: list[YaraLab]) -> GateCheckResult:
    """Check 2: each lab is solvable, and neither the starter nor a lazy shortcut passes."""
    errors: list[str] = []
    for lab in sigma_labs:
        ref = evaluate_sigma_lab(lab)
        if not ref.passed:
            errors.append(f"{lab.id}: reference rule does not pass ({ref.syntax_error or 'TP/FP mismatch'})")
        if evaluate_sigma_lab(lab, rule_yaml=lab.starter_rule).passed:
            errors.append(f"{lab.id}: starter rule already passes; nothing to solve")
        for rule in _single_clause_rules(lab.reference_rule):
            if evaluate_sigma_lab(lab, rule_yaml=rule).passed:
                clause = rule.split("only:")[1].split("condition")[0].strip() if "only:" in rule else rule
                errors.append(f"{lab.id}: a one-clause rule passes, benign fixtures too weak ({clause[:70]})")
    for lab in yara_labs:
        ref = evaluate_yara_lab(lab)
        if not ref.passed:
            errors.append(f"{lab.id}: reference rule does not pass ({ref.syntax_error or 'TP/FP mismatch'})")
        if evaluate_yara_lab(lab, rule_text=lab.starter_rule).passed:
            errors.append(f"{lab.id}: starter rule already passes; nothing to solve")
    return _result(
        "Detection labs",
        "Each reference rule catches every malicious fixture with no false positives; the starter "
        "rule fails; and for Sigma labs no single clause of the reference passes on its own.",
        len(sigma_labs) + len(yara_labs),
        errors,
    )


def check_pivot_labs(pivot_labs: list[PivotLab]) -> GateCheckResult:
    """Check 3: malicious nodes are reachable from the seed; decoys are flagged and disjoint."""
    errors: list[str] = []
    for lab in pivot_labs:
        node_map = {n.id: n for n in lab.nodes}
        if lab.seed_ioc_id not in node_map:
            errors.append(f"{lab.id}: seed '{lab.seed_ioc_id}' missing from nodes")
            continue
        adj: dict[str, set[str]] = {n.id: set() for n in lab.nodes}
        for edge in lab.edges:
            if edge.source not in node_map or edge.target not in node_map:
                errors.append(f"{lab.id}: edge ({edge.source} -> {edge.target}) references unknown node")
                continue
            adj[edge.source].add(edge.target)
            adj[edge.target].add(edge.source)
        visited = {lab.seed_ioc_id}
        queue: deque[str] = deque([lab.seed_ioc_id])
        while queue:
            for nxt in adj[queue.popleft()]:
                if nxt not in visited:
                    visited.add(nxt)
                    queue.append(nxt)

        mal_set, decoy_set = set(lab.expected_malicious_node_ids), set(lab.expected_decoy_node_ids)
        for mal_id in mal_set:
            if mal_id not in node_map:
                errors.append(f"{lab.id}: malicious node '{mal_id}' not found")
            elif mal_id not in visited:
                errors.append(f"{lab.id}: malicious node '{mal_id}' unreachable from seed")
            elif not node_map[mal_id].is_malicious:
                errors.append(f"{lab.id}: node '{mal_id}' expected malicious but not flagged")
        if mal_set & decoy_set:
            errors.append(f"{lab.id}: nodes both malicious and decoy: {sorted(mal_set & decoy_set)}")
        if not decoy_set:
            errors.append(f"{lab.id}: needs at least one benign decoy")
        for dec_id in decoy_set:
            if dec_id not in node_map:
                errors.append(f"{lab.id}: decoy node '{dec_id}' not found")
            elif not node_map[dec_id].is_decoy:
                errors.append(f"{lab.id}: node '{dec_id}' expected decoy but not flagged")
        for node in lab.nodes:
            if node.is_malicious != (node.id in mal_set) or node.is_decoy != (node.id in decoy_set):
                errors.append(f"{lab.id}: node '{node.id}' flags disagree with the expected lists")
    return _result(
        "Pivot labs",
        "Every malicious node can be reached from the seed indicator, every lab has at least one "
        "benign decoy, and node flags agree with the answer key.",
        len(pivot_labs),
        errors,
    )


def check_links(briefing: list[BriefingItem], cards: list[FSRSCard]) -> GateCheckResult:
    """Check 4: source links point at a specific page on a known domain."""
    errors: list[str] = []
    checked = 0
    for item in briefing:
        checked += 1
        if not link_ok(item.source_url):
            errors.append(f"{item.id}: source link '{item.source_url}' is not a specific allow-listed page")
    for card in cards:
        if card.source_url is None:
            continue
        checked += 1
        if not link_ok(card.source_url):
            errors.append(f"{card.id}: source link '{card.source_url}' is not a specific allow-listed page")
    return _result(
        "Source links",
        "Every source link is HTTPS, on a known primary-source domain, and points at a specific "
        "page rather than a homepage. Links are not fetched, so a page can still move.",
        checked,
        errors,
    )


def run_all_checks(
    snapshot: dict[str, Any],
    briefing: list[BriefingItem],
    sigma_labs: list[SigmaLab],
    yara_labs: list[YaraLab],
    pivot_labs: list[PivotLab],
    drills: list[TriageDrill],
    cards: list[FSRSCard],
) -> VerificationReport:
    gates = [
        check_feed_consistency(snapshot, briefing, sigma_labs, yara_labs, pivot_labs, drills, cards),
        check_detection_labs(sigma_labs, yara_labs),
        check_pivot_labs(pivot_labs),
        check_links(briefing, cards),
    ]
    return VerificationReport(all_passed=all(g.passed for g in gates), gates=gates)
