/**
 * Deterministic in-browser Sigma and YARA rule evaluators.
 * Mirrors `backend/core/evaluators.py` for zero-latency client-side grading.
 */

import yaml from "js-yaml";
import type { SigmaLogFixture, YaraSampleFixture } from "./types";

export interface FixtureEvalResult {
  fixture_id: string;
  description: string;
  matched: boolean;
  expected_match: boolean;
  passed: boolean;
  details: string;
}

export interface RuleEvalSummary {
  valid_syntax: boolean;
  syntax_error?: string;
  tp_matched: number;
  tp_total: number;
  fp_triggered: number;
  bn_total: number;
  passed: boolean;
  results: FixtureEvalResult[];
}

function ipToUint32(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let acc = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    acc = (acc << 8) | n;
  }
  return acc >>> 0;
}

function matchCidr(ipStr: string, cidrStr: string): boolean {
  const [netIp, prefixStr] = cidrStr.split("/");
  const ipNum = ipToUint32(ipStr);
  const netNum = ipToUint32(netIp || "");
  const prefix = Number(prefixStr);
  if (
    ipNum === null ||
    netNum === null ||
    !Number.isInteger(prefix) ||
    prefix < 0 ||
    prefix > 32
  ) {
    return false;
  }
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipNum & mask) === (netNum & mask);
}

function wildcardToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  const rx = "^" + escaped.replace(/\*/g, ".*").replace(/\?/g, ".") + "$";
  return new RegExp(rx, "i");
}

function getFieldValue(event: Record<string, unknown>, fieldName: string): unknown {
  if (fieldName in event) return event[fieldName];
  const low = fieldName.toLowerCase();
  for (const [k, v] of Object.entries(event)) {
    if (k.toLowerCase() === low) return v;
  }
  if (fieldName.includes(".")) {
    let curr: unknown = event;
    for (const part of fieldName.split(".")) {
      if (!curr || typeof curr !== "object") return undefined;
      const obj = curr as Record<string, unknown>;
      const foundKey = Object.keys(obj).find(
        (k) => k.toLowerCase() === part.toLowerCase()
      );
      if (!foundKey) return undefined;
      curr = obj[foundKey];
    }
    return curr;
  }
  return undefined;
}

function matchSingleValue(
  actual: unknown,
  pattern: unknown,
  modifiers: string[]
): boolean {
  if (actual === undefined || actual === null) {
    return pattern === null || pattern === undefined;
  }
  if (Array.isArray(actual)) {
    return actual.some((item) => matchSingleValue(item, pattern, modifiers));
  }
  const aStr = String(actual);
  const pStr = String(pattern);

  if (modifiers.includes("cidr")) {
    return matchCidr(aStr, pStr);
  }
  if (modifiers.includes("re")) {
    try {
      const cleaned = pStr.startsWith("(?i)") ? pStr.slice(4) : pStr;
      const flags = pStr.startsWith("(?i)") ? "i" : "";
      return new RegExp(cleaned, flags).test(aStr);
    } catch {
      return false;
    }
  }

  const aLow = aStr.toLowerCase();
  const pLow = pStr.toLowerCase();
  if (modifiers.includes("contains")) return aLow.includes(pLow);
  if (modifiers.includes("startswith")) return aLow.startsWith(pLow);
  if (modifiers.includes("endswith")) return aLow.endsWith(pLow);

  if (pLow.includes("*") || pLow.includes("?")) {
    return wildcardToRegex(pLow).test(aLow);
  }
  return aLow === pLow;
}

function matchFieldClause(
  event: Record<string, unknown>,
  rawKey: string,
  expected: unknown
): boolean {
  const parts = rawKey.split("|");
  const fieldName = parts[0];
  const modifiers = parts.slice(1).map((m) => m.toLowerCase());
  const actual = getFieldValue(event, fieldName);
  if (actual === undefined && expected !== null && expected !== undefined) {
    return false;
  }
  if (Array.isArray(expected)) {
    if (modifiers.includes("all")) {
      return expected.every((item) => matchSingleValue(actual, item, modifiers));
    }
    return expected.some((item) => matchSingleValue(actual, item, modifiers));
  }
  return matchSingleValue(actual, expected, modifiers);
}

