"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { ESTIMATIVE_BANDS } from "@/engine/estimative";
import type { PlayerScenario, Workspace } from "@/server/runs";
import { ConfidenceWidget, type JudgmentValue } from "./confidence-widget";
import { HintBox, WorkedExample } from "./hint";
import { SmartEditor, type EvidenceOption } from "./smart-editor";
import { useTourNotify } from "./tour";

type SaveDoc = (key: string, text: string, label: string) => Promise<void>;
type Coach = Workspace["coach"];

export function Notebook({ initial, onSave, evidence }: { initial: string; onSave: SaveDoc; evidence: EvidenceOption[] }) {
  const notify = useTourNotify();
  return (
    <div className="p-4">
      <SmartEditor
        id="notebook"
        label="Notebook"
        initial={initial}
        evidence={evidence}
        showLint={false}
        rows={12}
        onSave={async (v) => { await onSave("notebook", v, "the notebook"); notify("document_saved"); }}
        placeholder={"Working notes. Try one line per fact, with its source:\n- Sender domains match Microsoft's list [d1-msft-report]\n- What don't I know yet?\n- What would change my mind?"}
      />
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

export function DraftProduct({ scenario, documents, onSave, evidence, coach, onHint }: {
  scenario: PlayerScenario;
  documents: Record<string, string>;
  onSave: SaveDoc;
  evidence: EvidenceOption[];
  coach: Coach;
  onHint: (label: string) => void;
}) {
  return (
    <div className="space-y-8 p-4">
      <p className="text-sm text-muted">{scenario.deliverable.prompt}</p>
      {scenario.deliverable.parts.map((p) => (
        <DraftPart key={p.id} part={p} initial={documents[`part:${p.id}`] ?? ""} onSave={onSave} evidence={evidence}
          audience={scenario.stakeholders.find((s) => s.id === p.audience)?.name}
          hints={coach?.part_hints[p.id] ?? []} example={coach?.worked_examples[p.id]} coach={!!coach} onHint={onHint} />
      ))}
    </div>
  );
}

function DraftPart({ part, initial, onSave, audience, evidence, hints, example, coach, onHint }: {
  part: PlayerScenario["deliverable"]["parts"][number];
  initial: string;
  onSave: SaveDoc;
  audience?: string;
  evidence: EvidenceOption[];
  hints: string[];
  example?: string;
  coach: boolean;
  onHint: (label: string) => void;
}) {
  const [text, setText] = useState(initial);
  const sentences = countSentences(text);
  const lines = countLines(text);
  const over = (part.max_sentences && sentences > part.max_sentences) || (part.max_lines && lines > part.max_lines);
  return (
    <section className="space-y-2">
      <p className="text-sm text-muted">{audience && <>For <strong className="text-text">{audience}</strong>. </>}{part.prompt}</p>
      <SmartEditor
        id={`part-${part.id}`}
        label={part.label}
        initial={initial}
        evidence={evidence}
        coach={coach}
        rows={part.max_lines ? 4 : 7}
        // A 3-line board answer can carry confidence inline; we still check it.
        lintOptions={{ evidenceIds: evidence.map((e) => e.id) }}
        describedBy={`count-${part.id}`}
        onSave={async (v) => { setText(v); await onSave(`part:${part.id}`, v, part.label); }}
      />
      <p id={`count-${part.id}`} className={over ? "text-xs text-warn" : "text-xs text-muted"}>
        {part.max_sentences && `${sentences} of ${part.max_sentences} sentences`}
        {part.max_lines && `${lines} of ${part.max_lines} lines`}
        {over && " · over the limit"}
      </p>
      {coach && <HintBox hints={hints} label={part.label} onReveal={() => onHint(part.label)} />}
      {coach && example && <WorkedExample text={example} />}
    </section>
  );
}

/**
 * Commit a probability and a confidence to each key judgment. Brier scores compare
 * your probabilities with what happened; confidence is recorded so you can see later
 * whether your "high confidence" calls really were the reliable ones.
 */
export function SubmitPanel({ scenario, judgments, currentDay, onJudge, onSubmit }: {
  scenario: PlayerScenario;
  judgments: Record<string, JudgmentValue>;
  currentDay: number;
  onJudge: (id: string, v: JudgmentValue) => void;
  onSubmit: () => Promise<string[] | null>;
}) {
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const due = currentDay >= scenario.deliverable.dueDay;
  const rated = scenario.judgmentStatements.filter((k) => judgments[k.id] !== undefined).length;
  const total = scenario.judgmentStatements.length;

  return (
    <div className="space-y-5 p-4">
      <div>
        <h3 className="font-medium">Key judgments</h3>
        <p className="text-sm text-muted">
          For each statement: how likely is it, and how sure are you of the evidence? Some statements are true and some false.
          The slider moves in estimative words; change anything until you submit.
        </p>
      </div>
      <div aria-hidden className="h-1.5 overflow-hidden rounded bg-panel-2">
        <motion.div className="h-full bg-accent" initial={false} animate={{ width: `${(rated / total) * 100}%` }} />
      </div>
      <ol className="space-y-3">
        {scenario.judgmentStatements.map((k, i) => (
          <li key={k.id} className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm"><span className="text-muted">{i + 1}. </span>{k.statement}</p>
            <ConfidenceWidget id={`kj-${k.id}`} compact value={judgments[k.id]} onChange={(v) => onJudge(k.id, v)} />
          </li>
        ))}
      </ol>
      <details className="text-xs text-muted">
        <summary className="cursor-pointer">Estimative words and their ranges (ICD 203)</summary>
        <ul className="mt-1 grid grid-cols-2 gap-x-4">
          {ESTIMATIVE_BANDS.map((b) => <li key={b.word}>{b.word}: {Math.round(b.min * 100)}-{Math.round(b.max * 100)}%</li>)}
        </ul>
      </details>
      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm">{rated} of {total} rated. {due ? "The deliverable is due today." : `Submission opens on day ${scenario.deliverable.dueDay}.`}</p>
        {problems.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-bad">{problems.map((x) => <li key={x}>{x}</li>)}</ul>}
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
