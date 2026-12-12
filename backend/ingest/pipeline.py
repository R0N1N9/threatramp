"""End-to-end 14-month threat landscape delta ingestion pipeline.

Usage:
    python -m backend.ingest.pipeline --offline
    python -m backend.ingest.pipeline --lookback-months 14
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from datetime import date
from pathlib import Path

from backend.core.verifier import (
    check_gate_1_historical_and_canonical,
    check_gate_4_provenance,
    compute_lookback_window,
)
from backend.ingest.abuse_ch import fetch_malware_shifts
from backend.ingest.advisories import fetch_advisories
from backend.ingest.attack import fetch_attack_delta
from backend.ingest.fixtures import (
    DEFAULT_LOOKBACK_MONTHS,
    DEFAULT_OFFLINE_REFERENCE_DATE,
)
from backend.ingest.kev_epss import fetch_kev_and_epss


async def build_14m_delta(
    output_dir: Path,
    lookback_months: int = DEFAULT_LOOKBACK_MONTHS,
    reference_date: date | None = None,
    offline: bool = True,
) -> dict:
    """Run all 4 threat-delta connectors, verify Gate 1 & Gate 4, and write curriculum JSONs."""
    ref_date = reference_date or (
        date.fromisoformat(DEFAULT_OFFLINE_REFERENCE_DATE) if offline else date.today()
    )
    window_start, window_end = compute_lookback_window(ref_date, lookback_months)

    (kev_events, canonical_cves), (atk_events, canonical_attack), (mal_events, mal_raw), adv_events = (
        await asyncio.gather(
            fetch_kev_and_epss(window_start, window_end, offline=offline),
            fetch_attack_delta(window_start, window_end, offline=offline),
            fetch_malware_shifts(window_start, window_end, offline=offline),
            fetch_advisories(window_start, window_end, offline=offline),
        )
    )

    all_events = sorted(
        [*kev_events, *atk_events, *mal_events, *adv_events],
        key=lambda e: e.date_utc,
        reverse=True,
    )

    # Gate 1 & Gate 4 verification on ingested delta
    g1 = check_gate_1_historical_and_canonical(
        all_events,
        window_start=window_start,
        window_end=window_end,
        canonical_cves=canonical_cves,
        canonical_attack_ids=canonical_attack,
    )
    g4 = check_gate_4_provenance(all_events)
    if not g1.passed:
        raise RuntimeError(f"Gate 1 failed during ingestion: {g1.errors}")
    if not g4.passed:
        raise RuntimeError(f"Gate 4 failed during ingestion: {g4.errors}")

    output_dir.mkdir(parents=True, exist_ok=True)
    metadata = {
        "lookback_months": lookback_months,
        "window_start_utc": window_start.isoformat(),
        "window_end_utc": window_end.isoformat(),
        "offline_mode": offline,
        "total_events": len(all_events),
    }

    (output_dir / "timeline.json").write_text(
        json.dumps(
            {**metadata, "events": [e.model_dump() for e in all_events]},
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (output_dir / "kev_14m.json").write_text(
        json.dumps(
            {
                **metadata,
                "canonical_cves": sorted(canonical_cves),
                "events": [e.model_dump() for e in kev_events],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (output_dir / "attack_delta.json").write_text(
        json.dumps(
            {
                **metadata,
                "canonical_attack_ids": sorted(canonical_attack),
                "events": [e.model_dump() for e in atk_events],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    (output_dir / "malware_shifts.json").write_text(
        json.dumps(
            {
                **metadata,
                "families": mal_raw,
                "events": [e.model_dump() for e in mal_events],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )

    return metadata


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh ThreatRamp 14-month threat delta")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("curriculum"),
        help="Target curriculum directory",
    )
    parser.add_argument(
        "--lookback-months",
        type=int,
        default=int(os.environ.get("LOOKBACK_MONTHS", DEFAULT_LOOKBACK_MONTHS)),
    )
    parser.add_argument(
        "--reference-date",
        type=str,
        default=None,
        help="Optional ISO YYYY-MM-DD reference date",
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Use deterministic offline fixtures instead of live HTTP calls",
    )
    args = parser.parse_args()
    ref = date.fromisoformat(args.reference_date) if args.reference_date else None
    meta = asyncio.run(
        build_14m_delta(
            output_dir=args.output_dir,
            lookback_months=args.lookback_months,
            reference_date=ref,
            offline=args.offline,
        )
    )
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    main()
