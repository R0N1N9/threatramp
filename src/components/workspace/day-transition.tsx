"use client";
/**
 * The "new day" card. Shown once per sim day per run, so End day feels like the
 * shift changing over rather than a page refresh.
 */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

export function DayTransition({ runId, day, date, newCount }: { runId: string; day: number; date?: string; newCount: number }) {
  const key = `tr-day-${runId}-${day}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
    setShow(true);
  }, [key]);
  // Separate effect so React's dev double-run can't leave the card stuck open.
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => setShow(false), 1800);
    return () => clearTimeout(t);
  }, [show]);
  const pretty = date ? new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          role="status"
          className="fixed inset-0 z-50 grid place-items-center bg-bg/70 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setShow(false)}
        >
          <motion.div
            initial={{ scale: 0.92, y: 16 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="rounded-2xl border border-border bg-panel px-10 py-8 text-center shadow-2xl"
          >
            <p className="text-xs uppercase tracking-[0.3em] text-muted">Sim day</p>
            <p className="mt-1 text-6xl font-semibold tabular-nums">{day}</p>
            <p className="mt-2 text-muted">{pretty}</p>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.4 } }} className="mt-4 text-sm text-accent">
              {newCount} new {newCount === 1 ? "item" : "items"} in your inbox
            </motion.p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
