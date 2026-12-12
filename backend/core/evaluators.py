"""Deterministic Sigma and YARA rule evaluators.

Mirrors the in-browser TypeScript evaluator (`frontend/src/lib/evaluators.ts`)
so CI verification and browser grading produce identical results.
"""

from __future__ import annotations

import fnmatch
import ipaddress
import re
from dataclasses import dataclass, field
from typing import Any

import yaml

from backend.core.models import SigmaLab, SigmaLogFixture, YaraLab, YaraSampleFixture


@dataclass
class FixtureEvalResult:
    fixture_id: str
    description: str
    matched: bool
    expected_match: bool
    passed: bool
    details: str = ""


@dataclass
class RuleEvalSummary:
    valid_syntax: bool
    syntax_error: str | None = None
    tp_matched: int = 0
    tp_total: int = 0
    fp_triggered: int = 0
    bn_total: int = 0
    results: list[FixtureEvalResult] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return (
            self.valid_syntax
            and self.tp_total > 0
            and self.tp_matched == self.tp_total
            and self.fp_triggered == 0
        )


# ---------------------------------------------------------------------------
# Sigma Evaluator
# ---------------------------------------------------------------------------


def _get_field_value(event: dict[str, Any], field_name: str) -> Any:
    """Case-insensitive field lookup supporting dot-notation for nested objects."""
    if field_name in event:
        return event[field_name]
    lower_target = field_name.lower()
    for key, val in event.items():
        if key.lower() == lower_target:
            return val
    if "." in field_name:
        parts = field_name.split(".")
        curr: Any = event
        for part in parts:
            if not isinstance(curr, dict):
                return None
            found = None
            for k, v in curr.items():
                if k.lower() == part.lower():
                    found = v
                    break
            if found is None:
                return None
            curr = found
        return curr
    return None


def _match_single_value(actual: Any, pattern: Any, modifiers: list[str]) -> bool:
    if actual is None:
        return pattern is None
    if isinstance(actual, list):
        return any(_match_single_value(item, pattern, modifiers) for item in actual)

    actual_str = str(actual)
    pat_str = str(pattern)

    if "cidr" in modifiers:
        try:
            net = ipaddress.ip_network(pat_str, strict=False)
            addr = ipaddress.ip_address(actual_str)
            return addr in net
        except ValueError:
            return False

    if "re" in modifiers:
        try:
            return re.search(pat_str, actual_str) is not None
        except re.error:
            return False

    a_cmp = actual_str.lower()
    p_cmp = pat_str.lower()

    if "contains" in modifiers:
        return p_cmp in a_cmp
    if "startswith" in modifiers:
        return a_cmp.startswith(p_cmp)
    if "endswith" in modifiers:
        return a_cmp.endswith(p_cmp)

    # Wildcard or exact match (case-insensitive)
    if "*" in p_cmp or "?" in p_cmp:
        return fnmatch.fnmatchcase(a_cmp, p_cmp)
    return a_cmp == p_cmp


def _match_field_clause(event: dict[str, Any], raw_key: str, expected: Any) -> bool:
    parts = raw_key.split("|")
    field_name = parts[0]
    modifiers = [m.lower() for m in parts[1:]]
    actual = _get_field_value(event, field_name)
    if actual is None and expected is not None:
        return False

    if isinstance(expected, list):
        if "all" in modifiers:
            return all(_match_single_value(actual, item, modifiers) for item in expected)
        return any(_match_single_value(actual, item, modifiers) for item in expected)
    return _match_single_value(actual, expected, modifiers)


SIGMA_MODIFIERS = ("contains", "startswith", "endswith", "all", "re", "cidr")


def _validate_sigma_selection(name: str, selection: Any) -> None:
    """Raise ValueError for anything this evaluator would otherwise silently mis-grade."""
    if isinstance(selection, dict):
        for raw_key in selection:
            for mod in str(raw_key).split("|")[1:]:
                if mod.lower() not in SIGMA_MODIFIERS:
                    raise ValueError(
                        f"Modifier '|{mod}' in '{name}' is not supported by this lab grader. "
                        f"Supported: {', '.join('|' + m for m in SIGMA_MODIFIERS)}."
                    )
    elif isinstance(selection, list):
        for item in selection:
            if isinstance(item, dict):
                _validate_sigma_selection(name, item)
    else:
        raise ValueError(f"Selection '{name}' must be a mapping or a list.")


