"use client";
/**
 * The main analyst workspace: inbox (left), reader + work surface (centre),
 * stakeholders (right). Every change calls a Server Action that saves at once.
 * In Coach mode a guided walkthrough, hints and nudges sit on top.
 */
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  endDay, logHint, openInject, saveAnalysis, saveDocument, setActiveTab, setFlag, setJudgment, setTourStep, submitRun,
} from "@/server/actions";
import { type Analysis, type Weight, nextId } from "@/engine/ach";
import { AnalysisPanel } from "./analysis";
import { ObjectivesButton, type Objective } from "./objectives";
import type { Workspace as WorkspaceData } from "@/server/runs";
import { Inbox } from "./inbox";
import { BriefView, InjectReader } from "./reader";
import { StakeholderPane } from "./stakeholders";
import { DraftProduct, Notebook, SubmitPanel } from "./work-tabs";
import { InsertTargetProvider } from "./smart-editor";
import { TourProvider, useTourNotify } from "./tour";
import { DayTransition } from "./day-transition";
import { ConfidenceComposer } from "./confidence-composer";
import type { JudgmentValue } from "./confidence-widget";

export function Workspace({ initial }: { initial: WorkspaceData }) {
  const runId = initial.run.id;
  const onStepChange = useCallback((n: number) => void setTourStep(runId, n), [runId]);
  const inner = <WorkspaceInner initial={initial} />;
  return (
    <InsertTargetProvider>
      {initial.coach && initial.coach.walkthrough.length > 0 ? (
        <TourProvider steps={initial.coach.walkthrough} initialStep={initial.run.tourStep} day={initial.run.currentDay} onStepChange={onStepChange}>
          {inner}
        </TourProvider>
      ) : inner}
    </InsertTargetProvider>
  );
}

