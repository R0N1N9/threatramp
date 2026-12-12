import { describe, expect, it } from "vitest";
import { brier, calibrationBuckets, meanBrier, scoreJudgment } from "@/engine/scoring";
import { wordFor } from "@/engine/estimative";
import type { KeyJudgment } from "@/engine/scenario-schema";

const kj = (target: number, outcome: boolean): KeyJudgment => ({
  id: "kj1", statement: "x", outcome, target_probability: target, rationale: "",
});

describe("brier", () => {
  it("is 0 for a perfect, certain call", () => {
    expect(brier(1, true)).toBe(0);
    expect(brier(0, false)).toBe(0);
  });
  it("is 1 for a certain, wrong call", () => {
    expect(brier(1, false)).toBe(1);
  });
  it("is 0.25 for a coin flip either way", () => {
    expect(brier(0.5, true)).toBe(0.25);
    expect(brier(0.5, false)).toBe(0.25);
  });
  it("matches the formula for 0.8 on a true outcome", () => {
    expect(brier(0.8, true)).toBeCloseTo(0.04);
  });
  it("rejects probabilities outside [0, 1]", () => {
    expect(() => brier(1.1, true)).toThrow(RangeError);
  });
  it("averages over judgments", () => {
    expect(meanBrier([{ probability: 1, outcome: true }, { probability: 0, outcome: true }])).toBe(0.5);
    expect(meanBrier([])).toBeNull();
  });
});

describe("scoreJudgment direction", () => {
  it("on target within 10 points", () => {
    expect(scoreJudgment(kj(0.9, true), 0.85).direction).toBe("on_target");
  });
  it("overconfident when surer than the evidence", () => {
    expect(scoreJudgment(kj(0.1, false), 0.0).direction).toBe("on_target");
    expect(scoreJudgment(kj(0.7, true), 0.99).direction).toBe("overconfident");
  });
  it("overconfident when leaning the wrong way", () => {
    expect(scoreJudgment(kj(0.05, false), 0.7).direction).toBe("overconfident");
  });
  it("underconfident when hedging toward 50%", () => {
    expect(scoreJudgment(kj(0.95, true), 0.6).direction).toBe("underconfident");
  });
  it("carries estimative words for stated and target", () => {
    const s = scoreJudgment(kj(0.9, true), 0.3);
    expect(s.statedWord).toBe("unlikely");
    expect(s.targetWord).toBe("very likely");
  });
});

describe("estimative words (ICD 203 bands)", () => {
  it.each([
    [0.01, "almost no chance"], [0.1, "very unlikely"], [0.3, "unlikely"],
    [0.5, "roughly even chance"], [0.7, "likely"], [0.9, "very likely"], [0.99, "almost certainly"], [1, "almost certainly"],
  ])("%s -> %s", (p, w) => expect(wordFor(p)).toBe(w));
});

describe("calibration buckets", () => {
  it("compares stated probability with observed rate", () => {
    const b = calibrationBuckets([
      { probability: 0.9, outcome: true }, { probability: 0.85, outcome: false },
      { probability: 0.1, outcome: false },
    ]);
    expect(b).toHaveLength(2);
    expect(b[1]!.observedRate).toBe(0.5);
    expect(b[0]!.count).toBe(1);
  });
});
