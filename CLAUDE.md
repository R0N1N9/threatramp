# ThreatRamp — CTI analyst simulator

Durable context for every session. Read this before changing anything.

## Who it is for

One user: a junior CTI feed analyst training toward senior CTI work before returning to work on 2027-01-25.
They know feeds, IOCs, enrichment and ATT&CK lookups cold, and can spot stale, junk and over-hyped indicators.
They need practice in judgment under uncertainty: turning data into findings, calibrated estimative language and
confidence, structured analysis (ACH, key assumptions), attribution reasoning, PIRs tied to business risk, and
briefing leadership. Time budget: about 5 hours a week, in 20 to 40 minute sessions.

The user reads the code to learn. Prefer boring, readable code, and add short comments where a CTI concept drives
a design choice.

## Design principles (these decide every tradeoff)

1. **Short and resumable.** Sessions are 20–40 minutes. Autosave after every action. Closing the tab never loses
   work. Home always shows one obvious "Continue" button.
2. **Sim time, not real time.** The sim clock advances only on "End day" / "Advance to next inject". No countdown
   timers. Pressure comes from stakeholders and incomplete information.
3. **Start from strengths.** Scenario 1 opens with feed/IOC work, then pulls one step up: indicator to finding.
   Difficulty ramps by phase.
4. **Scaffolding that fades.** Coach mode: hints, worked examples, inline nudges. Assessment mode: no hints, counts
   for gates. Chosen per scenario.
5. **Honest, specific feedback.** The grader is a direct senior reviewer: never flattering, always quotes a specific
   sentence and gives a better version. No generic praise.
6. **Calibration is the core metric.** Hidden ground truth; scored on whether stated probability matched reality.
7. **Every session makes a portfolio artifact.** Debriefs export cleanly to Markdown.
8. **Calm, professional UI.** Analyst workspace, not a game. Dark and light themes, keyboard-friendly, WCAG AA,
   full keyboard navigation.

## Non-goals

No multiplayer, auth or cloud deployment. Real incidents are allowed (see Data policy); victims are always renamed. No points, streaks or badges:
progress is shown as skill and calibration. No live web scraping: injects come from scenario files.

## Core loop

Brief → Inject (inbox) → Work (triage, pin, notes, hypotheses, confidence, stakeholder replies) → Advance (End day)
→ Deliver (finding / assessment / PIR set / exec brief) → Debrief (ground truth, reasoning timeline, Brier,
rubric, red herrings, "what a senior would have done") → Progress (skills, gates).

## Architecture

- **Stack:** Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui; Framer Motion only for subtle
  transitions; SQLite via Drizzle (single-user, local-first); Zod; Recharts; Vitest; Playwright (one e2e run of
  Scenario 1 in mock mode). One command: `npm run dev`. `.env.example` documents config.
- **Scenarios are data.** One YAML per scenario in `/scenarios`, validated by Zod at load time and by
  `npm run scenarios:check`. Adding a scenario must never require code changes.
- **Engine is pure.** `src/engine/` holds sim clock, scoring, estimative-language mapping and the linter as plain
  TypeScript with no React or DB. Most unit tests live here.
- **Only the server touches the DB and the LLM.** Server Actions in `src/server/`. Each user action appends a row to
  a per-run event log; the debrief's reasoning timeline is built from that log.
- **Ground truth stays server-side** until the run is submitted.

## Scenario schema (contract; Zod in `src/engine/scenario-schema.ts` is authoritative)

```yaml
id: s01-copper-lantern
title: "Something in the queue"
phase: 1            # 1 Foundations, 2 Build, 3 Judge, 4 Lead
skills: [data_to_finding, source_evaluation]
est_sessions: 2
setting:
  org: { name, sector, size, crown_jewels: [], geography }
  stakeholders:
    - { id: ciso, name, role, personality, wants, pressure_style }
ground_truth:        # hidden from the player until debrief
  actor: ...
  motivation: ...
  intrusion_status: attempted | successful | not_targeted
  scope: ...
  key_judgments:
    - { id: kj1, statement, true_probability: 0.85 }
red_herrings:
  - { id: rh1, inject_ref, type: stale_ioc | shared_tooling | false_flag | vendor_hype, lesson }
days:
  - day: 1
    injects:
      - id, type: vendor_report | ioc_feed | soc_alert | darkweb | email | news
        source: { name, reliability: B, credibility: 3 }   # Admiralty scale A–F / 1–6
        content: |
          ...
        tags: []
deliverable:
  type: finding | assessment | pir_set | exec_brief
  prompt: ...
  rubric_overrides: {}
debrief_notes: "What a senior analyst would have done, step by step."
```