function WorkspaceInner({ initial }: { initial: WorkspaceData }) {
  const router = useRouter();
  const notify = useTourNotify();
  const runId = initial.run.id;
  const s = initial.scenario;
  const coach = initial.coach;
  const [injects, setInjects] = useState(initial.injects);
  const [selected, setSelected] = useState<string | null>(initial.run.selectedInjectId);
  const [tab, setTab] = useState(initial.run.activeTab);
  const [judgments, setJudgments] = useState<Record<string, JudgmentValue>>(initial.judgments);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, startEnding] = useTransition();
  const judgeTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [analysis, setAnalysis] = useState<Analysis>(initial.analysis);
  const analysisTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const day = initial.run.currentDay;
  const date = s.dates.find((d) => d.day === day)?.date;
  const isLastDay = day >= s.lastDay;
  const current = injects.find((i) => i.id === selected) ?? null;
  const evidence = useMemo(() => injects.map((i) => ({ id: i.id, title: i.title })), [injects]);

  const select = (id: string | null) => {
    setSelected(id);
    if (id) {
      setInjects((xs) => xs.map((x) => (x.id === id ? { ...x, read: true } : x)));
      void openInject(runId, id);
      notify("inject_opened", { inject: id });
    }
  };
  const [drafted, setDrafted] = useState<Set<string>>(
    () => new Set(Object.entries(initial.documents).filter(([, v]) => v.trim()).map(([k]) => k)),
  );
  const saveDoc = (key: string, text: string, label: string) => {
    setDrafted((d) => { const n = new Set(d); if (text.trim()) n.add(key); else n.delete(key); return n; });
    return saveDocument(runId, key, text, label);
  };
  const flag = async (flagged: boolean, note: string) => {
    if (!current) return;
    setInjects((xs) => xs.map((x) => (x.id === current.id ? { ...x, flagged, flagNote: note } : x)));
    await setFlag(runId, current.id, flagged, note);
    if (flagged) notify("inject_flagged", { inject: current.id });
  };
  const judge = (id: string, v: JudgmentValue) => {
    setJudgments((j) => ({ ...j, [id]: v }));
    // Slider drags fire many events; save the value you settle on.
    clearTimeout(judgeTimers.current[id]);
    judgeTimers.current[id] = setTimeout(() => void setJudgment(runId, id, v), 300);
    notify("judgment_set");
  };
  const hint = (label: string) => void logHint(runId, label);

  const today = injects.filter((i) => i.day === day);
  const rateable = analysis.evidence.length * analysis.hypotheses.length;
  const ratedCells = analysis.evidence.reduce((n, e) => n + Object.keys(analysis.cells[e.id] ?? {}).length, 0);
  const partsDone = s.deliverable.parts.filter((p) => drafted.has(`part:${p.id}`)).length;
  const kjDone = s.judgmentStatements.filter((k) => judgments[k.id] !== undefined).length;
  const objectives: Objective[] = [
    { id: "read", label: `Read today's injects`, done: today.every((i) => i.read), detail: `${today.filter((i) => i.read).length}/${today.length}` },
    ...(s.analysis
      ? [
          { id: "pin", label: "Pin key evidence to the board", done: analysis.evidence.length >= 3, detail: `${analysis.evidence.length}/3+` },
          { id: "rate", label: "Rate every item against every hypothesis", done: rateable > 0 && ratedCells >= rateable, detail: `${ratedCells}/${rateable}` },
        ]
      : []),
    { id: "draft", label: "Draft every part of the deliverable", done: partsDone === s.deliverable.parts.length, detail: `${partsDone}/${s.deliverable.parts.length}` },
    { id: "judge", label: "Rate every key judgment", done: kjDone === s.judgmentStatements.length, detail: `${kjDone}/${s.judgmentStatements.length}` },
    { id: "submit", label: `Submit on day ${s.deliverable.dueDay}`, done: false },
  ];
  const changeAnalysis = (next: Analysis) => {
    setAnalysis(next);
    // Typing in a cell or a label fires often; save once the edits settle.
    clearTimeout(analysisTimer.current);
    analysisTimer.current = setTimeout(() => void saveAnalysis(runId, next), 400);
    notify("analysis_changed");
  };
  // Admiralty reliability suggests a starting weight; the analyst can change it.
  const WEIGHT_FOR: Record<string, Weight> = { A: "high", B: "high", C: "medium", D: "low", E: "low", F: "low" };
  const pin = () => {
    if (!current || analysis.evidence.some((e) => e.inject === current.id)) return;
    changeAnalysis({
      ...analysis,
      evidence: [...analysis.evidence, { id: nextId("e", analysis.evidence), inject: current.id, text: current.title.slice(0, 400), weight: WEIGHT_FOR[current.source.reliability] ?? "medium", tags: [] }],
    });
    notify("inject_pinned", { inject: current.id });
  };

  return (
    <div className="flex h-full flex-col">
      <DayTransition runId={runId} day={day} date={date} newCount={injects.filter((i) => i.day === day).length} />

      {/* Top bar: sim clock, mode, confidence composer, End day */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-panel px-4 py-2">
        <Link href="/" className="text-sm text-muted hover:text-text">← Home</Link>
        <h1 className="font-semibold">{s.title}</h1>
        <span className="hidden text-sm text-muted lg:inline">{s.org.name}</span>
        <div className="ml-auto flex items-center gap-3">
          <Badge tone={coach ? "good" : "accent"} title={coach ? "Hints, walkthrough and nudges are on" : "No hints: this run counts for gates"}>
            {coach ? "Coach mode" : "Assessment mode"}
          </Badge>
          <ObjectivesButton objectives={objectives} />
          <ConfidenceComposer />
          <span className="text-sm tabular-nums" aria-live="polite">
            Sim day <strong>{day}</strong> of {s.lastDay} · {date}
          </span>
          {!isLastDay &&
            (confirmEnd ? (
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted">Release day {day + 1}? You can't go back.</span>
                <Button size="sm" variant="primary" disabled={ending} onClick={() => startEnding(async () => {
                  await endDay(runId);
                  notify("day_ended");
                  router.refresh();
                })}>
                  {ending ? "Advancing…" : "Confirm"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmEnd(false)}>Cancel</Button>
              </span>
            ) : (
              <Button size="sm" data-tour="end-day" onClick={() => setConfirmEnd(true)}>End day {day}</Button>
            ))}
          {isLastDay && <Badge tone="warn">Deliverable due today</Badge>}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[18rem_minmax(0,1fr)_22rem]">
        <div className="min-h-0 border-r border-border bg-panel">
          <Inbox injects={injects} dates={s.dates} selected={selected} onSelect={select} currentDay={day} />
        </div>

        <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Reader" data-tour="reader" className="min-h-0 overflow-auto border-b border-border">
            {current ? (
              <InjectReader key={current.id} inject={current} onFlag={flag}
                pinned={analysis.evidence.some((e) => e.inject === current.id)} onPin={pin}
                hints={coach?.inject_hints[current.id] ?? []} onHint={() => hint(current.title)} />
            ) : <BriefView s={s} />}
          </section>
          <Tabs value={tab} onValueChange={(t) => { setTab(t); void setActiveTab(runId, t); notify("tab_opened", { tab: t }); }}
            className="flex min-h-0 flex-col bg-panel" data-tour="work-tabs">
            <TabsList aria-label="Work surface">
              <TabsTrigger value="notebook">Notebook</TabsTrigger>
              <TabsTrigger value="analysis">Evidence &amp; ACH</TabsTrigger>
              <TabsTrigger value="draft">Draft product</TabsTrigger>
              <TabsTrigger value="submit">Judgments and submit</TabsTrigger>
            </TabsList>
            <TabsContent value="notebook" forceMount hidden={tab !== "notebook"}>
              <Notebook initial={initial.documents.notebook ?? ""} onSave={saveDoc} evidence={evidence} />
            </TabsContent>
            <TabsContent value="analysis">
              <AnalysisPanel scenario={s} analysis={analysis} onChange={changeAnalysis} coach={!!coach}
                injectTitle={(id) => injects.find((i) => i.id === id)?.title} />
            </TabsContent>
            <TabsContent value="draft" forceMount hidden={tab !== "draft"}>
              <DraftProduct scenario={s} documents={initial.documents} onSave={saveDoc} evidence={evidence} coach={coach} onHint={hint} />
            </TabsContent>
            <TabsContent value="submit">
              <SubmitPanel scenario={s} judgments={judgments} currentDay={day} onJudge={judge}
                onSubmit={async () => {
                  await Promise.all(Object.entries(judgments).map(([id, v]) => setJudgment(runId, id, v)));
                  const res = await submitRun(runId);
                  if (res.ok) { router.push(`/run/${runId}/debrief`); return null; }
                  return res.problems;
                }} />
            </TabsContent>
          </Tabs>
        </div>

        <div className="min-h-0 border-l border-border bg-panel">
          <StakeholderPane scenario={s} injects={injects} documents={initial.documents} onSave={saveDoc} onOpen={select}
            evidence={evidence} coach={!!coach} />
        </div>
      </div>
    </div>
  );
}
