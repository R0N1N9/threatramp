import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "./db/client";
import { analyses, documents, events, injectState, judgments, runs, settings } from "./db/schema";
import { Analysis, emptyAnalysis, compareToReference, scoreHypotheses, type ReferenceComparison } from "@/engine/ach";
import { getScenario, getScenarios } from "@/engine/load-scenarios";
import type { Scenario } from "@/engine/scenario-schema";
import { visibleInjects, type VisibleInject } from "@/engine/sim-clock";
import { scoreJudgment, meanBrier, type JudgmentScore } from "@/engine/scoring";
import { evaluateHerring, type HerringResult } from "@/engine/red-herrings";

export type Run = typeof runs.$inferSelect;

/* ------------------------------------------------------------------ */
/* Player-safe views                                                   */
/* ------------------------------------------------------------------ */

/**
 * What the browser is allowed to see before submission. Ground truth, red-herring
 * lists, debrief notes and each stakeholder's hidden "wants" stay on the server:
 * a scenario you can read the answers to in DevTools teaches nothing.
 */
export function playerView(s: Scenario) {
  return {
    id: s.id,
    title: s.title,
    summary: s.summary,
    phase: s.phase,
    incidentYear: s.incident_year,
    skills: s.skills,
    estSessions: s.est_sessions,
    org: s.setting.org,
    pirs: s.setting.pirs,
    stakeholders: s.setting.stakeholders.map(({ id, name, role }) => ({ id, name, role })),
    lastDay: s.days.length,
    dates: s.days.map((d) => ({ day: d.day, date: d.date })),
    deliverable: {
      type: s.deliverable.type,
      dueDay: s.deliverable.due_day,
      prompt: s.deliverable.prompt,
      parts: s.deliverable.parts,
    },
    /** ACH set-up: question and starting hypotheses only. No answer, no reference matrix. */
    analysis: s.analysis
      ? { question: s.analysis.question, hypotheses: s.analysis.hypotheses.map(({ id, label, description }) => ({ id, label, description })) }
      : null,
    /** Statements only: no outcome, no target. */
    judgmentStatements: s.ground_truth.key_judgments.map((k) => ({ id: k.id, statement: k.statement })),
  };
}
export type PlayerScenario = ReturnType<typeof playerView>;

/** Inject as sent to the browser. Provenance is hidden until the debrief. */
function playerInject(i: VisibleInject) {
  const { provenance: _p, ...rest } = i;
  void _p;
  return rest;
}
export type PlayerInject = ReturnType<typeof playerInject>;

/* ------------------------------------------------------------------ */
/* Runs                                                                */
/* ------------------------------------------------------------------ */

export async function logEvent(runId: string, simDay: number, type: string, payload: Record<string, unknown> = {}) {
  const db = await getDb();
  await db.insert(events).values({ runId, simDay, type, payload: JSON.stringify(payload) });
}

export async function touchRun(runId: string, patch: Partial<Omit<Run, "id">> = {}) {
  const db = await getDb();
  await db.update(runs).set({ ...patch, updatedAt: new Date().toISOString() }).where(eq(runs.id, runId));
}

export async function createRun(scenarioId: string, mode: "coach" | "assessment"): Promise<string> {
  if (!getScenario(scenarioId)) throw new Error(`Unknown scenario ${scenarioId}`);
  const db = await getDb();
  const id = randomUUID();
  await db.insert(runs).values({ id, scenarioId, mode });
  await logEvent(id, 1, "run_started", { scenarioId, mode });
  return id;
}

export async function getRun(runId: string): Promise<Run | undefined> {
  const db = await getDb();
  return db.query.runs.findFirst({ where: eq(runs.id, runId) });
}

export async function listRuns(): Promise<Run[]> {
  const db = await getDb();
  return db.select().from(runs).orderBy(desc(runs.updatedAt));
}

/** The run behind the home screen's Continue button. */
export async function latestActiveRun(): Promise<Run | undefined> {
  const db = await getDb();
  const [r] = await db.select().from(runs).where(eq(runs.status, "active")).orderBy(desc(runs.updatedAt)).limit(1);
  return r;
}

/* ------------------------------------------------------------------ */
/* Workspace                                                           */
/* ------------------------------------------------------------------ */

export async function getWorkspace(runId: string) {
  const run = await getRun(runId);
  if (!run) return null;
  const scenario = getScenario(run.scenarioId);
  if (!scenario) return null;
  const db = await getDb();
  const [states, docs, js, analysis] = await Promise.all([
    db.select().from(injectState).where(eq(injectState.runId, runId)),
    db.select().from(documents).where(eq(documents.runId, runId)),
    db.select().from(judgments).where(eq(judgments.runId, runId)),
    getAnalysis(runId, scenario),
  ]);
  const stateById = new Map(states.map((s) => [s.injectId, s]));
  return {
    run,
    scenario: playerView(scenario),
    injects: visibleInjects(scenario, run.currentDay).map((i) => ({
      ...playerInject(i),
      read: stateById.get(i.id)?.read ?? false,
      flagged: stateById.get(i.id)?.flagged ?? false,
      flagNote: stateById.get(i.id)?.flagNote ?? "",
    })),
    documents: Object.fromEntries(docs.map((d) => [d.key, d.content])) as Record<string, string>,
    judgments: Object.fromEntries(
      js.map((j) => [j.judgmentId, { probability: j.probability, confidence: j.confidence, basis: j.basis }]),
    ) as Record<string, JudgmentEntry>,
    analysis,
    /** Coach scaffolding is only sent in Coach mode. */
    coach: run.mode === "coach" ? scenario.coach : null,
  };
}

