import { describe, expect, it } from "vitest";
import { type Analysis, compareToReference, isDiagnostic, nextId, scoreHypotheses, sensitiveItems } from "@/engine/ach";

function matrix(): Analysis {
  return {
    hypotheses: [
      { id: "h1", label: "Third-party token theft", custom: false },
      { id: "h2", label: "Vishing of our staff", custom: false },
      { id: "h3", label: "Fabricated claim", custom: false },
    ],
    evidence: [
      { id: "e1", inject: "logs", text: "Drift connected-app user ran bulk queries", weight: "high", tags: [] },
      { id: "e2", inject: "claim", text: "Extortion email claims ShinyHunters", weight: "low", tags: [] },
      { id: "e3", inject: "apps", text: "No new connected app authorised", weight: "medium", tags: [] },
    ],
    cells: {
      e1: { h1: "CC", h2: "I", h3: "II" },
      e2: { h1: "C", h2: "C", h3: "C" },
      e3: { h1: "C", h2: "I", h3: "N" },
    },
  };
}

describe("ACH scoring", () => {
  it("ranks by weighted inconsistency, least first", () => {
    const s = scoreHypotheses(matrix());
    expect(s.map((x) => x.id)).toEqual(["h1", "h2", "h3"]);
    expect(s[0]?.inconsistency).toBe(0);
    // h2: e1 I (1 x 1.5) + e3 I (1 x 1) = 2.5; h3: e1 II (2 x 1.5) = 3
    expect(s[1]?.inconsistency).toBe(2.5);
    expect(s[2]?.inconsistency).toBe(3);
  });

  it("flags evidence consistent with everything as non-diagnostic", () => {
    const a = matrix();
    expect(isDiagnostic(a, "e1")).toBe(true);
    expect(isDiagnostic(a, "e2")).toBe(false);
    expect(isDiagnostic({ ...a, cells: { e1: { h1: "C" } } }, "e1")).toBeNull();
  });

  it("finds the items the conclusion hinges on", () => {
    const a = matrix();
    // Without e1, h1 (0) still leads but h3 drops to 0 too: a tie, so e1 is sensitive.
    expect(sensitiveItems(a)).toEqual(["e1"]);
  });

  it("compares readings with a reference by direction, not exact grade", () => {
    const c = compareToReference(matrix(), [
      { inject: "logs", ratings: { h1: "C", h2: "II", h3: "I" }, note: "" },
      { inject: "missing", ratings: { h1: "C", h2: "I" }, note: "" },
      { inject: "claim", ratings: { h1: "C", h2: "C", h3: "C" }, note: "" },
    ]);
    expect(c[0]).toMatchObject({ onBoard: true, agreed: 3, compared: 3, diagnostic: true });
    expect(c[1]).toMatchObject({ onBoard: false, compared: 0, diagnostic: true });
    expect(c[2]).toMatchObject({ diagnostic: false });
  });

  it("allocates the next free id", () => {
    expect(nextId("e", [{ id: "e1" }, { id: "e3" }])).toBe("e2");
    expect(nextId("hc", [])).toBe("hc1");
  });
});

import { getScenarios } from "@/engine/load-scenarios";

describe("scenario ACH references", () => {
  // A reference matrix that points away from its own answer would teach the wrong lesson.
  for (const s of getScenarios().values()) {
    if (!s.analysis) continue;
    it(`${s.id}: the reference matrix ranks the answer least inconsistent`, () => {
      const a: Analysis = {
        hypotheses: s.analysis!.hypotheses.map((h) => ({ id: h.id, label: h.label, custom: false })),
        evidence: s.analysis!.reference.map((r, i) => ({ id: `e${i + 1}`, inject: r.inject, text: r.inject, weight: "medium" as const, tags: [] })),
        cells: Object.fromEntries(s.analysis!.reference.map((r, i) => [`e${i + 1}`, r.ratings])),
      };
      const [first, second] = scoreHypotheses(a);
      expect(first?.id).toBe(s.analysis!.answer);
      expect(second && second.inconsistency > first!.inconsistency).toBe(true);
    });
  }
});
