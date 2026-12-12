"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { DetectionWorkbench } from "@/components/labs/DetectionWorkbench";
import { PivotWorkbench } from "@/components/labs/PivotWorkbench";
import { TriageWorkbench } from "@/components/labs/TriageWorkbench";
import { useProgress } from "@/components/ProgressProvider";
import { Loading, PageHeader } from "@/components/ui";
import { PASS_MARK, PIVOT_LABS, SIGMA_LABS, TRIAGE_DRILLS, YARA_LABS } from "@/lib/curriculum";

type Tab = "pivot" | "detection" | "triage";

function PracticeView() {
  const params = useSearchParams();
  const { progress, today } = useProgress();
  const [tab, setTab] = useState<Tab>("pivot");
  const lab = params.get("lab");

  useEffect(() => {
    const t = params.get("tab");
    if (t === "pivot" || t === "detection" || t === "triage") setTab(t);
    else setTab(today >= 12 ? "triage" : today >= 8 ? "detection" : "pivot");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const tabs: Array<{ key: Tab; label: string; done: number; total: number }> = [
    { key: "pivot", label: "Pivot", done: progress.pivotDone.length, total: PIVOT_LABS.length },
    {
      key: "detection",
      label: "Detect",
      done: progress.sigmaDone.length + progress.yaraDone.length,
      total: SIGMA_LABS.length + YARA_LABS.length,
    },
    {
      key: "triage",
      label: "Triage",
      done: TRIAGE_DRILLS.filter((d) => (progress.triageScores[d.id] ?? 0) >= PASS_MARK).length,
      total: TRIAGE_DRILLS.length,
    },
  ];

  return (
    <>
      <PageHeader title="Practice">
        Three skills, in the order the plan uses them: follow infrastructure from one indicator,
        write detection rules that hold up against benign samples, and triage a morning of alerts
        against the clock. Everything is marked in your browser.
      </PageHeader>

      <div role="tablist" aria-label="Practice type" className="mb-8 flex gap-1 border-b border-rule">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab === t.key ? "border-ink font-semibold" : "border-transparent text-dim hover:text-ink"
            }`}
          >
            {t.label}{" "}
            <span className="ref text-xs font-normal text-dim">
              {t.done}/{t.total}
            </span>
          </button>
        ))}
      </div>

      {tab === "pivot" && <PivotWorkbench initialLabId={lab} />}
      {tab === "detection" && <DetectionWorkbench initialLabId={lab} />}
      {tab === "triage" && <TriageWorkbench initialLabId={lab} />}
    </>
  );
}

export default function PracticePage() {
  const { ready } = useProgress();
  if (!ready) return <Loading />;
  return (
    <Suspense fallback={<Loading />}>
      <PracticeView />
    </Suspense>
  );
}
