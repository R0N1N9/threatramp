"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ExternalLink, Search, X } from "lucide-react";
import { useProgress } from "@/components/ProgressProvider";
import { Loading, Origin, PageHeader, Tick } from "@/components/ui";
import { BRIEFING, THEME_LABELS, THEME_ORDER, epssPct, itemRef } from "@/lib/curriculum";
import { formatDay, formatMonth, monthsBetween } from "@/lib/dates";
import { shortList } from "@/lib/plan";
import type { BriefingItem, BriefingTheme } from "@/lib/types";

const PAGE = 50;
const KIND_LABEL = { kev: "", technique: "Technique", software: "Software", group: "Group", campaign: "Campaign" };
const cap = (s: string) => s.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

function Flags({ item }: { item: BriefingItem }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {item.ransomware && (
        <span className="inline-flex items-center gap-1.5 font-medium text-alarm">
          <span className="h-1.5 w-1.5 rounded-full bg-alarm" aria-hidden />
          Ransomware
        </span>
      )}
      {item.epss != null && item.epss >= 0.5 && (
        <span className="ref text-ink">EPSS {epssPct(item.epss)}</span>
      )}
      {item.kind !== "kev" && <span className="text-dim">{KIND_LABEL[item.kind]}</span>}
    </span>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="label">{term}</dt>
      <dd className="mt-0.5 text-sm">{children}</dd>
    </div>
  );
}

