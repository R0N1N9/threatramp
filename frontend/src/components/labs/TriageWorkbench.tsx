"use client";

import { useEffect, useRef, useState } from "react";
import { useProgress } from "@/components/ProgressProvider";
import { Origin, Prose } from "@/components/ui";
import { PASS_MARK, TRIAGE_DRILLS, epssPct } from "@/lib/curriculum";
import type { TriageAction, TriageDrill, TriageItem, TriagePriority } from "@/lib/types";
import { LabList } from "./LabList";

const PRIORITIES: Array<{ value: TriagePriority; hint: string }> = [
  { value: "P0", hint: "act now" },
  { value: "P1", hint: "today" },
  { value: "P2", hint: "this week" },
  { value: "Noise", hint: "no action" },
];

const ACTIONS: Array<{ value: TriageAction; label: string }> = [
  { value: "emergency_patch", label: "Emergency patch" },
  { value: "isolate_host", label: "Isolate host" },
  { value: "block_ioc", label: "Block indicator" },
  { value: "hunt_telemetry", label: "Hunt in telemetry" },
  { value: "tune_false_positive", label: "Tune the detection" },
  { value: "monitor_only", label: "Monitor only" },
];
const ACTION_LABEL = Object.fromEntries(ACTIONS.map((a) => [a.value, a.label]));

type Phase = "ready" | "running" | "graded";

/** Half the marks for priority; half for actions, where every wrong pick cancels a right one. */
export function scoreItem(item: TriageItem, priority: TriagePriority | undefined, picked: TriageAction[]) {
  const want = new Set(item.ground_truth_actions);
  const right = picked.filter((a) => want.has(a)).length;
  const wrong = picked.length - right;
  const actions = Math.max(0, right - wrong) / want.size;
  const priorityRight = priority === item.ground_truth_priority;
  return { priorityRight, actions, points: (priorityRight ? 1 : 0) + actions };
}

export function scoreDrill(
  drill: TriageDrill,
  priorities: Record<string, TriagePriority>,
  actions: Record<string, TriageAction[]>
): number {
  const total = drill.items.reduce(
    (sum, it) => sum + scoreItem(it, priorities[it.id], actions[it.id] ?? []).points,
    0
  );
  return Math.round((total / (drill.items.length * 2)) * 100);
}

