"use client";
/**
 * Plays one Academy lesson, one section at a time. Progress autosaves after every step
 * (principle 1: closing the tab never loses work). Drills must be attempted before moving on,
 * because the learning happens in the attempt, not in reading the answer.
 */
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "lucide-react";
import type { Lesson, Section } from "@/engine/lesson-schema";
import { lint } from "@/engine/linter";
import { brier, meanBrier } from "@/engine/scoring";
import { formatProbability } from "@/engine/estimative";
import { saveLessonProgress } from "@/server/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StartButton } from "@/components/start-button";
import { DictationButton, DictationStatus, isDictationShortcut, useDictateInto } from "@/components/dictation";
import { Prose } from "./prose";
import { cn } from "@/lib/utils";

type Answers = Record<string, unknown>;
interface QuizAnswer { choice: number; first: number }
interface CalAnswer { values: number[]; submitted: boolean }
interface RewriteAnswer { text: string; passed: boolean; revealed: boolean }

export function LessonPlayer({ lesson, tierName, initial, next, practice }: {
  lesson: Lesson;
  tierName: string;
  initial: { section: number; answers: Answers; completed: boolean } | null;
  next: { id: string; title: string } | null;
  practice: { id: string; title: string } | null;
}) {
  const total = lesson.sections.length;
  // Index `total` is the takeaways screen.
  const [index, setIndex] = useState(() => Math.min(initial?.section ?? 0, total));
  const [answers, setAnswers] = useState<Answers>(initial?.answers ?? {});
  const [completed, setCompleted] = useState(initial?.completed ?? false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const quizIds = lesson.sections.filter((s) => s.kind === "quiz").map((s) => s.id);
  // "Correct" counts first attempts only: changing your answer after seeing the explanation is learning, not scoring.
  const countCorrect = (a: Answers) =>
    quizIds.filter((id) => {
      const q = a[id] as QuizAnswer | undefined;
      const s = lesson.sections.find((x) => x.kind === "quiz" && x.id === id);
      return q !== undefined && s?.kind === "quiz" && s.choices[q.first]?.correct === true;
    }).length;
  const correct = countCorrect(answers);

  function persist(section: number, a: Answers, done: boolean) {
    void saveLessonProgress(lesson.id, { section, answers: a, correct: countCorrect(a), total: quizIds.length, completed: done }).catch(() => {});
  }

  function update(id: string, value: unknown) {
    const a = { ...answers, [id]: value };
    setAnswers(a);
    persist(index, a, completed);
  }

  function go(to: number) {
    const done = completed || to >= total;
    setIndex(to);
    setCompleted(done);
    persist(to, answers, done);
  }

  // Move focus to the new section's heading so keyboard and screen-reader users follow along.
  useEffect(() => { headingRef.current?.focus(); }, [index]);

  const section = lesson.sections[index];
  const canAdvance = !section || sectionDone(section, answers[sectionKey(section)]);

  return (
    <div className="mx-auto max-w-3xl px-6 py-8">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/academy" className="hover:underline">Academy</Link> · Tier {lesson.tier}: {tierName}
      </nav>
      <h1 className="mt-1 text-2xl font-semibold">{lesson.title}</h1>

      <div className="mt-4 flex items-center gap-3" aria-label={`Step ${Math.min(index + 1, total + 1)} of ${total + 1}`}>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2">
          <motion.div className="h-full bg-accent" animate={{ width: `${(index / total) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
        </div>
        <span className="text-xs tabular-nums text-muted">{Math.min(index + 1, total + 1)}/{total + 1}</span>
      </div>

      {index === 0 && (
        <div className="mt-6 rounded-lg border border-border bg-panel p-4 text-sm">
          <p className="font-medium">In this lesson ({lesson.minutes} min) you will:</p>
          <ul className="mt-1 list-disc pl-5 text-muted">{lesson.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.section
          key={index}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22 }}
          className="mt-6 rounded-lg border border-border bg-panel p-6"
          aria-labelledby="section-h"
        >
          {section ? (
            <SectionView section={section} answer={answers[sectionKey(section)]} onAnswer={(v) => update(sectionKey(section), v)} headingRef={headingRef} />
          ) : (
            <Takeaways lesson={lesson} correct={correct} quizTotal={quizIds.length} next={next} practice={practice} headingRef={headingRef} />
          )}
        </motion.section>
      </AnimatePresence>

      <div className="mt-4 flex justify-between">
        <Button onClick={() => go(index - 1)} disabled={index === 0}>Back</Button>
        {index < total && (
          <Button variant="primary" onClick={() => go(index + 1)} disabled={!canAdvance} title={canAdvance ? undefined : "Try the drill first"}>
            {index === total - 1 ? "Finish" : "Next"}
          </Button>
        )}
      </div>
    </div>
  );
}

function sectionKey(s: Section) {
  return s.kind === "read" || s.kind === "example" ? `_${s.title}` : s.id;
}

function sectionDone(s: Section, a: unknown) {
  switch (s.kind) {
    case "quiz": return a !== undefined;
    case "calibrate": return (a as CalAnswer | undefined)?.submitted === true;
    case "rewrite": { const r = a as RewriteAnswer | undefined; return !!r && (r.passed || r.revealed); }
    default: return true;
  }
}

type HeadingRef = React.RefObject<HTMLHeadingElement | null>;

function H({ children, headingRef, eyebrow }: { children: React.ReactNode; headingRef: HeadingRef; eyebrow: string }) {
  return (
    <>
      <p className="eyebrow !text-accent">{eyebrow}</p>
      <h2 id="section-h" ref={headingRef} tabIndex={-1} className="mb-4 mt-1 text-lg font-semibold outline-none">{children}</h2>
    </>
  );
}

function SectionView({ section, answer, onAnswer, headingRef }: { section: Section; answer: unknown; onAnswer: (v: unknown) => void; headingRef: HeadingRef }) {
  switch (section.kind) {
    case "read":
      return <><H headingRef={headingRef} eyebrow="Idea">{section.title}</H><Prose text={section.body} /></>;
    case "example":
      return (
        <>
          <H headingRef={headingRef} eyebrow="In a real case">{section.title}</H>
          <Prose text={section.body} />
          {/* Source shown as text, not a link: the reader copies it deliberately, as with any reporting. */}
          {section.source && <p className="mt-4 text-xs text-muted">Source: {section.source.title} ({section.source.url})</p>}
        </>
      );
    case "quiz":
      return <><H headingRef={headingRef} eyebrow="Check">{section.question}</H><Quiz section={section} answer={answer as QuizAnswer | undefined} onAnswer={onAnswer} /></>;
    case "calibrate":
      return <><H headingRef={headingRef} eyebrow="Calibration drill">{section.title}</H><Calibrate section={section} answer={answer as CalAnswer | undefined} onAnswer={onAnswer} /></>;
    case "rewrite":
      return <><H headingRef={headingRef} eyebrow="Rewrite drill">{section.title}</H><Rewrite section={section} answer={answer as RewriteAnswer | undefined} onAnswer={onAnswer} /></>;
  }
}

function Quiz({ section, answer, onAnswer }: { section: Extract<Section, { kind: "quiz" }>; answer?: QuizAnswer; onAnswer: (v: QuizAnswer) => void }) {
  return (
    <div role="radiogroup" aria-label={section.question} className="space-y-2">
      {section.choices.map((c, i) => {
        const picked = answer?.choice === i;
        return (
          <div key={i}>
            <button
              role="radio"
              aria-checked={picked}
              onClick={() => onAnswer({ choice: i, first: answer?.first ?? i })}
              className={cn(
                "flex w-full items-start gap-2 rounded-md border px-3 py-2 text-left transition-colors",
                picked ? (c.correct ? "border-good bg-good-bg" : "border-bad bg-bad-bg") : "border-border hover:bg-panel-2",
              )}
            >
              <span className="mt-0.5 w-4 shrink-0" aria-hidden>{picked && (c.correct ? <Check className="h-4 w-4 text-good" /> : <X className="h-4 w-4 text-bad" />)}</span>
              <span>{c.text}</span>
            </button>
            <AnimatePresence>
              {picked && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                  className="ml-6 mt-1 text-sm text-muted" role="status">
                  <strong className={c.correct ? "text-good" : "text-bad"}>{c.correct ? "Right. " : "Not quite. "}</strong>{c.why}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

function Calibrate({ section, answer, onAnswer }: { section: Extract<Section, { kind: "calibrate" }>; answer?: CalAnswer; onAnswer: (v: CalAnswer) => void }) {
  const values = answer?.values ?? section.items.map(() => 0.5);
  const submitted = answer?.submitted ?? false;
  const score = useMemo(() => meanBrier(section.items.map((it, i) => ({ probability: values[i] ?? 0.5, outcome: it.outcome }))), [section.items, values]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{section.intro}</p>
      <ol className="space-y-4">
        {section.items.map((it, i) => {
          const v = values[i] ?? 0.5;
          const b = brier(v, it.outcome);
          return (
            <li key={i} className="rounded-md border border-border p-3">
              <p>{it.statement}</p>
              <div className="mt-2 flex items-center gap-3">
                <input
                  type="range" min={0} max={100} step={5} value={Math.round(v * 100)} disabled={submitted}
                  aria-label={`Probability for statement ${i + 1}`}
                  onChange={(e) => onAnswer({ values: values.map((x, j) => (j === i ? Number(e.target.value) / 100 : x)), submitted })}
                  className="flex-1 accent-[var(--accent)]"
                />
                <span className="w-44 text-right text-sm tabular-nums">{formatProbability(v)}</span>
              </div>
              {submitted && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-sm">
                  <span className={it.outcome ? "text-good" : "text-bad"}>{it.outcome ? "True." : "False."}</span>{" "}
                  <span className="text-muted">{it.note} Brier {b.toFixed(2)}.</span>
                </motion.p>
              )}
            </li>
          );
        })}
      </ol>
      {submitted ? (
        <div role="status" className="rounded-md bg-panel-2 p-3 text-sm">
          Your mean Brier score: <strong className="tabular-nums">{score?.toFixed(3)}</strong>.{" "}
          {score !== null && (score < 0.1 ? "Sharp and calibrated." : score < 0.25 ? "Better than a coin flip (0.25). Look at your most costly miss." : "Worse than saying 50% to everything. Where were you most confident and wrong?")}
        </div>
      ) : (
        <Button variant="primary" onClick={() => onAnswer({ values, submitted: true })}>Lock in and score</Button>
      )}
    </div>
  );
}

function Rewrite({ section, answer, onAnswer }: { section: Extract<Section, { kind: "rewrite" }>; answer?: RewriteAnswer; onAnswer: (v: RewriteAnswer) => void }) {
  const text = answer?.text ?? section.original;
  const opts = { requireConfidence: section.must_clear.includes("missing_confidence") };
  // The same deterministic linter that runs on scenario drafts: the drill trains the habit you'll be graded on.
  const blocking = lint(text, opts).filter((i) => section.must_clear.includes(i.rule));
  const passed = text.trim() !== section.original.trim() && blocking.length === 0;
  const revealed = answer?.revealed ?? false;
  const box = useRef<HTMLTextAreaElement>(null);
  const update = (t: string) => {
    const ok = t.trim() !== section.original.trim() && lint(t, opts).every((i) => !section.must_clear.includes(i.rule));
    onAnswer({ text: t, passed: ok, revealed });
  };
  const dictation = useDictateInto(text, update, box);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{section.prompt}</p>
      <blockquote className="border-l-2 border-border pl-3 text-sm italic text-muted">{section.original}</blockquote>
      <div className="flex justify-end"><DictationButton d={dictation} label="your rewrite" /></div>
      <Textarea
        ref={box}
        aria-label="Your rewrite"
        value={text}
        rows={5}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => { if (isDictationShortcut(e)) { e.preventDefault(); dictation.toggle(); } }}
      />
      <DictationStatus d={dictation} />
      <ul aria-live="polite" className="space-y-1 text-sm">
        {passed ? (
          <li className="flex items-center gap-2 text-good"><Check className="h-4 w-4" aria-hidden />Clears every check. Compare with the model answer.</li>
        ) : blocking.length === 0 ? (
          <li className="text-muted">Edit the sentence above to start.</li>
        ) : (
          blocking.map((i, k) => (
            <li key={k} className="text-warn">
              <strong>{i.message}</strong> <span className="text-muted">{i.nudge}</span>
            </li>
          ))
        )}
      </ul>
      {passed || revealed ? (
        <div className="rounded-md bg-panel-2 p-3 text-sm">
          <p className="eyebrow">Model answer</p>
          <p className="mt-1">{section.model_answer}</p>
        </div>
      ) : (
        <Button size="sm" variant="ghost" onClick={() => onAnswer({ text, passed: false, revealed: true })}>Stuck? Show the model answer</Button>
      )}
    </div>
  );
}

function Takeaways({ lesson, correct, quizTotal, next, practice, headingRef }: {
  lesson: Lesson; correct: number; quizTotal: number;
  next: { id: string; title: string } | null; practice: { id: string; title: string } | null; headingRef: HeadingRef;
}) {
  return (
    <>
      <H headingRef={headingRef} eyebrow="Lesson complete">Takeaways</H>
      <ul className="space-y-2">
        {lesson.takeaways.map((t, i) => (
          <motion.li key={t} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 * i }} className="flex gap-2">
            <Check className="mt-1 h-4 w-4 shrink-0 text-good" aria-hidden /><span>{t}</span>
          </motion.li>
        ))}
      </ul>
      {quizTotal > 0 && <p className="mt-4 text-sm text-muted">Checks right first time: {correct} of {quizTotal}.</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        {next && <Button asChild variant="primary"><Link href={`/academy/${next.id}`}>Next lesson: {next.title}</Link></Button>}
        {practice && <StartButton scenarioId={practice.id}>Practise it: {practice.title}</StartButton>}
        <Button asChild variant="ghost"><Link href="/academy">Back to Academy</Link></Button>
      </div>
    </>
  );
}
