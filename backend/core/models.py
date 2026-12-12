"""Typed data models for ThreatRamp feed items and authored training content."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


Difficulty = Literal["intermediate", "senior", "principal"]

BriefingKind = Literal["kev", "technique", "software", "group", "campaign"]

BriefingTheme = Literal[
    "edge_network",
    "identity_access",
    "servers_apps",
    "endpoint_os",
    "attack_techniques",
    "malware_tools",
    "threat_groups",
    "campaigns",
]


class BriefingItem(BaseModel):
    """One dated change taken from a public feed. Every field traces to a feed record."""

    id: str
    kind: BriefingKind
    theme: BriefingTheme
    date: str = Field(description="KEV date added, or ATT&CK object creation date (YYYY-MM-DD)")
    title: str
    summary: str
    source_name: Literal["CISA KEV", "MITRE ATT&CK"]
    source_url: str
    priority: int = Field(ge=0, description="Higher reads first; see reasons")
    reasons: list[str] = Field(default_factory=list)

    # KEV records
    cve: str | None = None
    vendor: str | None = None
    product: str | None = None
    cwes: list[str] = Field(default_factory=list)
    ransomware: bool = False
    due_date: str | None = None
    required_action: str | None = None
    epss: float | None = Field(default=None, ge=0.0, le=1.0)
    epss_percentile: float | None = Field(default=None, ge=0.0, le=1.0)

    # ATT&CK records
    attack_id: str | None = None
    tactics: list[str] = Field(default_factory=list)
    platforms: list[str] = Field(default_factory=list)
    aliases: list[str] = Field(default_factory=list)
    parent_name: str | None = None
    first_seen: str | None = None
    last_seen: str | None = None

    @field_validator("date")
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


FSRSDeckName = Literal["attack_delta", "malware_shifts", "diamond_stix"]


class FSRSCard(BaseModel):
    """Spaced-repetition review card grounded in verified threat history."""

    id: str
    deck: FSRSDeckName
    front: str
    back: str
    tags: list[str] = Field(default_factory=list)
    cve_ids: list[str] = Field(default_factory=list)
    attack_ids: list[str] = Field(default_factory=list)
    source_url: str | None = None
    day_introduced: int = Field(ge=1, le=14)


class GateCheckResult(BaseModel):
    """Result of one build check."""

    gate: str
    what: str = ""
    passed: bool
    checked_count: int
    failure_count: int
    errors: list[str] = Field(default_factory=list)


class VerificationReport(BaseModel):
    all_passed: bool
    gates: list[GateCheckResult]
