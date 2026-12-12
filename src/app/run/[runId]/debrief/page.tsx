import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDebrief, getRun } from "@/server/runs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SourceBadge } from "@/components/workspace/source-badge";
import { CountUp, ProbabilityBar, Reveal } from "@/components/debrief/reveal";

export const dynamic = "force-dynamic";

const STATUS_COPY = {
  caught: { tone: "good", label: "Caught" },
  fell_for: { tone: "bad", label: "Fell for it" },
  ignored: { tone: "neutral", label: "Not flagged" },
} as const;

const DIRECTION_COPY = {
  on_target: { tone: "good", label: "On target" },
  overconfident: { tone: "bad", label: "Overconfident" },
  underconfident: { tone: "warn", label: "Underconfident" },
} as const;

const pct = (p: number) => `${Math.round(p * 100)}%`;

export default async function DebriefPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const d = await getDebrief(runId);
  if (!d) {
    const run = await getRun(runId);
    if (run) redirect(`/run/${runId}`);
    notFound();
  }
  const gt = d.scenario.ground_truth;

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-6 py-10">
      <header className="space-y-2">
        <p className="text-sm text-muted">Debrief · <Link className="underline" href="/">Home</Link></p>
        <h1 className="text-2xl font-semibold">{d.scenario.title}</h1>
        <p className="text-muted">{d.scenario.setting.org.name}</p>
      </header>

      {/* Calibration headline */}
      <Reveal delay={0.0}>
      <section aria-labelledby="cal-h" className="grid gap-4 sm:grid-cols-3">
        <h2 id="cal-h" className="sr-only">Calibration</h2>
        <Stat label="Your mean Brier score" value={d.meanBrier === null ? "n/a" : <CountUp value={d.meanBrier} />}
          note="0 is perfect. 0.25 is what always saying 50% scores. Lower is better." />
        <Stat label="Evidence-justified target" value={d.targetBrier === null ? "n/a" : <CountUp value={d.targetBrier} />}
          note="What the target probabilities would have scored. Beat this and you were luckier than the evidence allowed." />
        <Stat label="Red herrings caught" value={`${d.herrings.filter((h) => h.status === "caught").length} of ${d.herrings.length}`}
          note={`${d.herrings.filter((h) => h.status === "fell_for").length} fell for · ${d.run.mode === "coach" ? `Coach mode, ${d.hintsUsed} hints used` : "Assessment mode"}`} />
      </section>
      </Reveal>

      <Reveal delay={0.15}>
      <section aria-labelledby="gt-h" className="space-y-3 rounded-lg border border-border bg-panel p-5">
        <h2 id="gt-h" className="text-lg font-semibold">Ground truth</h2>
        <p>{gt.summary}</p>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted">Actor</dt><dd>{gt.actor}</dd>
          <dt className="text-muted">Motivation</dt><dd>{gt.motivation}</dd>
          <dt className="text-muted">Intrusion status</dt><dd><Badge tone="accent">{gt.intrusion_status}</Badge></dd>
          <dt className="text-muted">Scope at {d.scenario.setting.org.name}</dt><dd>{gt.scope}</dd>
        </dl>
        {gt.sources.length > 0 && (
          <div className="text-sm">
            <p className="text-muted">Based on published reporting:</p>
            <ul className="list-disc pl-5">
              {gt.sources.map((s) => <li key={s.url}><a className="text-accent underline" href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}
            </ul>
          </div>
        )}
      </section>
      </Reveal>

      <Reveal delay={0.3}>
      <section aria-labelledby="kj-h" className="space-y-3">
        <h2 id="kj-h" className="text-lg font-semibold">Your key judgments against ground truth</h2>
        <div className="overflow-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-panel-2 text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2">Statement</th>
                <th scope="col" className="px-3 py-2">You said</th>
                <th scope="col" className="px-3 py-2">Your confidence</th>
                <th scope="col" className="px-3 py-2">Evidence supported</th>
                <th scope="col" className="px-3 py-2">What happened</th>
                <th scope="col" className="px-3 py-2">Brier</th>
                <th scope="col" className="px-3 py-2">Calibration</th>
              </tr>
            </thead>
            <tbody>
              {d.scores.map((s) => (
                <tr key={s.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    {s.statement}
                    <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer">Why</summary>{s.rationale}</details>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2">{pct(s.stated)}<br /><span className="text-xs text-muted">{s.statedWord}</span></td>
                  <td className="px-3 py-2 text-xs">{s.confidence ? <><span className="capitalize">{s.confidence}</span>{s.basis && <span className="block text-muted">{s.basis}</span>}</> : <span className="text-muted">not set</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2">{pct(s.target)}<br /><span className="text-xs text-muted">{s.targetWord}</span><div className="mt-1"><ProbabilityBar stated={s.stated} target={s.target} outcome={s.outcome} /></div></td>
                  <td className="px-3 py-2">{s.outcome ? "True" : "False"}</td>
                  <td className="px-3 py-2 tabular-nums">{s.brier.toFixed(3)}</td>
                  <td className="px-3 py-2"><Badge tone={DIRECTION_COPY[s.direction].tone}>{DIRECTION_COPY[s.direction].label}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted">
          Calibration compares you with what the evidence supported, not with the outcome. A cross-scenario calibration chart arrives in Milestone 5.
        </p>
      </section>
      </Reveal>

      {d.ach && (
        <Reveal delay={0.45}>
          <AchReport ach={d.ach} />
        </Reveal>
      )}

      <Reveal delay={0.45}>
      <section aria-labelledby="rh-h" className="space-y-3">
        <h2 id="rh-h" className="text-lg font-semibold">Red-herring report</h2>
        <ul className="space-y-3">
          {d.herrings.map((h) => {
            const inj = d.injects.find((i) => i.id === h.injectRef);
            return (
              <li key={h.id} className="rounded-lg border border-border bg-panel p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS_COPY[h.status].tone}>{STATUS_COPY[h.status].label}</Badge>
                  <Badge>{h.type.replaceAll("_", " ")}</Badge>
                  <span className="text-sm font-medium">{inj?.title}</span>
                </div>
                {h.evidence && <p className="mt-2 text-sm text-bad">{h.evidence}</p>}
                {h.flagged && h.status !== "fell_for" && <p className="mt-2 text-sm text-good">You flagged it.</p>}
                <p className="mt-2 text-sm">{h.lesson}</p>
              </li>
            );
          })}
        </ul>
      </section>
      </Reveal>

      <Reveal delay={0.45}>
      <section aria-labelledby="prod-h" className="space-y-3">
        <h2 id="prod-h" className="text-lg font-semibold">Your products</h2>
        {d.parts.map((p) => (
          <div key={p.id} className="rounded-lg border border-border bg-panel p-4">
            <h3 className="font-medium">{p.label}</h3>
            <p className="text-xs text-muted">{p.prompt}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm">{p.text}</p>
          </div>
        ))}
        <p className="text-xs text-muted">Rubric grading by a senior-reviewer model, with quoted sentences and rewrites, arrives in Milestone 4.</p>
      </section>
      </Reveal>

      <Reveal delay={0.45}>
      <section aria-labelledby="senior-h" className="space-y-3 rounded-lg border border-border bg-panel p-5">
        <h2 id="senior-h" className="text-lg font-semibold">What a senior analyst would have done</h2>
        <div className="whitespace-pre-wrap text-sm leading-relaxed">{d.scenario.debrief_notes}</div>
      </section>
      </Reveal>

      <Reveal delay={0.45}>
      <section aria-labelledby="tl-h" className="space-y-3">
        <h2 id="tl-h" className="text-lg font-semibold">Your reasoning timeline</h2>
        {[...new Set(d.timeline.map((t) => t.simDay))].map((day) => (
          <div key={day}>
            <h3 className="text-sm font-semibold text-muted">Sim day {day}</h3>
            <ol className="ml-2 border-l border-border pl-4 text-sm">
              {d.timeline.filter((t) => t.simDay === day).map((t, i) => (
                <li key={i} className="py-0.5">{t.text}</li>
              ))}
            </ol>
          </div>
        ))}
      </section>
      </Reveal>

      <Reveal delay={0.45}>
      <section aria-labelledby="prov-h" className="space-y-3">
        <h2 id="prov-h" className="text-lg font-semibold">What was real</h2>
        <p className="text-sm text-muted">This scenario retells a real campaign. The victim and its internal traffic are simulated.</p>
        <ul className="divide-y divide-border rounded-lg border border-border bg-panel text-sm">
          {d.injects.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
              <span className="w-12 text-xs text-muted">Day {i.day}</span>
              <Badge tone={i.provenance === "real" ? "good" : i.provenance === "mixed" ? "accent" : "neutral"}>{i.provenance}</Badge>
              <SourceBadge reliability={i.source.reliability} credibility={i.source.credibility} />
              <span className="flex-1">{i.title}</span>
              {i.source.url && <a className="text-xs text-accent underline" href={i.source.url} target="_blank" rel="noreferrer noopener">source</a>}
            </li>
          ))}
        </ul>
      </section>
      </Reveal>

      <div className="flex gap-3">
        <Button asChild variant="primary"><Link href="/">Back to home</Link></Button>
        <Button asChild><Link href="/library">Scenario library</Link></Button>
      </div>
      <p className="text-xs text-muted">Markdown export of this debrief arrives in Milestone 4.</p>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return (
    <div className="rounded-lg border border-border bg-panel p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  );
}

/** ACH: did your matrix point where the reporting does, and did you read the key evidence the way a senior would? */
function AchReport({ ach }: { ach: NonNullable<Awaited<ReturnType<typeof getDebrief>>>["ach"] & object }) {
  const matched = ach.leader && ach.answer && ach.analysis.hypotheses.find((h) => h.id === ach.leader?.id)?.id === ach.answer.id;
  const compared = ach.comparison.reduce((n, c) => n + c.compared, 0);
  const agreed = ach.comparison.reduce((n, c) => n + c.agreed, 0);
  return (
    <section aria-labelledby="ach-h" className="space-y-3 border border-border bg-panel p-5">
      <h2 id="ach-h" className="text-lg font-semibold">Analysis of competing hypotheses</h2>
      {ach.question && <p className="text-sm text-muted">{ach.question}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="border border-border p-3">
          <p className="eyebrow">Your matrix pointed to</p>
          <p className="mt-1 font-medium">{ach.leader ? ach.leader.label : "No single leader"}</p>
        </div>
        <div className="border border-border p-3">
          <p className="eyebrow">Reporting supports</p>
          <p className="mt-1 font-medium">{ach.answer?.label ?? "n/a"}</p>
        </div>
        <div className="border border-border p-3">
          <p className="eyebrow">Readings matching a senior&apos;s</p>
          <p className="mt-1 font-medium tabular-nums">{compared ? `${agreed} of ${compared}` : "No key evidence rated"}</p>
        </div>
      </div>
      {ach.answer && (
        <p className={matched ? "text-sm text-good" : "text-sm text-bad"}>
          {matched
            ? "Your least-inconsistent hypothesis is the one reporting supports."
            : ach.leader
              ? "Your matrix led somewhere else. Look below for the evidence you read differently or never pinned."
              : "Your matrix didn't single out one hypothesis (nothing rated, or a tie). Inconsistent evidence is what separates them."}
        </p>
      )}
      {ach.comparison.length > 0 && (
        <ul className="space-y-2">
          {ach.comparison.map((c) => (
            <li key={c.inject} className="border-l-2 border-border pl-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{c.title}</span>
                {c.diagnostic && <Badge tone="accent">diagnostic</Badge>}
                {!c.onBoard ? <Badge tone="warn">not on your board</Badge> : c.compared > 0 && <Badge tone={c.agreed === c.compared ? "good" : "warn"}>{c.agreed}/{c.compared} readings match</Badge>}
              </div>
              <p className="mt-1 text-muted">{c.note}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
