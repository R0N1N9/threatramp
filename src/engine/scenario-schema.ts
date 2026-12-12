/**
 * The scenario contract.
 *
 * Every scenario in /scenarios is a YAML file that must pass this schema. If you
 * want to know what a scenario can contain, read this file: it is the single
 * source of truth (CLAUDE.md shows a summary).
 *
 * Adding a scenario must never need code changes, so anything a scenario might
 * want to vary (deliverable parts, how a red herring is "fallen for") is data here.
 */
import { z } from "zod";
import { Rating } from "./ach";

/* ----------------------------- Source grading ----------------------------- */

/**
 * Admiralty (NATO) system. Two independent ratings:
 * - reliability of the SOURCE (A completely reliable ... E unreliable, F cannot be judged)
 * - credibility of the INFORMATION (1 confirmed ... 5 improbable, 6 cannot be judged)
 * Keeping them separate matters: a reliable source can pass on a bad report.
 */
export const Reliability = z.enum(["A", "B", "C", "D", "E", "F"]);
export const Credibility = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);

export const Source = z.object({
  name: z.string().min(1),
  reliability: Reliability,
  credibility: Credibility,
  /** Link to the published report this inject retells, when provenance is real or mixed. */
  url: z.url().optional(),
});

/**
 * Where an inject came from. Scenarios retell real incidents, but the victim's
 * own alerts and emails are simulated glue. The debrief shows this so the
 * player always knows what was real.
 */
export const Provenance = z.enum(["real", "simulated", "mixed"]);

/* --------------------------------- Setting -------------------------------- */

export const Stakeholder = z.object({
  id: z.string().regex(/^[a-z0-9_-]+$/),
  name: z.string(),
  role: z.string(),
  personality: z.string(),
  /** Hidden from the player: what this person actually needs from you. */
  wants: z.string(),
  pressure_style: z.string(),
});

export const Setting = z.object({
  org: z.object({
    name: z.string(),
    sector: z.string(),
    size: z.string(),
    crown_jewels: z.array(z.string()).min(1),
    geography: z.string(),
    /** Short orientation shown on the brief screen. */
    environment: z.string().optional(),
  }),
  stakeholders: z.array(Stakeholder).min(1),
  pirs: z.array(z.string()).default([]),
});

/* ------------------------------ Ground truth ------------------------------ */

/**
 * A key judgment is a statement the player rates with a probability at submission.
 *
 * - outcome: what actually happened (per published reporting). Brier is scored against this.
 * - target_probability: what a strong analyst should have said given ONLY the evidence
 *   in the scenario. The gap between the two separates "the evidence misled everyone"
 *   from "I overclaimed".
 */
export const KeyJudgment = z.object({
  id: z.string().regex(/^kj\d+$/),
  statement: z.string(),
  outcome: z.boolean(),
  target_probability: z.number().min(0).max(1),
  rationale: z.string(),
});

export const GroundTruth = z.object({
  actor: z.string(),
  motivation: z.string(),
  intrusion_status: z.enum(["attempted", "successful", "not_targeted"]),
  scope: z.string(),
  summary: z.string(),
  key_judgments: z.array(KeyJudgment).min(1),
  /** Published reporting the ground truth rests on. */
  sources: z.array(z.object({ title: z.string(), url: z.url() })).default([]),
});

/* ------------------------------ Red herrings ------------------------------ */

/**
 * How the engine decides you "fell for" a red herring. Deterministic, no LLM:
 * - judgment: you rated a linked key judgment above/below a threshold
 * - draft_mentions: your deliverable repeats a phrase from the misleading inject
 */
export const FellForRule = z.union([
  z.object({
    judgment: z.string(),
    above: z.number().min(0).max(1).optional(),
    below: z.number().min(0).max(1).optional(),
  }),
  z.object({ draft_mentions: z.array(z.string().min(2)).min(1) }),
]);

export const RedHerring = z.object({
  id: z.string().regex(/^rh\d+$/),
  inject_ref: z.string(),
  type: z.enum(["stale_ioc", "shared_tooling", "false_flag", "vendor_hype", "coincidence"]),
  lesson: z.string(),
  fell_for_if: FellForRule.optional(),
});

/* --------------------------------- Injects -------------------------------- */

export const InjectType = z.enum([
  "vendor_report",
  "ioc_feed",
  "soc_alert",
  "darkweb",
  "email",
  "news",
  "advisory",
]);

export const Inject = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  type: InjectType,
  title: z.string(),
  source: Source,
  provenance: Provenance,
  /** For emails: the stakeholder id who sent it, so replies thread correctly. */
  from: z.string().optional(),
  /** Simulated timestamp shown in the inbox, e.g. "2026-05-05 08:40". */
  received: z.string(),
  content: z.string().min(1),
  tags: z.array(z.string()).default([]),
});

