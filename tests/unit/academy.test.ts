import { describe, expect, it } from "vitest";
import { loadAllLessonFiles, parseLesson } from "@/engine/load-scenarios";
import { lint } from "@/engine/linter";

const lessons = loadAllLessonFiles();

describe("academy content", () => {
  it("every lesson file is valid", () => {
    expect(lessons.length).toBeGreaterThan(0);
    for (const r of lessons) expect(r.ok ? [] : r.errors, r.file).toEqual([]);
  });

  // A rewrite drill is only fair if the model answer passes the same rules the learner must clear,
  // and the original actually fails at least one of them.
  for (const r of lessons) {
    if (!r.ok) continue;
    for (const s of r.lesson.sections) {
      if (s.kind !== "rewrite") continue;
      it(`${r.lesson.id}/${s.id}: model answer clears ${s.must_clear.join(", ")}`, () => {
        const opts = { requireConfidence: s.must_clear.includes("missing_confidence") };
        const fired = lint(s.model_answer, opts).map((i) => i.rule);
        expect(fired.filter((x) => s.must_clear.includes(x))).toEqual([]);
        const original = lint(s.original, opts).map((i) => i.rule);
        expect(original.some((x) => s.must_clear.includes(x))).toBe(true);
      });
    }
  }

  it("rejects a quiz with two correct answers", () => {
    const r = parseLesson(`id: a99-x
tier: 1
order: 1
title: x
minutes: 5
summary: x
objectives: [x]
takeaways: [x]
sections:
  - { kind: read, title: x, body: x }
  - kind: quiz
    id: q
    question: x
    choices:
      - { text: a, correct: true, why: x }
      - { text: b, correct: true, why: x }
`);
    expect(r.ok).toBe(false);
  });
});
