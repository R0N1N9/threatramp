import { PASS_MARK, PIVOT_LABS, SIGMA_LABS, TRIAGE_DRILLS, YARA_LABS } from "./curriculum";
import type { UserProgress } from "./storage";
import type { BriefingItem } from "./types";

export interface PlanTask {
  id: string;
  label: string;
  href: string;
  done: boolean;
  /** [completed, required] when the task is a count. */
  count?: [number, number];
}

export interface PlanDay {
  day: number;
  stage: "Catch up" | "Pivot" | "Detect" | "Triage";
  title: string;
  blurb: string;
  tasks: PlanTask[];
  done: boolean;
}

export const SHORT_LIST_SIZE = 15;

/** The highest-priority items in the window, newest first within equal priority. */
export function shortList(items: BriefingItem[], size = SHORT_LIST_SIZE): BriefingItem[] {
  return [...items]
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || b.date.localeCompare(a.date))
    .slice(0, size);
}

function readingTask(
  id: string,
  label: string,
  href: string,
  pool: BriefingItem[],
  target: number,
  caught: Set<string>
): PlanTask {
  const need = Math.min(target, pool.length);
  const have = Math.min(need, pool.filter((i) => caught.has(i.id)).length);
  return { id, label, href, done: have >= need, count: [have, need] };
}

/**
 * The 14-day plan, derived entirely from what the user has actually done.
 * Nothing is ticked by hand: a day completes when its tasks are complete.
 */
export function buildPlan(progress: UserProgress, windowItems: BriefingItem[]): PlanDay[] {
  const caught = new Set(progress.caughtUp);
  const top = shortList(windowItems);
  const edge = windowItems.filter(
    (i) => i.theme === "edge_network" || i.theme === "identity_access"
  );
  const attack = windowItems.filter((i) => i.kind !== "kev" && i.kind !== "software");
  const reviewed = Object.values(progress.cards).filter((c) => c.reps > 0).length;

  const days: Omit<PlanDay, "done">[] = [
    {
      day: 1,
      stage: "Catch up",
      title: "Read the short list",
      blurb:
        "The exploited vulnerabilities most likely to come up in your first week back: ransomware-linked, high EPSS, on internet-facing kit.",
      tasks: [
        readingTask("d1-short", "Catch up on the short list", "/briefing/?view=start", top, SHORT_LIST_SIZE, caught),
      ],
    },
    {
      day: 2,
      stage: "Catch up",
      title: "Edge devices and identity",
      blurb:
        "VPNs, firewalls, gateways and identity systems. Read for patterns across vendors rather than memorising CVE numbers.",
      tasks: [
        readingTask("d2-edge", "Catch up on edge and identity items", "/briefing/?theme=edge_network", edge, 20, caught),
      ],
    },
    {
      day: 3,
      stage: "Catch up",
      title: "What changed in ATT&CK",
      blurb:
        "New techniques, groups and campaigns added while you were away. Then start the review habit so this week's reading sticks.",
      tasks: [
        readingTask("d3-attack", "Catch up on new ATT&CK entries", "/briefing/?theme=attack_techniques", attack, 15, caught),
        {
          id: "d3-review",
          label: "Review your first 10 cards",
          href: "/review/",
          done: reviewed >= 10,
          count: [Math.min(10, reviewed), 10],
        },
      ],
    },
  ];

  const pivotBlurbs: Record<number, string> = {
    4: "Start from one indicator and work outward. The skill is knowing which neighbours are shared infrastructure you must not block.",
    5: "Edge-appliance and ransomware infrastructure, with private address space and dual-use tooling mixed in as decoys.",
    6: "Compromised sites versus attacker-owned servers: classify each node before you call the cluster.",
    7: "Two harder graphs. Finish by naming the family and checking your Diamond Model against the answer.",
  };
  for (let day = 4; day <= 7; day++) {
    const labs = PIVOT_LABS.filter((l) => l.day === day);
    days.push({
      day,
      stage: "Pivot",
      title: labs.map((l) => l.title.split(/ & | \(|:| -> /)[0]).join(" and "),
      blurb: pivotBlurbs[day],
      tasks: labs.map((l) => ({
        id: l.id,
        label: l.title,
        href: `/practice/?tab=pivot&lab=${l.id}`,
        done: progress.pivotDone.includes(l.id),
      })),
    });
  }

  const detectTitles: Record<number, string> = {
    8: "ClickFix, ToolShell and a stealer",
    9: "Header bypass, tunnels and a loader",
    10: "Device-code phishing and two encryptors",
    11: "Sudo, fake updates and an appliance implant",
  };
  const detectBlurbs: Record<number, string> = {
    8: "Write rules that fire on every malicious sample and stay quiet on the benign ones. Start with process lineage and web logs.",
    9: "Header-based detection, tunnelling tools, and your first hex and wide-string YARA rule.",
    10: "Cloud sign-in logs and two ransomware encryptors. Anchor on file type before strings.",
    11: "Privilege escalation on Linux, script-based loaders and an appliance implant.",
  };
  for (let day = 8; day <= 11; day++) {
    const labs = [...SIGMA_LABS, ...YARA_LABS].filter((l) => l.day === day);
    days.push({
      day,
      stage: "Detect",
      title: detectTitles[day],
      blurb: detectBlurbs[day],
      tasks: labs.map((l) => ({
        id: l.id,
        label: `${l.kind === "sigma" ? "Sigma" : "YARA"}: ${l.title}`,
        href: `/practice/?tab=detection&lab=${l.id}`,
        done: (l.kind === "sigma" ? progress.sigmaDone : progress.yaraDone).includes(l.id),
      })),
    });
  }

  const triageTitles: Record<number, string> = {
    12: "Standup drills: edge surge and a zero-day wave",
    13: "Standup drills: ransomware precursors",
    14: "Final drills",
  };
  const triageBlurbs: Record<number, string> = {
    12: "Five minutes, six alerts. Decide what is an incident, what can wait and what is noise.",
    13: "The quiet precursors before ransomware, then a morning of web and browser zero-days.",
    14: "Two final drills. Score 80% on both and you are ready for a real standup.",
  };
  for (let day = 12; day <= 14; day++) {
    const drills = TRIAGE_DRILLS.filter((d) => d.day === day);
    days.push({
      day,
      stage: "Triage",
      title: triageTitles[day],
      blurb: triageBlurbs[day],
      tasks: drills.map((d) => ({
        id: d.id,
        label: `${d.title} (score ${PASS_MARK}% or more)`,
        href: `/practice/?tab=triage&lab=${d.id}`,
        done: (progress.triageScores[d.id] ?? 0) >= PASS_MARK,
      })),
    });
  }

  return days.map((d) => ({ ...d, done: d.tasks.every((t) => t.done) }));
}

/** The first day with work left, or 15 when the plan is finished. */
export function currentDay(plan: PlanDay[]): number {
  return plan.find((d) => !d.done)?.day ?? plan.length + 1;
}