export const Day = z.object({
  day: z.number().int().positive(),
  /** The simulated calendar date for this sim day. */
  date: z.iso.date(),
  injects: z.array(Inject).min(1),
});

/* ------------------------------- Deliverable ------------------------------ */

export const DeliverablePart = z.object({
  id: z.string().regex(/^[a-z0-9_-]+$/),
  label: z.string(),
  /** Stakeholder id this part is written for (audience fit). */
  audience: z.string().optional(),
  prompt: z.string(),
  max_sentences: z.number().int().positive().optional(),
  max_lines: z.number().int().positive().optional(),
});

export const Deliverable = z.object({
  type: z.enum(["finding", "assessment", "pir_set", "exec_brief"]),
  /** Day on which the deliverable becomes due (submission unlocks). */
  due_day: z.number().int().positive(),
  prompt: z.string(),
  parts: z.array(DeliverablePart).min(1),
  rubric_overrides: z.record(z.string(), z.unknown()).default({}),
});

/* ---------------------------------- Coach --------------------------------- */

/**
 * Coach-mode scaffolding. Hidden in Assessment mode. Hints are Socratic: each one
 * is a question that points at the gap, never the answer. Listed from gentle to pointed.
 */
export const TourEvent = z.enum(["inject_opened", "inject_flagged", "inject_pinned", "analysis_changed", "day_ended", "tab_opened", "document_saved", "judgment_set", "next"]);

export const TourStep = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Only shown on this sim day (default: any day). */
  day: z.number().int().positive().optional(),
  title: z.string(),
  body: z.string(),
  /** data-tour attribute of the element to spotlight. */
  target: z.string().optional(),
  /** What moves the tour on. "next" shows a Next button. */
  advance_on: z.object({ event: TourEvent, inject: z.string().optional(), tab: z.string().optional() }),
});

export const Coach = z.object({
  walkthrough: z.array(TourStep).default([]),
  inject_hints: z.record(z.string(), z.array(z.string().min(5)).min(1)).default({}),
  part_hints: z.record(z.string(), z.array(z.string().min(5)).min(1)).default({}),
  /** One worked example per part: a model sentence the player can study (Coach mode). */
  worked_examples: z.record(z.string(), z.string()).default({}),
});

/* -------------------------------- Analysis -------------------------------- */

/**
 * Optional ACH set-up. The question and starting hypotheses are shown to the player; the
 * reference matrix and the answer stay server-side until the debrief.
 */
export const ScenarioAnalysis = z.object({
  question: z.string(),
  hypotheses: z.array(z.object({ id: z.string().regex(/^h\d+$/), label: z.string(), description: z.string() })).min(2).max(6),
  /** The hypothesis published reporting supports (ground truth). */
  answer: z.string(),
  /** A senior's reading of the key evidence: inject x hypothesis ratings with a one-line reason. */
  reference: z
    .array(z.object({ inject: z.string(), ratings: z.record(z.string(), Rating), note: z.string() }))
    .default([]),
});

/* -------------------------------- Scenario -------------------------------- */

export const Skill = z.enum([
  "data_to_finding",
  "source_evaluation",
  "estimative_language",
  "structured_analysis",
  "attribution",
  "pirs",
  "briefing",
]);

