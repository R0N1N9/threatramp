"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { Loading, Origin, PageHeader, Prose } from "@/components/ui";
import { DECK_LABELS } from "@/lib/curriculum";
import { NEW_CARD, describeInterval, type Rating } from "@/lib/fsrs";

const RATINGS: Array<{ rating: Rating; label: string; meaning: string }> = [
  { rating: 1, label: "Again", meaning: "Did not know it" },
  { rating: 2, label: "Hard", meaning: "Got it, with effort" },
  { rating: 3, label: "Good", meaning: "Knew it" },
  { rating: 4, label: "Easy", meaning: "Instant" },
];

function untilText(iso: string): string {
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));
  if (mins < 60) return `in ${mins} minute${mins === 1 ? "" : "s"}`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in about ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export default function ReviewPage() {
  const { ready, progress, cards, dueCards, nextDueIso, rateCard } = useProgress();
  const [revealed, setRevealed] = useState(false);
  const [doneThisSitting, setDoneThisSitting] = useState(0);

  const card = dueCards[0] ?? null;
  const state = card ? progress.cards[card.id] ?? NEW_CARD : NEW_CARD;

  useEffect(() => setRevealed(false), [card?.id]);

  const rate = (rating: Rating) => {
    if (!card) return;
    rateCard(card.id, rating);
    setDoneThisSitting((n) => n + 1);
    setRevealed(false);
  };

  // Space or Enter shows the answer; 1 to 4 rate it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!card || (target && /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(target.tagName))) return;
      if (!revealed && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setRevealed(true);
      } else if (revealed && ["1", "2", "3", "4"].includes(e.key)) {
        rate(Number(e.key) as Rating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id, revealed]);

  const stats = useMemo(() => {
    const now = Date.now();
    const seen = cards.filter((c) => (progress.cards[c.id]?.reps ?? 0) > 0);
    const week = Array.from({ length: 7 }, (_, d) => {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const from = dayStart.getTime() + d * 86_400_000;
      const to = from + 86_400_000;
      const count = cards.filter((c) => {
        const due = progress.cards[c.id]?.due_iso;
        const t = due ? new Date(due).getTime() : now;
        return d === 0 ? t < to : t >= from && t < to;
      }).length;
      return {
        label: d === 0 ? "Now" : new Date(from).toLocaleDateString("en", { weekday: "short" }),
        count,
      };
    });
    const decks = (Object.keys(DECK_LABELS) as Array<keyof typeof DECK_LABELS>)
      .map((deck) => {
        const inDeck = cards.filter((c) => c.deck === deck);
        return {
          deck,
          total: inDeck.length,
          seen: inDeck.filter((c) => (progress.cards[c.id]?.reps ?? 0) > 0).length,
        };
      })
      .filter((d) => d.total > 0);
    return { seen: seen.length, week, decks };
  }, [cards, progress.cards]);

  if (!ready) return <Loading />;
  const weekMax = Math.max(1, ...stats.week.map((d) => d.count));

  return (
    <>
      <PageHeader
        title="Review"
        aside={
          <p className="text-sm text-dim">
            <span className="ref text-ink">{dueCards.length}</span> due now,{" "}
            <span className="ref text-ink">{doneThisSitting}</span> done this sitting
          </p>
        }
      >
        Short, spaced recall so this week&apos;s reading is still there next month. Cards come back
        just before you would forget them.
      </PageHeader>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div>
          {!card ? (
            <div className="sheet p-8">
              <h2 className="text-2xl font-semibold">
                {cards.length === 0 ? (
                  "No review cards yet"
                ) : (
                  <span className="marked">Nothing due. You are done for now.</span>
                )}
              </h2>
              <p className="mt-3 max-w-prose text-dim">
                {cards.length === 0
                  ? "Cards unlock as you move through the plan. You can also add any briefing entry to your review cards from its details."
                  : nextDueIso
                    ? `Your next card is due ${untilText(nextDueIso)}. New study notes unlock as you move through the plan.`
                    : "New study notes unlock as you move through the plan."}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/briefing/" className="btn btn-primary">
                  Add cards from the briefing
                </Link>
                <Link href="/" className="btn">
                  Back to today
                </Link>
              </div>
            </div>
          ) : (
            <article className="sheet flex min-h-[24rem] flex-col p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-dim">
                <span>{DECK_LABELS[card.deck]}</span>
                <span className="ref">{[...card.cve_ids, ...card.attack_ids].join("  ")}</span>
              </div>

              <h2 className="mt-6 max-w-prose font-sans text-xl font-semibold leading-snug tracking-normal">
                <Prose text={card.front} />
              </h2>

              {revealed && (
                <div className="mt-6 border-t border-rule pt-5">
                  <p className="max-w-prose"><Prose text={card.back} /></p>
                  <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Origin kind={card.origin === "feed" ? "feed" : "authored"} />
                    {card.source_url && (
                      <a
                        href={card.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="lnk inline-flex items-center gap-1 text-xs"
                      >
                        Source
                        <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    )}
                  </p>
                </div>
              )}

              <div className="mt-auto pt-8">
                {!revealed ? (
                  <button
                    type="button"
                    className="btn btn-primary w-full sm:w-auto"
                    onClick={() => setRevealed(true)}
                  >
                    Show answer
                  </button>
                ) : (
                  <div>
                    <p className="label mb-2">How well did you know it?</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {RATINGS.map(({ rating, label, meaning }) => (
                        <button
                          key={rating}
                          type="button"
                          className="btn h-auto flex-col items-start gap-0 px-3 py-2 text-left"
                          onClick={() => rate(rating)}
                        >
                          <span className="flex w-full items-baseline justify-between gap-2">
                            <span>{label}</span>
                            <span className="ref text-xs font-normal text-dim">
                              {describeInterval(state, rating, new Date())}
                            </span>
                          </span>
                          <span className="text-xs font-normal text-dim">{meaning}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="mt-3 hidden text-xs text-dim sm:block">
                  Keyboard: Space shows the answer, 1 to 4 rate it.
                </p>
              </div>
            </article>
          )}
        </div>

        <aside className="space-y-8">
          <section aria-labelledby="week-title">
            <h2 id="week-title" className="font-sans text-sm font-semibold tracking-normal">
              Due over the next 7 days
            </h2>
            <ol className="mt-3 flex h-24 items-end gap-1.5">
              {stats.week.map((d) => (
                <li key={d.label} className="flex h-full flex-1 flex-col justify-end text-center">
                  <span className="ref text-xs text-dim">{d.count || ""}</span>
                  <span
                    className={`mt-0.5 block rounded-sm ${d.count ? "bg-ink" : "bg-rule"}`}
                    style={{ height: `${d.count ? Math.max(8, (d.count / weekMax) * 70) : 3}%` }}
                  />
                  <span className="mt-1 text-xs text-dim">{d.label.slice(0, 3)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="decks-title">
            <h2 id="decks-title" className="font-sans text-sm font-semibold tracking-normal">
              Your cards
            </h2>
            <p className="mt-1 text-sm text-dim">
              {stats.seen} of {cards.length} seen at least once
            </p>
            <ul className="mt-3 border-t border-rule text-sm">
              {stats.decks.map((d) => (
                <li key={d.deck} className="flex justify-between gap-3 border-b border-rule py-2">
                  <span>{DECK_LABELS[d.deck]}</span>
                  <span className="ref text-dim">
                    {d.seen}/{d.total}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </>
  );
}
