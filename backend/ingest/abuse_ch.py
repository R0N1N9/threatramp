"""Async connector for abuse.ch active malware & C2 ecosystem snapshot."""

from __future__ import annotations

from datetime import date
from typing import Any

import httpx

from backend.core.models import TimelineEvent
from backend.ingest.fixtures import OFFLINE_MALWARE_SHIFTS

FEODO_URL = "https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json"


async def fetch_malware_shifts(
    window_start: date,
    window_end: date,
    offline: bool = True,
) -> tuple[list[TimelineEvent], list[dict[str, Any]]]:
    """Fetch active malware family and C2 hosting trend summaries."""
    raw_shifts = list(OFFLINE_MALWARE_SHIFTS)

    if not offline:
        try:
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                resp = await client.get(FEODO_URL)
                if resp.status_code == 200 and isinstance(resp.json(), list):
                    active_count = len(resp.json())
                    if raw_shifts:
                        raw_shifts[0] = {
                            **raw_shifts[0],
                            "summary": f"{raw_shifts[0]['summary']} (Live Feodo tracker snapshot: {active_count} active C2 IPs tracked.)",
                        }
        except httpx.HTTPError:
            pass

    events: list[TimelineEvent] = []
    for row in raw_shifts:
        ev_date = date.fromisoformat(row["date_utc"])
        if not (window_start <= ev_date <= window_end):
            continue
        events.append(
            TimelineEvent(
                id=row["id"],
                title=f"Active Malware Shift: {row['family']}",
                date_utc=row["date_utc"],
                category=row["category"],
                source_type="abuse_ch",
                attack_ids=row.get("attack_ids", []),
                malware_families=[row["family"]],
                summary=row["summary"],
                why_it_matters=row["why_it_matters"],
                source_url=row["source_url"],
            )
        )

    events.sort(key=lambda e: e.date_utc, reverse=True)
    return events, raw_shifts
