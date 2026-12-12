"""Typed Intermediate Representation (IR) for ThreatRamp."""

from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


TimelineCategory = Literal[
    "edge_vpn",
    "ransomware_extortion",
    "infostealers_loaders",
    "cloud_identity",
    "attack_update",
    "os_kernel",
    "web_framework",
]

SourceType = Literal["cisa_kev", "mitre_attack", "abuse_ch", "advisory"]

Difficulty = Literal["intermediate", "senior", "principal"]

Pillar = Literal[
    "landscape_delta",
    "infra_pivoting",
    "sigma_yara",
    "attack_mapping",
    "triage_briefing",
]


class TimelineEvent(BaseModel):
    """Canonical 14-month threat landscape delta event."""

    id: str
    title: str
    date_utc: str = Field(description="ISO-8601 UTC date (YYYY-MM-DD)")
    category: TimelineCategory
    source_type: SourceType
    cve_ids: list[str] = Field(default_factory=list)
    cwe_ids: list[str] = Field(default_factory=list)
    attack_ids: list[str] = Field(default_factory=list)
    malware_families: list[str] = Field(default_factory=list)
    epss_score: float | None = Field(default=None, ge=0.0, le=1.0)
    epss_percentile: float | None = Field(default=None, ge=0.0, le=1.0)
    vendor: str | None = None
    product: str | None = None
    summary: str
    why_it_matters: str
    source_url: str

    @field_validator("date_utc")
    @classmethod
    def _validate_iso_date(cls, value: str) -> str:
        date.fromisoformat(value)
        return value


class SigmaLogFixture(BaseModel):
    """Single JSON/Sysmon/Cloud log event used to test a Sigma rule."""

    id: str
    description: str
    event: dict[str, Any]


class SigmaLab(BaseModel):
    """Deterministic Sigma detection engineering lab."""

    id: str
    kind: Literal["sigma"] = "sigma"
    day: int = Field(ge=1, le=14)
    title: str
    difficulty: Difficulty
    pillar: Literal["sigma_yara"] = "sigma_yara"
    scenario: str
    logsource: dict[str, str]
    attack_ids: list[str] = Field(default_factory=list)
    cve_ids: list[str] = Field(default_factory=list)
    starter_rule: str
    reference_rule: str
    hints: list[str] = Field(default_factory=list)
    true_positives: list[SigmaLogFixture] = Field(min_length=1)
    benign_negatives: list[SigmaLogFixture] = Field(min_length=1)
    explanation: str


class YaraSampleFixture(BaseModel):
    """Structured sample metadata & byte/string fixture for deterministic YARA grading."""

    id: str
    filename: str
    description: str
    filesize: int = Field(ge=1)
    strings_blob: str = Field(
        default="",
        description="ASCII/UTF-8 text strings extracted or present in the sample",
    )
    wide_strings: list[str] = Field(
        default_factory=list,
        description="UTF-16LE wide strings present in the sample",
    )
    hex_bytes: str = Field(
        default="",
        description="Space-separated uppercase hex bytes representing header/payload bytes",
    )


class YaraLab(BaseModel):
    """Deterministic YARA rule-writing & testing lab."""

    id: str
    kind: Literal["yara"] = "yara"
    day: int = Field(ge=1, le=14)
    title: str
    difficulty: Difficulty
    pillar: Literal["sigma_yara"] = "sigma_yara"
    scenario: str
    malware_family: str
    attack_ids: list[str] = Field(default_factory=list)
    starter_rule: str
    reference_rule: str
    hints: list[str] = Field(default_factory=list)
    true_positives: list[YaraSampleFixture] = Field(min_length=1)
    benign_negatives: list[YaraSampleFixture] = Field(min_length=1)
    explanation: str


PivotNodeType = Literal[
    "ip", "domain", "hash", "asn", "cert", "email", "malware", "actor"
]


class PivotNode(BaseModel):
    """Entity in an infrastructure-pivoting graph."""

    id: str
    type: PivotNodeType
    value: str
    label: str
    is_malicious: bool = False
    is_decoy: bool = False
    decoy_reason: str | None = None
    metadata: dict[str, str] = Field(default_factory=dict)


class PivotEdge(BaseModel):
    """Directed relationship between two pivot graph nodes."""

    source: str
    target: str
    relation: str


class DiamondModelSummary(BaseModel):
    """Ground-truth Diamond Model summary for a pivot lab."""

    adversary: str
    capability: str
    infrastructure: str
    victim: str


class PivotLab(BaseModel):
    """Interactive infrastructure-pivoting lab with decoy hygiene checks."""

    id: str
    day: int = Field(ge=1, le=14)
    title: str
    difficulty: Difficulty
    pillar: Literal["infra_pivoting"] = "infra_pivoting"
    scenario: str
    seed_ioc_id: str
    nodes: list[PivotNode] = Field(min_length=4)
    edges: list[PivotEdge] = Field(min_length=3)
    expected_malicious_node_ids: list[str] = Field(min_length=2)
    expected_decoy_node_ids: list[str] = Field(min_length=1)
    expected_malware_family: str
    expected_attack_ids: list[str] = Field(min_length=1)
    diamond_model: DiamondModelSummary
    explanation: str


TriagePriority = Literal["P0", "P1", "P2", "Noise"]

TriageAction = Literal[
    "emergency_patch",
    "block_ioc",
    "hunt_telemetry",
    "isolate_host",
    "tune_false_positive",
    "monitor_only",
]


class TriageItem(BaseModel):
    """Individual alert/CVE bundle inside a timed triage drill."""

    id: str
    title: str
    source: str
    cve_id: str | None = None
    epss_score: float | None = Field(default=None, ge=0.0, le=1.0)
    kev_listed: bool = False
    attack_ids: list[str] = Field(default_factory=list)
    summary: str
    telemetry_snippet: str
    ground_truth_priority: TriagePriority
    ground_truth_actions: list[TriageAction] = Field(min_length=1)
    rationale: str


class TriageDrill(BaseModel):
    """Timed 5-minute morning standup / incident triage simulation."""

    id: str
    day: int = Field(ge=1, le=14)
    title: str
    difficulty: Difficulty
    pillar: Literal["triage_briefing"] = "triage_briefing"
    time_limit_seconds: int = Field(default=300, ge=60, le=900)
    briefing_context: str
    items: list[TriageItem] = Field(min_length=4)


FSRSDeckName = Literal["kev_14m", "attack_delta", "malware_shifts", "diamond_stix"]


class FSRSCard(BaseModel):
    """Spaced-repetition review card grounded in verified threat history."""

    id: str
    deck: FSRSDeckName
    front: str
    back: str
    tags: list[str] = Field(default_factory=list)
    cve_ids: list[str] = Field(default_factory=list)
    attack_ids: list[str] = Field(default_factory=list)
    source_url: str
    day_introduced: int = Field(ge=1, le=14)


class GateCheckResult(BaseModel):
    """Result of a single deterministic verification gate."""

    gate: str
    passed: bool
    checked_count: int
    failure_count: int
    errors: list[str] = Field(default_factory=list)


class VerificationReport(BaseModel):
    """Aggregate report from the 4-gate deterministic verifier."""

    generated_at_utc: str = Field(
        default_factory=lambda: datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    )
    window_start_utc: str
    window_end_utc: str
    all_passed: bool
    gates: list[GateCheckResult]
