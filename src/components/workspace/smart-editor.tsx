"use client";
/**
 * A textarea that helps you write like a senior analyst:
 *  - Autofill: type [ to cite an inject, / for templates, or a technique id like T15 for ATT&CK.
 *  - Live linter: the analytic-standards rules under the box (both modes).
 *  - Coach nudges: a Socratic question about the newest problem (Coach mode only).
 * Text autosaves as you type.
 */
import { DictationButton, DictationStatus, isDictationShortcut, useDictation } from "@/components/dictation";
import { spliceDictation } from "@/engine/dictation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { lint, type LintIssue, type LintOptions } from "@/engine/linter";
import { searchTechniques } from "@/engine/attack";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SaveIndicator, useAutosave } from "./use-autosave";

/* ------------------------------------------------------------------ */
/* Insert target: lets the top-bar confidence composer write into the  */
/* editor you were last typing in.                                     */
/* ------------------------------------------------------------------ */

type Inserter = (text: string) => void;
const InsertCtx = createContext<{ set: (f: Inserter | null, label: string) => void; get: () => { f: Inserter | null; label: string } }>({
  set: () => {},
  get: () => ({ f: null, label: "" }),
});

export function InsertTargetProvider({ children }: { children: React.ReactNode }) {
  const ref = useRef<{ f: Inserter | null; label: string }>({ f: null, label: "" });
  const value = useMemo(() => ({ set: (f: Inserter | null, label: string) => { ref.current = { f, label }; }, get: () => ref.current }), []);
  return <InsertCtx.Provider value={value}>{children}</InsertCtx.Provider>;
}
export const useInsertTarget = () => useContext(InsertCtx);

/* ------------------------------------------------------------------ */
/* Autofill                                                            */
/* ------------------------------------------------------------------ */

export interface EvidenceOption {
  id: string;
  title: string;
}

interface Suggestion {
  key: string;
  label: string;
  detail?: string;
  /** Text that replaces the trigger token. */
  insert: string;
}

// «guillemets» mark the words you should replace.
const TEMPLATES: Suggestion[] = [
  { key: "bluf", label: "/bluf", detail: "Bottom line up front", insert: "BLUF: We assess it is «likely» (70%) that … (moderate confidence: …).\n" },
  { key: "judgment", label: "/judgment", detail: "A calibrated judgment", insert: "We assess it is «likely» (70%) that … because … «cite with [». " },
  { key: "confidence", label: "/confidence", detail: "Confidence and basis", insert: "We have «moderate» confidence: … " },
  { key: "wcmm", label: "/wcmm", detail: "What would change my mind", insert: "What would change our assessment: … " },
  { key: "gaps", label: "/gaps", detail: "Collection gaps", insert: "Key gap: we have not seen … " },
  { key: "alt", label: "/alternatives", detail: "Alternative explanation", insert: "An alternative explanation is …, which we judge «unlikely» (30%) because … " },
  { key: "recommend", label: "/recommend", detail: "Recommendation", insert: "We recommend … " },
];

