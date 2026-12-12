"use client";
/**
 * Guided walkthrough (Coach mode). Steps come from the scenario file. Each step
 * spotlights a part of the workspace and moves on when you do the thing it asks,
 * so you learn the workflow by doing it, not by reading about it.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { TourStep } from "@/engine/scenario-schema";
import { Button } from "@/components/ui/button";

export type TourEventName = TourStep["advance_on"]["event"];
type Notify = (event: TourEventName, detail?: { inject?: string; tab?: string }) => void;

const TourCtx = createContext<Notify>(() => {});
export const useTourNotify = () => useContext(TourCtx);

/** Skip steps that belong to earlier days (e.g. you resumed on day 3). */
function firstApplicable(steps: TourStep[], from: number, day: number): number {
  let i = from;
  while (i >= 0 && i < steps.length && steps[i]!.day !== undefined && steps[i]!.day! < day) i++;
  return i;
}

export function TourProvider({ steps, initialStep, day, onStepChange, children }: {
  steps: TourStep[];
  initialStep: number;
  day: number;
  onStepChange: (step: number) => void;
  children: React.ReactNode;
}) {
  const [step, setStep] = useState(() => (initialStep < 0 ? -1 : firstApplicable(steps, initialStep, day)));
  const [minimised, setMinimised] = useState(false);
  const current = step >= 0 ? steps[step] : undefined;
  // A step for a later day waits until that day arrives.
  const waiting = current?.day !== undefined && current.day > day;
  const visible = current && !waiting;

  const go = useCallback((n: number) => {
    setStep(n);
    onStepChange(n);
  }, [onStepChange]);

  const stepRef = useRef(step);
  stepRef.current = step;

  const notify: Notify = useCallback((event, detail) => {
    const s = steps[stepRef.current];
    if (!s || stepRef.current < 0) return;
    if (s.day !== undefined && s.day > day) return;
    const want = s.advance_on;
    if (want.event !== event) return;
    if (want.inject && want.inject !== detail?.inject) return;
    if (want.tab && want.tab !== detail?.tab) return;
    go(stepRef.current + 1);
  }, [steps, day, go]);

  // Spotlight the target element.
  useEffect(() => {
    if (!visible || minimised || !current?.target) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${current.target}"]`);
    if (!el) return;
    el.setAttribute("data-tour-active", "true");
    return () => el.removeAttribute("data-tour-active");
  }, [visible, minimised, current?.target]);

  const total = steps.length;
  const done = step >= total;

  return (
    <TourCtx.Provider value={notify}>
      {children}
      <AnimatePresence mode="wait">
        {visible && !minimised && (
          <motion.aside
            key={current.id}
            role="dialog"
            aria-modal="false"
            aria-labelledby="tour-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="fixed bottom-5 left-1/2 z-40 w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border border-accent/50 bg-panel p-4 shadow-2xl"
          >
            <div className="mb-1 flex items-center justify-between text-xs text-muted">
              <span>Coach walkthrough · step {step + 1} of {total}</span>
              <span className="flex gap-2">
                <button className="underline cursor-pointer" onClick={() => setMinimised(true)}>Hide</button>
                <button className="underline cursor-pointer" onClick={() => go(-1)}>End tour</button>
              </span>
            </div>
            <div aria-hidden className="mb-3 h-1 overflow-hidden rounded bg-panel-2">
              <motion.div className="h-full bg-accent" initial={false} animate={{ width: `${((step + 1) / total) * 100}%` }} />
            </div>
            <h2 id="tour-title" className="font-semibold">{current.title}</h2>
            <p className="mt-1 text-sm leading-relaxed">{current.body}</p>
            <div className="mt-3 flex justify-end">
              {current.advance_on.event === "next" ? (
                <Button size="sm" variant="primary" onClick={() => go(step + 1)}>Next</Button>
              ) : (
                <span className="text-xs text-muted">Do it to continue →</span>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
      {visible && minimised && (
        <button onClick={() => setMinimised(false)}
          className="fixed bottom-5 right-5 z-40 rounded-full border border-accent bg-panel px-4 py-2 text-sm shadow-lg cursor-pointer">
          Show coach ({step + 1}/{total})
        </button>
      )}
      {done && <TourDone />}
    </TourCtx.Provider>
  );
}

function TourDone() {
  const [open, setOpen] = useState(true);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-xl border border-good bg-panel px-4 py-3 text-sm shadow-xl">
          Walkthrough complete. Submit when your judgments are ready.{" "}
          <button className="ml-2 underline cursor-pointer" onClick={() => setOpen(false)}>Close</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Hook for components that only need to know whether a tour exists. */
export function useTourSteps(steps: TourStep[] | undefined) {
  return useMemo(() => steps ?? [], [steps]);
}
