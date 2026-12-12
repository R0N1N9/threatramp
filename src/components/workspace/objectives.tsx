"use client";
/**
 * Objectives: a short checklist for the run, like a mission's task list. Derived from the
 * scenario and the analyst's live work, so it needs no extra scenario data.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface Objective { id: string; label: string; done: boolean; detail?: string }

export function ObjectivesButton({ objectives }: { objectives: Objective[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const done = objectives.filter((o) => o.done).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={ref} className="relative" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <Button size="sm" aria-expanded={open} aria-controls="objectives-panel" onClick={() => setOpen((x) => !x)} data-tour="objectives">
        <ListChecks className="h-4 w-4" aria-hidden />
        <span className="font-mono text-xs uppercase tracking-wider">Tasks {done}/{objectives.length}</span>
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div id="objectives-panel" role="region" aria-label="Objectives"
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="absolute right-0 top-10 z-30 w-80 border border-border bg-panel p-3 shadow-2xl">
            <p className="eyebrow mb-2">Objectives</p>
            <ul className="space-y-2">
              {objectives.map((o) => (
                <li key={o.id} className="flex gap-2 text-sm">
                  <span aria-hidden className={cn("mt-0.5 grid size-4 shrink-0 place-items-center border", o.done ? "border-accent bg-accent text-accent-fg" : "border-border")}>
                    {o.done && <Check className="h-3 w-3" />}
                  </span>
                  <span className={cn(o.done && "text-muted line-through decoration-muted/50")}>
                    <span className="sr-only">{o.done ? "Done: " : "To do: "}</span>
                    {o.label}
                    {o.detail && <span className="ml-1 font-mono text-xs text-muted">{o.detail}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