/** Find the autofill trigger just before the caret, if any. */
function findTrigger(text: string, caret: number): { kind: "evidence" | "template" | "attack"; query: string; start: number } | null {
  const before = text.slice(0, caret);
  const ev = before.match(/\[([a-z0-9-]*)$/i);
  if (ev) return { kind: "evidence", query: ev[1]!, start: caret - ev[0].length };
  const tpl = before.match(/(?:^|\s)\/([a-z]*)$/i);
  if (tpl) return { kind: "template", query: tpl[1]!, start: caret - tpl[1]!.length - 1 };
  const att = before.match(/\b(T1\d{0,3}(?:\.\d{0,3})?)$/);
  if (att) return { kind: "attack", query: att[1]!, start: caret - att[1]!.length };
  return null;
}

/* ------------------------------------------------------------------ */
/* Editor                                                              */
/* ------------------------------------------------------------------ */

const SEVERITY_ICON = { error: "✕", warning: "▲", info: "●" } as const;
const SEVERITY_CLASS = { error: "text-bad", warning: "text-warn", info: "text-muted" } as const;

export function SmartEditor({
  id, label, initial, onSave, evidence, lintOptions, showLint = true, coach = false, rows = 6, placeholder, className, describedBy,
}: {
  id: string;
  label: string;
  initial: string;
  onSave: (text: string) => Promise<void>;
  evidence: EvidenceOption[];
  lintOptions?: LintOptions;
  showLint?: boolean;
  coach?: boolean;
  rows?: number;
  placeholder?: string;
  className?: string;
  describedBy?: string;
}) {
  const a = useAutosave(initial, onSave);
  const ref = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const insertTarget = useInsertTarget();
  // Dictation splices each finished phrase in at the caret; a ref keeps the latest text between phrases.
  const valueRef = useRef(a.value);
  valueRef.current = a.value;
  const dictation = useDictation((phrase) => {
    const el = ref.current;
    const v = valueRef.current;
    const r = spliceDictation(v, el?.selectionStart ?? v.length, el?.selectionEnd ?? v.length, phrase);
    valueRef.current = r.text;
    a.onChange(r.text);
    requestAnimationFrame(() => { el?.setSelectionRange(r.caret, r.caret); setCaret(r.caret); });
  });

  const trigger = focused && dismissedAt !== caret ? findTrigger(a.value, caret) : null;
  const suggestions: Suggestion[] = useMemo(() => {
    if (!trigger) return [];
    const q = trigger.query.toLowerCase();
    if (trigger.kind === "evidence") {
      return evidence
        .filter((e) => e.id.includes(q) || e.title.toLowerCase().includes(q))
        .slice(0, 8)
        .map((e) => ({ key: e.id, label: `[${e.id}]`, detail: e.title, insert: `[${e.id}]` }));
    }
    if (trigger.kind === "template") return TEMPLATES.filter((t) => t.key.startsWith(q)).map((t) => ({ ...t }));
    return searchTechniques(trigger.query).map((t) => ({ key: t.id, label: t.id, detail: `${t.name} · ${t.tactic}`, insert: `${t.id} (${t.name})` }));
  }, [trigger?.kind, trigger?.query, evidence]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => setActive(0), [trigger?.kind, trigger?.query]);

  const insertAt = (start: number, end: number, text: string) => {
    const next = a.value.slice(0, start) + text + a.value.slice(end);
    a.onChange(next);
    const pos = start + text.length;
    requestAnimationFrame(() => {
      ref.current?.focus();
      ref.current?.setSelectionRange(pos, pos);
      setCaret(pos);
    });
  };

  const accept = (s: Suggestion) => {
    if (!trigger) return;
    insertAt(trigger.start, caret, s.insert);
  };

  const issues = useMemo(() => (showLint ? lint(a.value, lintOptions) : []), [a.value, showLint, lintOptions]);
  // Coach nudge: the most serious issue, preferring absolute language (the habit we most want to break).
  const nudge = coach
    ? issues.find((i) => i.rule === "absolute_language") ?? issues.find((i) => i.severity === "warning") ?? null
    : null;

  const selectIssue = (i: LintIssue) => {
    ref.current?.focus();
    if (i.end > i.start) ref.current?.setSelectionRange(i.start, i.end);
  };

  return (
    <div className={cn("relative space-y-2", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        <span className="flex items-center gap-2">
          <SaveIndicator status={a.status} />
          <DictationButton d={dictation} label={label} />
        </span>
      </div>
      <Textarea
        ref={ref}
        id={id}
        rows={rows}
        value={a.value}
        placeholder={placeholder}
        aria-describedby={describedBy}
        aria-autocomplete="list"
        aria-expanded={suggestions.length > 0}
        aria-controls={`${id}-suggest`}
        onChange={(e) => {
          a.onChange(e.target.value);
          setCaret(e.target.selectionStart);
          setDismissedAt(null);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onFocus={() => {
          setFocused(true);
          insertTarget.set((text) => insertAt(ref.current?.selectionStart ?? a.value.length, ref.current?.selectionEnd ?? a.value.length, text), label);
        }}
        onBlur={() => {
          setFocused(false);
          void a.flush();
        }}
        onKeyDown={(e) => {
          if (isDictationShortcut(e)) { e.preventDefault(); dictation.toggle(); return; }
          if (suggestions.length === 0) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((x) => (x + 1) % suggestions.length); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((x) => (x - 1 + suggestions.length) % suggestions.length); }
          else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); accept(suggestions[active]!); }
          else if (e.key === "Escape") { e.preventDefault(); setDismissedAt(caret); }
        }}
        className="font-[inherit]"
      />
      <DictationStatus d={dictation} />

      <AnimatePresence>
        {suggestions.length > 0 && (
          <motion.ul
            id={`${id}-suggest`}
            role="listbox"
            aria-label="Suggestions"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute left-0 right-0 z-30 max-h-64 overflow-auto rounded-md border border-border bg-panel shadow-lg"
          >
            {suggestions.map((s, i) => (
              <li
                key={s.key}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => { e.preventDefault(); accept(s); }}
                onMouseEnter={() => setActive(i)}
                className={cn("flex cursor-pointer gap-3 px-3 py-1.5 text-sm", i === active && "bg-panel-2")}
              >
                <span className="font-mono text-accent">{s.label}</span>
                {s.detail && <span className="truncate text-muted">{s.detail}</span>}
              </li>
            ))}
            <li aria-hidden className="border-t border-border px-3 py-1 text-[11px] text-muted">↑↓ choose · Enter insert · Esc close</li>
          </motion.ul>
        )}
      </AnimatePresence>

      <AnimatePresence mode="popLayout">
        {nudge && (
          <motion.p
            key={nudge.rule + nudge.excerpt}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0 }}
            role="note"
            className="rounded-md border border-accent/40 bg-panel-2 px-3 py-2 text-sm"
          >
            <span className="mr-1 font-semibold text-accent">Coach:</span>{nudge.nudge}
          </motion.p>
        )}
      </AnimatePresence>

      {showLint && a.value.trim() && (
        <div aria-live="polite">
          {issues.length === 0 ? (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs text-good">✓ Meets the analytic standards the linter checks.</motion.p>
          ) : (
            <ul className="space-y-1">
              <AnimatePresence initial={false}>
                {issues.map((i) => (
                  <motion.li key={`${i.rule}-${i.start}`} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                    <button type="button" onClick={() => selectIssue(i)} className="flex w-full gap-2 text-left text-xs hover:underline cursor-pointer">
                      <span aria-hidden className={SEVERITY_CLASS[i.severity]}>{SEVERITY_ICON[i.severity]}</span>
                      <span className="sr-only">{i.severity}: </span>
                      <span>{i.message}</span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      )}
      <p className="text-[11px] text-muted">Type <kbd className="font-mono">[</kbd> to cite evidence, <kbd className="font-mono">/</kbd> for templates, <kbd className="font-mono">T1…</kbd> for ATT&amp;CK.</p>
    </div>
  );
}
