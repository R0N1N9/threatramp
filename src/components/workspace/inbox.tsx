"use client";
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { SourceBadge } from "./source-badge";
import { Tag, type Tone } from "@/components/ui/tag";
import type { Workspace } from "@/server/runs";

type Inject = Workspace["injects"][number];

/** Short coloured codes so the queue can be scanned by source type, rootkit-style. */
const TYPE_TAG: Record<string, { code: string; tone: Tone }> = {
  vendor_report: { code: "RPT", tone: "blue" }, ioc_feed: { code: "IOC", tone: "green" }, soc_alert: { code: "SOC", tone: "red" },
  darkweb: { code: "DRK", tone: "purple" }, email: { code: "MAIL", tone: "yellow" }, news: { code: "NEWS", tone: "muted" },
  advisory: { code: "GOV", tone: "accent" },
};

const TYPE_LABEL: Record<string, string> = {
  vendor_report: "Vendor report", ioc_feed: "IOC feed", soc_alert: "SOC alert",
  darkweb: "Dark web", email: "Email", news: "News", advisory: "Gov advisory",
};

export function Inbox({ injects, dates, selected, onSelect, currentDay }: {
  injects: Inject[];
  currentDay: number;
  dates: { day: number; date: string }[];
  selected: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [filter, setFilter] = useState<string | null>(null);
  const types = useMemo(() => [...new Set(injects.map((i) => i.type))], [injects]);
  const shown = filter ? injects.filter((i) => i.type === filter) : injects;
  const days = [...new Set(shown.map((i) => i.day))];
  const unread = injects.filter((i) => !i.read).length;

  return (
    <nav aria-label="Inbox" data-tour="inbox" className="flex h-full flex-col">
      <div className="border-b border-border px-3 py-2">
        <div className="flex items-center justify-between">
          <h2 className="eyebrow !text-text">Inbox</h2>
          <span className="font-mono text-xs text-muted">{unread} unread</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Filter by source type">
          <FilterChip active={filter === null} onClick={() => setFilter(null)}>All</FilterChip>
          {types.map((t) => (
            <FilterChip key={t} active={filter === t} onClick={() => setFilter(filter === t ? null : t)}>
              {TYPE_LABEL[t] ?? t}
            </FilterChip>
          ))}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <button
          onClick={() => onSelect(null)}
          aria-current={selected === null ? "true" : undefined}
          className={cn("block w-full border-b border-border px-3 py-2 text-left text-sm cursor-pointer hover:bg-panel-2", selected === null && "bg-panel-2")}
        >
          <span className="font-medium">Scenario brief</span>
          <span className="block text-xs text-muted">Organisation, stakeholders, PIRs</span>
        </button>
        {days.map((d) => (
          <section key={d} aria-label={`Sim day ${d}`}>
            <h3 className="sticky top-0 bg-panel eyebrow px-3 py-1.5">
              Day {d} · {dates.find((x) => x.day === d)?.date}
            </h3>
            <ul>
              {shown.filter((i) => i.day === d).map((i, idx) => (
                <motion.li
                  key={i.id}
                  // Today's injects slide in one after another, like mail arriving.
                  initial={d === currentDay ? { opacity: 0, x: -16 } : false}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: d === currentDay ? 0.5 + idx * 0.12 : 0, type: "spring", stiffness: 260, damping: 24 }}
                >
                  <button
                    onClick={() => onSelect(i.id)}
                    aria-current={selected === i.id ? "true" : undefined}
                    className={cn(
                      "flex w-full gap-2 border-b border-border px-3 py-2 text-left cursor-pointer hover:bg-panel-2",
                      selected === i.id && "bg-panel-2",
                    )}
                  >
                    <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", i.read ? "bg-transparent" : "bg-accent")} />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block truncate text-sm", !i.read && "font-semibold")}>
                        {!i.read && <span className="sr-only">Unread: </span>}
                        {i.title}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
                        <Tag tone={TYPE_TAG[i.type]?.tone ?? "muted"} title={TYPE_LABEL[i.type]}>
                          <span aria-hidden>{TYPE_TAG[i.type]?.code ?? i.type}</span>
                          <span className="sr-only">{TYPE_LABEL[i.type]}</span>
                        </Tag>
                        <SourceBadge reliability={i.source.reliability} credibility={i.source.credibility} />
                        {i.flagged && <span className="text-warn">⚑ flagged</span>}
                      </span>
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn("border px-2 py-0.5 font-mono text-[0.6875rem] uppercase tracking-wider cursor-pointer", active ? "border-accent text-accent" : "border-border text-muted hover:text-text")}
    >
      {children}
    </button>
  );
}
