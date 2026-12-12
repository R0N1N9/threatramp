"use client";
import { useState } from "react";
import type { GlossaryEntry } from "@/engine/glossary";

export function GlossaryList({ entries }: { entries: GlossaryEntry[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? entries.filter((e) => `${e.term} ${e.short} ${e.body}`.toLowerCase().includes(needle)) : entries;
  const name = (id: string) => entries.find((e) => e.id === id)?.term ?? id;
  return (
    <>
      <label className="flex items-center gap-2 border border-border bg-panel px-3 font-mono text-sm">
        <span className="text-accent" aria-hidden>$ man</span>
        <span className="sr-only">Search the glossary</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ach, brier, tlp…" className="h-10 flex-1 bg-transparent outline-none" />
      </label>
      {shown.length === 0 && <p className="text-sm text-muted">No entry for “{q}”.</p>}
      <dl className="space-y-4">
        {shown.map((e) => (
          <div key={e.id} id={e.id} className="scroll-mt-16 border border-border bg-panel p-4 target:border-accent">
            <dt className="font-mono text-sm font-semibold text-accent">{e.term}</dt>
            <dd className="mt-1 space-y-2 text-sm">
              <p className="font-medium">{e.short}</p>
              <p className="text-muted">{e.body}</p>
              {e.see.length > 0 && (
                <p className="font-mono text-xs text-muted">
                  SEE ALSO:{" "}
                  {e.see.map((s, i) => (
                    <span key={s}>{i > 0 && ", "}<a className="text-accent underline" href={`#${s}`} onClick={() => setQ("")}>{name(s)}</a></span>
                  ))}
                </p>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
