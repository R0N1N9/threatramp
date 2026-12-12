import { scenarioList } from "@/server/runs";
import { Badge } from "@/components/ui/badge";
import { StartButton } from "@/components/start-button";

export const dynamic = "force-dynamic";

const PHASES: Record<number, string> = { 1: "Foundations", 2: "Build", 3: "Judge", 4: "Lead" };

export default function Library() {
  const scenarios = scenarioList();
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <h1 className="mb-6 text-2xl font-semibold">Scenario library</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {scenarios.map((s) => (
          <li key={s.id} className="flex flex-col rounded-lg border border-border bg-panel p-5">
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="accent">Phase {s.phase}: {PHASES[s.phase]}</Badge>
              <Badge>{s.org.sector}</Badge>
              <Badge>~{s.estSessions} sessions</Badge>
            </div>
            <h2 className="text-lg font-semibold">{s.title}</h2>
            <p className="mt-1 flex-1 text-sm text-muted">{s.summary}</p>
            <p className="mt-3 text-xs text-muted">Skills: {s.skills.map((k) => k.replaceAll("_", " ")).join(", ")}</p>
            <div className="mt-4">
              <StartButton scenarioId={s.id} variant="primary" size="sm">Start new run</StartButton>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-xs text-muted">Phase gates that lock later scenarios arrive in Milestone 4.</p>
    </div>
  );
}
