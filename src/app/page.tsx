import Link from "next/link";
import { latestActiveRun, listRuns, scenarioList } from "@/server/runs";
import { getScenario } from "@/engine/load-scenarios";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StartButton } from "@/components/start-button";
import { nextLesson, allProgress } from "@/server/academy";
import { TIERS } from "@/engine/lesson-schema";
import { Tag, TIER_TAG } from "@/components/ui/tag";

export const dynamic = "force-dynamic";

const PHASES = { 1: "Foundations", 2: "Build", 3: "Judge", 4: "Lead" } as const;

function ago(iso: string) {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export default async function Home() {
  const [active, runs, lesson, progress] = await Promise.all([latestActiveRun(), listRuns(), nextLesson(), allProgress()]);
  const first = scenarioList()[0];
  const activeScenario = active ? getScenario(active.scenarioId) : undefined;
  const done = runs.filter((r) => r.status === "submitted");

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-6 py-10">
      <header>
        <h1 className="cursor font-mono text-5xl font-bold tracking-tight text-accent">threatramp</h1>
        <p className="mt-3 font-mono text-sm text-muted">
          judgment under uncertainty, one inject at a time. <span className="text-text">feed analyst</span> → <span className="text-text">principal</span>.
        </p>
        {runs.length === 0 && (
          <Link href="/primer" className="mt-4 inline-block border border-dashed border-accent/60 px-3 py-1.5 font-mono text-xs uppercase tracking-[0.14em] text-accent hover:bg-accent/10">
            New here? Read the 60-second primer
          </Link>
        )}
      </header>

      {/* Principle 1: one obvious Continue button. */}
      <section aria-labelledby="continue-h" className="border border-l-2 border-border border-l-accent bg-panel p-6">
        {active && activeScenario ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="continue-h" className="eyebrow">Continue where you left off</h2>
              <p className="mt-1 text-xl font-semibold">{activeScenario.title}</p>
              <p className="mt-1 font-mono text-xs text-muted">
                Phase {activeScenario.phase} · Sim day {active.currentDay} of {activeScenario.days.length} · last worked {ago(active.updatedAt)}
              </p>
            </div>
            <Button asChild variant="primary" size="lg">
              <Link href={`/run/${active.id}`}>Continue</Link>
            </Button>
          </div>
        ) : first ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="continue-h" className="eyebrow">Start here</h2>
              <p className="mt-1 text-xl font-semibold">{first.title}</p>
              <p className="mt-1 max-w-xl text-sm text-muted">{first.summary}</p>
            </div>
            <StartButton scenarioId={first.id} variant="primary" size="lg">Start scenario</StartButton>
          </div>
        ) : (
          <p>No valid scenarios found. Run <code>npm run scenarios:check</code>.</p>
        )}
      </section>

      {/* Learn, then practise: the next Academy lesson sits right under Continue. */}
      {lesson && (
        <section aria-labelledby="lesson-h" className="flex flex-wrap items-center justify-between gap-4 border border-border bg-panel p-5">
          <div>
            <h2 id="lesson-h" className="eyebrow">Next Academy lesson · Tier {lesson.tier}: {TIERS[lesson.tier].name}</h2>
            <p className="mt-2 flex items-center gap-2 font-semibold"><Tag tone={TIER_TAG[lesson.tier]?.tone}>{TIER_TAG[lesson.tier]?.code}</Tag>{lesson.title}</p>
            <p className="mt-1 max-w-xl text-sm text-muted">{lesson.summary} ({lesson.minutes} min)</p>
          </div>
          <Button asChild><Link href={`/academy/${lesson.id}`}>{progress.has(lesson.id) ? "Resume lesson" : "Start lesson"}</Link></Button>
        </section>
      )}

      <section aria-labelledby="recent-h">
        <h2 id="recent-h" className="eyebrow rule-under mb-3">Recent debriefs</h2>
        {done.length === 0 ? (
          <p className="text-sm text-muted">Finish a scenario to see its debrief here.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-panel">
            {done.map((r) => {
              const s = getScenario(r.scenarioId);
              return (
                <li key={r.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="font-medium">{s?.title ?? r.scenarioId}</p>
                    <p className="text-xs text-muted">Submitted {r.submittedAt ? ago(r.submittedAt) : ""}</p>
                  </div>
                  <Button asChild size="sm"><Link href={`/run/${r.id}/debrief`}>Open debrief</Link></Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted">
        The career map (junior to principal), calibration across scenarios and phase gates arrive in Milestone 5.
        Current phase: {PHASES[1]}. <Badge>Milestone 2</Badge>
      </p>
    </div>
  );
}
