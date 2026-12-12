"""Turn the feed snapshot into briefing items: what changed while you were away.

Nothing here is authored. Titles, dates, descriptions and scores are copied from the
snapshot; the only things this module adds are a theme (keyword sort on vendor and
product) and a reading priority, both explained in the item's ``reasons``.
"""

from __future__ import annotations

from typing import Any

from backend.core.models import BriefingItem

# Order matters: the first theme with a matching keyword wins.
THEME_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    (
        "identity_access",
        (
            "identity services", "active directory", "entra", "kerberos", "ntlm", "ldap",
            "okta", "cyberark", "beyondtrust", "keycloak", "authentication", "single sign",
            "privileged remote access", "password manager", "access manager", "ping identity",
        ),
    ),
    (
        "edge_network",
        (
            "ivanti", "fortinet", "forti", "palo alto", "pan-os", "sonicwall", "citrix",
            "netscaler", "cisco", "juniper", "zyxel", "d-link", "tp-link", "draytek", "f5 ",
            "big-ip", "sophos", "watchguard", "check point", "vpn", "firewall", "router",
            "gateway", "sd-wan", "array networks", "barracuda", "qnap", "netgear",
            "mikrotik", "crushftp", "wing ftp", "cleo", "moveit", "goanywhere", "fortra",
            "camera", "dvr", "nvr", "hikvision", "dahua", "edimax", "four-faith", "linksys",
            "totolink", "tenda", "ubiquiti", "aviatrix", "meteobridge", "digiever", "geovision",
            "synology", "junos", "versa", "arista", "access point", "secure mobile access",
            "sma1000", "sma100",
        ),
    ),
    (
        "endpoint_os",
        (
            "windows", "win32k", "linux", "kernel", "android", "apple", "macos", "ipados",
            "chromium", "chrome", "firefox", "mozilla", "webkit", "safari", "samsung",
            "qualcomm", "mali gpu", "office", "outlook", "sudo", "7-zip", "winrar", "rarlab",
            "internet explorer", "microsoft edge", "skia", "notepad",
        ),
    ),
]

THEME_REASON = {
    "edge_network": "Edge or network device",
    "identity_access": "Identity infrastructure",
}


def kev_theme(vendor: str, product: str) -> str:
    blob = f"{vendor} {product}".lower()
    for theme, words in THEME_KEYWORDS:
        if any(w in blob for w in words):
            return theme
    return "servers_apps"


def _kev_items(snapshot: dict[str, Any], practised: set[str]) -> list[BriefingItem]:
    items: list[BriefingItem] = []
    epss = snapshot["epss"]
    for e in snapshot["kev"]["entries"]:
        cve = e["cve"]
        score = epss.get(cve)
        theme = kev_theme(e["vendor"], e["product"])
        priority, reasons = 0, []
        if e["ransomware"]:
            priority += 40
            reasons.append("Used in ransomware campaigns")
        if score:
            s = score["score"]
            if s >= 0.5:
                priority += 30 if s >= 0.9 else 20
                reasons.append(f"EPSS {round(s * 100)}%")
            elif s >= 0.1:
                priority += 8
        if theme in THEME_REASON:
            priority += 12
            reasons.append(THEME_REASON[theme])
        if cve in practised:
            priority += 10
            reasons.append("Practised in a lab or drill")
        items.append(
            BriefingItem(
                id=f"kev-{cve.lower()}",
                kind="kev",
                theme=theme,
                date=e["date_added"],
                title=e["name"],
                summary=e["description"],
                source_name="CISA KEV",
                source_url=f"https://nvd.nist.gov/vuln/detail/{cve}",
                priority=priority,
                reasons=reasons,
                cve=cve,
                vendor=e["vendor"],
                product=e["product"],
                cwes=e["cwes"],
                ransomware=e["ransomware"],
                due_date=e["due_date"],
                required_action=e["required_action"] or None,
                epss=score["score"] if score else None,
                epss_percentile=score["percentile"] if score else None,
            )
        )
    return items


ATTACK_THEME = {
    "technique": "attack_techniques",
    "software": "malware_tools",
    "group": "threat_groups",
    "campaign": "campaigns",
}


def _attack_items(snapshot: dict[str, Any], practised: set[str]) -> list[BriefingItem]:
    items: list[BriefingItem] = []
    for o in snapshot["attack"]["new_objects"]:
        kind = o["kind"]
        priority, reasons = 0, []
        if kind == "technique":
            if "." in o["attack_id"]:
                priority, reasons = 18, ["New sub-technique"]
            else:
                priority, reasons = 30, ["New top-level technique"]
        elif kind == "campaign":
            priority, reasons = 22, ["Newly documented campaign"]
        elif kind == "group":
            priority, reasons = 20, ["Newly tracked group"]
        else:
            priority, reasons = 6, ["New software entry"]
        if o["attack_id"] in practised:
            priority += 10
            reasons.append("Practised in a lab or drill")
        title = o["name"]
        if o.get("parent_name"):
            title = f"{o['parent_name']}: {o['name']}"
        items.append(
            BriefingItem(
                id=f"attack-{o['attack_id'].lower()}",
                kind=kind,
                theme=ATTACK_THEME[kind],
                date=o["created"],
                title=title,
                summary=o["description"],
                source_name="MITRE ATT&CK",
                source_url=o["url"],
                priority=priority,
                reasons=reasons,
                attack_id=o["attack_id"],
                tactics=o.get("tactics", []),
                platforms=o.get("platforms", []),
                aliases=o.get("aliases", []),
                parent_name=o.get("parent_name"),
                first_seen=o.get("first_seen"),
                last_seen=o.get("last_seen"),
            )
        )
    return items


def build_briefing(
    snapshot: dict[str, Any],
    practised_cves: set[str] | None = None,
    practised_attack_ids: set[str] | None = None,
) -> list[BriefingItem]:
    items = _kev_items(snapshot, practised_cves or set()) + _attack_items(
        snapshot, practised_attack_ids or set()
    )
    items.sort(key=lambda i: (i.date, i.id), reverse=True)
    return items
