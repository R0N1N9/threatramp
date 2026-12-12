/**
 * Reads every scenarios/*.yaml file and validates it against the schema.
 * Used by the app (server side only) and by `npm run scenarios:check`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { ScenarioSchema, type Scenario } from "./scenario-schema";
import { LessonSchema, type Lesson } from "./lesson-schema";

export const SCENARIO_DIR = path.join(process.cwd(), "scenarios");

export type LoadResult =
  | { ok: true; file: string; scenario: Scenario }
  | { ok: false; file: string; errors: string[] };

export function parseScenario(yamlText: string, file = "<inline>"): LoadResult {
  let raw: unknown;
  try {
    raw = parse(yamlText);
  } catch (e) {
    return { ok: false, file, errors: [`YAML syntax: ${(e as Error).message}`] };
  }
  const result = ScenarioSchema.safeParse(raw);
  if (!result.success) {
    return {
      ok: false,
      file,
      errors: result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const expectedId = path.basename(file, path.extname(file));
  if (file !== "<inline>" && result.data.id !== expectedId) {
    return { ok: false, file, errors: [`id "${result.data.id}" must match the file name "${expectedId}"`] };
  }
  return { ok: true, file, scenario: result.data };
}

export function loadAllScenarioFiles(dir = SCENARIO_DIR): LoadResult[] {
  // Local-only app: scenarios are read at runtime so new YAML files appear without a rebuild.
  return readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
    .sort()
    .map((f) => parseScenario(readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), "utf8"), f));
}

let cache: Map<string, Scenario> | null = null;

/** Valid scenarios by id. Invalid files are skipped here; the CLI reports them. */
export function getScenarios(): Map<string, Scenario> {
  if (cache && process.env.NODE_ENV === "production") return cache;
  const map = new Map<string, Scenario>();
  for (const r of loadAllScenarioFiles()) {
    if (r.ok) map.set(r.scenario.id, r.scenario);
    else console.error(`[scenarios] ${r.file} is invalid:\n  ${r.errors.join("\n  ")}`);
  }
  cache = map;
  return map;
}

export function getScenario(id: string): Scenario | undefined {
  return getScenarios().get(id);
}

/* ------------------------------- Academy -------------------------------- */


export const ACADEMY_DIR = path.join(process.cwd(), "academy");

export type LessonLoadResult =
  | { ok: true; file: string; lesson: Lesson }
  | { ok: false; file: string; errors: string[] };

export function parseLesson(yamlText: string, file = "<inline>"): LessonLoadResult {
  let raw: unknown;
  try {
    raw = parse(yamlText);
  } catch (e) {
    return { ok: false, file, errors: [`YAML syntax: ${(e as Error).message}`] };
  }
  const r = LessonSchema.safeParse(raw);
  if (!r.success) return { ok: false, file, errors: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  const expectedId = path.basename(file, path.extname(file));
  if (file !== "<inline>" && r.data.id !== expectedId) return { ok: false, file, errors: [`id "${r.data.id}" must match the file name`] };
  const ids = r.data.sections.flatMap((s) => ("id" in s ? [s.id] : []));
  if (new Set(ids).size !== ids.length) return { ok: false, file, errors: ["section ids must be unique"] };
  return { ok: true, file, lesson: r.data };
}

export function loadAllLessonFiles(dir = ACADEMY_DIR): LessonLoadResult[] {
  return readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => f.endsWith(".yaml"))
    .sort()
    .map((f) => parseLesson(readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), "utf8"), f));
}

export function getLessons(): Lesson[] {
  const out: Lesson[] = [];
  for (const r of loadAllLessonFiles()) {
    if (r.ok) out.push(r.lesson);
    else console.error(`[academy] ${r.file} is invalid:\n  ${r.errors.join("\n  ")}`);
  }
  return out.sort((a, b) => a.tier - b.tier || a.order - b.order);
}
