"use client";

import React, { useMemo, useState } from "react";
import { Brain, ExternalLink, RotateCcw, Sparkles } from "lucide-react";
import { FSRS_CARDS, TIMELINE } from "@/lib/curriculum";
import { INITIAL_FSRS_STATE, retrievability, scheduleReview } from "@/lib/fsrs";
import type { FSRSCard, FSRSDeckName } from "@/lib/types";
import { useProgress } from "@/components/ProgressProvider";

type DeckFilter = "all" | FSRSDeckName | "timeline_queue";

const DECK_LABELS: Record<DeckFilter, string> = {
  all: "All Verified Cards",
  kev_14m: "14M KEVs & EPSS",
  attack_delta: "ATT&CK Delta",
  malware_shifts: "Malware Shifts",
  diamond_stix: "Diamond & STIX 2.1",
  timeline_queue: "Queued from Timeline",
};

export default function DeckPage() {
  const { progress, reviewCard } = useProgress();
  const [deck, setDeck] = useState<DeckFilter>("all");
  const [showBack, setShowBack] = useState(false);
  const [sessionReviewed, setSessionReviewed] = useState(0);

  // Convert timeline events queued by user into dynamic FSRS cards
  const timelineCards = useMemo<FSRSCard[]>(() => {
    return TIMELINE.events
      .filter((ev) => progress.queuedReviewEvents.includes(ev.id))
      .map((ev) => ({
        id: `tl-card-${ev.id}`,
        deck: "kev_14m",
        front: `[Timeline Review] ${ev.title} (${ev.date_utc}) — What happened and why does it matter?`,
        back: `${ev.summary} — ${ev.why_it_matters}`,
        tags: [ev.category, ev.source_type],
        cve_ids: ev.cve_ids,
        attack_ids: ev.attack_ids,
        source_url: ev.source_url,
        day_introduced: 1,
      }));
  }, [progress.queuedReviewEvents]);

  const pool = useMemo(() => {
    if (deck === "timeline_queue") return timelineCards;
    if (deck === "all") return [...timelineCards, ...FSRS_CARDS];
    return FSRS_CARDS.filter((c) => c.deck === deck);
  }, [deck, timelineCards]);

  // Prioritize due / weak / unreviewed cards deterministically
  const sortedQueue = useMemo(() => {
    const now = Date.now();
    return [...pool].sort((a, b) => {
      const sa = progress.fsrsStates[a.id];
      const sb = progress.fsrsStates[b.id];
      const dueA = sa?.due_iso ? new Date(sa.due_iso).getTime() : 0;
      const dueB = sb?.due_iso ? new Date(sb.due_iso).getTime() : 0;
      const aIsDue = dueA <= now;
      const bIsDue = dueB <= now;
      if (aIsDue !== bIsDue) return aIsDue ? -1 : 1;
      // Lower stability (weaker memory) first
      return (sa?.stability ?? 0) - (sb?.stability ?? 0);
    });
  }, [pool, progress.fsrsStates]);

  const activeCard = sortedQueue[0] ?? null;
  const activeState = activeCard
    ? progress.fsrsStates[activeCard.id] ?? INITIAL_FSRS_STATE
    : INITIAL_FSRS_STATE;

  // Preview next interval for each rating button
  const previews = useMemo(() => {
    const elapsed = activeState.last_review_iso
      ? Math.max(
          0,
          (Date.now() - new Date(activeState.last_review_iso).getTime()) / 86400_000
        )
      : 0;
    return {
      1: scheduleReview(activeState, 1, elapsed).scheduled_days,
      2: scheduleReview(activeState, 2, elapsed).scheduled_days,
      3: scheduleReview(activeState, 3, elapsed).scheduled_days,
      4: scheduleReview(activeState, 4, elapsed).scheduled_days,
    };
  }, [activeState]);

  const handleRate = (rating: 1 | 2 | 3 | 4) => {
    if (!activeCard) return;
    reviewCard(activeCard.id, rating);
    setShowBack(false);
    setSessionReviewed((c) => c + 1);
  };

  // Compute aggregate average stability for retention curve plot
  const avgStability = useMemo(() => {
    const vals = Object.values(progress.fsrsStates)
      .map((s) => s.stability)
      .filter((s) => s > 0);
    if (vals.length === 0) return 3.1;
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  }, [progress.fsrsStates]);

  const curvePoints = useMemo(() => {
    const pts: string[] = [];
    for (let day = 0; day <= 30; day += 2) {
      const x = (day / 30) * 280 + 10;
      const r = retrievability(day, avgStability);
      const y = 95 - r * 80;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [avgStability]);

  const reviewedCount = pool.filter(
    (c) => (progress.fsrsStates[c.id]?.reps ?? 0) > 0
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-amber-400 uppercase tracking-wider">
            Deterministic FSRS-4.5 Spaced Repetition
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            Adaptive Threat-Intel Review Deck
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Surfaces weak spots first using FSRS stability & retrievability math. Zero backend
            database—states persist locally in your browser.
          </p>
        </div>

        <div className="text-xs font-mono bg-panel border border-borderSubtle rounded-lg px-3.5 py-2 text-slate-300">
          Deck Mastery:{" "}
          <span className="text-emerald-400 font-semibold">
            {reviewedCount}/{pool.length}
          </span>{" "}
          · Session Reps:{" "}
          <span className="text-cyan-300 font-semibold">{sessionReviewed}</span>
        </div>
      </div>

      {/* Deck Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(DECK_LABELS) as DeckFilter[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setDeck(key);
              setShowBack(false);
            }}
            className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
              deck === key
                ? "bg-amber-500/20 text-amber-300 border-amber-400/50"
                : "bg-panel text-slate-300 border-borderSubtle hover:text-white"
            }`}
          >
            {DECK_LABELS[key]}
            {key === "timeline_queue" ? ` (${timelineCards.length})` : ""}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Flashcard Stage */}
        <div className="lg:col-span-2">
          {!activeCard ? (
            <div className="rounded-xl border border-borderSubtle bg-panel p-10 text-center space-y-2">
              <Brain className="w-8 h-8 text-slate-500 mx-auto" />
              <div className="text-sm font-medium text-white">No cards in this deck yet</div>
              <p className="text-xs text-slate-400">
                Queue items from the 14-Month Timeline or select another deck above.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-borderSubtle bg-panel p-6 flex flex-col justify-between min-h-[340px]">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 uppercase">
                      {activeCard.deck}
                    </span>
                    <span className="text-slate-400">
                      Reps: {activeState.reps} · S: {activeState.stability.toFixed(1)}d · D:{" "}
                      {activeState.difficulty.toFixed(1)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {activeCard.cve_ids.map((c) => (
                      <span
                        key={c}
                        className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300"
                      >
                        {c}
                      </span>
                    ))}
                    {activeCard.attack_ids.map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="py-4">
                  <div className="text-[11px] font-mono uppercase text-slate-500 mb-2">
                    Prompt
                  </div>
                  <h2 className="text-lg sm:text-xl font-semibold text-white leading-snug">
                    {activeCard.front}
                  </h2>
                </div>

                {showBack && (
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/20 p-4 space-y-2">
                    <div className="text-[11px] font-mono uppercase text-cyan-400">
                      Verified Answer
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">
                      {activeCard.back}
                    </p>
                    <a
                      href={activeCard.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-400 hover:underline pt-1"
                    >
                      Primary Source
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              <div className="pt-6 border-t border-borderSubtle mt-6">
                {!showBack ? (
                  <button
                    type="button"
                    onClick={() => setShowBack(true)}
                    className="w-full py-2.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-medium text-sm transition-colors"
                  >
                    Reveal Answer
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleRate(1)}
                      className="py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-200 text-xs font-mono"
                    >
                      Again ({previews[1]}d)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(2)}
                      className="py-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-200 text-xs font-mono"
                    >
                      Hard ({previews[2]}d)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(3)}
                      className="py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-mono"
                    >
                      Good ({previews[3]}d)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRate(4)}
                      className="py-2 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-mono"
                    >
                      Easy ({previews[4]}d)
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Retention Curve & Telemetry Sidebar */}
        <div className="space-y-4">
          <div className="rounded-xl border border-borderSubtle bg-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-mono uppercase text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                FSRS Retention Curve
              </div>
              <span className="text-[11px] font-mono text-cyan-300">
                Avg S = {avgStability.toFixed(1)}d
              </span>
            </div>

            <svg
              viewBox="0 0 300 110"
              className="w-full h-32 bg-obsidian rounded-lg border border-borderSubtle"
            >
              {/* 90% target retention dashed line */}
              <line
                x1="10"
                y1="23"
                x2="290"
                y2="23"
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeOpacity="0.6"
              />
              <text x="14" y="19" fill="#f59e0b" fontSize="8" fontFamily="monospace">
                90% target
              </text>
              <polyline
                fill="none"
                stroke="#22d3ee"
                strokeWidth="2.5"
                points={curvePoints}
              />
              <text x="10" y="106" fill="#64748b" fontSize="8" fontFamily="monospace">
                Day 0
              </text>
              <text x="140" y="106" fill="#64748b" fontSize="8" fontFamily="monospace">
                Day 15
              </text>
              <text x="260" y="106" fill="#64748b" fontSize="8" fontFamily="monospace">
                Day 30
              </text>
            </svg>

            <p className="text-[11px] text-slate-400">
              Cards are automatically scheduled when predicted retrievability approaches the 90%
              threshold, targeting only rusty topics.
            </p>
          </div>

          <div className="rounded-xl border border-borderSubtle bg-panel p-4 space-y-2.5">
            <div className="text-xs font-mono uppercase text-slate-300 flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              Per-Deck Breakdown
            </div>
            {(["kev_14m", "attack_delta", "malware_shifts", "diamond_stix"] as FSRSDeckName[]).map(
              (d) => {
                const cards = FSRS_CARDS.filter((c) => c.deck === d);
                const done = cards.filter(
                  (c) => (progress.fsrsStates[c.id]?.reps ?? 0) > 0
                ).length;
                const pct = Math.round((done / Math.max(1, cards.length)) * 100);
                return (
                  <div key={d} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">{DECK_LABELS[d]}</span>
                      <span className="font-mono text-slate-400">
                        {done}/{cards.length}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-amber-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