export const ScenarioSchema = z
  .object({
    id: z.string().regex(/^s\d{2}-[a-z0-9-]+$/),
    title: z.string(),
    summary: z.string(),
    phase: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    skills: z.array(Skill).min(1),
    est_sessions: z.number().int().positive(),
    /** Year(s) of the real incident this retells; policy is 2025-2026 only. */
    incident_year: z.union([z.literal(2025), z.literal(2026)]),
    setting: Setting,
    ground_truth: GroundTruth,
    red_herrings: z.array(RedHerring).default([]),
    days: z.array(Day).min(1),
    deliverable: Deliverable,
    debrief_notes: z.string(),
    analysis: ScenarioAnalysis.optional(),
    coach: Coach.default({ walkthrough: [], inject_hints: {}, part_hints: {}, worked_examples: {} }),
  })
  .superRefine((s, ctx) => {
    // Cross-references the type system can't see. Each failure points at a path
    // so `npm run scenarios:check` tells the author exactly what to fix.
    const injectIds = new Set<string>();
    s.days.forEach((d, di) => {
      if (d.day !== di + 1) {
        ctx.addIssue({ code: "custom", path: ["days", di, "day"], message: `days must be numbered 1..n in order; expected ${di + 1}` });
      }
      d.injects.forEach((inj, ii) => {
        if (injectIds.has(inj.id)) {
          ctx.addIssue({ code: "custom", path: ["days", di, "injects", ii, "id"], message: `duplicate inject id "${inj.id}"` });
        }
        injectIds.add(inj.id);
        if (inj.provenance !== "simulated" && !inj.source.url) {
          ctx.addIssue({ code: "custom", path: ["days", di, "injects", ii, "source", "url"], message: "real or mixed injects must cite a source url" });
        }
        if (inj.from && !s.setting.stakeholders.some((st) => st.id === inj.from)) {
          ctx.addIssue({ code: "custom", path: ["days", di, "injects", ii, "from"], message: `unknown stakeholder "${inj.from}"` });
        }
      });
    });

    const kjIds = new Set(s.ground_truth.key_judgments.map((k) => k.id));
    if (kjIds.size !== s.ground_truth.key_judgments.length) {
      ctx.addIssue({ code: "custom", path: ["ground_truth", "key_judgments"], message: "duplicate key judgment id" });
    }

    s.red_herrings.forEach((rh, i) => {
      if (!injectIds.has(rh.inject_ref)) {
        ctx.addIssue({ code: "custom", path: ["red_herrings", i, "inject_ref"], message: `unknown inject "${rh.inject_ref}"` });
      }
      if (rh.fell_for_if && "judgment" in rh.fell_for_if && !kjIds.has(rh.fell_for_if.judgment)) {
        ctx.addIssue({ code: "custom", path: ["red_herrings", i, "fell_for_if", "judgment"], message: `unknown key judgment "${rh.fell_for_if.judgment}"` });
      }
    });

    if (s.deliverable.due_day > s.days.length) {
      ctx.addIssue({ code: "custom", path: ["deliverable", "due_day"], message: `due_day ${s.deliverable.due_day} is after the last day (${s.days.length})` });
    }
    s.deliverable.parts.forEach((p, i) => {
      if (p.audience && !s.setting.stakeholders.some((st) => st.id === p.audience)) {
        ctx.addIssue({ code: "custom", path: ["deliverable", "parts", i, "audience"], message: `unknown stakeholder "${p.audience}"` });
      }
    });

    // Coach references must point at real injects / parts.
    const partIds = new Set(s.deliverable.parts.map((p) => p.id));
    for (const id of Object.keys(s.coach.inject_hints)) {
      if (!injectIds.has(id)) ctx.addIssue({ code: "custom", path: ["coach", "inject_hints", id], message: `unknown inject "${id}"` });
    }
    for (const id of [...Object.keys(s.coach.part_hints), ...Object.keys(s.coach.worked_examples)]) {
      if (!partIds.has(id)) ctx.addIssue({ code: "custom", path: ["coach", id], message: `unknown deliverable part "${id}"` });
    }
    s.coach.walkthrough.forEach((st, i) => {
      if (st.advance_on.inject && !injectIds.has(st.advance_on.inject)) {
        ctx.addIssue({ code: "custom", path: ["coach", "walkthrough", i, "advance_on", "inject"], message: `unknown inject "${st.advance_on.inject}"` });
      }
    });

    if (s.analysis) {
      const hIds = new Set(s.analysis.hypotheses.map((h) => h.id));
      if (hIds.size !== s.analysis.hypotheses.length) ctx.addIssue({ code: "custom", path: ["analysis", "hypotheses"], message: "duplicate hypothesis id" });
      if (!hIds.has(s.analysis.answer)) ctx.addIssue({ code: "custom", path: ["analysis", "answer"], message: `unknown hypothesis "${s.analysis.answer}"` });
      s.analysis.reference.forEach((r, i) => {
        if (!injectIds.has(r.inject)) ctx.addIssue({ code: "custom", path: ["analysis", "reference", i, "inject"], message: `unknown inject "${r.inject}"` });
        for (const h of Object.keys(r.ratings)) {
          if (!hIds.has(h)) ctx.addIssue({ code: "custom", path: ["analysis", "reference", i, "ratings", h], message: `unknown hypothesis "${h}"` });
        }
      });
    }

    // Data policy: IOCs are stored defanged so nothing is clickable in the repo or exports.
    // Citations belong in source.url, never in the inject body.
    const live = /\bhttps?:\/\//i;
    s.days.forEach((d, di) =>
      d.injects.forEach((inj, ii) => {
        if (live.test(inj.content)) {
          ctx.addIssue({ code: "custom", path: ["days", di, "injects", ii, "content"], message: "inject content contains a live URL; defang IOCs as hxxp:// and [.]" });
        }
      }),
    );
  });

export type Scenario = z.infer<typeof ScenarioSchema>;
export type Inject = z.infer<typeof Inject>;
export type KeyJudgment = z.infer<typeof KeyJudgment>;
export type RedHerring = z.infer<typeof RedHerring>;
export type Stakeholder = z.infer<typeof Stakeholder>;
export type DeliverablePart = z.infer<typeof DeliverablePart>;
export type TourStep = z.infer<typeof TourStep>;
