"use client";

import { useRef, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { Loading, PageHeader } from "@/components/ui";
import { BRIEFING, BUILD_REPORT } from "@/lib/curriculum";
import { awayLength, formatDay } from "@/lib/dates";

export default function SourcesPage() {
  const { ready, awayStart, setAwayStart, exportBackup, importBackup, reset, progress } = useProgress();
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const c = BUILD_REPORT.counts;
  const s = BRIEFING.sources;

  if (!ready) return <Loading />;

  const download = () => {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `threatramp-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ ok: true, text: "Backup downloaded." });
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      importBackup(await file.text());
      setMessage({ ok: true, text: `Restored progress from ${file.name}.` });
    } catch (err) {
      setMessage({ ok: false, text: `Could not restore: ${(err as Error).message} Nothing was changed.` });
    }
    if (fileInput.current) fileInput.current.value = "";
  };

  const feeds = [
    {
      name: "CISA Known Exploited Vulnerabilities",
      detail: `Catalogue version ${s.kev.catalog_version}. ${c.kev_items} entries added since ${formatDay(
        BRIEFING.coverage_start
      )}, out of ${BRIEFING.kev_total_entries.toLocaleString("en")} in the full catalogue.`,
      used: "Vulnerability name, vendor, product, date added, description, ransomware flag, required action, deadline and CWE.",
      href: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog",
    },
    {
      name: "FIRST EPSS",
      detail: `Scores dated ${formatDay(s.epss.score_date)}. EPSS changes daily, so a score here is a snapshot, not a constant.`,
      used: "Exploitation probability and percentile for every KEV entry and every CVE used in a lab or drill.",
      href: "https://www.first.org/epss/",
    },
    {
      name: "MITRE ATT&CK Enterprise",
      detail: `Version ${s.attack.version}. ${c.attack_items} techniques, software entries, groups and campaigns created since ${formatDay(
        BRIEFING.coverage_start
      )}; ${BRIEFING.attack_technique_count} active techniques used to validate IDs.`,
      used: "Name, creation date, description, tactics, platforms and aliases.",
      href: "https://attack.mitre.org/resources/versions/",
    },
  ];

  return (
    <>
      <PageHeader title="Sources and settings">
        What in this app is real feed data, what was written as training material, and what is
        checked. Your settings and backup are at the bottom.
      </PageHeader>

      <div className="space-y-14">
        <section aria-labelledby="feeds-title">
          <h2 id="feeds-title" className="text-xl font-semibold">
            Feed data, fetched {formatDay(BRIEFING.fetched_on)}
          </h2>
          <p className="mt-2 max-w-prose text-dim">
            The briefing is copied from three public feeds and nothing else. No entry is written,
            summarised or re-dated by hand or by a language model.
          </p>
          <ul className="mt-5 border-t border-ink">
            {feeds.map((f) => (
              <li key={f.name} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 md:grid-cols-[16rem_minmax(0,1fr)]">
                <a href={f.href} target="_blank" rel="noreferrer" className="lnk self-start font-medium">
                  {f.name}
                </a>
                <div className="text-sm">
                  <p>{f.detail}</p>
                  <p className="mt-1 text-dim">Used for: {f.used}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-prose text-sm text-dim">
            Two things are added on top of the feeds, and both are mechanical: a theme, from
            keywords in the vendor and product name, and a reading order, from ransomware use,
            EPSS and theme. A theme can be wrong for an unusual product; the feed fields never are.
          </p>
        </section>

        <section aria-labelledby="authored-title">
          <h2 id="authored-title" className="text-xl font-semibold">
            Training material, written by hand
          </h2>
          <div className="mt-2 max-w-prose space-y-3 text-dim">
            <p>
              The {c.sigma_labs + c.yara_labs} detection labs, {c.pivot_labs} pivot labs,{" "}
              {c.triage_drills} triage drills and {c.study_notes} study notes are authored
              exercises. Their log lines, file samples, domains and addresses are synthetic and use
              reserved ranges. They are modelled on real tradecraft, but they are teaching
              scenarios, not incident reports, and they are labelled as such wherever they appear.
            </p>
            <p>
              Treat a study note as a prompt to recall and verify, not as a citation. Where an
              exercise shows a KEV status or EPSS score, that value is filled in from the feeds
              above at build time.
            </p>
            <p>
              The rule graders support the common core of Sigma and YARA, not the whole languages.
              When a rule uses something they cannot grade, they say so instead of guessing.
            </p>
          </div>
        </section>

        <section aria-labelledby="checks-title">
          <h2 id="checks-title" className="text-xl font-semibold">
            Checked on every build
          </h2>
          <ul className="mt-5 border-t border-ink">
            {BUILD_REPORT.checks.map((check) => (
              <li key={check.gate} className="grid gap-x-8 gap-y-1 border-b border-rule py-4 md:grid-cols-[16rem_minmax(0,1fr)]">
                <p className="flex items-start gap-2 font-medium">
                  {check.passed ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-clear" aria-label="Passed" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-alarm" aria-label="Failed" />
                  )}
                  {check.gate}
                </p>
                <div className="text-sm">
                  <p>{check.what}</p>
                  <p className="ref mt-1 text-dim">
                    {check.checked_count} checked, {check.failure_count} failed
                  </p>
                  {check.errors.slice(0, 5).map((e) => (
                    <p key={e} className="ref mt-1 text-alarm">
                      {e}
                    </p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 max-w-prose text-sm text-dim">
            These checks prove the app agrees with the feeds and that every lab can be solved.
            They cannot prove an authored scenario is a fair picture of a real intrusion.
          </p>
        </section>

        <section aria-labelledby="settings-title" id="settings" className="scroll-mt-24">
          <h2 id="settings-title" className="text-xl font-semibold">
            Your settings
          </h2>

          <div className="mt-5 grid gap-8 md:grid-cols-2">
            <div className="sheet p-5">
              <label htmlFor="away-start" className="block font-medium">
                Away since
              </label>
              <p className="mt-1 text-sm text-dim">
                The briefing and plan cover everything from this date:{" "}
                {awayLength(awayStart, BRIEFING.coverage_end)}.
              </p>
              <input
                id="away-start"
                type="date"
                className="field ref mt-3"
                value={awayStart}
                min={BRIEFING.coverage_start}
                max={BRIEFING.coverage_end}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v >= BRIEFING.coverage_start && v <= BRIEFING.coverage_end) setAwayStart(v);
                }}
              />
            </div>

            <div className="sheet p-5">
              <p className="font-medium">Backup</p>
              <p className="mt-1 text-sm text-dim">
                Progress lives only in this browser: {progress.caughtUp.length} entries caught up,{" "}
                {Object.keys(progress.cards).length} cards reviewed. Download a backup to move it
                or keep it safe.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn" onClick={download}>
                  Download backup
                </button>
                <button type="button" className="btn" onClick={() => fileInput.current?.click()}>
                  Restore from backup
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept="application/json,.json"
                  className="sr-only"
                  aria-label="Backup file to restore"
                  onChange={(e) => restore(e.target.files?.[0])}
                />
              </div>
              {message && (
                <p role="status" className={`mt-3 text-sm ${message.ok ? "text-clear" : "text-alarm"}`}>
                  {message.text}
                </p>
              )}
            </div>
          </div>

          <div className="mt-8 border-t border-rule pt-5">
            {!confirmReset ? (
              <button type="button" className="btn btn-quiet text-alarm" onClick={() => setConfirmReset(true)}>
                Erase all progress
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3" role="alertdialog" aria-label="Confirm erase">
                <p className="text-sm">
                  This erases your plan progress, review history and saved rules in this browser.
                </p>
                <button
                  type="button"
                  className="btn border-alarm bg-alarm text-sheet"
                  onClick={() => {
                    reset();
                    setConfirmReset(false);
                    setMessage({ ok: true, text: "Progress erased." });
                  }}
                >
                  Erase all progress
                </button>
                <button type="button" className="btn" onClick={() => setConfirmReset(false)}>
                  Keep my progress
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
