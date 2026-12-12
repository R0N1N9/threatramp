import { describe, expect, it } from "vitest";
import { lint, splitSentences } from "@/engine/linter";

const rules = (text: string, opts = {}) => lint(text, opts).map((i) => i.rule);
const GOOD =
  "We assess it is very likely (85%) that Halverson received the campaign [d2-soc-hunt]. " +
  "No data was accessed [d4-soc-update]. We have high confidence because sender domains match exactly.";

describe("linter", () => {
  it("passes a clean finding", () => {
    expect(lint(GOOD, { evidenceIds: ["d2-soc-hunt", "d4-soc-update"] })).toEqual([]);
  });

  it("flags a missing bottom line in the first sentence", () => {
    expect(rules("Yesterday the SOC ran a hunt. We assess it is likely the campaign [x]. High confidence.")).toContain("bluf_missing");
  });

  it("flags absolute language but not 'almost certainly'", () => {
    expect(rules("This is definitely the campaign.")).toContain("absolute_language");
    expect(rules("This is almost certainly the campaign [a]. High confidence.")).not.toContain("absolute_language");
  });

  it("flags hedge stacks once, not also as vague", () => {
    const r = rules("The actor could possibly be state-backed.");
    expect(r.filter((x) => x === "hedge_stack")).toHaveLength(1);
    expect(r).not.toContain("vague_probability");
  });

  it("flags vague probability words", () => {
    expect(rules("It is probably the campaign.")).toContain("vague_probability");
  });

  it("flags passive attribution", () => {
    expect(rules("It is believed that a state actor is behind this.")).toContain("passive_attribution");
    expect(rules("The group is thought to operate from abroad.")).toContain("passive_attribution");
  });

  it("requires a confidence statement unless switched off", () => {
    expect(rules("We assess it is likely [a].")).toContain("missing_confidence");
    expect(rules("We assess it is likely [a].", { requireConfidence: false })).not.toContain("missing_confidence");
    expect(rules("We assess it is likely [a]. Moderate confidence.")).not.toContain("missing_confidence");
  });

  it("flags judgments without an evidence link", () => {
    expect(rules("We assess it is likely the campaign. High confidence.")).toContain("unsourced_judgment");
  });

  it("flags unknown evidence references", () => {
    const issues = lint("We assess it is likely [nope]. High confidence.", { evidenceIds: ["d1-feed"] });
    expect(issues.find((i) => i.rule === "unknown_reference")?.excerpt).toBe("[nope]");
  });

  it("flags a word that disagrees with its number", () => {
    expect(rules("We assess it is likely (95%) the campaign [a]. High confidence.")).toContain("word_number_mismatch");
    expect(rules("We assess it is very likely (85%) the campaign [a]. High confidence.")).not.toContain("word_number_mismatch");
  });

  it("gives Socratic nudges that ask, not tell", () => {
    for (const i of lint("This is definitely it. It is believed to be state-backed.")) {
      expect(i.nudge.trim().endsWith("?")).toBe(true);
    }
  });

  it("reports offsets that point at the offending text", () => {
    const text = "We assess this. It is definitely bad.";
    const i = lint(text).find((x) => x.rule === "absolute_language")!;
    expect(text.slice(i.start, i.end)).toBe("definitely");
  });

  it("returns nothing for empty text", () => {
    expect(lint("   ")).toEqual([]);
  });
});

describe("splitSentences", () => {
  it("splits on terminal punctuation and newlines with offsets", () => {
    const s = splitSentences("One. Two!\nThree");
    expect(s.map((x) => x.text)).toEqual(["One.", "Two!", "Three"]);
    expect(s[1]!.start).toBe(5);
  });
});
