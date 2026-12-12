"""Async connector for MITRE ATT&CK Enterprise (STIX 2.1) 14-month delta."""

from __future__ import annotations

from datetime import date
from typing import Any

import httpx

from backend.core.models import TimelineEvent
from backend.ingest.fixtures import OFFLINE_ATTACK_DELTA

MITRE_STIX_URL = (
    "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/"
    "enterprise-attack/enterprise-attack.json"
)

# Canonical ATT&CK Enterprise techniques referenced across ThreatRamp labs and feeds
BASELINE_CANONICAL_ATTACK_IDS: set[str] = {
    "T1021",
    "T1027",
    "T1047",
    "T1053",
    "T1055",
    "T1059",
    "T1068",
    "T1070",
    "T1071",
    "T1078",
    "T1082",
    "T1087",
    "T1105",
    "T1110",
    "T1133",
    "T1187",
    "T1189",
    "T1190",
    "T1204",
    "T1218",
    "T1219",
    "T1486",
    "T1505",
    "T1528",
    "T1542",
    "T1547",
    "T1548",
    "T1555",
    "T1556",
    "T1557",
    "T1562",
    "T1566",
    "T1567",
    "T1572",
    "T1620",
    "T1659",
    "T1665",
}


async def fetch_attack_delta(
    window_start: date,
    window_end: date,
    offline: bool = True,
    max_live_items: int = 20,
) -> tuple[list[TimelineEvent], set[str]]:
    """Fetch newly added or updated MITRE ATT&CK Enterprise techniques in the lookback window."""
    if offline:
        rows = OFFLINE_ATTACK_DELTA
        canonical = set(BASELINE_CANONICAL_ATTACK_IDS)
    else:
        rows, canonical = await _fetch_live_attack_stix(
            window_start, window_end, max_live_items
        )
        canonical |= BASELINE_CANONICAL_ATTACK_IDS

    events: list[TimelineEvent] = []
    for row in rows:
        ev_date = date.fromisoformat(row["date_utc"])
        canonical.add(row["attack_id"])
        if not (window_start <= ev_date <= window_end):
            continue
        events.append(
            TimelineEvent(
                id=row["id"],
                title=f"ATT&CK {row['attack_id']}: {row['name']}",
                date_utc=row["date_utc"],
                category="attack_update",
                source_type="mitre_attack",
                attack_ids=[row["attack_id"]],
                summary=row["summary"],
                why_it_matters=row["why_it_matters"],
                source_url=row["source_url"],
            )
        )

    events.sort(key=lambda e: e.date_utc, reverse=True)
    return events, canonical


async def _fetch_live_attack_stix(
    window_start: date, window_end: date, max_items: int
) -> tuple[list[dict[str, Any]], set[str]]:
    async with httpx.AsyncClient(timeout=30.0, follow_redirects=True) as client:
        resp = await client.get(MITRE_STIX_URL)
        resp.raise_for_status()
        objects = resp.json().get("objects", [])

    canonical: set[str] = set()
    rows: list[dict[str, Any]] = []
    for obj in objects:
        if obj.get("type") != "attack-pattern" or obj.get("revoked") or obj.get("x_mitre_deprecated"):
            continue
        ext_refs = obj.get("external_references", [])
        mitre_ref = next(
            (r for r in ext_refs if r.get("source_name") == "mitre-attack"), None
        )
        if not mitre_ref or "external_id" not in mitre_ref:
            continue
        tid = mitre_ref["external_id"]
        canonical.add(tid)
        modified_raw = obj.get("modified", "")[:10]
        if not modified_raw:
            continue
        try:
            mod_date = date.fromisoformat(modified_raw)
        except ValueError:
            continue
        if not (window_start <= mod_date <= window_end):
            continue
        # Focus on parent techniques for crisp high-signal delta summaries
        if "." in tid:
            continue
        desc = (obj.get("description") or "").split("\n")[0][:280]
        rows.append(
            {
                "id": f"atk-{tid.lower()}",
                "attack_id": tid,
                "name": obj.get("name", tid),
                "date_utc": modified_raw,
                "summary": desc,
                "why_it_matters": "Updated in MITRE ATT&CK Enterprise STIX 2.1 within the 14-month lookback window.",
                "source_url": mitre_ref.get(
                    "url", f"https://attack.mitre.org/techniques/{tid}/"
                ),
            }
        )

    rows.sort(key=lambda r: r["date_utc"], reverse=True)
    return rows[:max_items], canonical
