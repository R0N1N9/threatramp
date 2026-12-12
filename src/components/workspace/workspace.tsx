"use client";
/**
 * The main analyst workspace: inbox (left), reader + work surface (centre),
 * stakeholders (right). Every change calls a Server Action that saves at once.
 */
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { endDay, openInject, saveDocument, setActiveTab, setFlag, setJudgment, submitRun } from "@/server/actions";
import type { Workspace as WorkspaceData } from "@/server/runs";
import { Inbox } from "./inbox";
import { BriefView, InjectReader } from "./reader";
import { StakeholderPane } from "./stakeholders";
import { DraftProduct, Notebook, SubmitPanel } from "./work-tabs";

export function Workspace({ initial }: { initial: WorkspaceData }) {
  const router = useRouter();
  const runId = initial.run.id;
  const s = initial.scenario;
  const [injects, setInjects] = useState(initial.injects);
  const [selected, setSelected] = useState<string | null>(initial.run.selectedInjectId);
  const [tab, setTab] = useState(initial.run.activeTab);
  const [judgments, setJudgments] = useState(initial.judgments);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, startEnding] = useTransition();
  const judgeTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const day = initial.run.currentDay;
  const date = s.dates.find((d) => d.day === day)?.date;
  const isLastDay = day >= s.lastDay;
  const current = injects.find((i) => i.id === selected) ?? null;

  const select = (id: string | null) => {
    setSelected(id);
    if (id) {
      setInjects((xs) => xs.map((x) => (x.id === id ? { ...x, read: true } : x)));
      void openInject(runId, id);
    }
  };
  const saveDoc = (key: string, text: string, label: string) => saveDocument(runId, key, text, label);
  const flag = async (flagged: boolean, note: string) => {
    if (!current) return;
    setInjects((xs) => xs.map((x) => (x.id === current.id ? { ...x, flagged, flagNote: note } : x)));
    await setFlag(runId, current.id, flagged, note);
  };
  const judge = (id: string, p: number) => {
    setJudgments((j) => ({ ...j, [id]: p }));
    // Slider drags fire many events; save the value you settle on.
    clearTimeout(judgeTimers.current[id]);
    judgeTimers.current[id] = setTimeout(() => void setJudgment(runId, id, p), 300);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Top bar: sim clock, mode, End day */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-panel px-4 py-2">
        <Link href="/" className="text-sm text-muted hover:text-text">← Home</Link>
        <h1 className="font-semibold">{s.title}</h1>
        <span className="text-sm text-muted">{s.org.name}</span>
        <div className="ml-auto flex items-center gap-3">
          <Badge tone="accent" title="Coach mode (hints) arrives in Milestone 2">Assessment mode</Badge>
          <span className="text-sm tabular-nums" aria-live="polite">
            Sim day <strong>{day}</strong> of {s.lastDay} · {date}
          </span>
          {!isLastDay &&
            (confirmEnd ? (
              <span className="flex items-center gap-2">
                <span className="text-xs text-muted">Release day {day + 1}? You can't go back.</span>
                <Button size="sm" variant="primary" disabled={ending} onClick={() => startEnding(async () => {
                  await endDay(runId);
                  router.refresh();
                })}>
                  {ending ? "Advancing…" : "Confirm"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setConfirmEnd(false)}>Cancel</Button>
              </span>
            ) : (
              <Button size="sm" onClick={() => setConfirmEnd(true)}>End day {day}</Button>
            ))}
          {isLastDay && <Badge tone="warn">Deliverable due today</Badge>}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[18rem_minmax(0,1fr)_20rem]">
        <div className="min-h-0 border-r border-border bg-panel">
          <Inbox injects={injects} dates={s.dates} selected={selected} onSelect={select} />
        </div>

        <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Reader" className="min-h-0 overflow-auto border-b border-border">
            {current ? <InjectReader key={current.id} inject={current} onFlag={flag} /> : <BriefView s={s} />}
          </section>
          <Tabs value={tab} onValueChange={(t) => { setTab(t); void setActiveTab(runId, t); }} className="flex min-h-0 flex-col bg-panel">
            <TabsList aria-label="Work surface">
              <TabsTrigger value="notebook">Notebook</TabsTrigger>
              <TabsTrigger value="draft">Draft product</TabsTrigger>
              <TabsTrigger value="submit">Judgments and submit</TabsTrigger>
            </TabsList>
            <TabsContent value="notebook" forceMount hidden={tab !== "notebook"}>
              <Notebook initial={initial.documents.notebook ?? ""} onSave={saveDoc} />
            </TabsContent>
            <TabsContent value="draft" forceMount hidden={tab !== "draft"}>
              <DraftProduct scenario={s} documents={initial.documents} onSave={saveDoc} />
            </TabsContent>
            <TabsContent value="submit">
              <SubmitPanel scenario={s} judgments={judgments} currentDay={day} onJudge={judge}
                onSubmit={async () => {
                  await Promise.all(Object.entries(judgments).map(([id, p]) => setJudgment(runId, id, p)));
                  const res = await submitRun(runId);
                  if (res.ok) { router.push(`/run/${runId}/debrief`); return null; }
                  return res.problems;
                }} />
            </TabsContent>
          </Tabs>
        </div>

        <div className="min-h-0 border-l border-border bg-panel">
          <StakeholderPane scenario={s} injects={injects} documents={initial.documents} onSave={saveDoc} onOpen={select} />
        </div>
      </div>
    </div>
  );
}
