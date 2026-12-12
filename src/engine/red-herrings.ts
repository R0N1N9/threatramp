/**
 * Red-herring report.
 *
 * Real intel is full of plausible noise: stale indicators, tooling that many
 * groups share, vendor hype. A senior analyst notices it and says so. Here each
 * planted red herring ends up in one of three states:
 *   caught   - you flagged the inject as suspect and didn't repeat its claim
 *   fell_for - your judgments or your write-up carried its claim forward
 *   ignored  - neither: you didn't flag it, but it didn't mislead you either
 */
import type { RedHerring } from "./scenario-schema";

export type HerringStatus = "caught" | "fell_for" | "ignored";

export interface HerringInput {
  flaggedInjectIds: Set<string>;
  judgments: Record<string, number>;
  /** All deliverable text joined, used for draft_mentions rules. */
  draftText: string;
}

export interface HerringResult {
  id: string;
  injectRef: string;
  type: RedHerring["type"];
  lesson: string;
  status: HerringStatus;
  flagged: boolean;
  evidence: string | null;
}

export function evaluateHerring(rh: RedHerring, input: HerringInput): HerringResult {
  const flagged = input.flaggedInjectIds.has(rh.inject_ref);
  let fell = false;
  let evidence: string | null = null;
  const rule = rh.fell_for_if;

  if (rule && "judgment" in rule) {
    const p = input.judgments[rule.judgment];
    if (p !== undefined) {
      if (rule.above !== undefined && p > rule.above) {
        fell = true;
        evidence = `You rated ${rule.judgment} at ${Math.round(p * 100)}%.`;
      }
      if (rule.below !== undefined && p < rule.below) {
        fell = true;
        evidence = `You rated ${rule.judgment} at ${Math.round(p * 100)}%.`;
      }
    }
  } else if (rule && "draft_mentions" in rule) {
    const text = input.draftText.toLowerCase();
    const hit = rule.draft_mentions.find((m) => text.includes(m.toLowerCase()));
    if (hit) {
      fell = true;
      evidence = `Your deliverable says "${hit}".`;
    }
  }

  // Falling for it outranks flagging it: you saw the doubt and used it anyway.
  const status: HerringStatus = fell ? "fell_for" : flagged ? "caught" : "ignored";
  return { id: rh.id, injectRef: rh.inject_ref, type: rh.type, lesson: rh.lesson, status, flagged, evidence };
}
