import briefingData from "@curriculum/briefing.json";
import sigmaLabsData from "@curriculum/labs/sigma_labs.json";
import yaraLabsData from "@curriculum/labs/yara_labs.json";
import pivotLabsData from "@curriculum/labs/pivot_labs.json";
import triageDrillsData from "@curriculum/labs/triage_drills.json";
import studyNotesData from "@curriculum/decks/study_notes.json";
import buildReportData from "@curriculum/build_report.json";

import { formatDay } from "./dates";
import type {
  BriefingBundle,
  BriefingItem,
  BriefingTheme,
  BuildReport,
  PivotLab,
  ReviewCard,
  SigmaLab,
  TriageDrill,
  YaraLab,
} from "./types";

export const BRIEFING = briefingData as unknown as BriefingBundle;
export const SIGMA_LABS = sigmaLabsData as unknown as SigmaLab[];
export const YARA_LABS = yaraLabsData as unknown as YaraLab[];
export const PIVOT_LABS = pivotLabsData as unknown as PivotLab[];
export const TRIAGE_DRILLS = triageDrillsData as unknown as TriageDrill[];
export const BUILD_REPORT = buildReportData as unknown as BuildReport;

export const STUDY_NOTES: ReviewCard[] = (
  studyNotesData as unknown as Array<Omit<ReviewCard, "origin">>
).map((c) => ({ ...c, origin: "study_note" as const }));

export const ITEM_BY_ID = new Map(BRIEFING.items.map((i) => [i.id, i]));

export const THEME_LABELS: Record<BriefingTheme, string> = {
  edge_network: "Edge and network devices",
  identity_access: "Identity and access",
  servers_apps: "Servers and enterprise software",
  endpoint_os: "Endpoints, OS and browsers",
  attack_techniques: "New ATT&CK techniques",
  malware_tools: "New malware and tools",
  threat_groups: "Newly tracked groups",
  campaigns: "Newly documented campaigns",
};

export const THEME_ORDER = Object.keys(THEME_LABELS) as BriefingTheme[];

export const DECK_LABELS: Record<ReviewCard["deck"], string> = {
  briefing: "From your briefing",
  attack_delta: "ATT&CK in practice",
  malware_shifts: "Malware and ransomware",
  diamond_stix: "Method and tooling",
};

/** The id an item is known by: CVE for KEV entries, ATT&CK id otherwise. */
export const itemRef = (item: BriefingItem): string => item.cve ?? item.attack_id ?? item.id;

export const PASS_MARK = 80;

/** EPSS as a percentage, never rounded up to a misleading 100%. */
export function epssPct(score: number): string {
  if (score >= 0.995) return "over 99%";
  if (score < 0.01) return "under 1%";
  return `${Math.round(score * 100)}%`;
}

/** A review card built from a feed record, so its answer is the feed's own text. */
export function cardFromItem(item: BriefingItem): ReviewCard {
  if (item.kind === "kev") {
    const facts = [
      `Added to CISA KEV on ${formatDay(item.date)}.`,
      item.ransomware ? "Known to be used in ransomware campaigns." : "",
      item.epss != null ? `EPSS ${epssPct(item.epss)}.` : "",
    ].filter(Boolean);
    return {
      id: `card-${item.id}`,
      deck: "briefing",
      origin: "feed",
      front: `${item.cve}: which product is affected, and what is the flaw?`,
      back: `${item.vendor} ${item.product}. ${item.summary} ${facts.join(" ")}`,
      cve_ids: item.cve ? [item.cve] : [],
      attack_ids: [],
      source_url: item.source_url,
      day_introduced: 1,
    };
  }
  const noun = { technique: "technique", software: "software", group: "group", campaign: "campaign" }[
    item.kind
  ];
  return {
    id: `card-${item.id}`,
    deck: "briefing",
    origin: "feed",
    front: `ATT&CK ${item.attack_id} "${item.title}": what does this ${noun} entry describe?`,
    back: item.summary,
    cve_ids: [],
    attack_ids: item.kind === "technique" && item.attack_id ? [item.attack_id] : [],
    source_url: item.source_url,
    day_introduced: 1,
  };
}
