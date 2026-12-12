/**
 * Analytic standards linter.
 *
 * Deterministic rules (regex, no LLM) that run live while you draft. Each rule
 * encodes a habit that separates finished intelligence from notes:
 *
 *   bluf_missing        the answer isn't in the first sentence
 *   absolute_language   "definitely", "proves": certainty intel rarely has
 *   hedge_stack         "could possibly": two hedges that cancel into mush
 *   vague_probability   "probably", "maybe": words with no agreed number
 *   passive_attribution "it is believed": who believes it, on what basis?
 *   missing_confidence  no "low / moderate / high confidence" anywhere
 *   unsourced_judgment  a judgment with no [evidence] link
 *   unknown_reference   an [evidence] link that points at nothing
 *   word_number_mismatch "likely (90%)": the word and the number disagree
 *
 * Evidence links are inject ids in square brackets, e.g. [d2-soc-hunt].
 * The draft editor's autofill inserts them for you.
 */
import { ESTIMATIVE_BANDS, wordFor } from "./estimative";

export type LintRule =
  | "bluf_missing"
  | "absolute_language"
  | "hedge_stack"
  | "vague_probability"
  | "passive_attribution"
  | "missing_confidence"
  | "unsourced_judgment"
  | "unknown_reference"
  | "word_number_mismatch";

export type Severity = "error" | "warning" | "info";

export interface LintIssue {
  rule: LintRule;
  severity: Severity;
  /** Character offsets into the text; whole-document issues use 0..0. */
  start: number;
  end: number;
  excerpt: string;
  /** Plain statement of the problem (shown in Assessment and Coach mode). */
  message: string;
  /** Socratic nudge (Coach mode only): a question, never the answer. */
  nudge: string;
}

export interface LintOptions {
  /** Inject ids the analyst can cite. */
  evidenceIds?: Iterable<string>;
  /** Short parts (e.g. a 3-line board answer) may skip the confidence-statement rule. */
  requireConfidence?: boolean;
}

/* ------------------------------- vocabulary ------------------------------ */

const ESTIMATIVE_WORDS = ESTIMATIVE_BANDS.map((b) => b.word);
// Longest first so "very likely" wins over "likely".
const ESTIMATIVE_RE = new RegExp(
  `\\b(${[...ESTIMATIVE_WORDS].sort((a, b) => b.length - a.length).map((w) => w.replace(/ /g, "\\s+")).join("|")})\\b`,
  "i",
);
const JUDGMENT_RE = new RegExp(`${ESTIMATIVE_RE.source}|\\b(we|i)\\s+(assess|judge|estimate)\\b|\\bassess(ed|ment)?\\b`, "i");

const ABSOLUTE = [
  "definitely", "certainly", "undoubtedly", "without (?:a )?doubt", "no doubt", "guaranteed",
  "proves?", "proven", "100%", "impossible", "always", "never", "clearly", "obviously", "for sure",
];
const ABSOLUTE_RE = new RegExp(`(?<!almost\\s)\\b(${ABSOLUTE.join("|")})(?=\\W|$)`, "gi");

const HEDGES = "may|might|could|possibly|potentially|perhaps|maybe|probably|conceivably";
const HEDGE_STACK_RE = new RegExp(`\\b(${HEDGES})\\s+(?:\\w+\\s+)?(${HEDGES})\\b`, "gi");

const VAGUE = ["probably", "possibly", "potentially", "perhaps", "maybe", "presumably", "conceivably", "there is a chance", "a good chance"];
const VAGUE_RE = new RegExp(`\\b(${VAGUE.join("|")})\\b`, "gi");

const PASSIVE = [
  "it is (?:believed|thought|assessed|said|reported|understood|suspected)",
  "(?:is|are|was|were) (?:believed|thought|said|suspected) to",
  "has been attributed",
  "reportedly",
  "some (?:researchers|experts|analysts|sources) (?:say|believe|think|suggest)",
];
const PASSIVE_RE = new RegExp(`\\b(${PASSIVE.join("|")})\\b`, "gi");

const CONFIDENCE_RE = /\b(low|moderate|medium|high)[- ]confidence\b/i;
const REF_RE = /\[([a-z0-9][a-z0-9-]*)\]/gi;
const PERCENT_RE = /(\d{1,3})\s?%/;

/* -------------------------------- helpers -------------------------------- */

export interface Sentence {
  text: string;
  start: number;
  end: number;
}

