"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, CalendarCheck2, FlaskConical, Layers, ScrollText } from "lucide-react";
import { BRIEFING } from "@/lib/curriculum";
import { formatDay } from "@/lib/dates";
import { useProgress } from "./ProgressProvider";

const NAV = [
  { href: "/", label: "Today", icon: CalendarCheck2 },
  { href: "/briefing/", label: "Briefing", icon: BookOpenText },
  { href: "/practice/", label: "Practice", icon: FlaskConical },
  { href: "/review/", label: "Review", icon: Layers },
  { href: "/sources/", label: "Sources", icon: ScrollText },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const { ready, progress, windowItems, dueCards, awayStart, saveFailed } = useProgress();
  const caught = new Set(progress.caughtUp);
  const unread = windowItems.filter((i) => !caught.has(i.id)).length;
  const started = ready && progress.awayStart !== null;
  const badge: Record<string, number> = {
    "/briefing/": started ? unread : 0,
    "/review/": started ? dueCards.length : 0,
  };
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, ""));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-sheet focus:px-3 focus:py-2"
      >
        Skip to content
      </a>

      <aside className="hidden self-start border-r border-rule lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
        <Link href="/" className="block px-6 pb-6 pt-7">
          <span className="font-display text-xl font-semibold tracking-tight">ThreatRamp</span>
          <span className="mt-0.5 block text-xs text-dim">Back to the desk in 14 days</span>
        </Link>
        <nav aria-label="Main" className="flex-1 px-3">
          <ul className="space-y-0.5">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = isActive(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm ${
                      active ? "bg-ink font-medium text-sheet" : "text-ink hover:bg-ink/5"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden strokeWidth={1.75} />
                    <span className="flex-1">{label}</span>
                    {badge[href] > 0 && (
                      <span
                        className={`ref rounded px-1.5 text-xs ${
                          active ? "bg-sheet/15" : "bg-ink/10 text-dim"
                        }`}
                        aria-label={`${badge[href]} waiting`}
                      >
                        {badge[href]}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <dl className="space-y-2 border-t border-rule px-6 py-5 text-xs text-dim">
          <div>
            <dt>Away since</dt>
            <dd className="text-ink">
              <Link href="/sources/#settings" className="hover:underline">
                {started ? formatDay(awayStart) : "Not set yet"}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Feed data as of</dt>
            <dd className="text-ink">{formatDay(BRIEFING.fetched_on)}</dd>
          </div>
        </dl>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-rule bg-mat/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/" className="font-display text-lg font-semibold tracking-tight">
          ThreatRamp
        </Link>
        <span className="text-xs text-dim">Data as of {formatDay(BRIEFING.fetched_on)}</span>
      </header>

      <main id="main" className="min-w-0 px-4 pb-28 pt-6 sm:px-8 lg:px-12 lg:pb-16 lg:pt-10">
        {saveFailed && (
          <p role="alert" className="mb-6 rounded-md border border-alarm/40 bg-alarm/5 px-4 py-3 text-sm">
            Your browser is not saving progress (private window or full storage). Download a
            backup from <Link href="/sources/#settings" className="lnk">Sources</Link> before
            you close this tab.
          </p>
        )}
        <div className="mx-auto max-w-[68rem]">{children}</div>
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-sheet lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex flex-col items-center gap-0.5 px-1 py-2.5 text-xs ${
                    active ? "font-medium text-ink" : "text-dim"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden strokeWidth={active ? 2.25 : 1.75} />
                  {label}
                  {badge[href] > 0 && (
                    <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-alarm" aria-hidden />
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
