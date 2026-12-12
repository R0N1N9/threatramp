"""Async connector for CISA KEV catalog + FIRST EPSS surge telemetry."""

from __future__ import annotations

from datetime import date
from typing import Any

import httpx

from backend.core.models import TimelineCategory, TimelineEvent
from backend.ingest.fixtures import OFFLINE_KEV_FIXTURES

CISA_KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
FIRST_EPSS_URL = "https://api.first.org/data/v1/epss"


def classify_kev_category(vendor: str, product: str, desc: str) -> TimelineCategory:
    blob = f"{vendor} {product} {desc}".lower()
    if any(k in blob for k in ("vpn", "forti", "ivanti", "pan-os", "palo alto", "firewall", "ios xe", "gateway", "citrix", "ftp", "edge")):
        return "edge_vpn"
    if any(k in blob for k in ("identity", "entra", "active directory", "ntlm", "ise", "oauth", "ldap", "sso")):
        return "cloud_identity"
    if any(k in blob for k in ("sharepoint", "tomcat", "sap", "next.js", "roundcube", "apache", "php", "webmail", "confluence")):
        return "web_framework"
    return "os_kernel"


async def fetch_kev_and_epss(
    window_start: date,
    window_end: date,
    offline: bool = True,
    max_live_items: int = 40,
) -> tuple[list[TimelineEvent], set[str]]:
    """Fetch 14-month CISA KEV additions enriched with FIRST EPSS scores."""
    if offline:
        rows = OFFLINE_KEV_FIXTURES
    else:
        rows = await _fetch_live_kev_epss(window_start, window_end, max_live_items)

    events: list[TimelineEvent] = []
    canonical_cves: set[str] = set()

    for row in rows:
        cve = row["cveID"]
        canonical_cves.add(cve)
        added = date.fromisoformat(row["dateAdded"])
        if not (window_start <= added <= window_end):
            continue
        vendor = row.get("vendorProject", "Unknown")
        product = row.get("product", "Unknown")
        desc = row.get("shortDescription", "")
        cat = row.get("category") or classify_kev_category(vendor, product, desc)
        epss = row.get("epss")
        pct = row.get("percentile")

        events.append(
            TimelineEvent(
                id=f"kev-{cve.lower()}",
                title=f"{cve}: {row.get('vulnerabilityName', f'{vendor} {product}')}",
                date_utc=row["dateAdded"],
                category=cat,
                source_type="cisa_kev",
                cve_ids=[cve],
                cwe_ids=row.get("cwes", []),
                attack_ids=row.get("attack_ids", ["T1190"]),
                malware_families=row.get("malware_families", []),
                epss_score=epss,
                epss_percentile=pct,
                vendor=vendor,
                product=product,
                summary=desc,
                why_it_matters=(
                    f"Added to CISA KEV ({vendor} {product})"
                    + (f" with EPSS {epss:.2%}." if epss is not None else ".")
                ),
                source_url=row.get(
                    "source_url",
                    "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
                ),
            )
        )

    events.sort(key=lambda e: e.date_utc, reverse=True)
    return events, canonical_cves


async def _fetch_live_kev_epss(
    window_start: date, window_end: date, max_items: int
) -> list[dict[str, Any]]:
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        resp = await client.get(CISA_KEV_URL)
        resp.raise_for_status()
        vulns = resp.json().get("vulnerabilities", [])

        in_window = [
            v
            for v in vulns
            if "dateAdded" in v
            and window_start <= date.fromisoformat(v["dateAdded"]) <= window_end
        ]
        in_window.sort(key=lambda v: v["dateAdded"], reverse=True)
        selected = in_window[:max_items]

        # Batch EPSS lookup
        cve_list = [v["cveID"] for v in selected if "cveID" in v]
        epss_map: dict[str, tuple[float, float]] = {}
        if cve_list:
            epss_resp = await client.get(
                FIRST_EPSS_URL, params={"cve": ",".join(cve_list[:30])}
            )
            if epss_resp.status_code == 200:
                for item in epss_resp.json().get("data", []):
                    try:
                        epss_map[item["cve"]] = (
                            float(item["epss"]),
                            float(item["percentile"]),
                        )
                    except (KeyError, ValueError):
                        continue

        enriched: list[dict[str, Any]] = []
        for v in selected:
            cve = v["cveID"]
            epss, pct = epss_map.get(cve, (None, None))
            enriched.append(
                {
                    **v,
                    "epss": epss,
                    "percentile": pct,
                    "source_url": f"https://nvd.nist.gov/vuln/detail/{cve}",
                }
            )
        return enriched
