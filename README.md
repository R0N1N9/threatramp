# ThreatRamp CTI analyst simulator (in development)

This branch is building ThreatRamp as a CTI analyst simulator: scenario-based practice in judgment under
uncertainty, calibrated estimative language and briefing. See `CLAUDE.md` for the design.

```bash
npm install
npm run dev               # http://localhost:3000
npm test                  # unit tests
npm run scenarios:check   # validate every scenario file
npx playwright install chromium && npm run test:e2e   # one end-to-end run of Scenario 1
```

The earlier "14-month accelerator" app documented below lives in `frontend/` and `backend/` and is untouched.

---

# ThreatRamp — 14-Month Return-to-Desk Threat Researcher Accelerator

A personal, **\$0/month**, zero-hallucination, deterministically verified **Threat Researcher Return-to-Work Workbench** designed to close the exact last **14 months of real threat-landscape delta** and rebuild senior hands-on muscle memory in 14 days (~45 min/day).

- **Zero LLM API Keys · \$0/Month Static Hosting** — Deploys directly to **GitHub Pages** (`output: 'export'`).
- **Privacy-First Local State** — All progress, lab completions, and FSRS-4.5 memory states live in `localStorage` with 1-click JSON backup & restore.
- **Strict Defensive Scope** — Exclusively public-domain defensive threat data and defensive hunting/detection labs. Zero offensive exploit generation.

---

## Architecture & Deterministic Pipeline

```mermaid
flowchart LR
    subgraph Ingest["1. 14-Month Threat Delta Ingestion (Python)"]
        KEV["CISA KEV + FIRST EPSS"]
        ATK["MITRE ATT&CK STIX 2.1"]
        AB["abuse.ch Malware / C2"]
        ADV["CISA / DFIR / Talos / Unit 42 / SANS"]
    end

    subgraph Verify["2. 4-Gate Deterministic Verifier"]
        G1["Gate 1: Date-Window & Canonical IDs"]
        G2["Gate 2: Sigma/YARA 100% TP / 0% FP"]
        G3["Gate 3: Pivot Graph & Decoy Hygiene"]
        G4["Gate 4: Official HTTPS Provenance"]
    end

    subgraph Data["3. Git-Versioned Curriculum"]
        CUR["curriculum/*.json + labs/ + decks/"]
    end

    subgraph UI["4. $0/mo Static Next.js Cockpit (GitHub Pages)"]
        MP["14-Day Mission Planner"]
        TL["14-Month Delta Timeline"]
        LAB["In-Browser Sigma / YARA / Pivot / Triage Labs"]
        FSRS["FSRS-4.5 Spaced Repetition Deck"]
        BM["/benchmarks & X-Ray Mode"]
    end

    KEV & ATK & AB & ADV --> G1 --> G4 --> CUR
    G2 & G3 --> CUR
    CUR --> MP & TL & LAB & FSRS & BM
```

---

## Preloaded Curriculum & Offline Eval Results

Verified deterministically on every PR via `pytest` and `python -m evals.run_benchmarks --offline`:

| Verification Check | Scope | Result |
| --- | --- | --- |
| **Gate 1 — Historical Date-Window & Canonical ID** | 33 14-month timeline events (CISA KEV, ATT&CK, abuse.ch, advisories) | **PASS (33/33, 0 failures)** |
| **Gate 2 — Lab Solvability & Non-Triviality** | 12 Detection Labs (6 Sigma + 6 YARA): 100% TP catch, 0% benign FP, naive-rule rejection | **PASS (12/12, 0 failures)** |
| **Gate 3 — Pivot-Lab Ground-Truth & Decoy Hygiene** | 8 Infrastructure Pivot Labs (reachable paths + CDN/DNS/RFC1918 decoys) | **PASS (8/8, 0 failures)** |
| **Gate 4 — Primary Source Provenance** | 97 items (33 timeline events + 64 FSRS cards) verified against allowlisted HTTPS domains | **PASS (97/97, 0 failures)** |
| **Timed Morning Standup Triage Rubric** | 6 Timed 5-minute drills (36 mixed KEV/EPSS/decoy alerts) | **PASS (6/6)** |
| **FSRS-4.5 Scheduler Determinism** | 5 invariants (reproducibility, monotonic stability/intervals, lapse decay, retrievability) | **PASS (5/5)** |

---

## Repository Structure

```text
threatramp/
├── backend/
│   ├── core/
│   │   ├── models.py          # Typed IR (TimelineEvent, SigmaLab, YaraLab, PivotLab, TriageDrill, FSRSCard)
│   │   ├── evaluators.py      # Deterministic Sigma & YARA evaluators (mirrored in frontend TypeScript)
│   │   ├── fsrs.py            # Deterministic FSRS-4.5 scheduler math
│   │   └── verifier.py        # 4-Gate Deterministic Verifier
│   ├── ingest/                # Async rate-limit-safe connectors (KEV/EPSS, ATT&CK STIX, abuse.ch, RSS)
│   ├── build_curriculum.py    # Generates pre-verified curriculum JSON packs
│   └── tests/                 # Full pytest unit & verifier suite
├── curriculum/                # Git-versioned 14-month delta, 26 hands-on labs, 64 FSRS cards, benchmarks report
├── evals/
│   └── run_benchmarks.py      # Offline-safe verification & benchmark harness
├── frontend/                  # Next.js (output: 'export') TypeScript + Tailwind dark-mode cockpit
└── .github/workflows/
    ├── ci.yml                 # PR gate: pytest + offline benchmarks + static Next.js build
    └── refresh-delta.yml      # Weekly Monday 06:00 UTC cron + GitHub Pages auto-deploy
```

---

## 2-Step \$0/Month GitHub Pages Deployment

1. **Enable GitHub Pages** in your repository: go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
2. **Run the workflow**: push to `main` (or manually trigger **Actions → Weekly 14-Month Delta Refresh & GitHub Pages Deploy → Run workflow**). Every Monday at `06:00 UTC`, ThreatRamp refreshes the rolling 14-month threat delta, runs all 4 verification gates, and redeploys your static cockpit to `https://<your-username>.github.io/<repo-name>/`.

---

## Local Development

```bash
# 1. Backend tests & offline verification benchmarks
python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt
.venv/bin/pytest -v
.venv/bin/python -m evals.run_benchmarks --offline

# 2. Frontend workbench (dev or static export)
cd frontend
npm ci
npm run dev       # http://localhost:3000
npm run build     # Static export to frontend/out/
```
