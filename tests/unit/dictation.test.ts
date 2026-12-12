import { describe, expect, it } from "vitest";
import { applySpokenPunctuation, spliceDictation } from "@/engine/dictation";

describe("dictation helpers", () => {
  it("turns spoken punctuation into symbols", () => {
    expect(applySpokenPunctuation("we assess this is likely comma 70 percent full stop")).toBe("we assess this is likely, 70% .".replace(" .", "."));
    expect(applySpokenPunctuation("see open bracket d2-sf-logs close bracket new line next")).toBe("see [d2-sf-logs]\nnext");
    expect(applySpokenPunctuation("is it real question mark")).toBe("is it real?");
  });

  it("splices at the caret with spacing and capitals", () => {
    expect(spliceDictation("", 0, 0, "we assess")).toEqual({ text: "We assess", caret: 9 });
    expect(spliceDictation("Data left.", 10, 10, "high confidence")).toEqual({ text: "Data left. High confidence", caret: 26 });
    expect(spliceDictation("very likely", 11, 11, "comma based on logs")).toEqual({ text: "very likely, based on logs", caret: 26 });
    expect(spliceDictation("ab", 1, 1, "")).toEqual({ text: "ab", caret: 1 });
  });
});
