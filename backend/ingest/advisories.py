"""Async RSS/Atom connector for CISA, DFIR Report, Talos, Unit 42, and SANS ISC advisories."""

from __future__ import annotations

from datetime import date, datetime
from email.utils import parsedate_to_datetime
import re

import feedparser
import httpx

from backend.core.models import TimelineEvent
from backend.ingest.fixtures import OFFLINE_ADVISORIES

ADVISORY_FEEDS: list[tuple[str, str]] = [
    ("CISA Advisories", "https://www.cisa.gov/cybersecurity-advisories/all.xml"),
    ("SANS ISC", "https://isc.sans.edu/rssfeed_full.xml"),
]

CVE_FIND_RE = re.compile(r"CVE-20\d{2}-\d{4,}")


async def fetch_advisories(
    window_start: date,
    window_end: date,
    offline: bool = True,
    max_live_per_feed: int = 5,
) -> list[TimelineEvent]:
    """Fetch key public threat-research advisories indexed by CVE and ATT&CK."""
    events: list[TimelineEvent] = []
    for row in OFFLINE_ADVISORIES:
        ev_date = date.fromisoformat(row["date_utc"])
        if not (window_start <= ev_date <= window_end):
            continue
        events.append(
            TimelineEvent(
                id=row["id"],
                title=row["title"],
                date_utc=row["date_utc"],
                category=row["category"],
                source_type="advisory",
                cve_ids=row.get("cve_ids", []),
                attack_ids=row.get("attack_ids", []),
                malware_families=row.get("malware_families", []),
                summary=row["summary"],
                why_it_matters=row["why_it_matters"],
                source_url=row["source_url"],
            )
        )

    if not offline:
        live_events = await _fetch_live_rss(window_start, window_end, max_live_per_feed)
        events.extend(live_events)

    events.sort(key=lambda e: e.date_utc, reverse=True)
    return events


async def _fetch_live_rss(
    window_start: date, window_end: date, max_per_feed: int
) -> list[TimelineEvent]:
    collected: list[TimelineEvent] = []
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        for feed_name, url in ADVISORY_FEEDS:
            try:
                resp = await client.get(url)
                resp.raise_for_status()
            except httpx.HTTPError:
                continue
            parsed = feedparser.parse(resp.text)
            count = 0
            for idx, entry in enumerate(parsed.entries):
                if count >= max_per_feed:
                    break
                pub_raw = entry.get("published") or entry.get("updated") or ""
                try:
                    dt = parsedate_to_datetime(pub_raw)
                    ev_date = dt.date()
                except (TypeError, ValueError):
                    ev_date = datetime.utcnow().date()
                if not (window_start <= ev_date <= window_end):
                    continue
                link = entry.get("link", "")
                if not link.startswith("https://"):
                    continue
                title = entry.get("title", f"{feed_name} Advisory")
                summary = re.sub(r"<[^>]+>", "", entry.get("summary", ""))[:280].strip()
                cves = sorted(set(CVE_FIND_RE.findall(f"{title} {summary}")))
                collected.append(
                    TimelineEvent(
                        id=f"adv-live-{feed_name.lower().replace(' ', '-')}-{idx}",
                        title=f"{feed_name}: {title}",
                        date_utc=ev_date.isoformat(),
                        category="edge_vpn" if "vpn" in title.lower() else "web_framework",
                        source_type="advisory",
                        cve_ids=cves,
                        attack_ids=["T1190"] if cves else [],
                        summary=summary or title,
                        why_it_matters=f"Live defensive advisory ingested from {feed_name}.",
                        source_url=link,
                    )
                )
                count += 1
    return collected
