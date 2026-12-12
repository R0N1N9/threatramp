"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  FSRS_CARDS,
  PIVOT_LABS,
  SIGMA_LABS,
  TIMELINE,
  TRIAGE_DRILLS,
  YARA_LABS,
} from "@/lib/curriculum";
import { INITIAL_FSRS_STATE, scheduleReview } from "@/lib/fsrs";
import {
  DEFAULT_PROGRESS,
  exportProgressJson,
  loadProgress,
  parseImportedProgress,
  saveProgress,
  type UserProgress,
} from "@/lib/storage";

export interface PillarScores {
  landscapeDelta: number;
  infraPivoting: number;
  sigmaYara: number;
  attackMapping: number;
  triageBriefing: number;
  overall: number;
}

interface ProgressContextValue {
  progress: UserProgress;
  hydrated: boolean;
  pillars: PillarScores;
  toggleXray: () => void;
  toggleCaughtUp: (eventId: string) => void;
  toggleQueueReview: (eventId: string) => void;
  markSigmaComplete: (labId: string) => void;
  markYaraComplete: (labId: string) => void;
  markPivotComplete: (labId: string) => void;
  recordTriageScore: (drillId: string, scorePct: number) => void;
  reviewCard: (cardId: string, rating: 1 | 2 | 3 | 4) => void;
  toggleDayComplete: (day: number) => void;
  exportBackup: () => string;
  importBackup: (raw: string) => void;
  resetProgress: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<UserProgress>(DEFAULT_PROGRESS);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setProgress(loadProgress());
    setHydrated(true);
  }, []);

  const update = (fn: (prev: UserProgress) => UserProgress) => {
    setProgress((prev) => {
      const next = fn(prev);
      saveProgress(next);
      return next;
    });
  };

  const pillars = useMemo<PillarScores>(() => {
    const landscapeDelta = Math.round(
      (progress.caughtUpEvents.length / Math.max(1, TIMELINE.events.length)) * 100
    );
    const infraPivoting = Math.round(
      (progress.completedPivotLabs.length / Math.max(1, PIVOT_LABS.length)) * 100
    );
    const sigmaYara = Math.round(
      ((progress.completedSigmaLabs.length + progress.completedYaraLabs.length) /
        Math.max(1, SIGMA_LABS.length + YARA_LABS.length)) *
        100
    );

    const attackCards = FSRS_CARDS.filter((c) => c.deck === "attack_delta");
    const reviewedAttack = attackCards.filter(
      (c) => (progress.fsrsStates[c.id]?.reps ?? 0) > 0
    ).length;
    const attackMapping = Math.round(
      (reviewedAttack / Math.max(1, attackCards.length)) * 100
    );

    const triageScores = Object.values(progress.triageScores);
    const triageBriefing =
      triageScores.length === 0
        ? 0
        : Math.round(
            triageScores.reduce((a, b) => a + b, 0) /
              Math.max(1, TRIAGE_DRILLS.length)
          );

    const overall = Math.round(
      (landscapeDelta + infraPivoting + sigmaYara + attackMapping + triageBriefing) / 5
    );
    return {
      landscapeDelta,
      infraPivoting,
      sigmaYara,
      attackMapping,
      triageBriefing,
      overall,
    };
  }, [progress]);

  const value: ProgressContextValue = {
    progress,
    hydrated,
    pillars,
    toggleXray: () => update((p) => ({ ...p, xrayMode: !p.xrayMode })),
    toggleCaughtUp: (eventId) =>
      update((p) => ({
        ...p,
        caughtUpEvents: p.caughtUpEvents.includes(eventId)
          ? p.caughtUpEvents.filter((id) => id !== eventId)
          : [...p.caughtUpEvents, eventId],
      })),
    toggleQueueReview: (eventId) =>
      update((p) => ({
        ...p,
        queuedReviewEvents: p.queuedReviewEvents.includes(eventId)
          ? p.queuedReviewEvents.filter((id) => id !== eventId)
          : [...p.queuedReviewEvents, eventId],
      })),
    markSigmaComplete: (labId) =>
      update((p) => ({
        ...p,
        completedSigmaLabs: p.completedSigmaLabs.includes(labId)
          ? p.completedSigmaLabs
          : [...p.completedSigmaLabs, labId],
      })),
    markYaraComplete: (labId) =>
      update((p) => ({
        ...p,
        completedYaraLabs: p.completedYaraLabs.includes(labId)
          ? p.completedYaraLabs
          : [...p.completedYaraLabs, labId],
      })),
    markPivotComplete: (labId) =>
      update((p) => ({
        ...p,
        completedPivotLabs: p.completedPivotLabs.includes(labId)
          ? p.completedPivotLabs
          : [...p.completedPivotLabs, labId],
      })),
    recordTriageScore: (drillId, scorePct) =>
      update((p) => ({
        ...p,
        triageScores: {
          ...p.triageScores,
          [drillId]: Math.max(p.triageScores[drillId] ?? 0, scorePct),
        },
      })),
    reviewCard: (cardId, rating) =>
      update((p) => {
        const curr = p.fsrsStates[cardId] ?? INITIAL_FSRS_STATE;
        const elapsedDays = curr.last_review_iso
          ? Math.max(
              0,
              (Date.now() - new Date(curr.last_review_iso).getTime()) / 86400_000
            )
          : 0;
        const next = scheduleReview(curr, rating, elapsedDays);
        return {
          ...p,
          fsrsStates: {
            ...p.fsrsStates,
            [cardId]: next,
          },
        };
      }),
    toggleDayComplete: (day) =>
      update((p) => ({
        ...p,
        completedDays: p.completedDays.includes(day)
          ? p.completedDays.filter((d) => d !== day)
          : [...p.completedDays, day].sort((a, b) => a - b),
      })),
    exportBackup: () => exportProgressJson(progress),
    importBackup: (raw) => {
      const next = parseImportedProgress(raw);
      saveProgress(next);
      setProgress(next);
    },
    resetProgress: () => {
      saveProgress(DEFAULT_PROGRESS);
      setProgress(DEFAULT_PROGRESS);
    },
  };

  return (
    <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>
  );
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}