def _eval_sigma_selection(event: dict[str, Any], selection: Any) -> bool:
    if isinstance(selection, dict):
        return all(_match_field_clause(event, k, v) for k, v in selection.items())
    if isinstance(selection, list):
        if all(isinstance(item, dict) for item in selection):
            return any(_eval_sigma_selection(event, item) for item in selection)
        # Keyword list match across all event string values
        blob = " ".join(str(v) for v in event.values()).lower()
        return any(str(kw).lower() in blob for kw in selection)
    return False


def _tokenize_bool_expr(expr: str) -> list[str]:
    """Tokenize Sigma/YARA boolean condition expressions."""
    tokens: list[str] = []
    i = 0
    n = len(expr)
    while i < n:
        ch = expr[i]
        if ch.isspace():
            i += 1
            continue
        if ch in "()":
            tokens.append(ch)
            i += 1
            continue
        # Match multi-word quantifiers: "1 of them", "all of selection*", "2 of ($a*)"
        m = re.match(
            r"(?:all|any|\d+)\s+of\s+(?:\([^)]+\)|[A-Za-z0-9_$*]+)",
            expr[i:],
            flags=re.IGNORECASE,
        )
        if m:
            tokens.append(m.group(0).strip())
            i += len(m.group(0))
            continue
        # Match comparison expressions like "filesize < 500000" or "#a > 1" or "uint16(0) == 0x5A4D"
        m_cmp = re.match(
            r"(?:uint(?:16|32)\(\s*\d+\s*\)|filesize|#[A-Za-z0-9_]+)\s*(?:==|!=|<=|>=|<|>)\s*(?:0x[0-9A-Fa-f]+|\d+(?:KB|MB)?)",
            expr[i:],
            flags=re.IGNORECASE,
        )
        if m_cmp:
            tokens.append(m_cmp.group(0).strip())
            i += len(m_cmp.group(0))
            continue
        # Regular word/identifier
        m_word = re.match(r"[^\s()]+", expr[i:])
        if m_word:
            tokens.append(m_word.group(0))
            i += len(m_word.group(0))
            continue
        i += 1
    return tokens


class _BoolParser:
    def __init__(self, tokens: list[str], resolver: Any) -> None:
        self.tokens = tokens
        self.pos = 0
        self.resolver = resolver

    def parse(self) -> bool:
        if not self.tokens:
            raise ValueError("Empty condition expression")
        result = self._parse_or()
        if self.pos != len(self.tokens):
            raise ValueError(f"Unexpected token in condition: {self.tokens[self.pos]}")
        return result

    def _peek(self) -> str | None:
        return self.tokens[self.pos] if self.pos < len(self.tokens) else None

    def _consume(self) -> str:
        tok = self.tokens[self.pos]
        self.pos += 1
        return tok

    def _parse_or(self) -> bool:
        left = self._parse_and()
        while (tok := self._peek()) is not None and tok.lower() == "or":
            self._consume()
            right = self._parse_and()
            left = left or right
        return left

    def _parse_and(self) -> bool:
        left = self._parse_not()
        while (tok := self._peek()) is not None and tok.lower() == "and":
            self._consume()
            right = self._parse_not()
            left = left and right
        return left

    def _parse_not(self) -> bool:
        tok = self._peek()
        if tok is not None and tok.lower() == "not":
            self._consume()
            return not self._parse_not()
        return self._parse_atom()

    def _parse_atom(self) -> bool:
        tok = self._peek()
        if tok is None:
            raise ValueError("Unexpected end of condition")
        if tok == "(":
            self._consume()
            val = self._parse_or()
            if self._peek() != ")":
                raise ValueError("Missing closing parenthesis in condition")
            self._consume()
            return val
        self._consume()
        return bool(self.resolver(tok))


