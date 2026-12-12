"use client";

import type { FSRSCardState } from "./fsrs";

const STORAGE_KEY = "threatramp_progress_v1";

export interface UserProgress {
  version: 1;
  xrayMode: boolean;
  caughtUpEvents: string[];
  queuedReviewEvents: string[];
  completedSigmaLabs: string[];
  completedYaraLabs: string[];
  completedPivotLabs: string[];
  triageScores: Record<string, number>;
  fsrsStates: Record<string, FSRSCardState>;
  completedDays: number[];
}

export const DEFAULT_PROGRESS: UserProgress = {
  version: 1,
  xrayMode: false,
  caughtUpEvents: [],
  queuedReviewEvents: [],
  completedSigmaLabs: [],
  completedYaraLabs: [],
  completedPivotLabs: [],
  triageScores: {},
  fsrsStates: {},
  completedDays: [],
};

export function loadProgress(): UserProgress {
  if (typeof window === "undefined") return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return { ...DEFAULT_PROGRESS, ...parsed, version: 1 };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: UserProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota errors
  }
}

export function exportProgressJson(progress: UserProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function parseImportedProgress(raw: string): UserProgress {
  const parsed = JSON.parse(raw) as Partial<UserProgress>;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid ThreatRamp backup JSON");
  }
  return { ...DEFAULT_PROGRESS, ...parsed, version: 1 };
}
