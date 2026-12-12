"use client";
/**
 * Evidence board + ACH matrix. Pin injects (or type your own evidence and assumptions),
 * then rate each item against each hypothesis. The score counts INCONSISTENCY only:
 * ACH tries to disprove hypotheses rather than confirm a favourite (Heuer, ch. 8).
 */
import { useRef, useState } from "react";
import { DictationButton, DictationStatus, isDictationShortcut, useDictateInto } from "@/components/dictation";
import { AnimatePresence, motion } from "motion/react";
import { Maximize2, Minimize2, Trash2 } from "lucide-react";
import {
  type Analysis, type Rating, type Weight, RATINGS, RATING_LABEL, isDiagnostic, nextId, scoreHypotheses, sensitiveItems,
} from "@/engine/ach";
import type { PlayerScenario } from "@/server/runs";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";
import { cn } from "@/lib/utils";

const CELL_STYLE: Record<Rating, string> = {
  CC: "bg-good-bg text-good font-semibold",
  C: "bg-good-bg/60 text-good",
  N: "text-muted",
  I: "bg-bad-bg/60 text-bad",
  II: "bg-bad-bg text-bad font-semibold",
  NA: "text-muted",
};

export function AnalysisPanel({ scenario, analysis, onChange, injectTitle, coach }: {
  scenario: PlayerScenario;
  analysis: Analysis;
  onChange: (next: Analysis) => void;
  injectTitle: (id: string) => string | undefined;
  coach: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const body = <AnalysisBody scenario={scenario} analysis={analysis} onChange={onChange} injectTitle={injectTitle} coach={coach}
    expanded={expanded} onToggle={() => setExpanded((x) => !x)} />;
  return (
    <>
      {!expanded && body}
      <AnimatePresence>
        {expanded && (
          <motion.div
            role="dialog" aria-modal="true" aria-label="Evidence board and ACH matrix"
            className="fixed inset-0 z-40 overflow-auto bg-bg/95 backdrop-blur-sm"
            initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
            onKeyDown={(e) => e.key === "Escape" && setExpanded(false)}
          >
            <div className="mx-auto max-w-6xl">{body}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function AnalysisBody({ scenario, analysis: a, onChange, injectTitle, coach, expanded, onToggle }: {
  scenario: PlayerScenario;
  analysis: Analysis;
  onChange: (next: Analysis) => void;
  injectTitle: (id: string) => string | undefined;
  coach: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const [newEvidence, setNewEvidence] = useState("");
  const [newHyp, setNewHyp] = useState("");
  const evidenceBox = useRef<HTMLInputElement>(null);
  const evidenceDictation = useDictateInto(newEvidence, setNewEvidence, evidenceBox);
  const scores = scoreHypotheses(a);
  const anyRated = scores.some((s) => s.rated > 0);
  // A leader only exists when one hypothesis is strictly less inconsistent than the rest.
  const leader = anyRated && scores[0] && scores[0].rated > 0 && (scores.length < 2 || scores[0].inconsistency < scores[1]!.inconsistency) ? scores[0] : undefined;
  const sensitive = new Set(anyRated ? sensitiveItems(a) : []);
  const diag = new Map(a.evidence.map((e) => [e.id, isDiagnostic(a, e.id)]));
  const nonDiag = [...diag.values()].filter((d) => d === false).length;
  const described = new Map(scenario.analysis?.hypotheses.map((h) => [h.id, h.description]) ?? []);

  const setCell = (eId: string, hId: string, r: Rating | "") => {
    const row = { ...(a.cells[eId] ?? {}) };
    if (r === "") delete row[hId]; else row[hId] = r;
    onChange({ ...a, cells: { ...a.cells, [eId]: row } });
  };
  const patchEvidence = (eId: string, patch: Partial<Analysis["evidence"][number]>) =>
    onChange({ ...a, evidence: a.evidence.map((e) => (e.id === eId ? { ...e, ...patch } : e)) });
  const removeEvidence = (eId: string) => {
    const cells = { ...a.cells };
    delete cells[eId];
    onChange({ ...a, evidence: a.evidence.filter((e) => e.id !== eId), cells });
  };
  const addEvidence = () => {
    const text = newEvidence.trim();
    if (!text) return;
    onChange({ ...a, evidence: [...a.evidence, { id: nextId("e", a.evidence), text: text.slice(0, 400), weight: "medium", tags: [] }] });
    setNewEvidence("");
  };
  const addHypothesis = () => {
    const label = newHyp.trim();
    if (!label || a.hypotheses.length >= 8) return;
    onChange({ ...a, hypotheses: [...a.hypotheses, { id: nextId("hc", a.hypotheses), label: label.slice(0, 160), custom: true }] });
    setNewHyp("");
  };
  const removeHypothesis = (hId: string) =>
    onChange({
      ...a,
      hypotheses: a.hypotheses.filter((h) => h.id !== hId),
      cells: Object.fromEntries(Object.entries(a.cells).map(([e, row]) => [e, Object.fromEntries(Object.entries(row).filter(([h]) => h !== hId))])),
    });

  return (
    <div className="space-y-5 p-4" data-tour="analysis">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Analysis of competing hypotheses</p>
          {scenario.analysis && <p className="mt-1 font-medium">{scenario.analysis.question}</p>}
        </div>
        <Button size="sm" variant="ghost" onClick={onToggle} aria-label={expanded ? "Close full screen" : "Open full screen"}>
          {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          {expanded ? "Close" : "Full screen"}
        </Button>
      </div>

      {/* Hypotheses */}
      <section aria-labelledby="hyp-h" className="space-y-2">
        <h3 id="hyp-h" className="eyebrow">Hypotheses</h3>
        <ul className="space-y-1.5">
          {a.hypotheses.map((h) => (
            <li key={h.id} className="flex items-start gap-2 text-sm">
              <Tag tone={leader?.id === h.id ? "accent" : "muted"}>{h.id.toUpperCase()}</Tag>
              <span className="flex-1">
                {h.label}
                {described.get(h.id) && <span className="block text-xs text-muted">{described.get(h.id)}</span>}
              </span>
              {h.custom && (
                <button className="text-muted hover:text-bad cursor-pointer" aria-label={`Remove hypothesis ${h.label}`} onClick={() => removeHypothesis(h.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addHypothesis(); }}>
          <input value={newHyp} onChange={(e) => setNewHyp(e.target.value)} maxLength={160}
            aria-label="New hypothesis" placeholder="Add a hypothesis nobody has mentioned yet…"
            className="h-8 flex-1 border border-border bg-bg px-2 text-sm" />
          <Button size="sm" type="submit" disabled={!newHyp.trim() || a.hypotheses.length >= 8}>Add</Button>
        </form>
      </section>

      {/* Matrix */}
      <section aria-labelledby="matrix-h" className="space-y-2">
        <h3 id="matrix-h" className="eyebrow">Evidence board and matrix</h3>
        {a.evidence.length === 0 ? (
          <p className="border border-dashed border-border p-4 text-sm text-muted">
            Pin injects from the reader (📌 Pin to board) or add your own evidence and assumptions below. Then rate each item against each hypothesis.
          </p>
        ) : (
          <div className="overflow-auto border border-border">
            <table className="w-full min-w-[36rem] text-sm">
              <caption className="sr-only">Evidence rated against each hypothesis. Lower inconsistency is better.</caption>
              <thead className="bg-panel-2">
                <tr>
                  <th scope="col" className="px-2 py-1.5 text-left font-mono text-xs font-medium text-muted">Evidence</th>
                  <th scope="col" className="px-2 py-1.5 font-mono text-xs font-medium text-muted">Weight</th>
                  {a.hypotheses.map((h) => (
                    <th key={h.id} scope="col" title={h.label} className="px-1 py-1.5 font-mono text-xs font-medium">{h.id.toUpperCase()}</th>
                  ))}
                  <th scope="col" className="px-2 py-1.5 font-mono text-xs font-medium text-muted"><span className="sr-only">Diagnostic, actions</span></th>
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {a.evidence.map((e) => {
                    const d = diag.get(e.id);
                    return (
                      <motion.tr key={e.id} layout initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="border-t border-border align-top">
                        <td className="px-2 py-1.5">
                          <input value={e.text} maxLength={400} aria-label={`Evidence ${e.id}`}
                            onChange={(ev) => patchEvidence(e.id, { text: ev.target.value || " " })}
                            className="w-full bg-transparent" />
                          <span className="mt-0.5 flex flex-wrap gap-1 text-xs text-muted">
                            {e.inject ? <span title={injectTitle(e.inject)}>📌 pinned inject</span> : <span>your note</span>}
                            {sensitive.has(e.id) && <Tag tone="yellow" title="If this item is wrong or deceptive, your leading hypothesis changes. Check it first.">hinges on</Tag>}
                          </span>
                        </td>
                        <td className="px-1 py-1.5">
                          <select aria-label={`Weight for ${e.id}`} value={e.weight}
                            onChange={(ev) => patchEvidence(e.id, { weight: ev.target.value as Weight })}
                            className="h-7 border border-border bg-bg px-1 font-mono text-xs">
                            <option value="low">low</option><option value="medium">med</option><option value="high">high</option>
                          </select>
                        </td>
                        {a.hypotheses.map((h) => {
                          const r = a.cells[e.id]?.[h.id];
                          return (
                            <td key={h.id} className="px-1 py-1.5 text-center">
                              <select aria-label={`${e.id} against ${h.label}`} value={r ?? ""}
                                title={r ? RATING_LABEL[r] : "Not rated"}
                                onChange={(ev) => setCell(e.id, h.id, ev.target.value as Rating | "")}
                                className={cn("h-7 w-14 border border-border bg-bg text-center font-mono text-xs", r && CELL_STYLE[r])}>
                                <option value="">–</option>
                                {RATINGS.map((x) => <option key={x} value={x}>{x}</option>)}
                              </select>
                            </td>
                          );
                        })}
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">
                          {d === true && <span className="font-mono text-xs text-accent" title="Counts against some hypotheses more than others: this helps you choose.">◆ diag</span>}
                          {d === false && <span className="font-mono text-xs text-muted" title="Nothing here counts against one hypothesis more than another: it can't help you choose.">○ non-diag</span>}
                          <button className="ml-2 text-muted hover:text-bad cursor-pointer" aria-label={`Remove evidence ${e.id}`} onClick={() => removeEvidence(e.id)}>
                            <Trash2 className="inline h-3.5 w-3.5" />
                          </button>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
              <tfoot className="border-t-2 border-border bg-panel-2">
                <tr>
                  <th scope="row" colSpan={2} className="px-2 py-1.5 text-left font-mono text-xs font-medium text-muted">Inconsistency (lower survives)</th>
                  {a.hypotheses.map((h) => {
                    const sc = scores.find((x) => x.id === h.id);
                    return (
                      <td key={h.id} className={cn("px-1 py-1.5 text-center font-mono text-xs tabular-nums", leader?.id === h.id && "text-accent font-semibold")}>
                        {sc?.rated ? sc.inconsistency.toFixed(1) : "–"}
                      </td>
                    );
                  })}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); addEvidence(); }}>
          <DictationButton d={evidenceDictation} label="new evidence" className="self-center" />
          <input ref={evidenceBox} value={newEvidence} onChange={(e) => setNewEvidence(e.target.value)} maxLength={400}
            onKeyDown={(e) => { if (isDictationShortcut(e)) { e.preventDefault(); evidenceDictation.toggle(); } }}
            aria-label="New evidence or assumption" placeholder="Add evidence, an assumption, or an absence (what you'd expect to see but don't)…"
            className="h-8 flex-1 border border-border bg-bg px-2 text-sm" />
          <Button size="sm" type="submit" disabled={!newEvidence.trim()}>Add</Button>
        </form>
        <DictationStatus d={evidenceDictation} />
        <p className="text-xs text-muted">
          CC/C consistent · N neutral · I/II inconsistent · NA not applicable. Only inconsistency is scored: evidence that fits
          everything proves nothing.
        </p>
      </section>

      {leader && (
        <p role="status" className="border-l-2 border-accent bg-panel-2 px-3 py-2 text-sm">
          Least inconsistent so far: <strong>{leader.label}</strong>. That&apos;s where the evidence points, not proof.
          {sensitive.size > 0 && " The items marked “hinges on” could flip it."}
        </p>
      )}

      {coach && a.evidence.length >= 3 && nonDiag > a.evidence.length / 2 && (
        <p role="note" className="border-l-2 border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
          Most of your evidence fits every hypothesis. What would you expect to see <em>only</em> if one of them were true, and have you looked for it?
        </p>
      )}
      {coach && a.hypotheses.length > 0 && a.hypotheses.length < 3 && (
        <p role="note" className="border-l-2 border-warn bg-warn-bg px-3 py-2 text-sm text-warn">
          Only {a.hypotheses.length} hypothesis{a.hypotheses.length === 1 ? "" : "es"}. Which explanation would an outsider, or the attacker, want you to miss?
        </p>
      )}
    </div>
  );
}