def _resolve_sigma_atom(token: str, results: dict[str, bool]) -> bool:
    low = token.lower()
    if low == "true":
        return True
    if low == "false":
        return False

    m = re.match(r"^(all|any|\d+)\s+of\s+(.+)$", token, flags=re.IGNORECASE)
    if m:
        quant = m.group(1).lower()
        target = m.group(2).strip()
        if target.lower() == "them":
            matched_keys = list(results.keys())
        else:
            matched_keys = [k for k in results if fnmatch.fnmatchcase(k, target)]
        if not matched_keys:
            raise ValueError(f"Condition target '{target}' matched no selections")
        hits = sum(1 for k in matched_keys if results[k])
        if quant == "all":
            return hits == len(matched_keys)
        if quant == "any":
            return hits >= 1
        return hits >= int(quant)

    if token in results:
        return results[token]
    raise ValueError(f"Unknown selection identifier in condition: '{token}'")


def evaluate_sigma_rule(
    rule_yaml: str,
    true_positives: list[SigmaLogFixture],
    benign_negatives: list[SigmaLogFixture],
) -> RuleEvalSummary:
    """Parse a Sigma YAML rule and evaluate it against TP and benign log fixtures."""
    try:
        parsed = yaml.safe_load(rule_yaml)
    except yaml.YAMLError as exc:
        return RuleEvalSummary(valid_syntax=False, syntax_error=f"YAML parse error: {exc}")

    if not isinstance(parsed, dict) or "detection" not in parsed:
        return RuleEvalSummary(
            valid_syntax=False, syntax_error="Sigma rule must be a YAML mapping with a 'detection' block."
        )

    detection = parsed["detection"]
    if not isinstance(detection, dict) or "condition" not in detection:
        return RuleEvalSummary(
            valid_syntax=False, syntax_error="Sigma 'detection' block must contain a 'condition'."
        )

    condition = str(detection["condition"]).strip()
    selections = {k: v for k, v in detection.items() if k != "condition"}
    if not selections:
        return RuleEvalSummary(
            valid_syntax=False, syntax_error="Sigma 'detection' block must define at least one selection."
        )

    try:
        for sel_name, sel in selections.items():
            _validate_sigma_selection(str(sel_name), sel)
    except ValueError as exc:
        return RuleEvalSummary(valid_syntax=False, syntax_error=str(exc))

    tokens = _tokenize_bool_expr(condition)

    results: list[FixtureEvalResult] = []
    tp_matched = 0
    fp_triggered = 0

    def _run_fixture(fixture: SigmaLogFixture, expected: bool) -> FixtureEvalResult | str:
        sel_results = {
            name: _eval_sigma_selection(fixture.event, sel)
            for name, sel in selections.items()
        }
        try:
            matched = _BoolParser(
                tokens, lambda tok: _resolve_sigma_atom(tok, sel_results)
            ).parse()
        except ValueError as exc:
            return str(exc)
        active = [k for k, v in sel_results.items() if v]
        detail = f"Matched selections: {', '.join(active) if active else 'none'}"
        return FixtureEvalResult(
            fixture_id=fixture.id,
            description=fixture.description,
            matched=matched,
            expected_match=expected,
            passed=(matched == expected),
            details=detail,
        )

    for fx in true_positives:
        res = _run_fixture(fx, expected=True)
        if isinstance(res, str):
            return RuleEvalSummary(valid_syntax=False, syntax_error=res)
        if res.matched:
            tp_matched += 1
        results.append(res)

    for fx in benign_negatives:
        res = _run_fixture(fx, expected=False)
        if isinstance(res, str):
            return RuleEvalSummary(valid_syntax=False, syntax_error=res)
        if res.matched:
            fp_triggered += 1
        results.append(res)

    return RuleEvalSummary(
        valid_syntax=True,
        tp_matched=tp_matched,
        tp_total=len(true_positives),
        fp_triggered=fp_triggered,
        bn_total=len(benign_negatives),
        results=results,
    )


def evaluate_sigma_lab(lab: SigmaLab, rule_yaml: str | None = None) -> RuleEvalSummary:
    return evaluate_sigma_rule(
        rule_yaml if rule_yaml is not None else lab.reference_rule,
        lab.true_positives,
        lab.benign_negatives,
    )


# ---------------------------------------------------------------------------
# YARA Evaluator
# ---------------------------------------------------------------------------


@dataclass
class _YaraStringDef:
    name: str
    kind: str  # "text" | "hex" | "regex"
    value: str
    nocase: bool = False
    wide: bool = False
    ascii: bool = True
    fullword: bool = False


@dataclass
class _ParsedYaraRule:
    name: str
    strings: dict[str, _YaraStringDef]
    condition: str


