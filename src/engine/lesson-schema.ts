/**
 * Academy lesson contract. Lessons are data, like scenarios: one YAML per lesson in
 * /academy, validated here and by `npm run scenarios:check`.
 *
 * A lesson is a short sequence of sections: read an idea, see it in a real case,
 * then practise it straight away (quiz, calibration drill, or rewrite-until-it-passes).
 */
import { z } from "zod";
import type { LintRule } from "./linter";

export const TIERS = {
  1: { name: "Analyst", focus: "From indicators to findings" },
  2: { name: "Senior Analyst", focus: "Judgment under uncertainty" },
  3: { name: "Lead Analyst", focus: "Structured analysis and attribution" },
  4: { name: "Principal Analyst", focus: "Requirements, programmes and leadership" },
} as const;

const LINT_RULES = [
  "bluf_missing", "absolute_language", "hedge_stack", "vague_probability", "passive_attribution",
  "missing_confidence", "unsourced_judgment", "unknown_reference", "word_number_mismatch",
] as const satisfies readonly LintRule[];

const Read = z.object({ kind: z.literal("read"), title: z.string(), body: z.string() });

const Example = z.object({
  kind: z.literal("example"),
  title: z.string(),
  body: z.string(),
  source: z.object({ title: z.string(), url: z.url() }).optional(),
});

const Quiz = z.object({
  kind: z.literal("quiz"),
  id: z.string().regex(/^[a-z0-9-]+$/),
  question: z.string(),
  choices: z
    .array(z.object({ text: z.string(), correct: z.boolean().default(false), why: z.string() }))
    .min(2)
    .refine((c) => c.filter((x) => x.correct).length === 1, "exactly one choice must be correct"),
});

/** Rate statements, then see how your numbers score. Calibration is a skill you train. */
const Calibrate = z.object({
  kind: z.literal("calibrate"),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  intro: z.string(),
  items: z.array(z.object({ statement: z.string(), outcome: z.boolean(), note: z.string() })).min(2),
});

/** Rewrite a weak sentence until the linter rules listed in must_clear stop firing. */
const Rewrite = z.object({
  kind: z.literal("rewrite"),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  prompt: z.string(),
  original: z.string(),
  must_clear: z.array(z.enum(LINT_RULES)).min(1),
  model_answer: z.string(),
});

export const Section = z.discriminatedUnion("kind", [Read, Example, Quiz, Calibrate, Rewrite]);
export type Section = z.infer<typeof Section>;

export const LessonSchema = z.object({
  id: z.string().regex(/^a\d{2}-[a-z0-9-]+$/),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  order: z.number().int().positive(),
  title: z.string(),
  minutes: z.number().int().positive().max(20),
  summary: z.string(),
  objectives: z.array(z.string()).min(1),
  /** Scenario this lesson prepares you for (shown as "practise it"). */
  practice_scenario: z.string().optional(),
  sections: z.array(Section).min(2),
  takeaways: z.array(z.string()).min(1),
});

export type Lesson = z.infer<typeof LessonSchema>;