export function TriageWorkbench({ initialLabId }: { initialLabId?: string | null }) {
  const { progress, recordTriage } = useProgress();
  const [drillId, setDrillId] = useState(TRIAGE_DRILLS[0].id);
  const drill = TRIAGE_DRILLS.find((d) => d.id === drillId) ?? TRIAGE_DRILLS[0];

  const [phase, setPhase] = useState<Phase>("ready");
  const [secondsLeft, setSecondsLeft] = useState(drill.time_limit_seconds);
  const [priorities, setPriorities] = useState<Record<string, TriagePriority>>({});
  const [actions, setActions] = useState<Record<string, TriageAction[]>>({});
  const [score, setScore] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const deadline = useRef(0);

  useEffect(() => {
    if (initialLabId && TRIAGE_DRILLS.some((d) => d.id === initialLabId)) setDrillId(initialLabId);
  }, [initialLabId]);

  const restart = () => {
    setPhase("ready");
    setSecondsLeft(drill.time_limit_seconds);
    setPriorities({});
    setActions({});
    setScore(null);
    setTimedOut(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(restart, [drill.id]);

  const grade = (expired: boolean) => {
    const pct = scoreDrill(drill, priorities, actions);
    setScore(pct);
    setTimedOut(expired);
    setPhase("graded");
    recordTriage(drill.id, pct);
  };

  // Count down against a wall-clock deadline so a throttled tab cannot stretch the drill.
  useEffect(() => {
    if (phase !== "running") return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
      setSecondsLeft(left);
    }, 250);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase === "running" && secondsLeft === 0) grade(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, phase]);

  const start = () => {
    deadline.current = Date.now() + drill.time_limit_seconds * 1000;
    setSecondsLeft(drill.time_limit_seconds);
    setPhase("running");
  };

  const answered = drill.items.filter((it) => priorities[it.id]).length;
  const locked = phase !== "running";
  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, "0")}`;

  const items = TRIAGE_DRILLS.map((d) => {
    const best = progress.triageScores[d.id];
    return {
      id: d.id,
      title: d.title,
      meta: `Day ${d.day}`,
      note: best !== undefined ? `best ${best}%` : undefined,
      done: (best ?? 0) >= PASS_MARK,
    };
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <LabList label="Triage drills" items={items} selectedId={drill.id} onSelect={setDrillId} />

      <article className="min-w-0 space-y-6">
        <header>
          <p className="text-sm text-dim">
            Timed drill, {drill.items.length} alerts in {Math.round(drill.time_limit_seconds / 60)}{" "}
            minutes, {PASS_MARK}% to pass
          </p>
          <h2 className="mt-1 text-2xl font-semibold">{drill.title}</h2>
          <p className="mt-3 max-w-prose">{drill.briefing_context}</p>
          <p className="mt-3">
            <Origin kind="authored" />
            <span className="label ml-3">KEV status and EPSS scores on alerts are real feed values.</span>
          </p>
        </header>

        {phase === "ready" && (
          <div className="sheet p-6">
            <p className="max-w-prose">
              For each alert, set a priority and pick the actions you would take. Choose only the
              actions that are needed: an unnecessary action cancels a correct one. The clock
              starts when you do, and the drill is marked when it runs out.
            </p>
            <button type="button" className="btn btn-primary mt-4" onClick={start}>
              Start the clock
            </button>
          </div>
        )}

        {phase !== "ready" && (
          <div className="sticky top-14 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink bg-sheet px-4 py-3 lg:top-3">
            {phase === "running" ? (
              <>
                <p className="flex items-baseline gap-3">
                  <span
                    className={`ref text-2xl font-medium ${secondsLeft <= 30 ? "text-alarm" : ""}`}
                    role="timer"
                    aria-label={`${clock} left`}
                  >
                    {clock}
                  </span>
                  <span className="text-sm text-dim">
                    {answered} of {drill.items.length} prioritised
                  </span>
                </p>
                <button type="button" className="btn btn-primary" onClick={() => grade(false)}>
                  Submit answers
                </button>
              </>
            ) : (
              <>
                <p aria-live="polite">
                  <span className="ref text-2xl font-medium">{score}%</span>{" "}
                  <span className="text-sm">
                    {(score ?? 0) >= PASS_MARK ? (
                      <span className="marked">Passed</span>
                    ) : (
                      `${PASS_MARK}% needed to pass`
                    )}
                    {timedOut ? ". Time ran out." : ""}
                  </span>
                </p>
                <button type="button" className="btn" onClick={restart}>
                  Try again
                </button>
              </>
            )}
          </div>
        )}

        {phase !== "ready" && (
          <ol className="space-y-4">
            {drill.items.map((item, idx) => {
              const picked = actions[item.id] ?? [];
              const res = phase === "graded" ? scoreItem(item, priorities[item.id], picked) : null;
              const want = new Set(item.ground_truth_actions);
              return (
                <li key={item.id} className="sheet p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="font-sans text-base font-semibold tracking-normal">
                      <span className="ref mr-2 font-normal text-dim">{idx + 1}</span>
                      {item.title}
                    </h3>
                    <p className="flex flex-wrap gap-x-3 text-xs text-dim">
                      <span>{item.source}</span>
                      {item.cve_id && (
                        <span className={item.kev_listed ? "font-medium text-alarm" : ""}>
                          {item.kev_listed ? "In CISA KEV" : "Not in CISA KEV"}
                        </span>
                      )}
                      {item.epss_score != null && (
                        <span className="ref">EPSS {epssPct(item.epss_score)}</span>
                      )}
                    </p>
                  </div>
                  <p className="mt-2 max-w-prose text-sm"><Prose text={item.summary} /></p>
                  <pre className="ref mt-2 overflow-x-auto whitespace-pre-wrap rounded border border-rule bg-mat px-3 py-2">
                    {item.telemetry_snippet}
                  </pre>

                  <fieldset className={`mt-4 ${locked ? "pointer-events-none" : ""}`} aria-disabled={locked}>
                    <legend className="label mb-1.5">Priority</legend>
                    <div className="flex flex-wrap gap-2">
                      {PRIORITIES.map((p) => {
                        const on = priorities[item.id] === p.value;
                        const correct = res && p.value === item.ground_truth_priority;
                        return (
                          <button
                            key={p.value}
                            type="button"
                            aria-pressed={on}
                            className={`btn ${on ? "border-ink bg-ink text-sheet" : ""} ${
                              correct ? "ring-2 ring-clear ring-offset-1" : ""
                            } ${res && on && !correct ? "border-alarm bg-alarm" : ""}`}
                            tabIndex={locked ? -1 : 0}
                            onClick={() => !locked && setPriorities((prev) => ({ ...prev, [item.id]: p.value }))}
                          >
                            {p.value}
                            <span className={`text-xs font-normal ${on ? "opacity-80" : "text-dim"}`}>
                              {p.hint}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset className={`mt-4 ${locked ? "pointer-events-none" : ""}`} aria-disabled={locked}>
                    <legend className="label mb-1.5">Actions</legend>
                    <div className="flex flex-wrap gap-2">
                      {ACTIONS.map((a) => {
                        const on = picked.includes(a.value);
                        const needed = res && want.has(a.value);
                        return (
                          <button
                            key={a.value}
                            type="button"
                            aria-pressed={on}
                            className={`btn ${on ? "border-ink bg-ink text-sheet" : ""} ${
                              needed ? "ring-2 ring-clear ring-offset-1" : ""
                            } ${res && on && !needed ? "border-alarm bg-alarm" : ""}`}
                            tabIndex={locked ? -1 : 0}
                            onClick={() =>
                              !locked &&
                              setActions((prev) => ({
                                ...prev,
                                [item.id]: on ? picked.filter((x) => x !== a.value) : [...picked, a.value],
                              }))
                            }
                          >
                            {a.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {res && (
                    <div className="mt-4 border-t border-rule pt-3 text-sm">
                      <p>
                        <span className="font-medium">
                          {item.ground_truth_priority},{" "}
                          {item.ground_truth_actions.map((a) => ACTION_LABEL[a].toLowerCase()).join(" and ")}.
                        </span>{" "}
                        <Prose text={item.rationale} />
                      </p>
                      <p className="mt-1 text-dim">
                        You scored {res.points.toFixed(1).replace(".0", "")} of 2 on this alert.
                        Green outlines show the expected answer.
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </article>
    </div>
  );
}