const SIGMA_MODIFIERS = ["contains", "startswith", "endswith", "all", "re", "cidr"];

function validateSigmaSelection(name: string, selection: unknown): void {
  if (Array.isArray(selection)) {
    for (const item of selection) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        validateSigmaSelection(name, item);
      }
    }
    return;
  }
  if (selection && typeof selection === "object") {
    for (const rawKey of Object.keys(selection as Record<string, unknown>)) {
      for (const mod of rawKey.split("|").slice(1)) {
        if (!SIGMA_MODIFIERS.includes(mod.toLowerCase())) {
          throw new Error(
            `Modifier '|${mod}' in '${name}' is not supported by this lab grader. ` +
              `Supported: ${SIGMA_MODIFIERS.map((m) => "|" + m).join(", ")}.`
          );
        }
      }
    }
    return;
  }
  throw new Error(`Selection '${name}' must be a mapping or a list.`);
}

function evalSigmaSelection(
  event: Record<string, unknown>,
  selection: unknown
): boolean {
  if (Array.isArray(selection)) {
    if (selection.every((x) => x && typeof x === "object" && !Array.isArray(x))) {
      return selection.some((item) => evalSigmaSelection(event, item));
    }
    const blob = Object.values(event)
      .map((v) => String(v))
      .join(" ")
      .toLowerCase();
    return selection.some((kw) => blob.includes(String(kw).toLowerCase()));
  }
  if (selection && typeof selection === "object") {
    return Object.entries(selection as Record<string, unknown>).every(([k, v]) =>
      matchFieldClause(event, k, v)
    );
  }
  return false;
}

function tokenizeBoolExpr(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "(" || ch === ")") {
      tokens.push(ch);
      i++;
      continue;
    }
    const slice = expr.slice(i);
    const mQuant = slice.match(
      /^(?:all|any|\d+)\s+of\s+(?:\([^)]+\)|[A-Za-z0-9_$*]+)/i
    );
    if (mQuant) {
      tokens.push(mQuant[0].trim());
      i += mQuant[0].length;
      continue;
    }
    const mCmp = slice.match(
      /^(?:uint(?:16|32)\(\s*\d+\s*\)|filesize|#[A-Za-z0-9_]+)\s*(?:==|!=|<=|>=|<|>)\s*(?:0x[0-9A-Fa-f]+|\d+(?:KB|MB)?)/i
    );
    if (mCmp) {
      tokens.push(mCmp[0].trim());
      i += mCmp[0].length;
      continue;
    }
    const mWord = slice.match(/^[^\s()]+/);
    if (mWord) {
      tokens.push(mWord[0]);
      i += mWord[0].length;
      continue;
    }
    i++;
  }
  return tokens;
}

class BoolParser {
  private pos = 0;
  constructor(
    private tokens: string[],
    private resolver: (tok: string) => boolean
  ) {}

  parse(): boolean {
    if (this.tokens.length === 0) throw new Error("Empty condition expression");
    const res = this.parseOr();
    if (this.pos !== this.tokens.length) {
      throw new Error(`Unexpected token in condition: ${this.tokens[this.pos]}`);
    }
    return res;
  }

  private peek(): string | undefined {
    return this.tokens[this.pos];
  }

  private consume(): string {
    return this.tokens[this.pos++];
  }

  private parseOr(): boolean {
    let left = this.parseAnd();
    while (this.peek()?.toLowerCase() === "or") {
      this.consume();
      const right = this.parseAnd();
      left = left || right;
    }
    return left;
  }

  private parseAnd(): boolean {
    let left = this.parseNot();
    while (this.peek()?.toLowerCase() === "and") {
      this.consume();
      const right = this.parseNot();
      left = left && right;
    }
    return left;
  }

  private parseNot(): boolean {
    if (this.peek()?.toLowerCase() === "not") {
      this.consume();
      return !this.parseNot();
    }
    return this.parseAtom();
  }

  private parseAtom(): boolean {
    const tok = this.peek();
    if (!tok) throw new Error("Unexpected end of condition");
    if (tok === "(") {
      this.consume();
      const val = this.parseOr();
      if (this.peek() !== ")") {
        throw new Error("Missing closing parenthesis in condition");
      }
      this.consume();
      return val;
    }
    this.consume();
    return this.resolver(tok);
  }
}

