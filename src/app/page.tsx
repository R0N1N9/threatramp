import Link from "next/link";
import { latestActiveRun, listRuns, scenarioList } from "@/server/runs";
import { getScenario } from "@/engine/load-scenarios";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { StartButton } from "@/components/start-button";
import { nextLesson, allProgress } from "@/server/academy";
import { TIERS } from "@/engine/lesson-schema";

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
      {/* Principle 1: one obvious Continue button. */}
      <section aria-labelledby="continue-h" className="rounded-lg border border-border bg-panel p-6">
        {active && activeScenario ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 id="continue-h" className="text-sm font-medium text-muted">Continue where you left off</h1>
              <p className="mt-1 text-xl font-semibold">{activeScenario.title}</p>
              <p className="mt-1 text-sm text-muted">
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
              <h1 id="continue-h" className="text-sm font-medium text-muted">Start here</h1>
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
        <section aria-labelledby="lesson-h" className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-panel p-5">
          <div>
            <h2 id="lesson-h" className="text-sm font-medium text-muted">Next Academy lesson · Tier {lesson.tier}: {TIERS[lesson.tier].name}</h2>
            <p className="mt-1 font-semibold">{lesson.title}</p>
            <p className="mt-1 max-w-xl text-sm text-muted">{lesson.summary} ({lesson.minutes} min)</p>
          </div>
          <Button asChild><Link href={`/academy/${lesson.id}`}>{progress.has(lesson.id) ? "Resume lesson" : "Start lesson"}</Link></Button>
        </section>
      )}

      <section aria-labelledby="recent-h">
        <h2 id="recent-h" className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Recent debriefs</h2>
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
