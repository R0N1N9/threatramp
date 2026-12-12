"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BRIEFING,
  ITEM_BY_ID,
  STUDY_NOTES,
  cardFromItem,
} from "@/lib/curriculum";
import { monthsBefore } from "@/lib/dates";
import { NEW_CARD, reviewAt, type Rating } from "@/lib/fsrs";
import { buildPlan, currentDay, type PlanDay } from "@/lib/plan";
import {
  DEFAULT_PROGRESS,
  loadProgress,
  parseBackup,
  saveProgress,
  type UserProgress,
} from "@/lib/storage";
import type { BriefingItem, ReviewCard } from "@/lib/types";

export const DEFAULT_AWAY_MONTHS = 14;
export const SUGGESTED_AWAY_START = monthsBefore(BRIEFING.coverage_end, DEFAULT_AWAY_MONTHS);
/** Cards due within this many minutes count as due in the current sitting. */
const SITTING_MINUTES = 15;

interface ProgressContextValue {
  progress: UserProgress;
  /** False until the saved progress has been read from the browser. */
  ready: boolean;
  saveFailed: boolean;
  awayStart: string;
  windowItems: BriefingItem[];
  plan: PlanDay[];
  today: number;
  /** Cards the user has unlocked so far. */
  cards: ReviewCard[];
  dueCards: ReviewCard[];
  nextDueIso: string | null;
  setAwayStart: (iso: string) => void;
  setCaughtUp: (ids: string[], value: boolean) => void;
  toggleReview: (id: string) => void;
  completeLab: (kind: "sigma" | "yara" | "pivot", id: string) => void;
  recordTriage: (id: string, scorePct: number) => void;
  rateCard: (id: string, rating: Rating) => void;
  saveDraft: (labId: string, text: string | null) => void;
  exportBackup: () => string;
  importBackup: (raw: string) => void;
  reset: () => void;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<UserProgress>(DEFAULT_PROGRESS);
  const [ready, setReady] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const loaded = useRef(false);

  useEffect(() => {
    setProgress(loadProgress());
    loaded.current = true;
    setReady(true);
  }, []);

  // Persist after every change, never before the saved state has been read.
  useEffect(() => {
    if (!loaded.current || !ready) return;
    setSaveFailed(!saveProgress(progress));
  }, [progress, ready]);

  // Keep "due" fresh while a tab stays open.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const awayStart = progress.awayStart ?? SUGGESTED_AWAY_START;

  const windowItems = useMemo(
    () => BRIEFING.items.filter((i) => i.date >= awayStart),
    [awayStart]
  );

  const plan = useMemo(() => buildPlan(progress, windowItems), [progress, windowItems]);
  const today = currentDay(plan);

  const cards = useMemo<ReviewCard[]>(() => {
    const queued = progress.reviewQueue
      .map((id) => ITEM_BY_ID.get(id))
      .filter((i): i is BriefingItem => Boolean(i))
      .map(cardFromItem);
    // Study notes unlock as the plan advances, a few per day from day 2.
    const unlocked = STUDY_NOTES.filter((c) => c.day_introduced - 2 <= today);
    return [...queued, ...unlocked];
  }, [progress.reviewQueue, today]);

  const { dueCards, nextDueIso } = useMemo(() => {
    const dueAt = (c: ReviewCard) => {
      const st = progress.cards[c.id];
      return st?.due_iso ? new Date(st.due_iso).getTime() : 0;
    };
    const strict = cards.filter((c) => dueAt(c) <= now);
    const soon = cards.filter(
      (c) => dueAt(c) > now && dueAt(c) <= now + SITTING_MINUTES * 60_000
    );
    // Relearning cards only jump the queue once nothing else is waiting.
    const due = (strict.length > 0 ? strict : soon).sort(
      (a, b) => dueAt(a) - dueAt(b) || a.day_introduced - b.day_introduced
    );
    const later = cards
      .map(dueAt)
      .filter((t) => t > now)
      .sort((a, b) => a - b)[0];
    return { dueCards: due, nextDueIso: later ? new Date(later).toISOString() : null };
  }, [cards, progress.cards, now]);

  const update = useCallback((fn: (prev: UserProgress) => UserProgress) => {
    setProgress(fn);
    setNow(Date.now());
  }, []);

  const value: ProgressContextValue = {
    progress,
    ready,
    saveFailed,
    awayStart,
    windowItems,
    plan,
    today,
    cards,
    dueCards,
    nextDueIso,
    setAwayStart: (iso) => update((p) => ({ ...p, awayStart: iso })),
    setCaughtUp: (ids, on) =>
      update((p) => {
        const set = new Set(p.caughtUp);
        ids.forEach((id) => (on ? set.add(id) : set.delete(id)));
        return { ...p, caughtUp: [...set] };
      }),
    toggleReview: (id) =>
      update((p) => ({
        ...p,
        reviewQueue: p.reviewQueue.includes(id)
          ? p.reviewQueue.filter((x) => x !== id)
          : [...p.reviewQueue, id],
      })),
    completeLab: (kind, id) =>
      update((p) => {
        const key = kind === "sigma" ? "sigmaDone" : kind === "yara" ? "yaraDone" : "pivotDone";
        return p[key].includes(id) ? p : { ...p, [key]: [...p[key], id] };
      }),
    recordTriage: (id, scorePct) =>
      update((p) => ({
        ...p,
        triageScores: { ...p.triageScores, [id]: Math.max(p.triageScores[id] ?? 0, scorePct) },
      })),
    rateCard: (id, rating) =>
      update((p) => ({
        ...p,
        cards: { ...p.cards, [id]: reviewAt(p.cards[id] ?? NEW_CARD, rating, new Date()) },
      })),
    saveDraft: (labId, text) =>
      update((p) => {
        const drafts = { ...p.ruleDrafts };
        if (text === null) delete drafts[labId];
        else drafts[labId] = text;
        return { ...p, ruleDrafts: drafts };
      }),
    exportBackup: () => JSON.stringify(progress, null, 2),
    importBackup: (raw) => update(() => parseBackup(raw)),
    reset: () => update(() => DEFAULT_PROGRESS),
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error("useProgress must be used inside ProgressProvider");
  return ctx;
}