export function evaluateSigmaRule(
  ruleYaml: string,
  truePositives: SigmaLogFixture[],
  benignNegatives: SigmaLogFixture[]
): RuleEvalSummary {
  let parsed: unknown;
  try {
    parsed = yaml.load(ruleYaml);
  } catch (err) {
    return {
      valid_syntax: false,
      syntax_error: `YAML parse error: ${(err as Error).message}`,
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  if (!parsed || typeof parsed !== "object" || !("detection" in parsed)) {
    return {
      valid_syntax: false,
      syntax_error: "Sigma rule must be a YAML object containing a 'detection' block.",
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  const detection = (parsed as Record<string, unknown>).detection as Record<
    string,
    unknown
  >;
  if (!detection || typeof detection !== "object" || !("condition" in detection)) {
    return {
      valid_syntax: false,
      syntax_error: "Sigma 'detection' block must include a 'condition'.",
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  const condition = String(detection.condition).trim();
  const selections = Object.entries(detection).filter(([k]) => k !== "condition");
  if (selections.length === 0) {
    return {
      valid_syntax: false,
      syntax_error: "Sigma 'detection' block must define at least one selection.",
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  try {
    for (const [name, sel] of selections) validateSigmaSelection(name, sel);
  } catch (err) {
    return {
      valid_syntax: false,
      syntax_error: (err as Error).message,
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  const tokens = tokenizeBoolExpr(condition);
  const results: FixtureEvalResult[] = [];
  let tpMatched = 0;
  let fpTriggered = 0;

  const evalFixture = (fx: SigmaLogFixture, expected: boolean): FixtureEvalResult => {
    const selResults: Record<string, boolean> = {};
    for (const [name, sel] of selections) {
      selResults[name] = evalSigmaSelection(fx.event, sel);
    }
    const matched = new BoolParser(tokens, (tok) => {
      const low = tok.toLowerCase();
      if (low === "true") return true;
      if (low === "false") return false;
      const m = tok.match(/^(all|any|\d+)\s+of\s+(.+)$/i);
      if (m) {
        const quant = m[1].toLowerCase();
        const target = m[2].trim();
        const keys =
          target.toLowerCase() === "them"
            ? Object.keys(selResults)
            : Object.keys(selResults).filter((k) => wildcardToRegex(target).test(k));
        if (keys.length === 0) {
          throw new Error(`Condition target '${target}' matched no selections`);
        }
        const hits = keys.filter((k) => selResults[k]).length;
        if (quant === "all") return hits === keys.length;
        if (quant === "any") return hits >= 1;
        return hits >= Number(quant);
      }
      if (tok in selResults) return selResults[tok];
      throw new Error(`Unknown selection identifier: '${tok}'`);
    }).parse();

    const active = Object.entries(selResults)
      .filter(([, v]) => v)
      .map(([k]) => k);
    return {
      fixture_id: fx.id,
      description: fx.description,
      matched,
      expected_match: expected,
      passed: matched === expected,
      details: `Matched selections: ${active.length ? active.join(", ") : "none"}`,
    };
  };

  try {
    for (const fx of truePositives) {
      const r = evalFixture(fx, true);
      if (r.matched) tpMatched++;
      results.push(r);
    }
    for (const fx of benignNegatives) {
      const r = evalFixture(fx, false);
      if (r.matched) fpTriggered++;
      results.push(r);
    }
  } catch (err) {
    return {
      valid_syntax: false,
      syntax_error: (err as Error).message,
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  return {
    valid_syntax: true,
    tp_matched: tpMatched,
    tp_total: truePositives.length,
    fp_triggered: fpTriggered,
    bn_total: benignNegatives.length,
    passed: tpMatched === truePositives.length && fpTriggered === 0,
    results,
  };
}

// ---------------------------------------------------------------------------
// YARA Evaluator
// ---------------------------------------------------------------------------

interface YaraStringDef {
  name: string;
  kind: "text" | "hex" | "regex";
  value: string;
  nocase: boolean;
  wide: boolean;
  ascii: boolean;
  fullword: boolean;
}

const YARA_TEXT_MODIFIERS = ["ascii", "wide", "nocase", "fullword", "private"];

/** Remove // and /* *\/ comments, leaving quoted strings and /regex/ strings intact. */
function stripYaraComments(text: string): string {
  let out = "";
  let i = 0;
  let inString = false;
  let inRegex = false;
  while (i < text.length) {
    const ch = text[i];
    const nxt = text[i + 1] ?? "";
    if (inString || inRegex) {
      out += ch;
      if (ch === "\\" && nxt) {
        out += nxt;
        i += 2;
        continue;
      }
      if (ch === "\n" || (inString && ch === '"') || (inRegex && ch === "/")) {
        inString = false;
        inRegex = false;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === "/" && nxt === "/") {
      while (i < text.length && text[i] !== "\n") i += 1;
      continue;
    } else if (ch === "/" && nxt === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    } else if (ch === "/" && out.trimEnd().endsWith("=")) {
      inRegex = true;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function unescapeYaraText(raw: string): string {
  return raw.replace(/\\(x[0-9A-Fa-f]{2}|[ntr"\\])/g, (_m, esc: string) => {
    if (esc[0] === "x") return String.fromCharCode(parseInt(esc.slice(1), 16));
    return ({ n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\" } as Record<string, string>)[esc];
  });
}

/** Translate a YARA hex string into a regex over ' XX XX XX' normalised sample bytes. */
function hexPatternToRegex(name: string, body: string): string {
  if (body.includes("(") || body.includes("|")) {
    throw new Error(`${name}: hex alternatives ( A | B ) are not supported by this lab grader.`);
  }
  const parts: string[] = [];
  for (const tok of body.toUpperCase().match(/\[[^\]]*\]|\S+/g) ?? []) {
    const jump = tok.match(/^\[\s*(\d+)\s*(?:(-)\s*(\d*)\s*)?\]$/);
    if (jump) {
      const quant = jump[2] ? `{${jump[1]},${jump[3] ?? ""}}` : `{${jump[1]}}`;
      parts.push(`(?: [0-9A-F]{2})${quant}`);
    } else if (/^[0-9A-F?]{2}$/.test(tok)) {
      parts.push(" " + tok.replace(/\?/g, "[0-9A-F]"));
    } else {
      throw new Error(`${name}: '${tok}' is not a valid hex byte, wildcard or jump.`);
    }
  }
  if (parts.length === 0) throw new Error(`${name}: empty hex string.`);
  return parts.join("") + "(?= |$)";
}

function parseYaraRule(ruleText: string): {
  name: string;
  strings: Record<string, YaraStringDef>;
  condition: string;
} {
  const cleaned = stripYaraComments(ruleText);
  const mRule = cleaned.match(/\brule\s+([A-Za-z_][A-Za-z0-9_]*)[^{]*\{([\s\S]*)\}\s*$/);
  if (!mRule) {
    throw new Error("Invalid YARA syntax: expected 'rule <Name> { ... }'");
  }
  const body = mRule[2];
  const mCond = body.match(/(?:^|\n)\s*condition\s*:\s*([\s\S]+)$/);
  if (!mCond) {
    throw new Error("YARA rule must include a 'condition:' section on its own line");
  }
  const condition = mCond[1].trim().replace(/\s+/g, " ");
  const strings: Record<string, YaraStringDef> = {};

  const mStrings = body.match(/(?:^|\n)\s*strings\s*:([\s\S]*?)\n\s*condition\s*:/);
  if (mStrings) {
    for (const rawLine of mStrings[1].split("\n")) {
      const line = rawLine.trim();
      if (!line) continue;
      const mStr = line.match(/^(\$[A-Za-z0-9_]+)\s*=\s*"((?:\\.|[^"\\])*)"(.*)$/);
      if (mStr) {
        const [, name, rawVal, mods] = mStr;
        const modSet = new Set(mods.toLowerCase().split(/\s+/).filter(Boolean));
        const unknown = [...modSet].filter((m) => !YARA_TEXT_MODIFIERS.includes(m)).sort();
        if (unknown.length > 0) {
          throw new Error(
            `${name}: modifier '${unknown[0]}' is not supported by this lab grader. ` +
              `Supported: ${YARA_TEXT_MODIFIERS.join(", ")}.`
          );
        }
        const wide = modSet.has("wide");
        strings[name] = {
          name,
          kind: "text",
          value: unescapeYaraText(rawVal),
          nocase: modSet.has("nocase"),
          wide,
          ascii: modSet.has("ascii") || !wide,
          fullword: modSet.has("fullword"),
        };
        continue;
      }
      const mHex = line.match(/^(\$[A-Za-z0-9_]+)\s*=\s*\{([^}]+)\}\s*$/);
      if (mHex) {
        strings[mHex[1]] = {
          name: mHex[1],
          kind: "hex",
          value: hexPatternToRegex(mHex[1], mHex[2]),
          nocase: false,
          wide: false,
          ascii: false,
          fullword: false,
        };
        continue;
      }
      const mRe = line.match(/^(\$[A-Za-z0-9_]+)\s*=\s*\/((?:\\.|[^/\\])+)\/([a-z]*)(.*)$/);
      if (mRe) {
        const [, name, pat, flagsStr, mods] = mRe;
        const modSet = new Set(mods.toLowerCase().split(/\s+/).filter(Boolean));
        strings[name] = {
          name,
          kind: "regex",
          value: pat,
          nocase: flagsStr.toLowerCase().includes("i") || modSet.has("nocase"),
          wide: false,
          ascii: true,
          fullword: false,
        };
        continue;
      }
      throw new Error(`Unrecognized YARA string definition: ${line}`);
    }
  }
  return { name: mRule[1], strings, condition };
}

function countText(hay: string, sdef: YaraStringDef): number {
  if (!sdef.value) return 0;
  let pattern = sdef.value.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
  if (sdef.fullword) pattern = `(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`;
  return (hay.match(new RegExp(pattern, sdef.nocase ? "gi" : "g")) || []).length;
}

function countYaraMatches(sdef: YaraStringDef, sample: YaraSampleFixture): number {
  if (sdef.kind === "text") {
    let count = 0;
    if (sdef.ascii) count += countText(sample.strings_blob, sdef);
    if (sdef.wide) count += countText((sample.wide_strings || []).join("\n"), sdef);
    return count;
  }
  if (sdef.kind === "hex") {
    const tokens = sample.hex_bytes.toUpperCase().trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return 0;
    return ((" " + tokens.join(" ")).match(new RegExp(sdef.value, "g")) || []).length;
  }
  if (sdef.kind === "regex") {
    let rx: RegExp;
    try {
      rx = new RegExp(sdef.value, sdef.nocase ? "gi" : "g");
    } catch (err) {
      throw new Error(`Invalid YARA regex in ${sdef.name}: ${(err as Error).message}`);
    }
    return (sample.strings_blob.match(rx) || []).length;
  }
  return 0;
}

function parseIntLiteral(raw: string): number {
  const s = raw.trim().toUpperCase();
  if (s.startsWith("0X")) return parseInt(s.slice(2), 16);
  if (s.endsWith("KB")) return parseInt(s.slice(0, -2), 10) * 1024;
  if (s.endsWith("MB")) return parseInt(s.slice(0, -2), 10) * 1024 * 1024;
  return parseInt(s, 10);
}

function uint16LE(sample: YaraSampleFixture, offset: number): number {
  const toks = sample.hex_bytes.toUpperCase().trim().split(/\s+/);
  if (offset + 1 >= toks.length) return 0;
  const lo = parseInt(toks[offset], 16);
  const hi = parseInt(toks[offset + 1], 16);
  return (hi << 8) | lo;
}

function evalCmp(lhs: number, op: string, rhs: number): boolean {
  switch (op) {
    case "==": return lhs === rhs;
    case "!=": return lhs !== rhs;
    case "<": return lhs < rhs;
    case "<=": return lhs <= rhs;
    case ">": return lhs > rhs;
    case ">=": return lhs >= rhs;
    default: throw new Error(`Unsupported operator: ${op}`);
  }
}

export function evaluateYaraRule(
  ruleText: string,
  truePositives: YaraSampleFixture[],
  benignNegatives: YaraSampleFixture[]
): RuleEvalSummary {
  let parsed: ReturnType<typeof parseYaraRule>;
  try {
    parsed = parseYaraRule(ruleText);
  } catch (err) {
    return {
      valid_syntax: false,
      syntax_error: (err as Error).message,
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  const tokens = tokenizeBoolExpr(parsed.condition);
  const results: FixtureEvalResult[] = [];
  let tpMatched = 0;
  let fpTriggered = 0;

  const evalSample = (sample: YaraSampleFixture, expected: boolean): FixtureEvalResult => {
    const counts: Record<string, number> = {};
    for (const [name, sdef] of Object.entries(parsed.strings)) {
      counts[name] = countYaraMatches(sdef, sample);
    }

    const matched = new BoolParser(tokens, (tok) => {
      const low = tok.toLowerCase();
      if (low === "true") return true;
      if (low === "false") return false;

      const mQ = tok.match(/^(all|any|\d+)\s+of\s+(.+)$/i);
      if (mQ) {
        const quant = mQ[1].toLowerCase();
        const target = mQ[2].trim();
        let keys: string[] = [];
        if (target.toLowerCase() === "them") {
          keys = Object.keys(counts);
        } else if (target.startsWith("(") && target.endsWith(")")) {
          const inner = target
            .slice(1, -1)
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean);
          for (const pat of inner) {
            for (const k of Object.keys(counts)) {
              if (wildcardToRegex(pat).test(k) && !keys.includes(k)) keys.push(k);
            }
          }
        } else {
          keys = Object.keys(counts).filter((k) => wildcardToRegex(target).test(k));
        }
        if (keys.length === 0) {
          throw new Error(`YARA quantifier target '${target}' matched no strings`);
        }
        const hits = keys.filter((k) => counts[k] > 0).length;
        if (quant === "all") return hits === keys.length;
        if (quant === "any") return hits >= 1;
        return hits >= Number(quant);
      }

      const mCmp = tok.match(
        /^(uint16\(\s*(\d+)\s*\)|filesize|#([A-Za-z0-9_]+))\s*(==|!=|<=|>=|<|>)\s*(0x[0-9A-Fa-f]+|\d+(?:KB|MB)?)$/i
      );
      if (mCmp) {
        const [, lhsRaw, u16Off, countName, op, rhsRaw] = mCmp;
        const rhs = parseIntLiteral(rhsRaw);
        let lhs = 0;
        if (lhsRaw.toLowerCase() === "filesize") {
          lhs = sample.filesize;
        } else if (u16Off !== undefined) {
          lhs = uint16LE(sample, Number(u16Off));
        } else {
          const key = `$${countName}`;
          if (!(key in counts)) throw new Error(`Unknown string identifier: ${key}`);
          lhs = counts[key];
        }
        return evalCmp(lhs, op, rhs);
      }

      if (tok.startsWith("$")) {
        if (!(tok in counts)) throw new Error(`Unknown YARA string identifier: ${tok}`);
        return counts[tok] > 0;
      }

      throw new Error(`Unsupported YARA condition token: '${tok}'`);
    }).parse();

    const hits = Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `${k}(${v})`);

    return {
      fixture_id: sample.id,
      description: `${sample.filename} — ${sample.description}`,
      matched,
      expected_match: expected,
      passed: matched === expected,
      details: `Matched strings: ${hits.length ? hits.join(", ") : "none"}`,
    };
  };

  try {
    for (const fx of truePositives) {
      const r = evalSample(fx, true);
      if (r.matched) tpMatched++;
      results.push(r);
    }
    for (const fx of benignNegatives) {
      const r = evalSample(fx, false);
      if (r.matched) fpTriggered++;
      results.push(r);
    }
  } catch (err) {
    return {
      valid_syntax: false,
      syntax_error: (err as Error).message,
      tp_matched: 0,
      tp_total: truePositives.length,
      fp_triggered: 0,
      bn_total: benignNegatives.length,
      passed: false,
      results: [],
    };
  }

  return {
    valid_syntax: true,
    tp_matched: tpMatched,
    tp_total: truePositives.length,
    fp_triggered: fpTriggered,
    bn_total: benignNegatives.length,
    passed: tpMatched === truePositives.length && fpTriggered === 0,
    results,
  };
}
