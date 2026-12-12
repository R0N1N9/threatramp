"use client";

import React, { useMemo, useState } from "react";
import {
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Filter,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { TIMELINE } from "@/lib/curriculum";
import type { TimelineCategory } from "@/lib/types";
import { useProgress } from "@/components/ProgressProvider";

const CATEGORY_OPTIONS: Array<{ value: "all" | TimelineCategory; label: string }> = [
  { value: "all", label: "All Themes" },
  { value: "edge_vpn", label: "Edge / VPN" },
  { value: "ransomware_extortion", label: "Ransomware / Extortion" },
  { value: "infostealers_loaders", label: "Infostealers / Loaders" },
  { value: "cloud_identity", label: "Cloud / Identity" },
  { value: "web_framework", label: "Web Frameworks" },
  { value: "os_kernel", label: "OS / Browser" },
  { value: "attack_update", label: "New ATT&CK Techniques" },
];

const CATEGORY_BADGE: Record<TimelineCategory, string> = {
  edge_vpn: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  ransomware_extortion: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  infostealers_loaders: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  cloud_identity: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  web_framework: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
  os_kernel: "bg-purple-500/15 text-purple-300 border-purple-500/30",
  attack_update: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

export default function TimelinePage() {
  const { progress, toggleCaughtUp, toggleQueueReview } = useProgress();
  const [category, setCategory] = useState<"all" | TimelineCategory>("all");
  const [query, setQuery] = useState("");
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(0); // 0 = All 14 months

  const months = useMemo(() => {
    const uniq = Array.from(
      new Set(TIMELINE.events.map((e) => e.date_utc.slice(0, 7)))
    ).sort();
    return ["ALL", ...uniq];
  }, []);

  const activeMonth = months[selectedMonthIdx] ?? "ALL";

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TIMELINE.events.filter((ev) => {
      if (category !== "all" && ev.category !== category) return false;
      if (activeMonth !== "ALL" && !ev.date_utc.startsWith(activeMonth)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        ev.title,
        ev.summary,
        ev.vendor || "",
        ev.product || "",
        ...ev.cve_ids,
        ...ev.attack_ids,
        ...ev.malware_families,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [category, query, activeMonth]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-cyan-400 uppercase tracking-wider">
            14-Month Rolling Threat History · {TIMELINE.window_start_utc} →{" "}
            {TIMELINE.window_end_utc}
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">
            Interactive 14-Month Threat Delta Timeline
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Scrub month-by-month through verified CISA KEVs, FIRST EPSS surges, MITRE ATT&CK
            updates, abuse.ch malware shifts, and public advisories.
          </p>
        </div>

        <div className="text-xs font-mono bg-panel border border-borderSubtle rounded-lg px-3.5 py-2 text-slate-300">
          Caught Up:{" "}
          <span className="text-emerald-400 font-semibold">
            {progress.caughtUpEvents.length}
          </span>{" "}
          / {TIMELINE.events.length} · Queued to Deck:{" "}
          <span className="text-amber-300 font-semibold">
            {progress.queuedReviewEvents.length}
          </span>
        </div>
      </div>

      {/* Month Scrubber */}
      <section className="rounded-xl border border-borderSubtle bg-panel p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-slate-300 flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            Month Scrubber:
            <span className="text-cyan-300 font-semibold ml-1">
              {activeMonth === "ALL" ? "All 14 Months" : activeMonth}
            </span>
          </span>
          <span className="text-slate-400">
            Showing {filteredEvents.length} of {TIMELINE.events.length} verified events
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={months.length - 1}
          value={selectedMonthIdx}
          onChange={(e) => setSelectedMonthIdx(Number(e.target.value))}
          className="w-full accent-cyan-400 cursor-pointer"
        />

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {months.map((m, idx) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelectedMonthIdx(idx)}
              className={`px-2 py-1 rounded text-[11px] font-mono whitespace-nowrap border transition-colors ${
                selectedMonthIdx === idx
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/50"
                  : "bg-obsidian text-slate-400 border-borderSubtle hover:text-white"
              }`}
            >
              {m === "ALL" ? "All 14M" : m}
            </button>
          ))}
        </div>
      </section>

      {/* Filters & Search */}
      <section className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
          {CATEGORY_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setCategory(opt.value)}
              className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                category === opt.value
                  ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/40"
                  : "bg-panel text-slate-300 border-borderSubtle hover:text-white"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search CVE, vendor, T1190, Lumma..."
            className="w-full bg-panel border border-borderSubtle rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </section>

      {/* Event Cards */}
      <section className="space-y-3">
        {filteredEvents.length === 0 ? (
          <div className="rounded-xl border border-borderSubtle bg-panel p-8 text-center text-sm text-slate-400">
            No threat events match the selected month and filter.
          </div>
        ) : (
          filteredEvents.map((ev) => {
            const caughtUp = progress.caughtUpEvents.includes(ev.id);
            const queued = progress.queuedReviewEvents.includes(ev.id);
            return (
              <article
                key={ev.id}
                className={`rounded-xl border p-4 transition-colors ${
                  caughtUp
                    ? "bg-panel/50 border-emerald-500/30"
                    : "bg-panel border-borderSubtle hover:border-slate-600"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="text-cyan-300 font-semibold">{ev.date_utc}</span>
                      <span
                        className={`px-2 py-0.5 rounded border ${CATEGORY_BADGE[ev.category]}`}
                      >
                        {ev.category.replace("_", " ")}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                        {ev.source_type}
                      </span>
                      {ev.epss_score != null && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                          EPSS {(ev.epss_score * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-white">{ev.title}</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{ev.summary}</p>
                    <p className="text-xs text-cyan-200/90 bg-cyan-950/30 border border-cyan-500/20 rounded-md px-2.5 py-1.5">
                      <span className="font-mono text-cyan-400 mr-1.5">WHY IT MATTERS:</span>
                      {ev.why_it_matters}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-mono">
                      {ev.cve_ids.map((cve) => (
                        <span
                          key={cve}
                          className="px-1.5 py-0.5 rounded bg-slate-800 text-rose-300"
                        >
                          {cve}
                        </span>
                      ))}
                      {ev.attack_ids.map((tid) => (
                        <span
                          key={tid}
                          className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300"
                        >
                          {tid}
                        </span>
                      ))}
                      {ev.malware_families.map((fam) => (
                        <span
                          key={fam}
                          className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-300"
                        >
                          {fam}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleCaughtUp(ev.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                        caughtUp
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                          : "bg-obsidian text-slate-300 border-borderSubtle hover:text-white"
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {caughtUp ? "Caught Up" : "Mark Caught Up"}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleQueueReview(ev.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                        queued
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "bg-obsidian text-slate-300 border-borderSubtle hover:text-white"
                      }`}
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      {queued ? "In Review Deck" : "Send to Deck"}
                    </button>

                    <a
                      href={ev.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 flex items-center gap-1 mt-1"
                    >
                      Primary Source
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {progress.xrayMode && (
                  <div className="mt-3 pt-2.5 border-t border-amber-500/20 text-[11px] font-mono text-amber-200/90 flex flex-wrap gap-x-4 gap-y-1">
                    <span>[X-RAY] id={ev.id}</span>
                    <span>gate1=IN_WINDOW_CANONICAL</span>
                    <span>gate4=HTTPS_ALLOWLISTED</span>
                    <span className="truncate max-w-md">url={ev.source_url}</span>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
