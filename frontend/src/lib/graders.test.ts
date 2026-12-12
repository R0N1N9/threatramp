import { describe, expect, it } from "vitest";
import vectors from "@curriculum/labs/grader_vectors.json";
import sigmaLabs from "@curriculum/labs/sigma_labs.json";
import yaraLabs from "@curriculum/labs/yara_labs.json";
import triageDrills from "@curriculum/labs/triage_drills.json";
import { scoreDrill } from "../components/labs/TriageWorkbench";
import { evaluateSigmaRule, evaluateYaraRule } from "./evaluators";
import { reviewAt, scheduleReview, NEW_CARD, nextInterval, retrievability } from "./fsrs";
import { awayLength, monthsBefore, monthsBetween } from "./dates";
import { parseBackup, sanitizeProgress } from "./storage";
import type { SigmaLab, TriageAction, TriageDrill, TriagePriority, YaraLab } from "./types";

const SIGMA = new Map((sigmaLabs as unknown as SigmaLab[]).map((l) => [l.id, l]));
const YARA = new Map((yaraLabs as unknown as YaraLab[]).map((l) => [l.id, l]));

describe("browser graders agree with the Python graders", () => {
  for (const [i, v] of (vectors as Array<Record<string, unknown>>).entries()) {
    it(`${v.kind} ${v.lab_id} #${i}`, () => {
      const res =
        v.kind === "sigma"
          ? evaluateSigmaRule(v.rule as string, SIGMA.get(v.lab_id as string)!.true_positives, SIGMA.get(v.lab_id as string)!.benign_negatives)
          : evaluateYaraRule(v.rule as string, YARA.get(v.lab_id as string)!.true_positives, YARA.get(v.lab_id as string)!.benign_negatives);
      expect({
        valid: res.valid_syntax,
        tp: res.valid_syntax ? res.tp_matched : 0,
        fp: res.valid_syntax ? res.fp_triggered : 0,
        passed: res.passed,
      }).toEqual({ valid: v.valid, tp: v.tp_matched, fp: v.fp_triggered, passed: v.passed });
    });
  }
});

describe("triage scoring", () => {
  const drill = (triageDrills as unknown as TriageDrill[])[0];
  const perfectP = Object.fromEntries(drill.items.map((i) => [i.id, i.ground_truth_priority])) as Record<string, TriagePriority>;
  const perfectA = Object.fromEntries(drill.items.map((i) => [i.id, i.ground_truth_actions])) as Record<string, TriageAction[]>;
  const ALL: TriageAction[] = ["emergency_patch", "block_ioc", "hunt_telemetry", "isolate_host", "tune_false_positive", "monitor_only"];

  it("gives 100 for the answer key and 0 for nothing", () => {
    expect(scoreDrill(drill, perfectP, perfectA)).toBe(100);
    expect(scoreDrill(drill, {}, {})).toBe(0);
  });
  it("does not reward ticking every action", () => {
    const everything = Object.fromEntries(drill.items.map((i) => [i.id, ALL]));
    expect(scoreDrill(drill, perfectP, everything)).toBeLessThan(80);
  });
});

describe("scheduler", () => {
  it("matches the Python reference values", () => {
    const s1 = scheduleReview(NEW_CARD, 3);
    expect(s1.stability).toBe(3.7145);
    expect(s1.difficulty).toBe(5.1618);
    expect(nextInterval(10)).toBe(10);
    expect(retrievability(10, 10)).toBeCloseTo(0.9, 9);
    const s2 = scheduleReview(s1, 3, s1.scheduled_days);
    expect(s2.stability).toBeGreaterThan(s1.stability);
    expect(scheduleReview(s1, 3, 0).stability).toBe(s1.stability);
  });
  it("brings an Again card back in the same sitting", () => {
    const now = new Date("2026-01-01T10:00:00Z");
    const again = reviewAt(scheduleReview(NEW_CARD, 3), 1, now);
    expect(new Date(again.due_iso!).getTime() - now.getTime()).toBe(10 * 60_000);
    const good = reviewAt(NEW_CARD, 3, now);
    expect(new Date(good.due_iso!).getTime() - now.getTime()).toBe(good.scheduled_days * 86_400_000);
  });
});

describe("dates", () => {
  it("handles month ends and ranges", () => {
    expect(monthsBefore("2026-03-31", 1)).toBe("2026-02-28");
    expect(monthsBefore("2026-12-12", 14)).toBe("2025-10-12");
    expect(monthsBetween("2025-11-20", "2026-02-01")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
    expect(awayLength("2025-10-12", "2026-12-12")).toBe("1 year and 2 months");
  });
});

describe("backup import", () => {
  it("rejects files that are not backups", () => {
    expect(() => parseBackup("not json")).toThrow();
    expect(() => parseBackup("[1,2]")).toThrow();
    expect(() => parseBackup('"hello"')).toThrow();
  });
  it("repairs wrongly typed fields instead of storing them", () => {
    const p = sanitizeProgress({ version: 2, caughtUp: "oops", cards: { a: { stability: "x", reps: -3 } }, triageScores: { d: 900 }, awayStart: 5 });
    expect(p.caughtUp).toEqual([]);
    expect(p.cards.a).toMatchObject({ stability: 0, reps: 0, difficulty: 5 });
    expect(p.triageScores.d).toBe(100);
    expect(p.awayStart).toBeNull();
  });
  it("carries lab progress over from the old format", () => {
    const p = sanitizeProgress({ version: 1, completedSigmaLabs: ["s1"], completedPivotLabs: ["p1"], caughtUpEvents: ["kev-x"], fsrsStates: { c: { stability: 3, difficulty: 5, reps: 1, lapses: 0, scheduled_days: 3 } } });
    expect(p.sigmaDone).toEqual(["s1"]);
    expect(p.pivotDone).toEqual(["p1"]);
    expect(p.caughtUp).toEqual([]);
    expect(p.cards.c.reps).toBe(1);
  });
});
