"use client";
import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ESTIMATIVE_BANDS, wordFor } from "@/engine/estimative";
import { SaveIndicator, useAutosave } from "./use-autosave";
import type { PlayerScenario } from "@/server/runs";

type SaveDoc = (key: string, text: string, label: string) => Promise<void>;

export function Notebook({ initial, onSave }: { initial: string; onSave: SaveDoc }) {
  const a = useAutosave(initial, (v) => onSave("notebook", v, "the notebook"));
  return (
    <div className="flex h-full flex-col gap-2 p-4">
      <div className="flex items-center justify-between">
        <label htmlFor="notebook" className="text-sm font-medium">Notebook</label>
        <SaveIndicator status={a.status} />
      </div>
      <Textarea id="notebook" className="min-h-0 flex-1 resize-none font-mono" value={a.value}
        onChange={(e) => a.onChange(e.target.value)} onBlur={a.flush}
        placeholder={"Working notes. Try:\n- What do I know, and from which source?\n- What don't I know yet?\n- What would change my mind?"} />
    </div>
  );
}

/** Rough sentence count: enough to warn you when a 5-sentence finding is running long. */
export function countSentences(text: string): number {
  return text.split(/[.!?]+(?:\s+|$)/).filter((s) => s.trim().length > 0).length;
}
export function countLines(text: string): number {
  return text.split("\n").filter((l) => l.trim().length > 0).length;
}

export function DraftProduct({ scenario, documents, onSave }: {
  scenario: PlayerScenario; documents: Record<string, string>; onSave: SaveDoc;
}) {
  return (
    <div className="space-y-6 p-4">
      <p className="text-sm text-muted">{scenario.deliverable.prompt}</p>
      {scenario.deliverable.parts.map((p) => (
        <DraftPart key={p.id} part={p} initial={documents[`part:${p.id}`] ?? ""} onSave={onSave}
          audience={scenario.stakeholders.find((s) => s.id === p.audience)?.name} />
      ))}
      <p className="text-xs text-muted">The live analytic-standards linter arrives in Milestone 2.</p>
    </div>
  );
}

function DraftPart({ part, initial, onSave, audience }: {
  part: PlayerScenario["deliverable"]["parts"][number]; initial: string; onSave: SaveDoc; audience?: string;
}) {
  const a = useAutosave(initial, (v) => onSave(`part:${part.id}`, v, part.label));
  const sentences = countSentences(a.value);
  const lines = countLines(a.value);
  const over = (part.max_sentences && sentences > part.max_sentences) || (part.max_lines && lines > part.max_lines);
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={`part-${part.id}`} className="font-medium">
          {part.label}{audience && <span className="text-sm font-normal text-muted"> · for {audience}</span>}
        </label>
        <SaveIndicator status={a.status} />
      </div>
      <p className="text-sm text-muted">{part.prompt}</p>
      <Textarea id={`part-${part.id}`} rows={part.max_lines ? 4 : 7} value={a.value}
        onChange={(e) => a.onChange(e.target.value)} onBlur={a.flush} aria-describedby={`count-${part.id}`} />
      <p id={`count-${part.id}`} className={over ? "text-xs text-warn" : "text-xs text-muted"}>
        {part.max_sentences && `${sentences} of ${part.max_sentences} sentences`}
        {part.max_lines && `${lines} of ${part.max_lines} lines`}
        {over && " · over the limit"}
      </p>
    </section>
  );
}

/**
 * Commit a probability to each key judgment. Brier scores compare these with what
 * actually happened. The word under each slider is the ICD 203 term for that number,
 * so you see which word your number licenses you to write.
 */
export function SubmitPanel({ scenario, judgments, currentDay, onJudge, onSubmit }: {
  scenario: PlayerScenario;
  judgments: Record<string, number>;
  currentDay: number;
  onJudge: (id: string, p: number) => void;
  onSubmit: () => Promise<string[] | null>;
}) {
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const due = currentDay >= scenario.deliverable.dueDay;
  const rated = scenario.judgmentStatements.filter((k) => judgments[k.id] !== undefined).length;

  return (
    <div className="space-y-5 p-4">
      <div>
        <h3 className="font-medium">Key judgments</h3>
        <p className="text-sm text-muted">
          How likely is each statement to be true? Some are true and some are false. Rate all {scenario.judgmentStatements.length}; you can change them until you submit.
        </p>
      </div>
      <ol className="space-y-4">
        {scenario.judgmentStatements.map((k, i) => {
          const p = judgments[k.id];
          return (
            <li key={k.id} className="rounded border border-border p-3">
              <label htmlFor={`kj-${k.id}`} className="block text-sm">
                <span className="text-muted">{i + 1}. </span>{k.statement}
              </label>
              <div className="mt-2 flex items-center gap-3">
                <input id={`kj-${k.id}`} type="range" min={0} max={100} step={1}
                  value={p === undefined ? 50 : Math.round(p * 100)}
                  onChange={(e) => onJudge(k.id, Number(e.target.value) / 100)}
                  // An unrated slider sits at 50%; clicking or pressing a key on it commits that value.
                  onPointerUp={(e) => p === undefined && onJudge(k.id, Number(e.currentTarget.value) / 100)}
                  onKeyUp={(e) => p === undefined && onJudge(k.id, Number(e.currentTarget.value) / 100)}
                  aria-valuetext={p === undefined ? "not rated" : `${Math.round(p * 100)} percent, ${wordFor(p)}`}
                  className="flex-1 accent-[var(--accent)]" />
                <span className="w-44 text-right text-sm tabular-nums">
                  {p === undefined ? <span className="text-muted">Not rated</span> : <>{Math.round(p * 100)}% · <em>{wordFor(p)}</em></>}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Estimative words and their ranges</summary>
        <ul className="mt-1 grid grid-cols-2 gap-x-4">
          {ESTIMATIVE_BANDS.map((b) => <li key={b.word}>{b.word}: {Math.round(b.min * 100)}-{Math.round(b.max * 100)}%</li>)}
        </ul>
      </details>
      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm">{rated} of {scenario.judgmentStatements.length} rated. {due ? "The deliverable is due today." : `Submission opens on day ${scenario.deliverable.dueDay}.`}</p>
        {problems.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm text-bad">{problems.map((x) => <li key={x}>{x}</li>)}</ul>
        )}
        <Button variant="primary" disabled={!due || busy} onClick={async () => {
          setBusy(true);
          const res = await onSubmit();
          setBusy(false);
          if (res) setProblems(res);
        }}>
          {busy ? "Submitting…" : "Submit and see the debrief"}
        </Button>
        <p className="text-xs text-muted">Submitting is final for this run: ground truth is revealed.</p>
      </div>
    </div>
  );
}
