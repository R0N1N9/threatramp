"""Build and persist the complete pre-verified 14-day ThreatRamp curriculum."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

from backend.curriculum_labs_detection import build_sigma_labs, build_yara_labs
from backend.curriculum_labs_pivot import build_pivot_labs
from backend.curriculum_triage_and_fsrs import build_fsrs_cards, build_triage_drills
from backend.ingest.pipeline import build_14m_delta


def write_curriculum_packs(curriculum_dir: Path) -> dict:
    labs_dir = curriculum_dir / "labs"
    decks_dir = curriculum_dir / "decks"
    labs_dir.mkdir(parents=True, exist_ok=True)
    decks_dir.mkdir(parents=True, exist_ok=True)

    sigma_labs = build_sigma_labs()
    yara_labs = build_yara_labs()
    pivot_labs = build_pivot_labs()
    triage_drills = build_triage_drills()
    fsrs_cards = build_fsrs_cards()

    (labs_dir / "sigma_labs.json").write_text(
        json.dumps([lab.model_dump() for lab in sigma_labs], indent=2) + "\n",
        encoding="utf-8",
    )
    (labs_dir / "yara_labs.json").write_text(
        json.dumps([lab.model_dump() for lab in yara_labs], indent=2) + "\n",
        encoding="utf-8",
    )
    (labs_dir / "pivot_labs.json").write_text(
        json.dumps([lab.model_dump() for lab in pivot_labs], indent=2) + "\n",
        encoding="utf-8",
    )
    (labs_dir / "triage_drills.json").write_text(
        json.dumps([drill.model_dump() for drill in triage_drills], indent=2) + "\n",
        encoding="utf-8",
    )
    (decks_dir / "fsrs_cards.json").write_text(
        json.dumps([card.model_dump() for card in fsrs_cards], indent=2) + "\n",
        encoding="utf-8",
    )

    return {
        "sigma_labs": len(sigma_labs),
        "yara_labs": len(yara_labs),
        "pivot_labs": len(pivot_labs),
        "triage_drills": len(triage_drills),
        "fsrs_cards": len(fsrs_cards),
    }


def main() -> None:
    curriculum_dir = Path("curriculum")
    delta_meta = asyncio.run(build_14m_delta(output_dir=curriculum_dir, offline=True))
    counts = write_curriculum_packs(curriculum_dir)
    print(json.dumps({"delta": delta_meta, "curriculum": counts}, indent=2))


if __name__ == "__main__":
    main()
