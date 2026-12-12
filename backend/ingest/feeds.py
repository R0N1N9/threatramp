"""Fetch the public feeds ThreatRamp is built on and reduce them to a small snapshot.

Sources (all public, no API keys):
  * CISA Known Exploited Vulnerabilities catalogue
  * FIRST EPSS scores
  * MITRE ATT&CK Enterprise (STIX 2.1)

The snapshot is committed at ``curriculum/feeds/snapshot.json``. Everything the app
shows as feed data is derived from it and nothing else, so a claim in the briefing
can always be traced back to one record in one of these three feeds.

Usage:
    python -m backend.ingest.feeds            # fetch live feeds, rewrite the snapshot
    python -m backend.ingest.feeds --check    # compare the committed snapshot with live feeds
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import httpx

KEV_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
EPSS_URL = "https://api.first.org/data/v1/epss"
ATTACK_URL = (
    "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/"
    "enterprise-attack/enterprise-attack.json"
)

SNAPSHOT_PATH = Path("curriculum/feeds/snapshot.json")
COVERAGE_MONTHS = 24  # how far back the snapshot keeps full records
EPSS_BATCH = 100

ATTACK_KINDS = {
    "attack-pattern": "technique",
    "malware": "software",
    "tool": "software",
    "intrusion-set": "group",
    "campaign": "campaign",
}


def months_before(day: date, months: int) -> date:
    """Calendar-accurate ``day`` minus ``months`` (clamped to the month's last day)."""
    index = day.year * 12 + (day.month - 1) - months
    year, month = divmod(index, 12)
    month += 1
    if month == 12:
        last = 31
    else:
        last = (date(year, month + 1, 1) - date(year, month, 1)).days
    return date(year, month, min(day.day, last))


def clean_attack_text(text: str, limit: int = 420) -> str:
    """Strip ATT&CK markdown links, citations and HTML, and cut at a sentence end."""
    text = re.sub(r"\(Citation:[^)]*\)", "", text or "")
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"<[^>]+>", "", text)
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    cut = text[:limit]
    stop = max(cut.rfind(". "), cut.rfind(".) "))
    return (cut[: stop + 1] if stop > limit // 3 else cut.rsplit(" ", 1)[0] + "…").strip()


def reduce_kev(raw: dict[str, Any], floor: date) -> dict[str, Any]:
    vulns = raw.get("vulnerabilities", [])
    if len(vulns) < 1000:
        raise ValueError(f"KEV feed looks truncated: only {len(vulns)} entries")
    entries = []
    for v in vulns:
        if date.fromisoformat(v["dateAdded"]) < floor:
            continue
        entries.append(
            {
                "cve": v["cveID"],
                "vendor": v["vendorProject"].strip(),
                "product": v["product"].strip(),
                "name": v["vulnerabilityName"].strip(),
                "date_added": v["dateAdded"],
                "description": v["shortDescription"].strip(),
                "required_action": v.get("requiredAction", "").strip(),
                "due_date": v.get("dueDate") or None,
                "ransomware": v.get("knownRansomwareCampaignUse") == "Known",
                "cwes": [c for c in v.get("cwes", []) if re.fullmatch(r"CWE-\d+", c)],
            }
        )
    entries.sort(key=lambda e: (e["date_added"], e["cve"]), reverse=True)
    return {
        "catalog_version": raw.get("catalogVersion"),
        "date_released": raw.get("dateReleased"),
        "total_entries": len(vulns),
        "all_cve_ids": sorted(v["cveID"] for v in vulns),
        "entries": entries,
    }


def reduce_attack(raw: dict[str, Any], floor: date) -> dict[str, Any]:
    objects = raw.get("objects", [])
    by_id = {o["id"]: o for o in objects}
    version = next(
        (o.get("x_mitre_version") for o in objects if o["type"] == "x-mitre-collection"), None
    )

    def ext(o: dict[str, Any]) -> dict[str, Any] | None:
        return next(
            (r for r in o.get("external_references", []) if r.get("source_name") == "mitre-attack"),
            None,
        )

    replaced: dict[str, str] = {}
    for o in objects:
        if o["type"] == "relationship" and o.get("relationship_type") == "revoked-by":
            src, dst = by_id.get(o["source_ref"]), by_id.get(o["target_ref"])
            if src and dst and ext(src) and ext(dst):
                replaced[ext(src)["external_id"]] = ext(dst)["external_id"]

    techniques: dict[str, dict[str, Any]] = {}
    retired: dict[str, str | None] = {}
    new_objects: list[dict[str, Any]] = []

    for o in objects:
        kind = ATTACK_KINDS.get(o["type"])
        ref = ext(o)
        if not kind or not ref or "external_id" not in ref:
            continue
        ext_id = ref["external_id"]
        dead = bool(o.get("revoked")) or bool(o.get("x_mitre_deprecated"))
        if kind == "technique":
            if dead:
                retired[ext_id] = replaced.get(ext_id)
                continue
            techniques[ext_id] = {
                "name": o["name"],
                "tactics": sorted(
                    p["phase_name"]
                    for p in o.get("kill_chain_phases", [])
                    if p.get("kill_chain_name") == "mitre-attack"
                ),
            }
        if dead:
            continue
        created = o["created"][:10]
        if date.fromisoformat(created) < floor:
            continue
        item: dict[str, Any] = {
            "attack_id": ext_id,
            "kind": kind,
            "name": o["name"],
            "created": created,
            "modified": o["modified"][:10],
            "url": ref.get("url") or f"https://attack.mitre.org/",
            "description": clean_attack_text(o.get("description", "")),
        }
        if kind == "technique":
            item["tactics"] = techniques[ext_id]["tactics"]
            item["platforms"] = sorted(o.get("x_mitre_platforms", []))
        if kind == "software":
            item["software_type"] = o["type"]
            item["platforms"] = sorted(o.get("x_mitre_platforms", []))
        if kind == "group":
            item["aliases"] = [a for a in o.get("aliases", []) if a != o["name"]][:6]
        if kind == "campaign":
            item["first_seen"] = (o.get("first_seen") or "")[:10] or None
            item["last_seen"] = (o.get("last_seen") or "")[:10] or None
        new_objects.append(item)

    if len(techniques) < 400:
        raise ValueError(f"ATT&CK feed looks truncated: only {len(techniques)} techniques")
    for item in new_objects:
        if item["kind"] == "technique" and "." in item["attack_id"]:
            parent = item["attack_id"].split(".")[0]
            item["parent_name"] = techniques.get(parent, {}).get("name")
    new_objects.sort(key=lambda i: (i["created"], i["attack_id"]), reverse=True)
    return {
        "version": version,
        "techniques": dict(sorted(techniques.items())),
        "retired_techniques": dict(sorted(retired.items())),
        "new_objects": new_objects,
    }


async def fetch_epss(client: httpx.AsyncClient, cves: list[str]) -> dict[str, dict[str, float]]:
    out: dict[str, dict[str, float]] = {}
    score_date: str | None = None
    for i in range(0, len(cves), EPSS_BATCH):
        batch = cves[i : i + EPSS_BATCH]
        resp = await client.get(EPSS_URL, params={"cve": ",".join(batch), "limit": EPSS_BATCH})
        resp.raise_for_status()
        for row in resp.json().get("data", []):
            out[row["cve"]] = {
                "score": round(float(row["epss"]), 5),
                "percentile": round(float(row["percentile"]), 5),
            }
            score_date = row.get("date", score_date)
    out["_date"] = score_date  # type: ignore[assignment]
    return out


async def fetch_snapshot(extra_cves: list[str], today: date | None = None) -> dict[str, Any]:
    """Fetch all three feeds. Any failure raises: there is no silent fallback."""
    today = today or datetime.now(UTC).date()
    floor = months_before(today, COVERAGE_MONTHS)
    headers = {"User-Agent": "threatramp-feed-refresh"}
    async with httpx.AsyncClient(timeout=120.0, follow_redirects=True, headers=headers) as client:
        kev_resp, atk_resp = await asyncio.gather(client.get(KEV_URL), client.get(ATTACK_URL))
        kev_resp.raise_for_status()
        atk_resp.raise_for_status()
        kev = reduce_kev(kev_resp.json(), floor)
        attack = reduce_attack(atk_resp.json(), floor)
        wanted = sorted({e["cve"] for e in kev["entries"]} | set(extra_cves))
        epss = await fetch_epss(client, wanted)

    epss_date = epss.pop("_date", None)
    missing = [e["cve"] for e in kev["entries"] if e["cve"] not in epss]
    if len(missing) > len(kev["entries"]) * 0.1:
        raise ValueError(f"EPSS returned no score for {len(missing)} KEV entries")
    return {
        "fetched_on": today.isoformat(),
        "coverage_start": floor.isoformat(),
        "coverage_end": today.isoformat(),
        "sources": {
            "kev": {"url": KEV_URL, "catalog_version": kev["catalog_version"]},
            "epss": {"url": EPSS_URL, "score_date": epss_date},
            "attack": {"url": ATTACK_URL, "version": attack["version"]},
        },
        "kev": kev,
        "epss": dict(sorted(epss.items())),
        "attack": attack,
    }


def load_snapshot(path: Path = SNAPSHOT_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def compare_snapshots(committed: dict[str, Any], live: dict[str, Any]) -> list[str]:
    """Facts that must never differ between the committed snapshot and the live feeds."""
    problems: list[str] = []
    live_kev = {e["cve"]: e for e in live["kev"]["entries"]}
    live_ids = set(live["kev"]["all_cve_ids"])
    for entry in committed["kev"]["entries"]:
        cve = entry["cve"]
        if cve not in live_ids:
            problems.append(f"{cve}: in snapshot but no longer in the live KEV catalogue")
        elif cve in live_kev:
            for field in ("date_added", "vendor", "product", "ransomware"):
                if live_kev[cve][field] != entry[field]:
                    problems.append(
                        f"{cve}: {field} is {entry[field]!r} in snapshot, {live_kev[cve][field]!r} live"
                    )
    live_tech = live["attack"]["techniques"]
    for tid, tech in committed["attack"]["techniques"].items():
        if tid not in live_tech:
            problems.append(f"{tid}: active in snapshot, retired or missing in live ATT&CK")
        elif live_tech[tid]["name"] != tech["name"]:
            problems.append(f"{tid}: named {tech['name']!r} in snapshot, {live_tech[tid]['name']!r} live")
    return problems


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="compare committed snapshot with live feeds")
    parser.add_argument("--output", type=Path, default=SNAPSHOT_PATH)
    args = parser.parse_args()

    from backend.build_curriculum import authored_cve_ids

    live = asyncio.run(fetch_snapshot(authored_cve_ids()))
    if args.check:
        problems = compare_snapshots(load_snapshot(args.output), live)
        for p in problems:
            print(p)
        print(f"{len(problems)} difference(s) between committed snapshot and live feeds")
        sys.exit(1 if problems else 0)

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(live, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"Snapshot {live['fetched_on']}: KEV {live['kev']['catalog_version']} "
        f"({len(live['kev']['entries'])} entries since {live['coverage_start']}), "
        f"ATT&CK v{live['attack']['version']} ({len(live['attack']['new_objects'])} new objects), "
        f"EPSS {live['sources']['epss']['score_date']} ({len(live['epss'])} scores)"
    )


if __name__ == "__main__":
    main()
