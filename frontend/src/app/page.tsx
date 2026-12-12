"use client";

import Link from "next/link";
import { useState } from "react";
import { GapRuler } from "@/components/GapRuler";
import { SUGGESTED_AWAY_START, useProgress } from "@/components/ProgressProvider";
import { Loading, Tick } from "@/components/ui";
import { BRIEFING } from "@/lib/curriculum";
import { awayLength, formatDay, monthsBefore } from "@/lib/dates";
import type { PlanDay } from "@/lib/plan";

function Welcome() {
  const { setAwayStart } = useProgress();
  const [value, setValue] = useState(SUGGESTED_AWAY_START);
  const min = BRIEFING.coverage_start;
  const max = BRIEFING.coverage_end;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= min && value <= max;
  const presets = [6, 14, 24].map((m) => ({ m, iso: monthsBefore(max, m) }));

  return (
    <div className="mx-auto max-w-2xl py-6 md:py-16">
      <h1 className="text-4xl font-semibold">When did you step away from the desk?</h1>
      <p className="mt-5 max-w-prose text-lg text-dim">
        ThreatRamp builds a 14-day plan around your gap: what was added to CISA KEV and MITRE
        ATT&amp;CK since that date, then hands-on practice to get your hands back. About 45
        minutes a day.
      </p>

      <form
        className="mt-10"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) setAwayStart(value);
        }}
      >
        <label htmlFor="away" className="block text-sm font-medium">
          Last day you were following the threat landscape
        </label>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <input
            id="away"
            type="date"
            className="field ref"
            value={value}
            min={min}
            max={max}
            onChange={(e) => setValue(e.target.value)}
            aria-describedby="away-help"
          />
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            Build my plan
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map(({ m, iso }) => (
            <button
              key={m}
              type="button"
              className={`btn ${value === iso ? "btn-on" : ""}`}
              onClick={() => setValue(iso)}
            >
              {m === 24 ? "2 years ago" : `${m} months ago`}
            </button>
          ))}
        </div>
        <p id="away-help" className={`mt-4 text-sm ${valid ? "text-dim" : "text-alarm"}`}>
          {valid
            ? `That is ${awayLength(value, max)} away. You can change this later under Sources.`
            : `Pick a date between ${formatDay(min)} and ${formatDay(max)}. Feed data in this build goes back two years.`}
        </p>
      </form>
    </div>
  );
}

function TodayPanel({ day, dueCount }: { day: PlanDay; dueCount: number }) {
  const next = day.tasks.find((t) => !t.done) ?? day.tasks[0];
  return (
    <section aria-labelledby="today-title" className="sheet p-6 md:p-8">
      <p className="text-sm text-dim">
        Day {day.day} of 14, {day.stage.toLowerCase()}
      </p>
      <h1 id="today-title" className="mt-1 text-3xl font-semibold">
        {day.title}
      </h1>
      <p className="mt-3 max-w-prose text-dim">{day.blurb}</p>

      <ul className="mt-6 divide-y divide-rule border-y border-rule">
        {day.tasks.map((task) => (
          <li key={task.id}>
            <Link href={task.href} className="group flex items-center gap-3 py-3">
              <Tick done={task.done} label={task.done ? "Done" : "To do"} />
              <span className={`flex-1 group-hover:underline ${task.done ? "text-dim" : ""}`}>
                {task.label}
              </span>
              {task.count && (
                <span className="ref text-sm text-dim">
                  {task.count[0]}/{task.count[1]}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href={next.href} className="btn btn-primary">
          {day.tasks.some((t) => t.done || (t.count && t.count[0] > 0)) ? "Continue" : "Start"} day{" "}
          {day.day}
        </Link>
        {dueCount > 0 && (
          <Link href="/review/" className="btn">
            Review {dueCount} due card{dueCount === 1 ? "" : "s"}
          </Link>
        )}
      </div>
    </section>
  );
}

function Finished({ dueCount }: { dueCount: number }) {
  return (
    <section className="sheet p-6 md:p-8">
      <h1 className="text-3xl font-semibold">
        <span className="marked">All 14 days done.</span>
      </h1>
      <p className="mt-3 max-w-prose text-dim">
        You have read the short list, worked every lab and passed every drill. Keep the review
        cards going for a few weeks so it stays with you, and come back to the briefing when
        the feed data refreshes.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/review/" className="btn btn-primary">
          {dueCount > 0 ? `Review ${dueCount} due cards` : "Open review"}
        </Link>
        <Link href="/briefing/" className="btn">
          Read the rest of the briefing
        </Link>
      </div>
    </section>
  );
}

export default function TodayPage() {
  const { ready, progress, plan, today, awayStart, windowItems, dueCards } = useProgress();
  if (!ready) return <Loading />;
  if (!progress.awayStart) return <Welcome />;

  const caught = new Set(progress.caughtUp);
  const caughtCount = windowItems.filter((i) => caught.has(i.id)).length;
  const kevCount = windowItems.filter((i) => i.kind === "kev").length;
  const ransomware = windowItems.filter((i) => i.ransomware).length;
  const day = plan.find((d) => d.day === today);
  const stages = ["Catch up", "Pivot", "Detect", "Triage"] as const;

  return (
    <div className="space-y-12">
      {day ? <TodayPanel day={day} dueCount={dueCards.length} /> : <Finished dueCount={dueCards.length} />}

      <section aria-labelledby="gap-title">
        <div className="mb-5 flex flex-col gap-1 md:flex-row md:items-baseline md:justify-between">
          <h2 id="gap-title" className="text-xl font-semibold">
            {awayLength(awayStart, BRIEFING.coverage_end)} away, {windowItems.length} changes
          </h2>
          <p className="text-sm text-dim">
            {kevCount} exploited vulnerabilities ({ransomware} ransomware-linked) and{" "}
            {windowItems.length - kevCount} ATT&amp;CK additions.{" "}
            <span className="marked text-ink">{caughtCount} caught up</span>
          </p>
        </div>
        <GapRuler />
        <p className="mt-3 text-sm text-dim">
          Each column is a month. Select one to read what was added.
        </p>
      </section>

      <section aria-labelledby="plan-title">
        <h2 id="plan-title" className="text-xl font-semibold">
          The 14 days
        </h2>
        <p className="mt-1 max-w-prose text-sm text-dim">
          Days tick themselves off as you do the work. You can jump ahead, and nothing breaks if
          you skip a day.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-8 md:grid-cols-2">
          {stages.map((stage) => (
            <div key={stage} className="min-w-0">
              <h3 className="border-b border-ink pb-1.5 text-sm font-semibold">{stage}</h3>
              <ol>
                {plan
                  .filter((d) => d.stage === stage)
                  .map((d) => {
                    const doneTasks = d.tasks.filter((t) => t.done).length;
                    const isToday = d.day === today;
                    const href = (d.tasks.find((t) => !t.done) ?? d.tasks[0]).href;
                    return (
                      <li key={d.day} className="border-b border-rule">
                        <Link href={href} className="group flex items-center gap-3 py-2.5">
                          <Tick done={d.done} label={d.done ? "Done" : undefined} />
                          <span className="ref w-6 text-sm text-dim">{d.day}</span>
                          <span className="min-w-0 flex-1 truncate text-sm group-hover:underline">
                            <span className={isToday ? "font-semibold" : ""}>{d.title}</span>
                            {isToday && <span className="ml-2 text-xs text-dim">today</span>}
                          </span>
                          <span className="ref text-xs text-dim">
                            {doneTasks}/{d.tasks.length}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
              </ol>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
