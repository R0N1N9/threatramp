"use client";
/**
 * Start a run: choose Coach (walkthrough, hints, nudges) or Assessment (none; counts
 * for gates). Scaffolding that fades is a design principle: practise with help,
 * then prove it without.
 */
import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { startRun } from "@/server/actions";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function StartButton({ scenarioId, children, ...props }: { scenarioId: string } & ButtonProps) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button {...props} onClick={() => setOpen(true)}>{children}</Button>
      <AnimatePresence>
        {open && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-bg/70 backdrop-blur-sm p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={(e) => e.target === e.currentTarget && setOpen(false)}
            onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
            <motion.div role="dialog" aria-modal="true" aria-labelledby="mode-h"
              initial={{ y: 20, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10, opacity: 0 }}
              className="w-full max-w-2xl rounded-2xl border border-border bg-panel p-6 shadow-2xl">
              <h2 id="mode-h" className="text-lg font-semibold">How do you want to play this run?</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <ModeCard autoFocus title="Coach mode" tag="Recommended first time" disabled={pending}
                  points={["Guided walkthrough", "Socratic hints on every inject", "Live nudges as you write", "Worked examples"]}
                  onClick={() => start(() => startRun(scenarioId, "coach"))} />
                <ModeCard title="Assessment mode" tag="Counts for gates" disabled={pending}
                  points={["No walkthrough or hints", "Linter still runs", "Your real calibration score"]}
                  onClick={() => start(() => startRun(scenarioId, "assessment"))} />
              </div>
              <div className="mt-4 flex justify-end">
                <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function ModeCard({ title, tag, points, onClick, disabled, autoFocus }: {
  title: string; tag: string; points: string[]; onClick: () => void; disabled: boolean; autoFocus?: boolean;
}) {
  return (
    <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} autoFocus={autoFocus} disabled={disabled} onClick={onClick}
      className={cn("rounded-xl border border-border p-4 text-left transition-colors hover:border-accent cursor-pointer disabled:opacity-50")}>
      <span className="block font-semibold">{title}</span>
      <span className="mt-0.5 block text-xs text-accent">{tag}</span>
      <ul className="mt-3 space-y-1 text-sm text-muted">{points.map((p) => <li key={p}>• {p}</li>)}</ul>
    </motion.button>
  );
}