YARA_TEXT_MODIFIERS = ("ascii", "wide", "nocase", "fullword", "private")


def _strip_yara_comments(text: str) -> str:
    """Remove // and /* */ comments, leaving quoted strings and /regex/ strings intact."""
    out: list[str] = []
    i, n = 0, len(text)
    in_string = False
    in_regex = False
    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_string or in_regex:
            out.append(ch)
            if ch == "\\" and nxt:
                out.append(nxt)
                i += 2
                continue
            if ch == "\n" or (in_string and ch == '"') or (in_regex and ch == "/"):
                in_string = in_regex = False
            i += 1
            continue
        if ch == '"':
            in_string = True
        elif ch == "/" and nxt == "/":
            while i < n and text[i] != "\n":
                i += 1
            continue
        elif ch == "/" and nxt == "*":
            end = text.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        elif ch == "/" and "".join(out).rstrip().endswith("="):
            in_regex = True
        out.append(ch)
        i += 1
    return "".join(out)


def _unescape_yara_text(raw: str) -> str:
    def repl(m: re.Match[str]) -> str:
        esc = m.group(1)
        if esc[0] == "x":
            return chr(int(esc[1:], 16))
        return {"n": "\n", "t": "\t", "r": "\r", '"': '"', "\\": "\\"}[esc]

    return re.sub(r'\\(x[0-9A-Fa-f]{2}|[ntr"\\])', repl, raw)


def _hex_pattern_to_regex(name: str, body: str) -> str:
    """Translate a YARA hex string into a regex over ' XX XX XX' normalised sample bytes."""
    if "(" in body or "|" in body:
        raise ValueError(f"{name}: hex alternatives ( A | B ) are not supported by this lab grader.")
    parts: list[str] = []
    for tok in re.findall(r"\[[^\]]*\]|\S+", body.upper()):
        m_jump = re.fullmatch(r"\[\s*(\d+)\s*(?:(-)\s*(\d*)\s*)?\]", tok)
        if m_jump:
            low, dash, high = m_jump.groups()
            quant = f"{{{low}}}" if not dash else f"{{{low},{high}}}"
            parts.append(f"(?: [0-9A-F]{{2}}){quant}")
        elif re.fullmatch(r"[0-9A-F?]{2}", tok):
            parts.append(" " + tok.replace("?", "[0-9A-F]"))
        else:
            raise ValueError(f"{name}: '{tok}' is not a valid hex byte, wildcard or jump.")
    if not parts:
        raise ValueError(f"{name}: empty hex string.")
    return "".join(parts) + "(?= |$)"


def _parse_yara_rule(rule_text: str) -> _ParsedYaraRule:
    cleaned = _strip_yara_comments(rule_text)

    m_rule = re.search(r"\brule\s+([A-Za-z_][A-Za-z0-9_]*)[^{]*\{(.*)\}\s*$", cleaned, flags=re.DOTALL)
    if not m_rule:
        raise ValueError("Invalid YARA syntax: expected 'rule <Name> { ... }'")

    rule_name = m_rule.group(1)
    body = m_rule.group(2)

    m_cond = re.search(r"(?:^|\n)\s*condition\s*:\s*(.+)$", body, flags=re.DOTALL)
    if not m_cond:
        raise ValueError("YARA rule must include a 'condition:' section on its own line")
    condition = " ".join(m_cond.group(1).strip().split())

    strings: dict[str, _YaraStringDef] = {}
    m_strings = re.search(r"(?:^|\n)\s*strings\s*:(.*?)\n\s*condition\s*:", body, flags=re.DOTALL)
    if m_strings:
        for line in m_strings.group(1).splitlines():
            line = line.strip()
            if not line:
                continue
            m_str = re.match(r'^(\$[A-Za-z0-9_]+)\s*=\s*"((?:\\.|[^"\\])*)"(.*)$', line)
            if m_str:
                name, raw_val, mods = m_str.groups()
                mod_tokens = set(mods.lower().split())
                unknown = sorted(mod_tokens - set(YARA_TEXT_MODIFIERS))
                if unknown:
                    raise ValueError(
                        f"{name}: modifier '{unknown[0]}' is not supported by this lab grader. "
                        f"Supported: {', '.join(YARA_TEXT_MODIFIERS)}."
                    )
                has_wide = "wide" in mod_tokens
                strings[name] = _YaraStringDef(
                    name=name,
                    kind="text",
                    value=_unescape_yara_text(raw_val),
                    nocase="nocase" in mod_tokens,
                    wide=has_wide,
                    ascii="ascii" in mod_tokens or not has_wide,
                    fullword="fullword" in mod_tokens,
                )
                continue
            m_hex = re.match(r"^(\$[A-Za-z0-9_]+)\s*=\s*\{([^}]+)\}\s*$", line)
            if m_hex:
                name, hex_val = m_hex.groups()
                strings[name] = _YaraStringDef(
                    name=name, kind="hex", value=_hex_pattern_to_regex(name, hex_val)
                )
                continue
            m_re = re.match(r"^(\$[A-Za-z0-9_]+)\s*=\s*/((?:\\.|[^/\\])+)/([a-z]*)(.*)$", line)
            if m_re:
                name, pat, flags_str, mods = m_re.groups()
                mod_tokens = set(mods.lower().split())
                strings[name] = _YaraStringDef(
                    name=name,
                    kind="regex",
                    value=pat,
                    nocase=("i" in flags_str.lower()) or ("nocase" in mod_tokens),
                )
                continue
            raise ValueError(f"Unrecognized YARA string definition: {line}")

    return _ParsedYaraRule(name=rule_name, strings=strings, condition=condition)


