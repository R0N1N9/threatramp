"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Code2, Network, ShieldAlert } from "lucide-react";
import { DetectionLabWorkbench } from "@/components/labs/DetectionLabWorkbench";
import { PivotLabWorkbench } from "@/components/labs/PivotLabWorkbench";
import { TriageLabWorkbench } from "@/components/labs/TriageLabWorkbench";

type LabTab = "detection" | "pivot" | "triage";

function LabsInner() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<LabTab>("detection");

  useEffect(() => {
    const param = searchParams.get("tab");
    if (param === "detection" || param === "pivot" || param === "triage") {
      setTab(param);
    }
  }, [searchParams]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-emerald-400 uppercase tracking-wider">
            Deterministic In-Browser Lab Grading
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            Hands-On Threat Research Lab Workbench
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Rebuild operational muscle memory across Sigma/YARA rule engineering, infrastructure
            pivoting with decoy hygiene, and timed 5-minute standup triage.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-panel border border-borderSubtle p-1 rounded-lg">
          <button
            type="button"
            onClick={() => setTab("detection")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              tab === "detection"
                ? "bg-cyan-500/20 text-cyan-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Sigma / YARA (12)
          </button>
          <button
            type="button"
            onClick={() => setTab("pivot")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              tab === "pivot"
                ? "bg-indigo-500/20 text-indigo-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            Infra Pivot (8)
          </button>
          <button
            type="button"
            onClick={() => setTab("triage")}
            className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
              tab === "triage"
                ? "bg-rose-500/20 text-rose-300"
                : "text-slate-400 hover:text-white"
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Triage Drills (6)
          </button>
        </div>
      </div>

      {tab === "detection" && <DetectionLabWorkbench />}
      {tab === "pivot" && <PivotLabWorkbench />}
      {tab === "triage" && <TriageLabWorkbench />}
    </div>
  );
}

export default function LabsPage() {
  return (
    <Suspense
      fallback={
        <div className="text-xs font-mono text-slate-400 p-6">
          Loading interactive workbench...
        </div>
      }
    >
      <LabsInner />
    </Suspense>
  );
}
