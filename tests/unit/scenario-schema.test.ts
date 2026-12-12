import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parse, stringify } from "yaml";
import { loadAllScenarioFiles, parseScenario } from "@/engine/load-scenarios";

const s01Path = path.join(process.cwd(), "scenarios", "s01-code-of-conduct.yaml");
const s01 = () => parse(readFileSync(s01Path, "utf8"));
const check = (obj: unknown) => parseScenario(stringify(obj));

describe("scenario files", () => {
  it("every file in /scenarios is valid", () => {
    const results = loadAllScenarioFiles();
    expect(results.length).toBeGreaterThan(0);
    for (const r of results) expect(r.ok ? [] : r.errors, r.file).toEqual([]);
  });
});

describe("scenario schema rules", () => {
  it("accepts Scenario 1 as written", () => {
    expect(check(s01()).ok).toBe(true);
  });

  it("rejects an Admiralty reliability outside A-F", () => {
    const s = s01();
    s.days[0].injects[0].source.reliability = "G";
    expect(check(s).ok).toBe(false);
  });

  it("rejects a live URL in inject content (IOCs must be defanged)", () => {
    const s = s01();
    s.days[0].injects[1].content += "\nurl,https://evil.example/login";
    const r = check(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toMatch(/defang/);
  });

  it("requires a source url on real or mixed injects", () => {
    const s = s01();
    delete s.days[0].injects[0].source.url;
    expect(check(s).ok).toBe(false);
  });

  it("rejects a red herring pointing at an unknown inject", () => {
    const s = s01();
    s.red_herrings[0].inject_ref = "nope";
    const r = check(s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join()).toMatch(/unknown inject/);
  });

  it("rejects an email from an unknown stakeholder", () => {
    const s = s01();
    s.days[0].injects[2].from = "cfo";
    expect(check(s).ok).toBe(false);
  });

  it("rejects days out of order", () => {
    const s = s01();
    s.days[1].day = 3;
    expect(check(s).ok).toBe(false);
  });

  it("rejects incidents outside 2025-2026", () => {
    const s = s01();
    s.incident_year = 2024;
    expect(check(s).ok).toBe(false);
  });

  it("rejects a target probability above 1", () => {
    const s = s01();
    s.ground_truth.key_judgments[0].target_probability = 1.2;
    expect(check(s).ok).toBe(false);
  });

  it("reports YAML syntax errors instead of throwing", () => {
    const r = parseScenario("id: [unclosed");
    expect(r.ok).toBe(false);
  });
});