/** The run's evidence board and ACH matrix, seeded with the scenario's hypotheses on first use. */
export async function getAnalysis(runId: string, scenario: Scenario): Promise<Analysis> {
  const db = await getDb();
  const row = await db.query.analyses.findFirst({ where: eq(analyses.runId, runId) });
  if (row) {
    const parsed = Analysis.safeParse(JSON.parse(row.data));
    if (parsed.success) return parsed.data;
  }
  return emptyAnalysis(scenario.analysis?.hypotheses ?? []);
}

export async function putAnalysis(runId: string, a: Analysis) {
  const db = await getDb();
  const values = { data: JSON.stringify(a), updatedAt: new Date().toISOString() };
  await db.insert(analyses).values({ runId, ...values }).onConflictDoUpdate({ target: analyses.runId, set: values });
}

export interface JudgmentEntry {
  probability: number;
  confidence: "low" | "moderate" | "high" | null;
  basis: string;
}
export type Workspace = NonNullable<Awaited<ReturnType<typeof getWorkspace>>>;

export async function upsertInjectState(runId: string, injectId: string, patch: { read?: boolean; flagged?: boolean; flagNote?: string }) {
  const db = await getDb();
  await db
    .insert(injectState)
    .values({ runId, injectId, ...patch })
    .onConflictDoUpdate({ target: [injectState.runId, injectState.injectId], set: patch });
}

export async function upsertDocument(runId: string, key: string, content: string) {
  const db = await getDb();
  const updatedAt = new Date().toISOString();
  await db
    .insert(documents)
    .values({ runId, key, content, updatedAt })
    .onConflictDoUpdate({ target: [documents.runId, documents.key], set: { content, updatedAt } });
}

