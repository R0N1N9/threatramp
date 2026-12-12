"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Clock, Play, ShieldAlert, XCircle } from "lucide-react";
import { TRIAGE_DRILLS } from "@/lib/curriculum";
import type { TriageAction, TriagePriority } from "@/lib/types";
import { useProgress } from "@/components/ProgressProvider";

const PRIORITIES: TriagePriority[] = ["P0", "P1", "P2", "Noise"];

const ACTIONS: Array<{ value: TriageAction; label: string }> = [
  { value: "emergency_patch", label: "Emergency Patch" },
  { value: "isolate_host", label: "Isolate Host" },
  { value: "block_ioc", label: "Block IOC" },
  { value: "hunt_telemetry", label: "Hunt Telemetry" },
  { value: "tune_false_positive", label: "Tune FP" },
  { value: "monitor_only", label: "Monitor Only" },
];

export function TriageLabWorkbench() {
  const { progress, recordTriageScore } = useProgress();
  const [selectedId, setSelectedId] = useState<string>(TRIAGE_DRILLS[0].id);
  const drill = useMemo(
    () => TRIAGE_DRILLS.find((d) => d.id === selectedId) ?? TRIAGE_DRILLS[0],
    [selectedId]
  );

  const [secondsLeft, setSecondsLeft] = useState<number>(drill.time_limit_seconds);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [priorities, setPriorities] = useState<Record<string, TriagePriority>>({});
  const [actions, setActions] = useState<Record<string, TriageAction[]>>({});
  const [graded, setGraded] = useState<{ scorePct: number; details: Record<string, boolean> } | null>(null);

  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [timerRunning, secondsLeft]);

  const selectDrill = (id: string) => {
    const next = TRIAGE_DRILLS.find((d) => d.id === id) ?? TRIAGE_DRILLS[0];
    setSelectedId(id);
    setSecondsLeft(next.time_limit_seconds);
    setTimerRunning(false);
    setPriorities({});
    setActions({});
    setGraded(null);
  };

  const toggleAction = (itemId: string, act: TriageAction) => {
    setActions((prev) => {
      const curr = prev[itemId] ?? [];
      return {
        ...prev,
        [itemId]: curr.includes(act)
          ? curr.filter((a) => a !== act)
          : [...curr, act],
      };
    });
  };

  const handleGrade = () => {
    setTimerRunning(false);
    let earned = 0;
    const maxPts = drill.items.length * 2; // 1 pt priority + 1 pt primary action match
    const details: Record<string, boolean> = {};

    for (const item of drill.items) {
      const pMatch = priorities[item.id] === item.ground_truth_priority;
      const chosen = new Set(actions[item.id] ?? []);
      const aMatch = item.ground_truth_actions.some((a) => chosen.has(a));
      if (pMatch) earned += 1;
      if (aMatch) earned += 1;
      details[item.id] = pMatch && aMatch;
    }

    const scorePct = Math.round((earned / maxPts) * 100);
    setGraded({ scorePct, details });
    recordTriageScore(drill.id, scorePct);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <aside className="lg:col-span-4 rounded-xl border border-borderSubtle bg-panel overflow-hidden">
        <div className="px-4 py-3 bg-panelAlt border-b border-borderSubtle text-xs font-mono uppercase text-slate-300">
          6 Timed Standup Triage Drills
        </div>
        <div className="divide-y divide-borderSubtle">
          {TRIAGE_DRILLS.map((d) => {
            const best = progress.triageScores[d.id];
            const active = d.id === drill.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => selectDrill(d.id)}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 ${
                  active ? "bg-rose-500/15" : "hover:bg-slate-800/40"
                }`}
              >
                <div>
                  <div className="text-[10px] font-mono text-rose-300">
                    DAY {d.day} · 5 MIN · {d.items.length} ALERTS
                  </div>
                  <div className="text-xs font-medium text-white mt-0.5">{d.title}</div>
                </div>
                {best !== undefined && (
                  <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                    {best}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      <section className="lg:col-span-8 space-y-4">
        <div className="rounded-xl border border-borderSubtle bg-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-mono text-rose-400 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              MORNING STANDUP / TRIAGE SIMULATION
            </div>
            <h2 className="text-lg font-semibold text-white mt-1">{drill.title}</h2>
            <p className="text-xs text-slate-300 mt-1">{drill.briefing_context}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3 py-2 rounded-lg bg-obsidian border border-borderSubtle font-mono text-sm text-cyan-300 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              {mins}:{secs}
            </div>
            {!timerRunning && !graded && (
              <button
                type="button"
                onClick={() => setTimerRunning(true)}
                className="px-3 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-mono flex items-center gap-1"
              >
                <Play className="w-3.5 h-3.5" />
                Start Timer
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {drill.items.map((item) => {
            const pickedPriority = priorities[item.id];
            const pickedActions = actions[item.id] ?? [];
            const itemPassed = graded ? graded.details[item.id] : null;
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  itemPassed === true
                    ? "bg-emerald-950/15 border-emerald-500/40"
                    : itemPassed === false
                    ? "bg-rose-950/15 border-rose-500/40"
                    : "bg-panel border-borderSubtle"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {item.source}
                    </span>
                    {item.cve_id && (
                      <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300">
                        {item.cve_id}
                      </span>
                    )}
                    {item.kev_listed && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                        CISA KEV
                      </span>
                    )}
                    {item.epss_score != null && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                        EPSS {(item.epss_score * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                  {itemPassed !== null && (
                    <span className="text-xs font-mono flex items-center gap-1">
                      {itemPassed ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <span className="text-emerald-300">Accurate</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4 text-rose-400" />
                          <span className="text-rose-300">
                            Expected {item.ground_truth_priority}
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300 mt-0.5">{item.summary}</p>
                  <code className="block mt-1.5 text-[11px] font-mono text-cyan-200 bg-obsidian border border-borderSubtle rounded px-2.5 py-1.5 overflow-x-auto">
                    {item.telemetry_snippet}
                  </code>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-mono text-slate-400 mr-1">
                      Priority:
                    </span>
                    {PRIORITIES.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setPriorities((prev) => ({ ...prev, [item.id]: p }))
                        }
                        className={`px-2.5 py-1 rounded text-xs font-mono border ${
                          pickedPriority === p
                            ? "bg-cyan-500/25 border-cyan-400 text-cyan-200"
                            : "bg-obsidian border-borderSubtle text-slate-400 hover:text-white"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {ACTIONS.map((a) => {
                      const on = pickedActions.includes(a.value);
                      return (
                        <button
                          key={a.value}
                          type="button"
                          onClick={() => toggleAction(item.id, a.value)}
                          className={`px-2 py-1 rounded text-[11px] border ${
                            on
                              ? "bg-amber-500/20 border-amber-400 text-amber-200"
                              : "bg-obsidian border-borderSubtle text-slate-400 hover:text-white"
                          }`}
                        >
                          {a.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {graded && (
                  <div className="text-xs text-slate-200 bg-obsidian/70 border border-borderSubtle rounded-lg p-2.5">
                    <span className="font-mono text-cyan-400 mr-1.5">
                      RUBRIC ({item.ground_truth_priority} ·{" "}
                      {item.ground_truth_actions.join(", ")}):
                    </span>
                    {item.rationale}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between bg-panel border border-borderSubtle rounded-xl p-4">
          <div className="text-xs font-mono text-slate-300">
            {graded ? `Final Triage Score: ${graded.scorePct}%` : "Assign Priority & Actions for all 6 items"}
          </div>
          <button
            type="button"
            onClick={handleGrade}
            className="px-4 py-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-xs font-mono font-semibold"
          >
            Submit Standup Triage
          </button>
        </div>
      </section>
    </div>
  );
}
