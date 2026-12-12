"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { Origin, Prose } from "@/components/ui";
import { SIGMA_LABS, YARA_LABS } from "@/lib/curriculum";
import { evaluateSigmaRule, evaluateYaraRule, type RuleEvalSummary } from "@/lib/evaluators";
import type { SigmaLab, SigmaLogFixture, YaraLab, YaraSampleFixture } from "@/lib/types";
import { LabList } from "./LabList";

type Lab = SigmaLab | YaraLab;
const ALL: Lab[] = [...SIGMA_LABS, ...YARA_LABS].sort((a, b) => a.day - b.day);

function SigmaSample({ fx }: { fx: SigmaLogFixture }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      {Object.entries(fx.event).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="ref text-dim">{k}</dt>
          <dd className="ref break-all">{typeof v === "string" ? v : JSON.stringify(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

function YaraSample({ fx }: { fx: YaraSampleFixture }) {
  return (
    <dl className="grid grid-cols-[minmax(7rem,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
      <dt className="ref text-dim">filename</dt>
      <dd className="ref break-all">{fx.filename}</dd>
      <dt className="ref text-dim">filesize</dt>
      <dd className="ref">{fx.filesize.toLocaleString("en")} bytes</dd>
      {fx.hex_bytes && (
        <>
          <dt className="ref text-dim">first bytes</dt>
          <dd className="ref break-all">{fx.hex_bytes}</dd>
        </>
      )}
      {fx.strings_blob && (
        <>
          <dt className="ref text-dim">ascii strings</dt>
          <dd className="ref break-all">{fx.strings_blob}</dd>
        </>
      )}
      {fx.wide_strings.length > 0 && (
        <>
          <dt className="ref text-dim">wide strings</dt>
          <dd className="ref break-all">{fx.wide_strings.join("  |  ")}</dd>
        </>
      )}
    </dl>
  );
}

function Samples({ lab, result }: { lab: Lab; result: RuleEvalSummary | null }) {
  const groups = [
    { title: "Malicious: your rule must match all of these", list: lab.true_positives, want: true },
    { title: "Benign: your rule must match none of these", list: lab.benign_negatives, want: false },
  ];
  const outcome = new Map(result?.results.map((r) => [r.fixture_id, r]));
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <div key={g.title}>
          <h3 className="text-sm font-semibold">{g.title}</h3>
          <ul className="mt-2 space-y-2">
            {g.list.map((fx) => {
              const res = outcome.get(fx.id);
              return (
                <li key={fx.id} className="sheet p-4">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <p className="text-sm">{fx.description}</p>
                    {res && (
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-xs font-medium ${
                          res.passed ? "text-clear" : "text-alarm"
                        }`}
                      >
                        {res.passed ? (
                          <CheckCircle2 className="h-4 w-4" aria-hidden />
                        ) : (
                          <XCircle className="h-4 w-4" aria-hidden />
                        )}
                        {res.matched ? "Matched" : "No match"}
                        {res.passed ? "" : g.want ? " (missed)" : " (false positive)"}
                      </span>
                    )}
                  </div>
                  {lab.kind === "sigma" ? (
                    <SigmaSample fx={fx as SigmaLogFixture} />
                  ) : (
                    <YaraSample fx={fx as YaraSampleFixture} />
                  )}
                  {res && !res.passed && <p className="mt-2 text-xs text-dim">{res.details}</p>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function DetectionWorkbench({ initialLabId }: { initialLabId?: string | null }) {
  const { progress, completeLab, saveDraft } = useProgress();
  const [labId, setLabId] = useState(ALL[0].id);
  const lab = ALL.find((l) => l.id === labId) ?? ALL[0];

  const [code, setCode] = useState(lab.starter_rule);
  const [result, setResult] = useState<RuleEvalSummary | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [showSolution, setShowSolution] = useState(false);

  useEffect(() => {
    if (initialLabId && ALL.some((l) => l.id === initialLabId)) setLabId(initialLabId);
  }, [initialLabId]);

  // Load the saved draft (or the starter) whenever the lab changes.
  useEffect(() => {
    setCode(progress.ruleDrafts[lab.id] ?? lab.starter_rule);
    setResult(null);
    setHintsShown(0);
    setShowSolution(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lab.id]);

  const isDone = (l: Lab) =>
    (l.kind === "sigma" ? progress.sigmaDone : progress.yaraDone).includes(l.id);

  const items = useMemo(
    () =>
      ALL.map((l) => ({
        id: l.id,
        title: l.title,
        meta: `Day ${l.day}, ${l.kind === "sigma" ? "Sigma" : "YARA"}`,
        done: isDone(l),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress.sigmaDone, progress.yaraDone]
  );

  const test = () => {
    const res =
      lab.kind === "sigma"
        ? evaluateSigmaRule(code, lab.true_positives, lab.benign_negatives)
        : evaluateYaraRule(code, lab.true_positives, lab.benign_negatives);
    setResult(res);
    saveDraft(lab.id, code);
    if (res.passed) completeLab(lab.kind, lab.id);
  };

  const missed = result ? result.tp_total - result.tp_matched : 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LabList label="Detection labs" items={items} selectedId={lab.id} onSelect={setLabId} />

      <article className="min-w-0 space-y-6">
        <header>
          <p className="text-sm text-dim">
            {lab.kind === "sigma" ? "Sigma rule" : "YARA rule"}, {lab.difficulty} level
            {lab.attack_ids.length > 0 && (
              <>
                , ATT&amp;CK <span className="ref">{lab.attack_ids.join(" ")}</span>
              </>
            )}
          </p>
          <h2 className="mt-1 text-2xl font-semibold">{lab.title}</h2>
          <p className="mt-3 max-w-prose"><Prose text={lab.scenario} /></p>
          <p className="mt-3">
            <Origin kind="authored" />
          </p>
        </header>

        <div>
          <label htmlFor="rule" className="mb-2 block text-sm font-semibold">
            Your rule
          </label>
          <textarea
            id="rule"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setResult(null);
            }}
            onBlur={() => code !== lab.starter_rule && saveDraft(lab.id, code)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                e.preventDefault();
                test();
              }
              if (e.key === "Tab" && !e.shiftKey) {
                e.preventDefault();
                const el = e.currentTarget;
                const { selectionStart: s, selectionEnd: en } = el;
                const next = code.slice(0, s) + "  " + code.slice(en);
                setCode(next);
                requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            rows={Math.min(26, Math.max(12, code.split("\n").length + 1))}
            className="ref block w-full resize-y rounded-lg border border-ink/30 bg-ink p-4 leading-relaxed text-[#E8EDE6] caret-marker"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={test}>
              Test rule
            </button>
            {hintsShown < lab.hints.length && (
              <button type="button" className="btn" onClick={() => setHintsShown(hintsShown + 1)}>
                {hintsShown === 0 ? "Show a hint" : "Show another hint"}
              </button>
            )}
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                setCode(lab.starter_rule);
                saveDraft(lab.id, null);
                setResult(null);
              }}
            >
              Reset to starter
            </button>
            <span className="ml-auto hidden text-xs text-dim sm:inline">
              Ctrl or ⌘ + Enter tests the rule
            </span>
          </div>
        </div>

        {hintsShown > 0 && (
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {lab.hints.slice(0, hintsShown).map((h) => (
              <li key={h} className="max-w-prose">
                <Prose text={h} />
              </li>
            ))}
          </ol>
        )}

        <div aria-live="polite">
          {result && !result.valid_syntax && (
            <div className="rounded-lg border border-alarm/40 bg-alarm/5 p-4">
              <p className="font-medium text-alarm">The rule could not be read</p>
              <p className="ref mt-1 break-words">{result.syntax_error}</p>
            </div>
          )}
          {result && result.valid_syntax && (
            <div
              className={`rounded-lg border p-4 ${
                result.passed ? "border-clear/40 bg-clear/5" : "border-caution/40 bg-caution/5"
              }`}
            >
              <p className="font-medium">
                {result.passed ? (
                  <span className="marked">Passed. Lab complete.</span>
                ) : (
                  "Not there yet"
                )}
              </p>
              <p className="mt-1 text-sm">
                Matched {result.tp_matched} of {result.tp_total} malicious samples
                {missed > 0 ? ` (${missed} missed)` : ""} and {result.fp_triggered} of{" "}
                {result.bn_total} benign samples
                {result.fp_triggered > 0 ? " (false positives)" : ""}. Details are on each sample
                below.
              </p>
              {result.passed && <p className="mt-3 max-w-prose text-sm"><Prose text={lab.explanation} /></p>}
            </div>
          )}
        </div>

        <Samples lab={lab} result={result} />

        <details
          className="border-t border-rule pt-4"
          open={showSolution}
          onToggle={(e) => setShowSolution((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer text-sm font-medium">
            Stuck? See one rule that passes
          </summary>
          <pre className="ref mt-3 overflow-x-auto rounded-lg border border-rule bg-sheet p-4">
            {lab.reference_rule}
          </pre>
          <p className="mt-3 max-w-prose text-sm text-dim"><Prose text={lab.explanation} /></p>
        </details>
      </article>
    </div>
  );
}
