"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Code2,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { SIGMA_LABS, YARA_LABS } from "@/lib/curriculum";
import {
  evaluateSigmaRule,
  evaluateYaraRule,
  type RuleEvalSummary,
} from "@/lib/evaluators";
import { useProgress } from "@/components/ProgressProvider";

type DetectionLab = (typeof SIGMA_LABS)[number] | (typeof YARA_LABS)[number];

export function DetectionLabWorkbench() {
  const { progress, markSigmaComplete, markYaraComplete } = useProgress();
  const allLabs: DetectionLab[] = useMemo(() => [...SIGMA_LABS, ...YARA_LABS], []);
  const [selectedId, setSelectedId] = useState<string>(allLabs[0].id);
  const selectedLab = useMemo(
    () => allLabs.find((l) => l.id === selectedId) ?? allLabs[0],
    [allLabs, selectedId]
  );

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [evalResult, setEvalResult] = useState<RuleEvalSummary | null>(null);
  const [showHints, setShowHints] = useState(false);

  const currentCode = drafts[selectedLab.id] ?? selectedLab.starter_rule;

  const handleSelectLab = (id: string) => {
    setSelectedId(id);
    setEvalResult(null);
    setShowHints(false);
  };

  const handleEvaluate = () => {
    const res =
      selectedLab.kind === "sigma"
        ? evaluateSigmaRule(
            currentCode,
            selectedLab.true_positives,
            selectedLab.benign_negatives
          )
        : evaluateYaraRule(
            currentCode,
            selectedLab.true_positives,
            selectedLab.benign_negatives
          );
    setEvalResult(res);
    if (res.passed) {
      if (selectedLab.kind === "sigma") markSigmaComplete(selectedLab.id);
      else markYaraComplete(selectedLab.id);
    }
  };

  const loadReference = () => {
    setDrafts((d) => ({ ...d, [selectedLab.id]: selectedLab.reference_rule }));
    setEvalResult(null);
  };

  const resetStarter = () => {
    setDrafts((d) => ({ ...d, [selectedLab.id]: selectedLab.starter_rule }));
    setEvalResult(null);
  };

  const isCompleted = (lab: DetectionLab) =>
    lab.kind === "sigma"
      ? progress.completedSigmaLabs.includes(lab.id)
      : progress.completedYaraLabs.includes(lab.id);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Lab Selector Sidebar */}
      <aside className="lg:col-span-4 rounded-xl border border-borderSubtle bg-panel overflow-hidden">
        <div className="px-4 py-3 bg-panelAlt border-b border-borderSubtle text-xs font-mono uppercase text-slate-300">
          12 Detection Labs (6 Sigma · 6 YARA)
        </div>
        <div className="divide-y divide-borderSubtle max-h-[680px] overflow-y-auto">
          {allLabs.map((lab) => {
            const done = isCompleted(lab);
            const active = lab.id === selectedLab.id;
            return (
              <button
                key={lab.id}
                type="button"
                onClick={() => handleSelectLab(lab.id)}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                  active ? "bg-cyan-500/15" : "hover:bg-slate-800/40"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono">
                    <span
                      className={`px-1.5 py-0.5 rounded uppercase ${
                        lab.kind === "sigma"
                          ? "bg-cyan-500/20 text-cyan-300"
                          : "bg-purple-500/20 text-purple-300"
                      }`}
                    >
                      {lab.kind}
                    </span>
                    <span className="text-slate-400">Day {lab.day}</span>
                    <span className="text-slate-500">· {lab.difficulty}</span>
                  </div>
                  <div className="text-xs font-medium text-white leading-snug">
                    {lab.title}
                  </div>
                </div>
                {done && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Editor & Evaluator */}
      <section className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-borderSubtle bg-panel p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono">
              <Code2 className="w-4 h-4 text-cyan-400" />
              <span className="uppercase text-cyan-300">{selectedLab.kind} LAB</span>
              {selectedLab.attack_ids.map((tid) => (
                <span
                  key={tid}
                  className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300"
                >
                  {tid}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHints((h) => !h)}
                className="px-2.5 py-1 rounded text-xs bg-obsidian border border-borderSubtle text-slate-300 hover:text-white flex items-center gap-1"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Hints
              </button>
              <button
                type="button"
                onClick={resetStarter}
                className="px-2.5 py-1 rounded text-xs bg-obsidian border border-borderSubtle text-slate-300 hover:text-white flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={loadReference}
                className="px-2.5 py-1 rounded text-xs bg-amber-500/15 border border-amber-500/40 text-amber-200 hover:bg-amber-500/25 flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Reference Solution
              </button>
            </div>
          </div>

          <h2 className="text-lg font-semibold text-white">{selectedLab.title}</h2>
          <p className="text-xs text-slate-300 leading-relaxed">{selectedLab.scenario}</p>

          {showHints && (
            <div className="rounded-lg bg-amber-950/30 border border-amber-500/30 p-3 text-xs text-amber-200 space-y-1">
              <div className="font-mono text-[11px] uppercase text-amber-400">Hints</div>
              {selectedLab.hints.map((h, i) => (
                <div key={i}>• {h}</div>
              ))}
            </div>
          )}

          {/* Code Editor */}
          <div className="space-y-2">
            <textarea
              value={currentCode}
              onChange={(e) =>
                setDrafts((d) => ({ ...d, [selectedLab.id]: e.target.value }))
              }
              spellCheck={false}
              rows={15}
              className="w-full rounded-lg bg-obsidian border border-borderSubtle p-3.5 font-mono text-xs text-cyan-100 leading-relaxed focus:outline-none focus:border-cyan-500"
            />

            <button
              type="button"
              onClick={handleEvaluate}
              className="px-4 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-xs font-mono font-semibold flex items-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Run In-Browser Deterministic Evaluator
            </button>
          </div>
        </div>

        {/* Evaluation Output */}
        {evalResult && (
          <div
            className={`rounded-xl border p-5 space-y-4 ${
              evalResult.passed
                ? "bg-emerald-950/20 border-emerald-500/40"
                : "bg-rose-950/20 border-rose-500/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {evalResult.passed ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <span className="text-emerald-300">
                      PASSED — 100% True Positives Caught, 0% Benign False Positives
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-5 h-5 text-rose-400" />
                    <span className="text-rose-300">
                      {evalResult.valid_syntax
                        ? "NEEDS TUNING — Fix missed TPs or benign FPs below"
                        : `SYNTAX ERROR — ${evalResult.syntax_error}`}
                    </span>
                  </>
                )}
              </div>

              {evalResult.valid_syntax && (
                <div className="text-xs font-mono flex items-center gap-3">
                  <span className="text-emerald-300">
                    TP: {evalResult.tp_matched}/{evalResult.tp_total}
                  </span>
                  <span className="text-rose-300">
                    FP: {evalResult.fp_triggered}/{evalResult.bn_total}
                  </span>
                </div>
              )}
            </div>

            {evalResult.valid_syntax && (
              <div className="space-y-2">
                {evalResult.results.map((r) => (
                  <div
                    key={r.fixture_id}
                    className={`rounded-lg border px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-1 ${
                      r.passed
                        ? "bg-obsidian/60 border-emerald-500/30 text-slate-200"
                        : "bg-obsidian/80 border-rose-500/50 text-rose-200"
                    }`}
                  >
                    <div>
                      <span className="font-mono uppercase mr-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-800">
                        {r.expected_match ? "MALICIOUS TP" : "BENIGN BN"}
                      </span>
                      <span className="font-medium">{r.description}</span>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {r.details}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] shrink-0">
                      {r.passed
                        ? r.matched
                          ? "MATCHED (OK)"
                          : "IGNORED (OK)"
                        : r.expected_match
                        ? "MISSED TP"
                        : "FALSE POSITIVE"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {evalResult.passed && (
              <div className="text-xs text-slate-200 bg-obsidian/70 border border-borderSubtle rounded-lg p-3">
                <span className="font-mono text-emerald-400 mr-1.5">TAKEAWAY:</span>
                {selectedLab.explanation}
              </div>
            )}
          </div>
        )}

        {/* Raw Fixture Preview */}
        <details className="rounded-xl border border-borderSubtle bg-panel p-4 text-xs">
          <summary className="cursor-pointer font-mono text-slate-300">
            Inspect Test Fixtures ({selectedLab.true_positives.length} Malicious TP ·{" "}
            {selectedLab.benign_negatives.length} Benign BN)
          </summary>
          <pre className="mt-3 overflow-x-auto bg-obsidian p-3 rounded-lg border border-borderSubtle text-[11px] text-slate-300">
            {JSON.stringify(
              {
                true_positives: selectedLab.true_positives,
                benign_negatives: selectedLab.benign_negatives,
              },
              null,
              2
            )}
          </pre>
        </details>
      </section>
    </div>
  );
}
