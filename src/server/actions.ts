"use server";
/**
 * Server Actions: every user action in the workspace lands here.
 * Each one writes to SQLite before returning (autosave) and appends to the
 * run's event log (the reasoning timeline shown in the debrief).
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getLessons, getScenario } from "@/engine/load-scenarios";
import { saveProgress } from "./academy";
import { canEndDay, canSubmit, visibleInjects } from "@/engine/sim-clock";
import { Analysis, scoreHypotheses } from "@/engine/ach";
import {
  THEMES, putAnalysis,
  createRun, getRun, getWorkspace, lastEvent, logEvent, putSetting, touchRun, updateEventPayload,
  upsertDocument, upsertInjectState, upsertJudgment,
} from "./runs";

async function activeRun(runId: string) {
  const run = await getRun(runId);
  if (!run) throw new Error("Run not found");
  if (run.status !== "active") throw new Error("This run is already submitted");
  const scenario = getScenario(run.scenarioId);
  if (!scenario) throw new Error("Scenario file missing or invalid");
  return { run, scenario };
}

export async function startRun(scenarioId: string, mode: "coach" | "assessment" = "coach") {
  const id = await createRun(scenarioId, z.enum(["coach", "assessment"]).parse(mode));
  redirect(`/run/${id}`);
}

export async function openInject(runId: string, injectId: string) {
  const { run } = await activeRun(runId);
  await upsertInjectState(runId, injectId, { read: true });
  await touchRun(runId, { selectedInjectId: injectId });
  await logEvent(runId, run.currentDay, "inject_opened", { injectId });
}

export async function setFlag(runId: string, injectId: string, flagged: boolean, note: string) {
  const { run } = await activeRun(runId);
  const cleanNote = z.string().max(500).parse(note);
  await upsertInjectState(runId, injectId, { flagged, flagNote: cleanNote });
  await touchRun(runId);
  await logEvent(runId, run.currentDay, flagged ? "inject_flagged" : "inject_unflagged", { injectId, note: cleanNote });
}

const DOC_KEY = /^(notebook|part:[a-z0-9_-]+|reply:[a-z0-9_-]+)$/;

/** Saves on a short debounce from the editor. Consecutive saves of the same document coalesce into one timeline entry. */
export async function saveDocument(runId: string, key: string, content: string, label: string) {
  const { run } = await activeRun(runId);
  if (!DOC_KEY.test(key)) throw new Error("Bad document key");
  const text = z.string().max(50_000).parse(content);
  await upsertDocument(runId, key, text);
  await touchRun(runId);

  const prev = await lastEvent(runId, "document_saved");
  const prevPayload = prev ? (JSON.parse(prev.payload) as { key?: string }) : null;
  const recent = prev && Date.now() - Date.parse(prev.createdAt) < 2 * 60_000;
  const payload = { key, label, chars: text.length };
  if (prev && recent && prevPayload?.key === key && prev.simDay === run.currentDay) {
    await updateEventPayload(prev.id, payload);
  } else {
    await logEvent(runId, run.currentDay, "document_saved", payload);
  }
}

/**
 * Save the evidence board and ACH matrix. Validated whole; references must point at
 * injects the player can actually see today (no pinning tomorrow's news).
 */
export async function saveAnalysis(runId: string, data: unknown) {
  const { run, scenario } = await activeRun(runId);
  const a = Analysis.parse(data);
  const visible = new Set(visibleInjects(scenario, run.currentDay).map((i) => i.id));
  for (const e of a.evidence) if (e.inject && !visible.has(e.inject)) throw new Error("Unknown inject");
  const hIds = new Set(a.hypotheses.map((h) => h.id));
  const eIds = new Set(a.evidence.map((e) => e.id));
  for (const [eId, row] of Object.entries(a.cells)) {
    if (!eIds.has(eId)) delete a.cells[eId];
    else for (const h of Object.keys(row)) if (!hIds.has(h)) delete row[h];
  }
  await putAnalysis(runId, a);
  await touchRun(runId);

  // One coalesced event per burst of edits, like document autosave, so the timeline stays readable.
  const lead = scoreHypotheses(a)[0];
  const payload = { evidence: a.evidence.length, hypotheses: a.hypotheses.length, leading: lead && lead.rated > 0 ? lead.label : null };
  const prev = await lastEvent(runId, "analysis_saved");
  if (prev && Date.now() - Date.parse(prev.createdAt) < 2 * 60_000 && prev.simDay === run.currentDay) {
    await updateEventPayload(prev.id, payload);
  } else {
    await logEvent(runId, run.currentDay, "analysis_saved", payload);
  }
}