function Details({ item }: { item: BriefingItem }) {
  const { progress, setCaughtUp, toggleReview } = useProgress();
  const caught = progress.caughtUp.includes(item.id);
  const queued = progress.reviewQueue.includes(item.id);
  return (
    <div className="pb-6 pl-8 pr-2 md:pl-[8.25rem]">
      <p className="max-w-prose">{item.summary}</p>
      <dl className="mt-4 grid max-w-3xl grid-cols-2 gap-x-8 gap-y-3 md:grid-cols-3">
        {item.kind === "kev" ? (
          <>
            <Fact term="Product">
              {item.vendor} {item.product}
            </Fact>
            <Fact term="Added to KEV">{formatDay(item.date)}</Fact>
            {item.due_date && <Fact term="Federal patch deadline">{formatDay(item.due_date)}</Fact>}
            <Fact term="Ransomware use">{item.ransomware ? "Known" : "Not known"}</Fact>
            {item.epss != null && (
              <Fact term="EPSS, chance of exploitation in 30 days">
                <span className="ref">{(item.epss * 100).toFixed(1)}%</span>
                {item.epss_percentile != null && (
                  <span className="text-dim">
                    {" "}
                    (higher than {Math.floor(item.epss_percentile * 100)}% of CVEs)
                  </span>
                )}
              </Fact>
            )}
            {item.cwes && item.cwes.length > 0 && (
              <Fact term="Weakness">
                <span className="ref">{item.cwes.join(", ")}</span>
              </Fact>
            )}
          </>
        ) : (
          <>
            <Fact term="Added to ATT&CK">{formatDay(item.date)}</Fact>
            {item.tactics && item.tactics.length > 0 && (
              <Fact term="Tactic">{item.tactics.map(cap).join(", ")}</Fact>
            )}
            {item.platforms && item.platforms.length > 0 && (
              <Fact term="Platforms">{item.platforms.join(", ")}</Fact>
            )}
            {item.aliases && item.aliases.length > 0 && (
              <Fact term="Also known as">{item.aliases.join(", ")}</Fact>
            )}
            {item.first_seen && (
              <Fact term="Activity observed">
                {formatDay(item.first_seen)}
                {item.last_seen ? ` to ${formatDay(item.last_seen)}` : ""}
              </Fact>
            )}
          </>
        )}
      </dl>
      {item.required_action && (
        <p className="mt-4 max-w-prose text-sm text-dim">
          <span className="font-medium text-ink">CISA required action: </span>
          {item.required_action}
        </p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`btn ${caught ? "btn-on" : "btn-primary"}`}
          aria-pressed={caught}
          onClick={() => setCaughtUp([item.id], !caught)}
        >
          {caught ? "Caught up" : "Mark caught up"}
        </button>
        <button
          type="button"
          className={`btn ${queued ? "btn-on" : ""}`}
          aria-pressed={queued}
          onClick={() => toggleReview(item.id)}
        >
          {queued ? "In your review cards" : "Add to review cards"}
        </button>
        <a href={item.source_url} target="_blank" rel="noreferrer" className="btn btn-quiet">
          Open {item.kind === "kev" ? "NVD record" : "ATT&CK page"}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
      <p className="mt-4">
        <Origin kind="feed" />
      </p>
    </div>
  );
}

function Row({ item, open, onToggle }: { item: BriefingItem; open: boolean; onToggle: () => void }) {
  const { progress, setCaughtUp } = useProgress();
  const caught = progress.caughtUp.includes(item.id);
  return (
    <li className="border-b border-rule">
      <div className="flex items-start gap-3 py-3">
        <button
          type="button"
          className="mt-0.5 rounded-full"
          aria-pressed={caught}
          aria-label={`${caught ? "Caught up on" : "Mark caught up:"} ${itemRef(item)}`}
          onClick={() => setCaughtUp([item.id], !caught)}
        >
          <Tick done={caught} />
        </button>
        <button
          type="button"
          className="group grid min-w-0 flex-1 gap-x-4 gap-y-1 text-left md:grid-cols-[5.5rem_minmax(0,1fr)_auto]"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span className="text-sm text-dim md:pt-0.5">{formatDay(item.date)}</span>
          <span className="min-w-0">
            <span className="ref mr-2 font-medium">{itemRef(item)}</span>
            <span className={caught ? "marked" : "group-hover:underline"}>{item.title}</span>
          </span>
          <span className="flex items-center gap-3 md:justify-end">
            <Flags item={item} />
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-dim transition-transform ${open ? "rotate-180" : ""}`}
              aria-hidden
            />
          </span>
        </button>
      </div>
      {open && <Details item={item} />}
    </li>
  );
}

function BriefingView() {
  const params = useSearchParams();
  const { windowItems, progress, awayStart, setCaughtUp } = useProgress();

  const [view, setView] = useState<"start" | "all">("all");
  const [theme, setTheme] = useState<BriefingTheme | "all">("all");
  const [month, setMonth] = useState("all");
  const [query, setQuery] = useState("");
  const [hideCaught, setHideCaught] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [undo, setUndo] = useState<string[] | null>(null);

  // Deep links from the plan and the ruler set the starting filter.
  useEffect(() => {
    const t = params.get("theme");
    const m = params.get("month");
    setView(params.get("view") === "start" ? "start" : "all");
    setTheme(t && t in THEME_LABELS ? (t as BriefingTheme) : "all");
    setMonth(m && /^\d{4}-\d{2}$/.test(m) ? m : "all");
  }, [params]);

  useEffect(() => setShown(PAGE), [view, theme, month, query, hideCaught]);

  const caught = useMemo(() => new Set(progress.caughtUp), [progress.caughtUp]);
  const top = useMemo(() => shortList(windowItems), [windowItems]);
  const months = useMemo(
    () => monthsBetween(awayStart, BRIEFING.coverage_end).reverse(),
    [awayStart]
  );

  const themeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of windowItems) counts.set(i.theme, (counts.get(i.theme) ?? 0) + 1);
    return counts;
  }, [windowItems]);

  const filtered = useMemo(() => {
    if (view === "start") return top;
    const q = query.trim().toLowerCase();
    return windowItems.filter((i) => {
      if (theme !== "all" && i.theme !== theme) return false;
      if (month !== "all" && !i.date.startsWith(month)) return false;
      if (hideCaught && caught.has(i.id)) return false;
      if (!q) return true;
      return [i.title, i.cve, i.attack_id, i.vendor, i.product, i.summary, ...(i.aliases ?? [])]
        .filter(Boolean)
        .some((f) => (f as string).toLowerCase().includes(q));
    });
  }, [view, top, windowItems, theme, month, query, hideCaught, caught]);

  const narrowed = view === "all" && (theme !== "all" || month !== "all" || query.trim() !== "");
  const uncaught = filtered.filter((i) => !caught.has(i.id));
  const caughtInWindow = windowItems.filter((i) => caught.has(i.id)).length;

  const clearFilters = () => {
    setTheme("all");
    setMonth("all");
    setQuery("");
    setHideCaught(false);
  };

  return (
    <>
      <PageHeader
        title="What changed while you were away"
        aside={
          <p className="text-sm text-dim">
            <span className="marked text-ink">
              {caughtInWindow} of {windowItems.length} caught up
            </span>
          </p>
        }
      >
        Every entry below is copied from CISA&apos;s Known Exploited Vulnerabilities catalogue or
        MITRE ATT&amp;CK, dated {formatDay(awayStart)} or later. Tick an item once you know what
        it is.
      </PageHeader>

      <div role="tablist" aria-label="Briefing view" className="mb-5 flex gap-1 border-b border-rule">
        {(
          [
            ["start", `Short list (${top.length})`],
            ["all", `Everything (${windowItems.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={view === key}
            onClick={() => setView(key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              view === key ? "border-ink font-semibold" : "border-transparent text-dim hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "start" ? (
        <p className="mb-4 max-w-prose text-sm text-dim">
          The {top.length} entries to read first. Ranked by ransomware use, EPSS score, whether
          the product sits on the network edge, and whether a lab here practises it.
        </p>
      ) : (
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[14rem] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" aria-hidden />
              <input
                type="search"
                className="field w-full pl-9"
                placeholder="Search CVE, product, technique or group"
                aria-label="Search the briefing"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className="field"
              aria-label="Theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value as BriefingTheme | "all")}
            >
              <option value="all">All themes</option>
              {THEME_ORDER.filter((t) => themeCounts.get(t)).map((t) => (
                <option key={t} value={t}>
                  {THEME_LABELS[t]} ({themeCounts.get(t)})
                </option>
              ))}
            </select>
            <select className="field" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="all">All months</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {formatMonth(m, true)}
                </option>
              ))}
            </select>
            <label className="flex min-h-[2.5rem] items-center gap-2 px-1 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-ink"
                checked={hideCaught}
                onChange={(e) => setHideCaught(e.target.checked)}
              />
              Hide caught up
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-dim" aria-live="polite">
            <span>
              {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
            </span>
            {narrowed && uncaught.length > 0 && (
              <button
                type="button"
                className="lnk"
                onClick={() => {
                  const ids = uncaught.map((i) => i.id);
                  setCaughtUp(ids, true);
                  setUndo(ids);
                }}
              >
                Mark these {uncaught.length} caught up
              </button>
            )}
            {undo && (
              <span className="inline-flex items-center gap-2 text-ink">
                Marked {undo.length} caught up.
                <button
                  type="button"
                  className="lnk"
                  onClick={() => {
                    setCaughtUp(undo, false);
                    setUndo(null);
                  }}
                >
                  Undo
                </button>
              </span>
            )}
            {(narrowed || hideCaught) && (
              <button type="button" className="inline-flex items-center gap-1 hover:text-ink" onClick={clearFilters}>
                <X className="h-3.5 w-3.5" aria-hidden />
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="sheet px-6 py-10 text-center">
          <p className="font-medium">
            {hideCaught && !narrowed ? "You have caught up on everything here." : "Nothing matches these filters."}
          </p>
          <button type="button" className="btn mt-4" onClick={clearFilters}>
            Clear filters
          </button>
        </div>
      ) : (
        <ol className="border-t border-ink">
          {filtered.slice(0, shown).map((item) => (
            <Row
              key={item.id}
              item={item}
              open={openId === item.id}
              onToggle={() => setOpenId(openId === item.id ? null : item.id)}
            />
          ))}
        </ol>
      )}

      {filtered.length > shown && (
        <button type="button" className="btn mt-6" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, filtered.length - shown)} more
        </button>
      )}
    </>
  );
}

export default function BriefingPage() {
  const { ready } = useProgress();
  if (!ready) return <Loading />;
  return (
    <Suspense fallback={<Loading />}>
      <BriefingView />
    </Suspense>
  );
}