/** Split into sentences, keeping offsets. Good enough for prose; not a full NLP tokenizer. */
export function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  const re = /[^.!?\n]+(?:[.!?]+(?=\s|$)|\n|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    const raw = m[0];
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (trimmed.length > 0) out.push({ text: trimmed, start: m.index + lead, end: m.index + lead + trimmed.length });
  }
  return out;
}

function issue(rule: LintRule, severity: Severity, start: number, end: number, text: string, message: string, nudge: string): LintIssue {
  return { rule, severity, start, end, excerpt: text.slice(start, end), message, nudge };
}

/* --------------------------------- lint ---------------------------------- */

export function lint(text: string, opts: LintOptions = {}): LintIssue[] {
  const issues: LintIssue[] = [];
  if (!text.trim()) return issues;
  const known = new Set(opts.evidenceIds ?? []);
  const sentences = splitSentences(text);

  // BLUF: the first sentence should carry the judgment.
  const first = sentences[0];
  if (first && !JUDGMENT_RE.test(first.text)) {
    issues.push(issue("bluf_missing", "warning", first.start, first.end, text,
      "The first sentence doesn't state a judgment. Put the bottom line up front.",
      "If your reader stops after one sentence, what do they need to know?"));
  }

  for (const m of text.matchAll(ABSOLUTE_RE)) {
    const w = m[0];
    issues.push(issue("absolute_language", "warning", m.index!, m.index! + w.length, text,
      `"${w}" claims certainty. Use an estimative word with a probability you can defend.`,
      `You wrote "${w}". What's your actual confidence, and what would it take to be wrong?`));
  }

  for (const m of text.matchAll(HEDGE_STACK_RE)) {
    issues.push(issue("hedge_stack", "warning", m.index!, m.index! + m[0].length, text,
      `"${m[0]}" stacks two hedges. Pick one calibrated word.`,
      `"${m[0]}": is that 20% or 60%? Which single word says that?`));
  }

  for (const m of text.matchAll(VAGUE_RE)) {
    // Inside a hedge stack it's already reported.
    if (issues.some((i) => i.rule === "hedge_stack" && m.index! >= i.start && m.index! < i.end)) continue;
    issues.push(issue("vague_probability", "info", m.index!, m.index! + m[0].length, text,
      `"${m[0]}" has no agreed probability. Use an ICD 203 word (${ESTIMATIVE_WORDS.join(", ")}).`,
      `When you say "${m[0]}", would your reader guess the same number you mean?`));
  }

  for (const m of text.matchAll(PASSIVE_RE)) {
    issues.push(issue("passive_attribution", "warning", m.index!, m.index! + m[0].length, text,
      `"${m[0]}" hides who holds the view. Say who assesses it, or that you do.`,
      `Who believes this? You, a vendor, an anonymous post? Would the reader weigh them the same?`));
  }

  if (opts.requireConfidence !== false && !CONFIDENCE_RE.test(text)) {
    issues.push(issue("missing_confidence", "warning", 0, 0, text,
      "No confidence level stated. Add low, moderate or high confidence and its basis.",
      "How solid is the evidence under your main judgment? What would a sceptical reviewer poke at?"));
  }

  for (const s of sentences) {
    const refs = [...s.text.matchAll(REF_RE)].map((r) => r[1]!);
    if (JUDGMENT_RE.test(s.text) && refs.length === 0) {
      issues.push(issue("unsourced_judgment", "info", s.start, s.end, text,
        "This judgment cites no evidence. Link the inject it rests on, e.g. [d2-soc-hunt].",
        "Which inject would you point to if someone asked how you know?"));
    }
    const pct = s.text.match(PERCENT_RE);
    const word = s.text.match(ESTIMATIVE_RE);
    if (pct && word) {
      const p = Number(pct[1]) / 100;
      const said = word[1]!.toLowerCase().replace(/\s+/g, " ");
      const fits = wordFor(p);
      if (p <= 1 && said !== fits) {
        issues.push(issue("word_number_mismatch", "warning", s.start, s.end, text,
          `"${said}" and ${pct[0]} disagree. ${pct[0]} is "${fits}".`,
          `Your word says one thing and your number another. Which one do you actually mean?`));
      }
    }
  }

  if (known.size > 0) {
    for (const m of text.matchAll(REF_RE)) {
      if (!known.has(m[1]!)) {
        issues.push(issue("unknown_reference", "error", m.index!, m.index! + m[0].length, text,
          `[${m[1]}] doesn't match any inject you have.`,
          "Which inject did you mean to cite?"));
      }
    }
  }

  return issues.sort((a, b) => a.start - b.start);
}
