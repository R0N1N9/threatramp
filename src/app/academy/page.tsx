import Link from "next/link";
import { getLessons } from "@/engine/load-scenarios";
import { TIERS } from "@/engine/lesson-schema";
import { allProgress } from "@/server/academy";
import { Badge } from "@/components/ui/badge";
import { Tag, TIER_TAG } from "@/components/ui/tag";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/debrief/reveal";

export const dynamic = "force-dynamic";

/** Which milestone brings each tier's lessons (tiers 3-4 are planned, not built yet). */
const COMING: Record<number, string> = { 3: "Milestone 3", 4: "Milestone 5" };

export default async function AcademyPage() {
  const [lessons, progress] = [getLessons(), await allProgress()];
  const next = lessons.find((l) => progress.get(l.id)?.status !== "completed");
  const doneCount = lessons.filter((l) => progress.get(l.id)?.status === "completed").length;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-6 py-10">
      <header className="space-y-2">
        <p className="eyebrow">Feed analyst → principal</p>
        <h1 className="text-3xl font-semibold">Academy</h1>
        <p className="max-w-2xl text-muted">
          Short lessons that take you from analyst to principal. Each one is a single idea, a real example, then a drill.
          Practise it in a scenario straight after.
        </p>
        <div className="flex max-w-sm items-center gap-3">
          <div className="h-1.5 flex-1 bg-panel-2" aria-hidden><div className="h-full bg-accent" style={{ width: `${(doneCount / Math.max(lessons.length, 1)) * 100}%` }} /></div>
          <p className="font-mono text-xs text-muted">{doneCount}/{lessons.length} lessons</p>
        </div>
        {next && (
          <Button asChild variant="primary" className="mt-2">
            <Link href={`/academy/${next.id}`}>{progress.has(next.id) ? "Resume" : "Start"}: {next.title}</Link>
          </Button>
        )}
      </header>

      {/* The career ladder: tiers in order, each a set of lessons. No points; completion only. */}
      <ol className="relative space-y-6 border-l-2 border-border pl-6">
        {Object.entries(TIERS).map(([key, tier], ti) => {
          const n = Number(key);
          const tierLessons = lessons.filter((l) => l.tier === n);
          const tierDone = tierLessons.length > 0 && tierLessons.every((l) => progress.get(l.id)?.status === "completed");
          return (
            <li key={key} aria-labelledby={`tier-${n}`} className="relative">
              <span
                aria-hidden
                className={`absolute -left-[2.07rem] top-1.5 h-4 w-4 rounded-full border-2 ${tierDone ? "border-good bg-good" : "border-accent bg-panel"}`}
              />
              <Reveal delay={ti * 0.08}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <Tag tone={TIER_TAG[n]?.tone}>{TIER_TAG[n]?.code}</Tag>
                  <h2 id={`tier-${n}`} className="text-lg font-semibold">Tier {n}: {tier.name}</h2>
                  <span className="eyebrow">{tier.focus}</span>
                  {tierDone && <Badge>Complete</Badge>}
                </div>
                {tierLessons.length === 0 ? (
                  <p className="mt-2 text-sm text-muted">Lessons arrive in {COMING[n] ?? "a later milestone"}.</p>
                ) : (
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {tierLessons.map((l) => {
                      const p = progress.get(l.id);
                      const status = p?.status === "completed" ? "Done" : p ? "In progress" : `${l.minutes} min`;
                      return (
                        <li key={l.id}>
                          <Link
                            href={`/academy/${l.id}`}
                            className="block h-full border border-border bg-panel p-4 transition hover:-translate-y-0.5 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-medium">{l.title}</span>
                              <span className={`shrink-0 font-mono text-xs ${p?.status === "completed" ? "text-good" : "text-muted"}`}>{status}</span>
                            </div>
                            <p className="mt-1 text-sm text-muted">{l.summary}</p>
                            {p?.status === "completed" && p.total > 0 && (
                              <p className="mt-2 text-xs text-muted">Quiz: {p.correct}/{p.total} first try</p>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Reveal>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
