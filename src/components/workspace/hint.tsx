"use client";
/**
 * Socratic hints (Coach mode). Each press reveals one more question, gentle first,
 * more pointed later. Hints never give the answer; asking for one is logged so the
 * debrief can show how much scaffolding you leaned on.
 */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";

export function HintBox({ hints, label, onReveal }: { hints: string[]; label: string; onReveal: () => void }) {
  const [shown, setShown] = useState(0);
  if (hints.length === 0) return null;
  return (
    <div className="space-y-2">
      <AnimatePresence initial={false}>
        {hints.slice(0, shown).map((h, i) => (
          <motion.p
            key={i}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-md border border-accent/40 bg-panel-2 px-3 py-2 text-sm"
          >
            <span className="mr-1 font-semibold text-accent">Hint {i + 1}:</span>{h}
          </motion.p>
        ))}
      </AnimatePresence>
      {shown < hints.length && (
        <Button size="sm" variant="ghost" data-tour="hint" onClick={() => { setShown((n) => n + 1); onReveal(); }}>
          💡 {shown === 0 ? "Hint" : "Another hint"} <span className="sr-only">for {label}</span>
          <span className="text-xs text-muted">({shown}/{hints.length})</span>
        </Button>
      )}
    </div>
  );
}

export function WorkedExample({ text }: { text: string }) {
  return (
    <details className="rounded-md border border-border px-3 py-2 text-sm">
      <summary className="cursor-pointer text-muted">Show a worked example sentence</summary>
      <p className="mt-2 italic">{text}</p>
      <p className="mt-1 text-xs text-muted">Notice: answer first, an estimative word with its number, evidence in brackets.</p>
    </details>
  );
}
