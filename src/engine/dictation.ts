/**
 * Pure helpers for dictation: turn spoken punctuation into symbols and splice a dictated
 * phrase into existing text at the caret with sensible spacing and capitals.
 * Kept here (no React) so it can be unit-tested.
 */

/** Spoken commands people use with OS dictation on Windows and macOS. Longest first. */
const SPOKEN: [RegExp, string][] = [
  [/\b(new paragraph)\b/gi, "\n\n"],
  [/\b(new line|next line)\b/gi, "\n"],
  [/\b(full stop|period)\b/gi, "."],
  [/\bquestion mark\b/gi, "?"],
  [/\bexclamation (mark|point)\b/gi, "!"],
  [/\bcomma\b/gi, ","],
  [/\bsemicolon\b/gi, ";"],
  [/\bcolon\b/gi, ":"],
  [/\b(open|left) bracket\b/gi, "["],
  [/\b(close|right) bracket\b/gi, "]"],
  [/\b(open|left) paren(thesis)?\b/gi, "("],
  [/\b(close|right) paren(thesis)?\b/gi, ")"],
  [/\bpercent\b/gi, "%"],
];

export function applySpokenPunctuation(phrase: string): string {
  let s = phrase;
  for (const [re, sym] of SPOKEN) s = s.replace(re, sym);
  return s
    .replace(/[ \t]+([.,;:?!%\])])/g, "$1") // no space before closing punctuation
    .replace(/([[(])[ \t]+/g, "$1") // no space after opening brackets
    .replace(/[ \t]*\n[ \t]*/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Insert a dictated phrase at [start, end). Adds a space if needed, and capitalises the first
 * letter at the start of the text or after a sentence end. Returns the new text and caret.
 */
export function spliceDictation(text: string, start: number, end: number, phrase: string): { text: string; caret: number } {
  let p = applySpokenPunctuation(phrase);
  if (!p) return { text, caret: end };
  const before = text.slice(0, start);
  const after = text.slice(end);
  const sentenceStart = /(^|[.!?]\s*|\n\s*)$/.test(before);
  if (sentenceStart) p = p.charAt(0).toUpperCase() + p.slice(1);
  const needsSpace = before.length > 0 && !/[\s([]$/.test(before) && !/^[.,;:?!%\])\n]/.test(p);
  const insert = (needsSpace ? " " : "") + p;
  return { text: before + insert + after, caret: start + insert.length };
}
