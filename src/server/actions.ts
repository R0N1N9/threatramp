"use server";
/**
 * Server Actions: every user action in the workspace lands here.
 * Each one writes to SQLite before returning (autosave) and appends to the
 * run's event log (the reasoning timeline shown in the debrief).
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getScenario } from "@/engine/load-scenarios";
import { canEndDay, canSubmit } from "@/engine/sim-clock";
import {
  createRun, getRun, getWorkspace, lastEvent, logEvent, touchRun, updateEventPayload,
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

export async function startRun(scenarioId: string) {
  const id = await createRun(scenarioId);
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

export async function setJudgment(runId: string, judgmentId: string, probability: number) {
  const { run, scenario } = await activeRun(runId);
  if (!scenario.ground_truth.key_judgments.some((k) => k.id === judgmentId)) throw new Error("Unknown judgment");
  const p = z.number().min(0).max(1).parse(probability);
  await upsertJudgment(runId, judgmentId, p);
  await touchRun(runId);
  const prev = await lastEvent(runId, "judgment_set");
  const prevPayload = prev ? (JSON.parse(prev.payload) as { judgmentId?: string }) : null;
  if (prev && prevPayload?.judgmentId === judgmentId && Date.now() - Date.parse(prev.createdAt) < 60_000) {
    await updateEventPayload(prev.id, { judgmentId, probability: p });
  } else {
    await logEvent(runId, run.currentDay, "judgment_set", { judgmentId, probability: p });
  }
}

export async function setActiveTab(runId: string, tab: string) {
  await activeRun(runId);
  await touchRun(runId, { activeTab: z.enum(["notebook", "draft", "submit"]).parse(tab) });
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
