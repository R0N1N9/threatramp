"use client";
/**
 * Top-bar confidence widget. Set a probability and a confidence level, then insert
 * a correctly formed estimative phrase into whichever box you were last writing in.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { ConfidenceWidget, phraseFor, type JudgmentValue } from "./confidence-widget";
import { useInsertTarget } from "./smart-editor";

export function ConfidenceComposer() {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<JudgmentValue>({ probability: 0.7, confidence: "moderate", basis: "" });
  const [note, setNote] = useState("");
  const target = useInsertTarget();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const phrase = phraseFor(v);
  return (
    <div className="relative" ref={box}>
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-tour="confidence">
        ◐ Confidence
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Confidence widget"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            className="absolute right-0 top-10 z-40 w-[30rem] space-y-3 rounded-xl border border-border bg-panel p-4 shadow-2xl"
          >
            <p className="text-sm font-medium">Build a calibrated phrase</p>
            <ConfidenceWidget id="composer" value={v} onChange={setV} />
            <p className="rounded bg-panel-2 px-3 py-2 font-mono text-xs">{phrase}</p>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-muted">{note || (target.get().f ? `Inserts into: ${target.get().label}` : "Click into a text box first")}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Close</Button>
                <Button size="sm" variant="primary" onClick={() => {
                  const t = target.get();
                  if (!t.f) { setNote("Click into the notebook, a draft box or a reply first."); return; }
                  t.f(phrase.charAt(0).toUpperCase() + phrase.slice(1));
                  setOpen(false);
                  setNote("");
                }}>Insert</Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