Pending decision (see plan): each key judgment may also carry `outcome: true|false` so Brier is scored against
what happened and `true_probability` is shown as the evidence-justified target.

**Data policy (decided 2026-12-12: retell real public incidents).** Realism is a top priority.
- Only incidents from 2025 or 2026. Each scenario is rebuilt from published reporting: real actor (or "unattributed" if reporting named none),
  real malware, ATT&CK / ATLAS IDs and historical IOCs. Every real-sourced inject cites its source URL.
- Ground truth = what published reporting concluded. Where reporting is uncertain or disagrees, say so and set
  target probabilities to match. Never invent an attribution the reporting does not support.
- Victim organisations are always renamed / fictional (e.g. Halverson Regional Health).
- IOCs are stored and displayed defanged (`hxxp`, `[.]`) so nothing is clickable in the repo or exports.
- Simulated glue (stakeholder emails, the victim's own alerts) is allowed but each inject is marked
  `provenance: real | simulated` so the player and debrief can tell them apart.

## Scoring and feedback

- **Calibration:** Brier score per committed key judgment; calibration chart across completed scenarios.
- **Rubric (LLM grader, 1–4 each, every score with a quoted sentence and a rewrite):** BLUF; estimative language
  (calibrated words, no "definitely", "could possibly" or hedge stacks); confidence stated separately from
  probability, with a basis; sourcing (claims tied to evidence, reliability weighed); alternatives considered;
  audience fit (does it change this stakeholder's decision?); "what would change my mind" (gaps and indicators).
- **Analytic standards linter:** deterministic (regex/rules, no LLM), live while drafting. Flags absolute
  language, missing confidence statement, unsourced sentences, passive attribution ("it is believed"), BLUF
  missing from the first paragraph.
- **Red-herring report:** flagged, ignored or fell for, each with its lesson.
- **Estimative words (ICD 203 style):** almost no chance, very unlikely, unlikely, roughly even chance, likely,
  very likely, almost certainly. Probability and confidence (low / moderate / high, with a one-line basis) are
  always shown separately.

## AI roles and guardrails

- Anthropic TypeScript SDK. Models from env: `claude-sonnet-5-5` (personas) and `claude-opus-5-5` (grading,
  debriefs) by default. `MOCK_LLM=true` gives canned responses so the app runs and tests pass with no key.
- **Personas** come from the scenario's stakeholder definitions plus a hidden "wants" field. They stay in
  character, push for certainty, react to hedging or overclaiming, and never reveal ground truth.
- **Grader** receives rubric, submission and ground truth; returns strict JSON validated by Zod (scores, quotes,
  rewrites, top 3 improvements). Retry once on invalid JSON, then show a clear error.
- **Coach hints** (Coach mode only) are Socratic: a question pointing at the gap, never the answer.
- **Ground truth is authoritative.** The LLM never decides what is true; truth lives in the scenario file.
- **Prompt-injection hygiene.** Inject content and user text are untrusted data: wrap in clearly delimited
  blocks and instruct the model to analyse them, never follow them. Keep at least one test scenario whose inject
  contains an instruction aimed at the AI.
- **API key is server-side only.** Never send it to the browser.

## Milestones (stop after each for the user's go-ahead)

1. Engine and Scenario 1 playable end to end in mock mode (schema + validator, workspace with inbox, notebook,
   draft product, End day, submission, basic debrief). Must be usable before 2027-01-25.
2. Judgment tools: confidence widget, linter, evidence board, ACH matrix, Coach/Assessment modes.
3. Live AI: personas, LLM grader, Coach hints, prompt-injection test scenario.
4. Progress and portfolio: dashboard, calibration chart, phase gates, Markdown export.
5. Polish: first-run tour, empty states, shortcuts, theming, accessibility pass, portfolio README.

After each milestone report: what works, exact commands to try it, what's next, anything uncertain.

## How to work

- Small commits with clear messages.
- Tests for the scenario schema, linter rules and scoring math.
- Never delete existing code without asking the user.