const JudgmentInput = z.object({
  probability: z.number().min(0).max(1),
  confidence: z.enum(["low", "moderate", "high"]).nullable(),
  basis: z.string().max(500),
});

export async function setJudgment(runId: string, judgmentId: string, entry: z.input<typeof JudgmentInput>) {
  const { run, scenario } = await activeRun(runId);
  if (!scenario.ground_truth.key_judgments.some((k) => k.id === judgmentId)) throw new Error("Unknown judgment");
  const e = JudgmentInput.parse(entry);
  await upsertJudgment(runId, judgmentId, e);
  await touchRun(runId);
  const payload = { judgmentId, probability: e.probability, confidence: e.confidence };
  const prev = await lastEvent(runId, "judgment_set");
  const prevPayload = prev ? (JSON.parse(prev.payload) as { judgmentId?: string }) : null;
  if (prev && prevPayload?.judgmentId === judgmentId && Date.now() - Date.parse(prev.createdAt) < 60_000) {
    await updateEventPayload(prev.id, payload);
  } else {
    await logEvent(runId, run.currentDay, "judgment_set", payload);
  }
}

/** Coach mode: remember the walkthrough position (-1 = dismissed). */
export async function setTourStep(runId: string, step: number) {
  await activeRun(runId);
  await touchRun(runId, { tourStep: z.number().int().min(-1).parse(step) });
}

/** Hints are logged so the debrief can show how much scaffolding you used. */
export async function logHint(runId: string, label: string) {
  const { run } = await activeRun(runId);
  await logEvent(runId, run.currentDay, "hint_viewed", { label: z.string().max(200).parse(label) });
}

export async function updateSetting(key: "funMode" | "achievements", value: boolean) {
  await putSetting(z.enum(["funMode", "achievements"]).parse(key), z.boolean().parse(value));
  revalidatePath("/", "layout");
}

export async function updateTheme(theme: string) {
  await putSetting("theme", z.enum(THEMES).parse(theme));
  revalidatePath("/", "layout");
}

export async function setActiveTab(runId: string, tab: string) {
  await activeRun(runId);
  await touchRun(runId, { activeTab: z.enum(["notebook", "analysis", "draft", "submit"]).parse(tab) });
}

/** Advance sim time. The only way the clock moves. */
export async function endDay(runId: string) {
  const { run, scenario } = await activeRun(runId);
  if (!canEndDay(scenario, run.currentDay)) throw new Error("No more days in this scenario");
  await logEvent(runId, run.currentDay, "day_ended", { from: run.currentDay });
  await touchRun(runId, { currentDay: run.currentDay + 1 });
  revalidatePath(`/run/${runId}`);
}

export type SubmitResult = { ok: true } | { ok: false; problems: string[] };

export async function submitRun(runId: string): Promise<SubmitResult> {
  const { run, scenario } = await activeRun(runId);
  const ws = await getWorkspace(runId);
  if (!ws) throw new Error("Run not found");
  const problems: string[] = [];
  if (!canSubmit(scenario, run.currentDay)) problems.push(`The deliverable is due on day ${scenario.deliverable.due_day}.`);
  for (const p of scenario.deliverable.parts) {
    if (!(ws.documents[`part:${p.id}`] ?? "").trim()) problems.push(`"${p.label}" is empty.`);
  }
  const missing = scenario.ground_truth.key_judgments.filter((k) => ws.judgments[k.id] === undefined);
  if (missing.length) problems.push(`Rate every key judgment (${missing.length} left).`);
  if (problems.length) return { ok: false, problems };

  const at = new Date().toISOString();
  await logEvent(runId, run.currentDay, "submitted", {});
  await touchRun(runId, { status: "submitted", submittedAt: at });
  revalidatePath("/");
  return { ok: true };
}

/* ------------------------------- Academy -------------------------------- */

export async function saveLessonProgress(
  lessonId: string,
  p: { section: number; answers: Record<string, unknown>; correct: number; total: number; completed: boolean },
) {
  if (!getLessons().some((l) => l.id === lessonId)) throw new Error("Unknown lesson");
  const v = z
    .object({
      section: z.number().int().min(0),
      answers: z.record(z.string(), z.unknown()),
      correct: z.number().int().min(0),
      total: z.number().int().min(0),
      completed: z.boolean(),
    })
    .parse(p);
  if (JSON.stringify(v.answers).length > 20_000) throw new Error("Answers too large");
  await saveProgress(lessonId, v);
  if (v.completed) revalidatePath("/academy");
}
