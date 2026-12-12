import timelineData from "@curriculum/timeline.json";
import sigmaLabsData from "@curriculum/labs/sigma_labs.json";
import yaraLabsData from "@curriculum/labs/yara_labs.json";
import pivotLabsData from "@curriculum/labs/pivot_labs.json";
import triageDrillsData from "@curriculum/labs/triage_drills.json";
import fsrsCardsData from "@curriculum/decks/fsrs_cards.json";
import benchmarksData from "@curriculum/benchmarks_report.json";

import type {
  BenchmarksReport,
  FSRSCard,
  PivotLab,
  SigmaLab,
  TimelineBundle,
  TriageDrill,
  YaraLab,
} from "./types";

export const TIMELINE: TimelineBundle = timelineData as TimelineBundle;
export const SIGMA_LABS: SigmaLab[] = sigmaLabsData as SigmaLab[];
export const YARA_LABS: YaraLab[] = yaraLabsData as YaraLab[];
export const PIVOT_LABS: PivotLab[] = pivotLabsData as PivotLab[];
export const TRIAGE_DRILLS: TriageDrill[] = triageDrillsData as TriageDrill[];
export const FSRS_CARDS: FSRSCard[] = fsrsCardsData as FSRSCard[];
export const BENCHMARKS_REPORT: BenchmarksReport =
  benchmarksData as BenchmarksReport;

export interface DayPlan {
  day: number;
  phase: string;
  title: string;
  focus: string;
  minutes: number;
  href: string;
  pillar:
    | "landscape_delta"
    | "infra_pivoting"
    | "sigma_yara"
    | "attack_mapping"
    | "triage_briefing";
}

export const FOURTEEN_DAY_PLAN: DayPlan[] = [
  { day: 1, phase: "Days 1–3: 14-Month Landscape & KEV Themes", title: "Edge VPN & Perimeter KEV Wave", focus: "Scrub Ivanti, Fortinet, PAN-OS KEVs & review 10 KEV cards", minutes: 45, href: "/timeline", pillar: "landscape_delta" },
  { day: 2, phase: "Days 1–3: 14-Month Landscape & KEV Themes", title: "Web Framework & Identity CVEs", focus: "SharePoint ToolShell, SAP NetWeaver, Next.js, NTLM disclosure", minutes: 45, href: "/timeline", pillar: "landscape_delta" },
  { day: 3, phase: "Days 1–3: 14-Month Landscape & KEV Themes", title: "OS/Browser Zero-Days & ATT&CK Delta", focus: "Chrome Mojo/V8, Sudo chroot, ATT&CK T1665/T1204/T1528", minutes: 45, href: "/deck", pillar: "attack_mapping" },
  { day: 4, phase: "Days 4–7: Active Malware & Infrastructure Pivoting", title: "Lumma ClickFix & Latrodectus Pivoting", focus: "Pivot Labs 1–2: CDN/DNS decoy hygiene & TLS cert pivots", minutes: 45, href: "/labs?tab=pivot", pillar: "infra_pivoting" },
  { day: 5, phase: "Days 4–7: Active Malware & Infrastructure Pivoting", title: "Edge Appliance SPAWN & Akira RMM", focus: "Pivot Labs 3–4: RFC1918 scrubbing & dual-use RMM decoys", minutes: 45, href: "/labs?tab=pivot", pillar: "infra_pivoting" },
  { day: 6, phase: "Days 4–7: Active Malware & Infrastructure Pivoting", title: "SocGholish TDS & Entra AiTM Clusters", focus: "Pivot Labs 5–6: Compromised CMS vs dedicated C2 infra", minutes: 45, href: "/labs?tab=pivot", pillar: "infra_pivoting" },
  { day: 7, phase: "Days 4–7: Active Malware & Infrastructure Pivoting", title: "ToolShell & RansomHub BYOVD Pivoting", focus: "Pivot Labs 7–8 + Diamond Model & STIX 2.1 deck review", minutes: 45, href: "/labs?tab=pivot", pillar: "infra_pivoting" },
  { day: 8, phase: "Days 8–11: Detection Engineering (Sigma/YARA)", title: "ClickFix, ToolShell & Lumma Signatures", focus: "Sigma Labs 1–2 + YARA Lab 1 (100% TP / 0% FP)", minutes: 45, href: "/labs?tab=detection", pillar: "sigma_yara" },
  { day: 9, phase: "Days 8–11: Detection Engineering (Sigma/YARA)", title: "Next.js Bypass, Cloudflared & Latrodectus", focus: "Sigma Labs 3–4 + YARA Lab 2 (hex + wide strings)", minutes: 45, href: "/labs?tab=detection", pillar: "sigma_yara" },
  { day: 10, phase: "Days 8–11: Detection Engineering (Sigma/YARA)", title: "Entra Device-Code, Akira ESXi & RansomHub", focus: "Sigma Lab 5 + YARA Labs 3–4 (ELF & Go encryptors)", minutes: 45, href: "/labs?tab=detection", pillar: "sigma_yara" },
  { day: 11, phase: "Days 8–11: Detection Engineering (Sigma/YARA)", title: "Sudo LPE, SocGholish JS & SPAWN Implant", focus: "Sigma Lab 6 + YARA Labs 5–6 + ATT&CK Delta deck", minutes: 45, href: "/labs?tab=detection", pillar: "attack_mapping" },
  { day: 12, phase: "Days 12–14: Campaign Triage & Briefing Drills", title: "Perimeter Surge & SharePoint Standups", focus: "Timed Triage Drills 1–2 (5-min P0/P1/Noise grading)", minutes: 45, href: "/labs?tab=triage", pillar: "triage_briefing" },
  { day: 13, phase: "Days 12–14: Campaign Triage & Briefing Drills", title: "Pre-Ransomware & Web Zero-Day Standups", focus: "Timed Triage Drills 3–4 + weak-spot FSRS review", minutes: 45, href: "/labs?tab=triage", pillar: "triage_briefing" },
  { day: 14, phase: "Days 12–14: Campaign Triage & Briefing Drills", title: "Day-14 Capstone & Return-to-Desk Sign-Off", focus: "Timed Triage Drills 5–6 + export progress & verify readiness", minutes: 45, href: "/labs?tab=triage", pillar: "triage_briefing" },
];
