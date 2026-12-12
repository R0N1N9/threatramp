import { scenarioList } from "@/server/runs";
import { Tag, type Tone } from "@/components/ui/tag";
import { StartButton } from "@/components/start-button";

export const dynamic = "force-dynamic";

const PHASES: Record<number, string> = { 1: "Foundations", 2: "Build", 3: "Judge", 4: "Lead" };
const PHASE_TONE: Record<number, Tone> = { 1: "green", 2: "blue", 3: "purple", 4: "yellow" };

export default function Library() {
  const scenarios = scenarioList();
  return (
    <div className="mx-auto max-w-5xl px-6 py-10">
      <p className="eyebrow">Retold from real 2025-2026 reporting · victims renamed</p>
      <h1 className="mb-6 mt-1 text-3xl font-semibold">Scenario library</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {scenarios.map((s) => (
          <li key={s.id} className="flex flex-col border border-border bg-panel p-5 transition-colors hover:border-accent/60">
            <div className="mb-3 flex items-center gap-3">
              <Tag tone={PHASE_TONE[s.phase] ?? "accent"}>P{s.phase} {PHASES[s.phase]}</Tag>
              <h2 className="text-lg font-semibold">{s.title}</h2>
            </div>
            <p className="eyebrow">{s.org.sector} · {s.incidentYear} incident · ~{s.estSessions} sessions</p>
            <p className="mt-2 flex-1 text-sm text-muted">{s.summary}</p>
            <p className="mt-3 text-xs text-muted">Skills: {s.skills.map((k) => k.replaceAll("_", " ")).join(", ")}</p>
            <div className="mt-4">
              <StartButton scenarioId={s.id} variant="primary" size="sm">Start new run</StartButton>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-xs text-muted">Phase gates that lock later scenarios arrive in Milestone 5.</p>
    </div>
  );
}
