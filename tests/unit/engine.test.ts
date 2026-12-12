import { describe, expect, it } from "vitest";
import { getScenario } from "@/engine/load-scenarios";
import { canEndDay, canSubmit, visibleInjects } from "@/engine/sim-clock";
import { evaluateHerring } from "@/engine/red-herrings";

const s = getScenario("s01-code-of-conduct")!;

describe("sim clock", () => {
  it("shows only day 1 injects on day 1", () => {
    const v = visibleInjects(s, 1);
    expect(v.every((i) => i.day === 1)).toBe(true);
    expect(v.length).toBe(s.days[0]!.injects.length);
  });
  it("releases later days cumulatively, newest first", () => {
    const v = visibleInjects(s, 3);
    expect(v[0]!.day).toBe(3);
    expect(new Set(v.map((i) => i.day))).toEqual(new Set([1, 2, 3]));
  });
  it("cannot end the last day, and submission unlocks on the due day", () => {
    expect(canEndDay(s, 3)).toBe(true);
    expect(canEndDay(s, 4)).toBe(false);
    expect(canSubmit(s, 3)).toBe(false);
    expect(canSubmit(s, 4)).toBe(true);
  });
});

describe("red herrings", () => {
  const [stale, hype, darkweb] = s.red_herrings;
  const base = { flaggedInjectIds: new Set<string>(), judgments: {}, draftText: "" };

  it("caught when flagged and not repeated", () => {
    expect(evaluateHerring(stale!, { ...base, flaggedInjectIds: new Set(["d1-feed"]), judgments: { kj7: 0.05 } }).status).toBe("caught");
  });
  it("fell for when the linked judgment crosses the threshold, even if flagged", () => {
    const r = evaluateHerring(darkweb!, { ...base, flaggedInjectIds: new Set(["d3-darkweb"]), judgments: { kj5: 0.6 } });
    expect(r.status).toBe("fell_for");
    expect(r.evidence).toMatch(/60%/);
  });
  it("fell for when the draft repeats hype phrasing (case-insensitive)", () => {
    expect(evaluateHerring(hype!, { ...base, draftText: "An ai-generated lure hit staff." }).status).toBe("fell_for");
  });
  it("ignored when neither flagged nor repeated", () => {
    expect(evaluateHerring(hype!, base).status).toBe("ignored");
  });
});
