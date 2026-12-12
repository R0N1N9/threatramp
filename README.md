# ThreatRamp

A personal 14-day plan for a threat researcher coming back to the desk after time away.
You tell it when you stepped away; it shows what was added to CISA KEV and MITRE ATT&CK
since then, then takes you through pivoting, detection-rule and triage practice, with
spaced review so it sticks. About 45 minutes a day.

It is a static site. No accounts, no API keys, no server. Progress stays in your browser
and can be downloaded as a backup file.

## What is real and what is written

| | Where it comes from | How far to trust it |
| --- | --- | --- |
| Briefing | Copied from three public feeds: CISA KEV, FIRST EPSS, MITRE ATT&CK | As far as you trust those feeds. Nothing is written, summarised or re-dated by hand. |
| Themes and reading order | Keyword sort on vendor and product; ranking by ransomware use, EPSS and theme | Mechanical. A theme can be wrong for an unusual product. |
| Labs, drills, study notes | Written by hand as training scenarios with synthetic samples | They are exercises, not incident reports. The app labels them as such. KEV status and EPSS shown on a drill are filled in from the feeds at build time. |

The in-app **Sources** page shows the same thing with the feed versions and dates of the
build you are looking at.

## How it fits together

```text
backend/ingest/feeds.py        fetch the three feeds -> curriculum/feeds/snapshot.json
backend/briefing.py            snapshot -> briefing items (theme + reading order)
backend/curriculum_*.py        the authored labs, drills and study notes
backend/core/verifier.py       build checks
backend/core/evaluators.py     Sigma and YARA graders (reference implementation)
backend/build_curriculum.py    snapshot + authored content -> curriculum/*.json, runs every check
frontend/                      Next.js static site; reads ../curriculum at build time
frontend/src/lib/evaluators.ts the same graders, running in the browser
```

### Checks run on every build

1. **Feed consistency.** Briefing items equal the feed records they came from. Every CVE,
   KEV flag, EPSS score and ATT&CK ID used in a lab, drill or study note matches the
   snapshot; revoked or non-existent technique IDs fail the build.
2. **Detection labs.** Each reference rule catches every malicious sample with no false
   positives, the starter rule does not pass, and no single clause of a Sigma reference
   passes on its own.
3. **Pivot labs.** Every malicious node is reachable from the starting indicator, every
   lab has a benign decoy, and node flags agree with the answer key.
4. **Source links.** HTTPS, a known primary-source domain, and a specific page rather
   than a homepage. Links are not fetched.
5. **Triage drills** and **review scheduler** sanity checks.

The browser graders are tested against the Python graders on 114 rules
(`curriculum/labs/grader_vectors.json`), so a rule gets the same grade in both.

What the checks cannot do: tell you whether an authored scenario is a fair picture of a
real intrusion.

### Grader limits

The graders cover the common core, not the full languages. Sigma: field matching with
`contains`, `startswith`, `endswith`, `all`, `re`, `cidr`, wildcards, keyword lists and
boolean conditions with `1 of` / `all of`. YARA: text strings (`ascii`, `wide`, `nocase`,
`fullword`), hex strings with wildcards and jumps, regex strings, `filesize`, `uint16`,
string counts and `of` quantifiers. Anything else is reported as unsupported rather than
silently mis-graded.

## Run it locally

```bash
python3 -m venv .venv
```

```bash
.venv/bin/pip install -r backend/requirements.txt
```

```bash
.venv/bin/pytest -q
```

```bash
cd frontend && npm ci && npm test && npm run dev
```

## Refresh the feed data

```bash
.venv/bin/python -m backend.ingest.feeds
```

```bash
.venv/bin/python -m backend.build_curriculum
```

The first command rewrites `curriculum/feeds/snapshot.json` from the live feeds and fails
if any feed cannot be fetched or looks truncated. The second rebuilds the app data and
fails if any check fails. Commit both results. To compare the committed snapshot with the
live feeds without changing anything:

```bash
.venv/bin/python -m backend.ingest.feeds --check
```

The snapshot keeps two years of records, so the app can cover a gap of up to two years.

## Deploy to GitHub Pages

1. In the repository, set **Settings → Pages → Source** to **GitHub Actions**.
2. Push to `main`. The *Refresh feeds and deploy* workflow publishes the committed
   snapshot. It also runs every Monday and on demand, fetching fresh feeds first.

A scheduled run that cannot fetch a feed, or that fails a check, fails outright and leaves
the live site untouched. It never falls back to older data silently. Scheduled runs deploy
fresh data without committing it; run the refresh commands above when you want the
repository's snapshot updated too.

## Scope

Defensive only: public vulnerability and technique data, detection writing, infrastructure
analysis and triage. No exploit code.