export async function upsertJudgment(runId: string, judgmentId: string, entry: JudgmentEntry) {
  const db = await getDb();
  const updatedAt = new Date().toISOString();
  const values = { probability: entry.probability, confidence: entry.confidence, basis: entry.basis, updatedAt };
  await db
    .insert(judgments)
    .values({ runId, judgmentId, ...values })
    .onConflictDoUpdate({ target: [judgments.runId, judgments.judgmentId], set: values });
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export const THEMES = ["classic", "arctic", "phosphor", "amber", "light"] as const;
export type Theme = (typeof THEMES)[number];

export interface AppSettings {
  /** Colour theme (html[data-theme]). */
  theme: Theme;
  /** Screen effects (grid, scanlines, glow) and extra motion. */
  funMode: boolean;
  /** XP, badges and achievements; only meaningful in fun mode. Off by default. */
  achievements: boolean;
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.select().from(settings);
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const theme = THEMES.find((t) => t === m.get("theme")) ?? "classic";
  return { theme, funMode: m.get("funMode") === "true", achievements: m.get("achievements") === "true" };
}

export async function putSetting(key: keyof AppSettings, value: boolean | string) {
  const db = await getDb();
  await db.insert(settings).values({ key, value: String(value) }).onConflictDoUpdate({ target: settings.key, set: { value: String(value) } });
}

/** Most recent event of a type for a run; used to coalesce noisy autosave events. */
export async function lastEvent(runId: string, type: string) {
  const db = await getDb();
  const [e] = await db
    .select()
    .from(events)
    .where(and(eq(events.runId, runId), eq(events.type, type)))
    .orderBy(desc(events.id))
    .limit(1);
  return e;
}

export async function updateEventPayload(id: number, payload: Record<string, unknown>) {
  const db = await getDb();
  await db.update(events).set({ payload: JSON.stringify(payload), createdAt: new Date().toISOString() }).where(eq(events.id, id));
}

/* ------------------------------------------------------------------ */
/* Debrief                                                             */
/* ------------------------------------------------------------------ */

export interface TimelineEntry {
  simDay: number;
  at: string;
  type: string;
  text: string;
}

function describeEvent(type: string, p: Record<string, unknown>, s: Scenario): string | null {
  const injectTitle = (id: unknown) =>
    s.days.flatMap((d) => d.injects).find((i) => i.id === id)?.title ?? String(id);
  const kj = (id: unknown) => s.ground_truth.key_judgments.find((k) => k.id === id)?.statement ?? String(id);
  switch (type) {
    case "run_started": return "Started the scenario.";
    case "inject_opened": return `Opened "${injectTitle(p.injectId)}".`;
    case "inject_flagged": return `Flagged "${injectTitle(p.injectId)}" as suspect${p.note ? `: ${String(p.note)}` : "."}`;
    case "inject_unflagged": return `Removed the flag on "${injectTitle(p.injectId)}".`;
    case "judgment_set":
      return `Rated "${kj(p.judgmentId)}" at ${Math.round(Number(p.probability) * 100)}%${p.confidence ? `, ${String(p.confidence)} confidence` : ""}.`;
    case "hint_viewed": return `Asked for a hint on ${String(p.label)}.`;
    case "document_saved": return `Edited ${String(p.label)} (${String(p.chars)} characters).`;
    case "analysis_saved":
      return `Worked the evidence board (${String(p.evidence)} items, ${String(p.hypotheses)} hypotheses${p.leading ? `; leading: ${String(p.leading)}` : ""}).`;
    case "day_ended": return `Ended sim day ${String(p.from)}.`;
    case "submitted": return "Submitted the deliverable.";
    default: return null;
  }
}

export async function getDebrief(runId: string) {
  const run = await getRun(runId);
  if (!run || run.status !== "submitted") return null;
  const s = getScenario(run.scenarioId);
  if (!s) return null;
  const db = await getDb();
  const [states, docs, js, evs] = await Promise.all([
    db.select().from(injectState).where(eq(injectState.runId, runId)),
    db.select().from(documents).where(eq(documents.runId, runId)),
    db.select().from(judgments).where(eq(judgments.runId, runId)),
    db.select().from(events).where(eq(events.runId, runId)).orderBy(events.id),
  ]);
  const analysis = await getAnalysis(runId, s);

  const stated = Object.fromEntries(js.map((j) => [j.judgmentId, j.probability])) as Record<string, number>;
  const conf = new Map(js.map((j) => [j.judgmentId, { confidence: j.confidence, basis: j.basis }]));
  const scores: JudgmentScore[] = s.ground_truth.key_judgments
    .filter((k) => stated[k.id] !== undefined)
    .map((k) => scoreJudgment(k, stated[k.id]!));
  const docMap = Object.fromEntries(docs.map((d) => [d.key, d.content])) as Record<string, string>;
  const parts = s.deliverable.parts.map((p) => ({ ...p, text: docMap[`part:${p.id}`] ?? "" }));
  const draftText = parts.map((p) => p.text).join("\n");
  const flagged = new Set(states.filter((x) => x.flagged).map((x) => x.injectId));
  const herrings: HerringResult[] = s.red_herrings.map((rh) =>
    evaluateHerring(rh, { flaggedInjectIds: flagged, judgments: stated, draftText }),
  );

  const timeline: TimelineEntry[] = evs.flatMap((e) => {
    const text = describeEvent(e.type, JSON.parse(e.payload) as Record<string, unknown>, s);
    return text ? [{ simDay: e.simDay, at: e.createdAt, type: e.type, text }] : [];
  });

  const kjById = new Map(s.ground_truth.key_judgments.map((k) => [k.id, k]));
  return {
    run,
    scenario: s,
    parts,
    scores: scores.map((sc) => ({ ...sc, rationale: kjById.get(sc.id)?.rationale ?? "", ...conf.get(sc.id) })),
    hintsUsed: evs.filter((e) => e.type === "hint_viewed").length,
    meanBrier: meanBrier(scores.map((x) => ({ probability: x.stated, outcome: x.outcome }))),
    targetBrier: meanBrier(scores.map((x) => ({ probability: x.target, outcome: x.outcome }))),
    herrings,
    timeline,
    ach: achDebrief(s, analysis),
    injects: s.days.flatMap((d) =>
      d.injects.map((i) => ({ id: i.id, day: d.day, title: i.title, provenance: i.provenance, source: i.source, flagged: flagged.has(i.id) })),
    ),
  };
}
/** ACH section of the debrief: your ranking against what reporting supports, and your reading of the key evidence. */
function achDebrief(s: Scenario, a: Analysis) {
  if (!s.analysis && a.evidence.length === 0) return null;
  const ranking = scoreHypotheses(a);
  const rated = ranking.some((h) => h.rated > 0);
  const answer = s.analysis?.hypotheses.find((h) => h.id === s.analysis?.answer) ?? null;
  const comparison: (ReferenceComparison & { title: string })[] = (s.analysis?.reference ?? []).map((r, i) => ({
    ...compareToReference(a, [r])[0]!,
    title: s.days.flatMap((d) => d.injects).find((x) => x.id === r.inject)?.title ?? r.inject,
    // keep order stable
    inject: s.analysis!.reference[i]!.inject,
  }));
  return {
    question: s.analysis?.question ?? null,
    analysis: a,
    ranking,
    // Ties mean the matrix didn't separate the hypotheses: no leader.
    leader: rated && ranking[0] && ranking[0].rated > 0 && (!ranking[1] || ranking[0].inconsistency < ranking[1].inconsistency) ? ranking[0] : null,
    answer,
    comparison,
  };
}

export type Debrief = NonNullable<Awaited<ReturnType<typeof getDebrief>>>;

export function scenarioList() {
  return [...getScenarios().values()].sort((a, b) => a.phase - b.phase || a.id.localeCompare(b.id)).map(playerView);
}