def _count_text(hay: str, sdef: _YaraStringDef) -> int:
    if not sdef.value:
        return 0
    pattern = re.escape(sdef.value)
    if sdef.fullword:
        pattern = f"(?<![A-Za-z0-9]){pattern}(?![A-Za-z0-9])"
    return len(re.findall(pattern, hay, flags=re.IGNORECASE if sdef.nocase else 0))


def _count_yara_string_matches(sdef: _YaraStringDef, sample: YaraSampleFixture) -> int:
    if sdef.kind == "text":
        count = 0
        if sdef.ascii:
            count += _count_text(sample.strings_blob, sdef)
        if sdef.wide:
            count += _count_text("\n".join(sample.wide_strings), sdef)
        return count

    if sdef.kind == "hex":
        tokens = sample.hex_bytes.upper().split()
        if not tokens:
            return 0
        return len(re.findall(sdef.value, " " + " ".join(tokens)))

    if sdef.kind == "regex":
        flags = re.IGNORECASE if sdef.nocase else 0
        try:
            return len(re.findall(sdef.value, sample.strings_blob, flags=flags))
        except re.error as exc:
            raise ValueError(f"Invalid YARA regex in {sdef.name}: {exc}") from exc

    return 0


def _parse_int_literal(raw: str) -> int:
    s = raw.strip().upper()
    if s.startswith("0X"):
        return int(s, 16)
    if s.endswith("KB"):
        return int(s[:-2]) * 1024
    if s.endswith("MB"):
        return int(s[:-2]) * 1024 * 1024
    return int(s)


def _eval_cmp(lhs: int, op: str, rhs: int) -> bool:
    if op == "==":
        return lhs == rhs
    if op == "!=":
        return lhs != rhs
    if op == "<":
        return lhs < rhs
    if op == "<=":
        return lhs <= rhs
    if op == ">":
        return lhs > rhs
    if op == ">=":
        return lhs >= rhs
    raise ValueError(f"Unsupported comparison operator: {op}")


def _uint16_le(sample: YaraSampleFixture, offset: int) -> int:
    tokens = sample.hex_bytes.upper().split()
    if offset + 1 >= len(tokens):
        return 0
    lo = int(tokens[offset], 16)
    hi = int(tokens[offset + 1], 16)
    return (hi << 8) | lo


