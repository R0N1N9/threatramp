"use client";
/**
 * The confidence widget.
 *
 * Two separate questions, deliberately side by side:
 *   1. How LIKELY is it?           -> a probability that snaps to an ICD 203 word
 *   2. How SURE are you of the evidence behind that number? -> low / moderate / high + basis
 *
 * "Very likely, low confidence" is a perfectly good judgment: strong signal, thin or
 * single-source evidence. Mixing the two up is one of the commonest junior mistakes.
 */
import { motion } from "motion/react";
import { ESTIMATIVE_BANDS, wordFor } from "@/engine/estimative";
import { cn } from "@/lib/utils";

export type Confidence = "low" | "moderate" | "high";
export interface JudgmentValue {
  probability: number;
  confidence: Confidence | null;
  basis: string;
}

const CONFIDENCE_HELP: Record<Confidence, string> = {
  low: "Thin, single-source or ambiguous evidence; key assumptions untested.",
  moderate: "Credible sources, but gaps or alternative explanations remain.",
  high: "Multiple reliable sources agree; few plausible alternatives.",
};

/** Snap to the nearest band anchor: the slider moves word by word, not percent by percent. */
export function snapToBand(p: number): number {
  let best = ESTIMATIVE_BANDS[0]!.anchor;
  for (const b of ESTIMATIVE_BANDS) if (Math.abs(b.anchor - p) < Math.abs(best - p)) best = b.anchor;
  return best;
}

export function ConfidenceWidget({ id, value, onChange, compact = false, snap = true }: {
  id: string;
  value: JudgmentValue | undefined;
  onChange: (v: JudgmentValue) => void;
  compact?: boolean;
  snap?: boolean;
}) {
  const v: JudgmentValue = value ?? { probability: 0.5, confidence: null, basis: "" };
  const set = (patch: Partial<JudgmentValue>) => onChange({ ...v, ...patch });
  const pct = Math.round(v.probability * 100);
  const word = wordFor(v.probability);

  return (
    <div className={cn("grid gap-3", compact ? "sm:grid-cols-[1.4fr_1fr]" : "sm:grid-cols-2")}>
      <fieldset className="min-w-0 space-y-1">
        <legend className="text-xs font-medium text-muted">How likely?</legend>
        <div className="flex items-center gap-3">
          <input
            id={`${id}-p`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={pct}
            data-testid={`${id}-probability`}
            onChange={(e) => {
              const raw = Number(e.target.value) / 100;
              set({ probability: snap ? snapToBand(raw) : raw });
            }}
            // An untouched slider sits at 50%; a click or key press commits it.
            onPointerUp={() => !value && set({})}
            onKeyUp={() => !value && set({})}
            aria-valuetext={value ? `${pct} percent, ${word}` : "not rated"}
            aria-label="Probability"
            className="flex-1 accent-[var(--accent)]"
          />
          <motion.span
            key={value ? word : "unset"}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-40 text-right text-sm tabular-nums"
          >
            {value ? <><strong>{pct}%</strong> · <em>{word}</em></> : <span className="text-muted">Not rated</span>}
          </motion.span>
        </div>
        {!compact && (
          <div aria-hidden className="flex justify-between text-[10px] text-muted">
            {ESTIMATIVE_BANDS.map((b) => <span key={b.word} className="w-0 whitespace-nowrap text-center first:text-left last:text-right">{b.word.split(" ").at(-1)}</span>)}
          </div>
        )}
      </fieldset>

      <fieldset className="min-w-0 space-y-1">
        <legend className="text-xs font-medium text-muted">How sure is the evidence?</legend>
        <div role="radiogroup" aria-label="Confidence" className="flex gap-1">
          {(["low", "moderate", "high"] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={v.confidence === c}
              title={CONFIDENCE_HELP[c]}
              onClick={() => set({ confidence: c })}
              className={cn(
                "flex-1 rounded border px-2 py-1 text-xs capitalize cursor-pointer transition-colors",
                v.confidence === c ? "border-accent bg-accent text-accent-fg" : "border-border hover:bg-panel-2",
              )}
            >
              {c}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={v.basis}
          maxLength={200}
          onChange={(e) => set({ basis: e.target.value })}
          placeholder="Basis, in one line (required)"
          aria-label="Confidence basis"
          className={cn(
            "w-full rounded border bg-panel px-2 py-1 text-xs",
            v.confidence && !v.basis.trim() ? "border-warn" : "border-border",
          )}
        />
      </fieldset>
    </div>
  );
}

/** Turns a judgment into a properly formed estimative sentence fragment. */
export function phraseFor(v: JudgmentValue): string {
  const conf = v.confidence ? ` (${v.confidence} confidence${v.basis.trim() ? `: ${v.basis.trim()}` : ""})` : "";
  return `we assess it is ${wordFor(v.probability)} (${Math.round(v.probability * 100)}%) that …${conf}`;
}
