export type TimelineCategory =
  | "edge_vpn"
  | "ransomware_extortion"
  | "infostealers_loaders"
  | "cloud_identity"
  | "attack_update"
  | "os_kernel"
  | "web_framework";

export type SourceType = "cisa_kev" | "mitre_attack" | "abuse_ch" | "advisory";

export interface TimelineEvent {
  id: string;
  title: string;
  date_utc: string;
  category: TimelineCategory;
  source_type: SourceType;
  cve_ids: string[];
  cwe_ids: string[];
  attack_ids: string[];
  malware_families: string[];
  epss_score?: number | null;
  epss_percentile?: number | null;
  vendor?: string | null;
  product?: string | null;
  summary: string;
  why_it_matters: string;
  source_url: string;
}

export interface TimelineBundle {
  lookback_months: number;
  window_start_utc: string;
  window_end_utc: string;
  offline_mode: boolean;
  total_events: number;
  events: TimelineEvent[];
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
  pillar: "triage_briefing";
  time_limit_seconds: number;
  briefing_context: string;
  items: TriageItem[];
}

export type FSRSDeckName =
  | "kev_14m"
  | "attack_delta"
  | "malware_shifts"
  | "diamond_stix";

export interface FSRSCard {
  id: string;
  deck: FSRSDeckName;
  front: string;
  back: string;
  tags: string[];
  cve_ids: string[];
  attack_ids: string[];
  source_url: string;
  day_introduced: number;
}

export interface BenchmarksReport {
  overall_passed: boolean;
  window_start_utc: string;
  window_end_utc: string;
  generated_at_utc: string;
  counts: {
    timeline_events: number;
    sigma_labs: number;
    yara_labs: number;
    pivot_labs: number;
    triage_drills: number;
    fsrs_cards: number;
  };
  gates: Array<{
    gate: string;
    passed: boolean;
    checked_count: number;
    failure_count: number;
    errors: string[];
  }>;
  triage_eval: {
    passed: boolean;
    drill_count: number;
    total_items: number;
    errors: string[];
  };
  fsrs_eval: {
    passed: boolean;
    checks: number;
    errors: string[];
    sample_trajectory: Array<{
      rep: number;
      rating?: string;
      stability: number;
      days: number;
    }>;
  };
  coverage_errors: string[];
}