def _resolve_yara_atom(
    token: str,
    counts: dict[str, int],
    sample: YaraSampleFixture,
) -> bool:
    low = token.lower()
    if low == "true":
        return True
    if low == "false":
        return False

    # Quantifier: "all of them", "any of them", "2 of ($s*)", "all of ($a, $b)"
    m_q = re.match(r"^(all|any|\d+)\s+of\s+(.+)$", token, flags=re.IGNORECASE)
    if m_q:
        quant = m_q.group(1).lower()
        target = m_q.group(2).strip()
        if target.lower() == "them":
            keys = list(counts.keys())
        elif target.startswith("(") and target.endswith(")"):
            inner = [p.strip() for p in target[1:-1].split(",") if p.strip()]
            keys = []
            for pat in inner:
                for k in counts:
                    if fnmatch.fnmatchcase(k, pat) and k not in keys:
                        keys.append(k)
        else:
            keys = [k for k in counts if fnmatch.fnmatchcase(k, target)]
        if not keys:
            raise ValueError(f"YARA quantifier target '{target}' matched no strings")
        hits = sum(1 for k in keys if counts[k] > 0)
        if quant == "all":
            return hits == len(keys)
        if quant == "any":
            return hits >= 1
        return hits >= int(quant)

    # Comparison: filesize < 500KB, #a > 1, uint16(0) == 0x5A4D
    m_cmp = re.match(
        r"^(uint16\(\s*(\d+)\s*\)|filesize|#([A-Za-z0-9_]+))\s*(==|!=|<=|>=|<|>)\s*(0x[0-9A-Fa-f]+|\d+(?:KB|MB)?)$",
        token,
        flags=re.IGNORECASE,
    )
    if m_cmp:
        lhs_raw, u16_off, count_name, op, rhs_raw = m_cmp.groups()
        rhs = _parse_int_literal(rhs_raw)
        if lhs_raw.lower() == "filesize":
            lhs = sample.filesize
        elif u16_off is not None:
            lhs = _uint16_le(sample, int(u16_off))
        else:
            key = f"${count_name}"
            if key not in counts:
                raise ValueError(f"Unknown string identifier in count: {key}")
            lhs = counts[key]
        return _eval_cmp(lhs, op, rhs)

    if token.startswith("$"):
        if token not in counts:
            raise ValueError(f"Unknown YARA string identifier: {token}")
        return counts[token] > 0

    raise ValueError(f"Unsupported YARA condition token: '{token}'")


def evaluate_yara_rule(
    rule_text: str,
    true_positives: list[YaraSampleFixture],
    benign_negatives: list[YaraSampleFixture],
) -> RuleEvalSummary:
    """Parse a YARA rule and deterministically evaluate it against TP and benign fixtures."""
    try:
        parsed = _parse_yara_rule(rule_text)
    except ValueError as exc:
        return RuleEvalSummary(valid_syntax=False, syntax_error=str(exc))

    tokens = _tokenize_bool_expr(parsed.condition)
    results: list[FixtureEvalResult] = []
    tp_matched = 0
    fp_triggered = 0

    def _run_sample(sample: YaraSampleFixture, expected: bool) -> FixtureEvalResult | str:
        try:
            counts = {
                name: _count_yara_string_matches(sdef, sample)
                for name, sdef in parsed.strings.items()
            }
            matched = _BoolParser(
                tokens, lambda tok: _resolve_yara_atom(tok, counts, sample)
            ).parse()
        except ValueError as exc:
            return str(exc)
        hits = [f"{k}({v})" for k, v in counts.items() if v > 0]
        detail = f"Matched strings: {', '.join(hits) if hits else 'none'}"
        return FixtureEvalResult(
            fixture_id=sample.id,
            description=f"{sample.filename} — {sample.description}",
            matched=matched,
            expected_match=expected,
            passed=(matched == expected),
            details=detail,
        )

    for fx in true_positives:
        res = _run_sample(fx, expected=True)
        if isinstance(res, str):
            return RuleEvalSummary(valid_syntax=False, syntax_error=res)
        if res.matched:
            tp_matched += 1
        results.append(res)

    for fx in benign_negatives:
        res = _run_sample(fx, expected=False)
        if isinstance(res, str):
            return RuleEvalSummary(valid_syntax=False, syntax_error=res)
        if res.matched:
            fp_triggered += 1
        results.append(res)

    return RuleEvalSummary(
        valid_syntax=True,
        tp_matched=tp_matched,
        tp_total=len(true_positives),
        fp_triggered=fp_triggered,
        bn_total=len(benign_negatives),
        results=results,
    )


def evaluate_yara_lab(lab: YaraLab, rule_text: str | None = None) -> RuleEvalSummary:
    return evaluate_yara_rule(
        rule_text if rule_text is not None else lab.reference_rule,
        lab.true_positives,
        lab.benign_negatives,
    )
