"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BRIEFING } from "@/lib/curriculum";
import { formatMonth, monthsBetween } from "@/lib/dates";
import { useProgress } from "./ProgressProvider";

/**
 * The user's time away, drawn as a ruler: one column per month, as tall as the
 * number of feed changes that month. Columns fill with highlighter as items are
 * caught up. Each column links to that month in the briefing.
 */
export function GapRuler() {
  const { awayStart, windowItems, progress } = useProgress();

  const months = useMemo(() => {
    const caught = new Set(progress.caughtUp);
    const byMonth = new Map<string, { total: number; done: number }>();
    for (const m of monthsBetween(awayStart, BRIEFING.coverage_end)) {
      byMonth.set(m, { total: 0, done: 0 });
    }
    for (const item of windowItems) {
      const slot = byMonth.get(item.date.slice(0, 7));
      if (!slot) continue;
      slot.total += 1;
      if (caught.has(item.id)) slot.done += 1;
    }
    return [...byMonth.entries()].map(([month, v]) => ({ month, ...v }));
  }, [awayStart, windowItems, progress.caughtUp]);

  const max = Math.max(1, ...months.map((m) => m.total));
  const dense = months.length > 16;

  return (
    <div className="overflow-x-auto pb-1">
      <ol
        className="flex h-52 min-w-[36rem] items-stretch gap-1 sm:gap-1.5"
        aria-label="Feed changes per month while you were away"
      >
        {months.map(({ month, total, done }, idx) => {
          const height = total === 0 ? 0 : Math.max(4, (total / max) * 100);
          const filled = total === 0 ? 0 : (done / total) * 100;
          const isJan = month.endsWith("-01");
          return (
            <li key={month} className="flex min-w-0 flex-1 flex-col">
              <Link
                href={`/briefing/?month=${month}`}
                className="group flex flex-1 flex-col justify-end rounded-sm"
                aria-label={`${formatMonth(month, true)}: ${total} changes, ${done} caught up`}
              >
                <span
                  className={`ref mb-1 text-center text-xs text-dim group-hover:text-ink ${
                    dense ? "hidden sm:block" : ""
                  }`}
                  aria-hidden
                >
                  {total}
                </span>
                <span
                  className="relative block w-full overflow-hidden rounded-sm border border-ink/30 bg-sheet group-hover:border-ink"
                  style={{ height: `${height}%` }}
                >
                  <span
                    className="absolute inset-x-0 bottom-0 bg-marker transition-[height] duration-500"
                    style={{ height: `${filled}%` }}
                  />
                </span>
              </Link>
              <span
                className={`mt-2 border-t pt-1 text-center text-xs ${
                  isJan || idx === 0 ? "border-ink text-ink" : "border-rule text-dim"
                }`}
                aria-hidden
              >
                {isJan || idx === 0 ? formatMonth(month) : formatMonth(month).slice(0, 3)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
