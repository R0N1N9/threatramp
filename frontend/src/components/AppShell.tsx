"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Brain,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  FlaskConical,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useProgress } from "./ProgressProvider";

const NAV_ITEMS = [
  { href: "/", label: "Mission Planner", icon: CalendarDays },
  { href: "/timeline", label: "14M Timeline", icon: Activity },
  { href: "/labs", label: "Hands-On Labs", icon: FlaskConical },
  { href: "/deck", label: "FSRS Deck", icon: Brain },
  { href: "/benchmarks", label: "Benchmarks", icon: ShieldCheck },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { progress, toggleXray, exportBackup, importBackup } = useProgress();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleExport = () => {
    const blob = new Blob([exportBackup()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `threatramp-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Progress exported to JSON");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importBackup(String(reader.result || ""));
        showToast("Progress restored from JSON backup");
      } catch {
        showToast("Invalid JSON backup file");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  return (
    <div className="min-h-screen bg-obsidian text-slate-100 flex flex-col">
      <header className="sticky top-0 z-30 border-b border-borderSubtle bg-obsidian/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="h-8 w-8 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 font-mono font-bold text-sm">
                TR
              </div>
              <div>
                <div className="text-sm font-semibold tracking-tight text-white">
                  ThreatRamp
                </div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                  14-Month Delta Cockpit
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      active
                        ? "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/70"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleXray}
              title="Toggle X-Ray Mode to inspect provenance & verification metadata"
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono flex items-center gap-1.5 border transition-colors ${
                progress.xrayMode
                  ? "bg-amber-500/20 text-amber-300 border-amber-400/50"
                  : "bg-panel text-slate-300 border-borderSubtle hover:text-white"
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              X-Ray {progress.xrayMode ? "ON" : "OFF"}
            </button>

            <button
              type="button"
              onClick={handleExport}
              title="Export local progress JSON"
              className="px-2.5 py-1.5 rounded-md text-xs bg-panel border border-borderSubtle text-slate-300 hover:text-white flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Restore progress from JSON"
              className="px-2.5 py-1.5 rounded-md text-xs bg-panel border border-borderSubtle text-slate-300 hover:text-white flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restore</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
            />
          </div>
        </div>

        {/* Mobile navigation */}
        <div className="md:hidden border-t border-borderSubtle px-3 py-2 flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 py-1 rounded text-xs whitespace-nowrap ${
                  active
                    ? "bg-cyan-500/20 text-cyan-300"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-emerald-950/95 border border-emerald-500/50 text-emerald-200 px-4 py-2.5 rounded-lg shadow-xl text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>

      <footer className="border-t border-borderSubtle py-4 px-6 text-center text-[11px] font-mono text-slate-500">
        ThreatRamp · $0/mo Static Defensive Threat Research Workbench · Zero LLM Keys · Client-Side localStorage
      </footer>
    </div>
  );
}
