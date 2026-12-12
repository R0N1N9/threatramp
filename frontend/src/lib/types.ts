/** Data shapes shared with the Python build (backend/core/models.py). */

export type BriefingKind = "kev" | "technique" | "software" | "group" | "campaign";

export type BriefingTheme =
  | "edge_network"
  | "identity_access"
  | "servers_apps"
  | "endpoint_os"
  | "attack_techniques"
  | "malware_tools"
  | "threat_groups"
  | "campaigns";

/** One dated change copied from a public feed. */
export interface BriefingItem {
  id: string;
  kind: BriefingKind;
  theme: BriefingTheme;
  date: string;
  title: string;
  summary: string;
  source_name: "CISA KEV" | "MITRE ATT&CK";
  source_url: string;
  priority?: number;
  reasons?: string[];
  cve?: string;
  vendor?: string;
  product?: string;
  cwes?: string[];
  ransomware?: boolean;
  due_date?: string;
  required_action?: string;
  epss?: number;
  epss_percentile?: number;
  attack_id?: string;
  tactics?: string[];
  platforms?: string[];
  aliases?: string[];
  parent_name?: string;
  first_seen?: string;
  last_seen?: string;
}

export interface FeedMeta {
  fetched_on: string;
  coverage_start: string;
  coverage_end: string;
  sources: {
    kev: { url: string; catalog_version: string };
    epss: { url: string; score_date: string };
    attack: { url: string; version: string };
  };
  kev_total_entries: number;
  attack_technique_count: number;
}

export interface BriefingBundle extends FeedMeta {
  items: BriefingItem[];
}

export interface SigmaLogFixture {
  id: string;
  description: string;
  event: Record<string, unknown>;
}

export interface SigmaLab {
  id: string;
  kind: "sigma";
  day: number;
  title: string;
  difficulty: "intermediate" | "senior" | "principal";
  pillar: "sigma_yara";
  scenario: string;
  logsource: Record<string, string>;
  attack_ids: string[];
  cve_ids: string[];
  starter_rule: string;
  reference_rule: string;
  hints: string[];
  true_positives: SigmaLogFixture[];
  benign_negatives: SigmaLogFixture[];
  explanation: string;
}

export interface YaraSampleFixture {
  id: string;
  filename: string;
  description: string;
  filesize: number;
  strings_blob: string;
  wide_strings: string[];
  hex_bytes: string;
}

export interface YaraLab {
  id: string;
  kind: "yara";
  day: number;
  title: string;
  difficulty: "intermediate" | "senior" | "principal";
  pillar: "sigma_yara";
  scenario: string;
  malware_family: string;
  attack_ids: string[];
  starter_rule: string;
  reference_rule: string;
  hints: string[];
  true_positives: YaraSampleFixture[];
  benign_negatives: YaraSampleFixture[];
  explanation: string;
}

export interface PivotNode {
  id: string;
  type: "ip" | "domain" | "hash" | "asn" | "cert" | "email" | "malware" | "actor";
  value: string;
  label: string;
  is_malicious: boolean;
  is_decoy: boolean;
  decoy_reason?: string | null;
  metadata: Record<string, string>;
}

export interface PivotEdge {
  source: string;
  target: string;
  relation: string;
}

export interface PivotLab {
  id: string;
  day: number;
  title: string;
  difficulty: "intermediate" | "senior" | "principal";
  pillar: "infra_pivoting";
  scenario: string;
  seed_ioc_id: string;
  nodes: PivotNode[];
  edges: PivotEdge[];
  expected_malicious_node_ids: string[];
  expected_decoy_node_ids: string[];
  expected_malware_family: string;
  expected_attack_ids: string[];
  diamond_model: {
    adversary: string;
    capability: string;
    infrastructure: string;
    victim: string;
  };
  explanation: string;
}

export type TriagePriority = "P0" | "P1" | "P2" | "Noise";

export type TriageAction =
  | "emergency_patch"
  | "block_ioc"
  | "hunt_telemetry"
  | "isolate_host"
  | "tune_false_positive"
  | "monitor_only";

export interface TriageItem {
  id: string;
  title: string;
  source: string;
  cve_id?: string | null;
  epss_score?: number | null;
  kev_listed: boolean;
  attack_ids: string[];
  summary: string;
  telemetry_snippet: string;
  ground_truth_priority: TriagePriority;
  ground_truth_actions: TriageAction[];
  rationale: string;
}

export interface TriageDrill {
  id: string;
  day: number;
  title: string;
  difficulty: "intermediate" | "senior" | "principal";
  time_limit_seconds: number;
  briefing_context: string;
  items: TriageItem[];
}

export type DeckName = "attack_delta" | "malware_shifts" | "diamond_stix" | "briefing";

/** A review card: either an authored study note or one generated from a briefing item. */
export interface ReviewCard {
  id: string;
  deck: DeckName;
  origin: "study_note" | "feed";
  front: string;
  back: string;
  cve_ids: string[];
  attack_ids: string[];
  source_url?: string | null;
  day_introduced: number;
}

export interface BuildCheck {
  gate: string;
  what: string;
  passed: boolean;
  checked_count: number;
  failure_count: number;
  errors: string[];
}

export interface BuildReport extends FeedMeta {
  overall_passed: boolean;
  counts: Record<string, number>;
  checks: BuildCheck[];
}
