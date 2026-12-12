/**
 * Reads every scenarios/*.yaml file and validates it against the schema.
 * Used by the app (server side only) and by `npm run scenarios:check`.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { ScenarioSchema, type Scenario } from "./scenario-schema";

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
