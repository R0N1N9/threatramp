"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  BENCHMARKS_REPORT,
  FOURTEEN_DAY_PLAN,
  FSRS_CARDS,
  PIVOT_LABS,
  SIGMA_LABS,
  TIMELINE,
  TRIAGE_DRILLS,
  YARA_LABS,
} from "@/lib/curriculum";
import { useProgress } from "@/components/ProgressProvider";

const PILLAR_META = [
  { key: "landscapeDelta", label: "Landscape Delta", color: "bg-cyan-400" },
  { key: "infraPivoting", label: "Infra Pivoting", color: "bg-indigo-400" },
  { key: "sigmaYara", label: "Sigma / YARA", color: "bg-emerald-400" },
  { key: "attackMapping", label: "ATT&CK Mapping", color: "bg-amber-400" },
  { key: "triageBriefing", label: "Triage & Briefing", color: "bg-rose-400" },
] as const;

export default function MissionPlannerPage() {
  const { progress, pillars, toggleDayComplete } = useProgress();

  const phases = Array.from(new Set(FOURTEEN_DAY_PLAN.map((d) => d.phase)));

  return (
    <div className="space-y-6">
      {/* Hero Readiness Banner */}
      <section className="rounded-xl border border-borderSubtle bg-gradient-to-br from-panel to-panelAlt p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[11px] font-mono">
              <Sparkles className="w-3.5 h-3.5" />
              14-MONTH DELTA WINDOW: {TIMELINE.window_start_utc} → {TIMELINE.window_end_utc}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              14-Day Return-to-Desk Mission Planner
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Close the exact 14-month threat-landscape delta and rebuild senior hands-on muscle memory
              in ~45 minutes/day. Zero chatboxes, zero hallucinated CVEs—every lab and timeline card
              passes 4 deterministic verification gates.
            </p>
          </div>

          <div className="flex items-center gap-5 bg-obsidian/70 border border-borderSubtle rounded-xl px-5 py-4 shrink-0">
            <div>
              <div className="text-[11px] font-mono uppercase text-slate-400">
                Overall Readiness
              </div>
              <div className="text-4xl font-bold font-mono text-cyan-300">
                {pillars.overall}%
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {progress.completedDays.length} / 14 days signed off
              </div>
            </div>
            <div className="h-14 w-px bg-borderSubtle" />
            <div className="space-y-1 text-xs font-mono text-slate-300">
              <div>{TIMELINE.events.length} Verified Events</div>
              <div>{SIGMA_LABS.length + YARA_LABS.length} Sigma/YARA Labs</div>
              <div>{PIVOT_LABS.length} Pivot · {TRIAGE_DRILLS.length} Triage</div>
              <div>{FSRS_CARDS.length} FSRS Cards</div>
            </div>
          </div>
        </div>

        {/* 5-Pillar Live Readiness Meter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-6">
          {PILLAR_META.map((p) => {
            const val = pillars[p.key];
            return (
              <div
                key={p.key}
                className="rounded-lg bg-obsidian/70 border border-borderSubtle p-3"
              >
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-300 font-medium">{p.label}</span>
                  <span className="font-mono text-white">{val}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full ${p.color} transition-all duration-300`}
                    style={{ width: `${Math.min(100, val)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {progress.xrayMode && (
          <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs font-mono text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              [X-RAY] Verifier Status:{" "}
              {BENCHMARKS_REPORT.overall_passed ? "4/4 GATES PASSED" : "FAILED"} ·
              Window {BENCHMARKS_REPORT.window_start_utc}..{BENCHMARKS_REPORT.window_end_utc} ·
              Provenance Checked: {BENCHMARKS_REPORT.gates[3]?.checked_count ?? 0}
            </span>
            <Link
              href="/benchmarks"
              className="underline text-amber-300 hover:text-white"
            >
              Inspect Full Benchmarks →
            </Link>
          </div>
        )}
      </section>

      {/* Quick Launch Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          href="/timeline"
          className="rounded-xl border border-borderSubtle bg-panel hover:border-cyan-500/50 p-4 transition-colors group"
        >
          <div className="text-xs font-mono text-cyan-400 mb-1">01 · DELTA TIMELINE</div>
          <div className="font-semibold text-white group-hover:text-cyan-300 flex items-center justify-between">
            Scrub 14 Months of Real History
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {progress.caughtUpEvents.length}/{TIMELINE.events.length} events marked Caught Up
          </p>
        </Link>

        <Link
          href="/labs"
          className="rounded-xl border border-borderSubtle bg-panel hover:border-emerald-500/50 p-4 transition-colors group"
        >
          <div className="text-xs font-mono text-emerald-400 mb-1">02 · HANDS-ON WORKBENCH</div>
          <div className="font-semibold text-white group-hover:text-emerald-300 flex items-center justify-between">
            Sigma, YARA, Pivot & Triage Labs
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {progress.completedSigmaLabs.length + progress.completedYaraLabs.length}/12 Detection ·{" "}
            {progress.completedPivotLabs.length}/8 Pivot ·{" "}
            {Object.keys(progress.triageScores).length}/6 Triage
          </p>
        </Link>

        <Link
          href="/deck"
          className="rounded-xl border border-borderSubtle bg-panel hover:border-amber-500/50 p-4 transition-colors group"
        >
          <div className="text-xs font-mono text-amber-400 mb-1">03 · FSRS RETENTION</div>
          <div className="font-semibold text-white group-hover:text-amber-300 flex items-center justify-between">
            Adaptive Spaced-Repetition Deck
            <ArrowRight className="w-4 h-4" />
          </div>
          <p className="text-xs text-slate-400 mt-1">
            {Object.keys(progress.fsrsStates).length}/{FSRS_CARDS.length} cards reviewed ·{" "}
            {progress.queuedReviewEvents.length} queued from timeline
          </p>
        </Link>
      </section>

      {/* 14-Day Structured Curriculum */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-cyan-400" />
            14-Day Operational Ramp-Up Schedule
          </h2>
          <span className="text-xs font-mono text-slate-400">
            Click circle to sign off each day
          </span>
        </div>

        {phases.map((phase) => (
          <div
            key={phase}
            className="rounded-xl border border-borderSubtle bg-panel overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-panelAlt border-b border-borderSubtle text-xs font-mono uppercase tracking-wider text-cyan-300">
              {phase}
            </div>
            <div className="divide-y divide-borderSubtle">
              {FOURTEEN_DAY_PLAN.filter((d) => d.phase === phase).map((day) => {
                const done = progress.completedDays.includes(day.day);
                return (
                  <div
                    key={day.day}
                    className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleDayComplete(day.day)}
                        className="mt-0.5 text-slate-400 hover:text-emerald-400 transition-colors"
                        aria-label={`Toggle Day ${day.day} complete`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                            DAY {String(day.day).padStart(2, "0")}
                          </span>
                          <span
                            className={`text-sm font-medium ${
                              done ? "line-through text-slate-400" : "text-white"
                            }`}
                          >
                            {day.title}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{day.focus}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <span className="text-xs font-mono text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {day.minutes}m
                      </span>
                      <Link
                        href={day.href}
                        className="px-3 py-1.5 rounded-md text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25 transition-colors"
                      >
                        Launch
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
