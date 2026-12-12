"use client";
import { useRef, useState } from "react";
import { DictationButton, DictationStatus, isDictationShortcut, useDictateInto } from "@/components/dictation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SourceBadge } from "./source-badge";
import { HintBox } from "./hint";
import type { PlayerScenario, Workspace } from "@/server/runs";

type Inject = Workspace["injects"][number];

/** An IOC feed slice arrives as CSV; show it as a table so first/last seen are easy to scan. */
function FeedTable({ text }: { text: string }) {
  const [csv, ...rest] = text.split(/\n\s*\n/);
  const rows = (csv ?? "").trim().split("\n").map((l) => l.split(","));
  const [head, ...body] = rows;
  return (
    <div className="space-y-3">
      <div className="overflow-auto rounded border border-border">
        <table className="w-full text-left font-mono text-xs">
          <thead className="bg-panel-2">
            <tr>{head?.map((h) => <th key={h} scope="col" className="px-2 py-1.5 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {body.map((r, i) => (
              <tr key={i} className="border-t border-border">
                {r.map((c, j) => <td key={j} className="whitespace-nowrap px-2 py-1">{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rest.length > 0 && <p className="whitespace-pre-wrap text-sm text-muted">{rest.join("\n\n")}</p>}
    </div>
  );
}

export function InjectReader({ inject, onFlag, hints, onHint, pinned, onPin }: {
  inject: Inject;
  pinned: boolean;
  onPin: () => void;
  onFlag: (flagged: boolean, note: string) => Promise<void>;
  /** Coach mode only; empty in Assessment mode. */
  hints: string[];
  onHint: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState(inject.flagNote);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const noteDictation = useDictateInto(note, setNote, noteRef);
  const mono = inject.type === "soc_alert" || inject.type === "darkweb";

  return (
    <article aria-labelledby="inject-title" className="space-y-4 p-5">
      <header className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <h2 id="inject-title" className="text-lg font-semibold leading-snug">{inject.title}</h2>
          <Button size="sm" variant={pinned ? "ghost" : "outline"} onClick={onPin} disabled={pinned} data-tour="pin" className="shrink-0 whitespace-nowrap">
            {pinned ? "Pinned ✓" : "📌 Pin to board"}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span>{inject.source.name}</span>
          <SourceBadge reliability={inject.source.reliability} credibility={inject.source.credibility} />
          <span>· Received {inject.received}</span>
          {inject.source.url && (
            <a className="text-accent underline" href={inject.source.url} target="_blank" rel="noreferrer noopener">
              Original source
            </a>
          )}
        </div>
      </header>

      {inject.type === "ioc_feed" ? (
        <FeedTable text={inject.content} />
      ) : (
        <div className={mono ? "whitespace-pre-wrap rounded border border-border bg-panel-2 p-3 font-mono text-xs leading-relaxed" : "whitespace-pre-wrap text-sm leading-relaxed"}>
          {inject.content}
        </div>
      )}

      <HintBox hints={hints} label={inject.title} onReveal={onHint} />

      {/* Flagging is how you call out a red herring. The debrief checks what you flagged. */}
      <div className="rounded border border-border p-3">
        {inject.flagged && !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-warn">⚑ Flagged as suspect{inject.flagNote ? `: ${inject.flagNote}` : ""}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit note</Button>
              <Button size="sm" onClick={() => onFlag(false, "")}>Remove flag</Button>
            </div>
          </div>
        ) : editing ? (
          <form
            className="space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              await onFlag(true, note.trim());
              setEditing(false);
            }}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="flag-note" className="text-sm font-medium">Why is this suspect?</label>
              <DictationButton d={noteDictation} label="the flag note" />
            </div>
            <Textarea id="flag-note" ref={noteRef} rows={2} value={note} onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => { if (isDictationShortcut(e)) { e.preventDefault(); noteDictation.toggle(); } }}
              placeholder="e.g. last seen 2024, generic tag, not in the primary report" />
            <DictationStatus d={noteDictation} />
            <div className="flex gap-2">
              <Button size="sm" type="submit" variant="primary">Save flag</Button>
              <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted">Stale, hyped or misleading? Flag it with a reason.</p>
            <Button size="sm" onClick={() => setEditing(true)}>⚑ Flag as suspect</Button>
          </div>
        )}
      </div>
    </article>
  );
}

export function BriefView({ s }: { s: PlayerScenario }) {
  return (
    <article className="space-y-5 p-5 text-sm leading-relaxed">
      <header>
        <p className="eyebrow">Scenario brief · Phase {s.phase}</p>
        <h2 className="text-xl font-semibold">{s.title}</h2>
        <p className="mt-1 text-muted">{s.summary}</p>
      </header>
      <section>
        <h3 className="font-semibold">{s.org.name}</h3>
        <p>{s.org.sector} · {s.org.size} · {s.org.geography}</p>
        {s.org.environment && <p className="mt-2 text-muted">{s.org.environment}</p>}
      </section>
      <section>
        <h3 className="font-semibold">Crown jewels</h3>
        <ul className="list-disc pl-5">{s.org.crown_jewels.map((c) => <li key={c}>{c}</li>)}</ul>
      </section>
      {s.pirs.length > 0 && (
        <section>
          <h3 className="font-semibold">Priority intelligence requirements</h3>
          <ul className="list-disc pl-5">{s.pirs.map((p) => <li key={p}>{p}</li>)}</ul>
        </section>
      )}
      <section>
        <h3 className="font-semibold">Stakeholders</h3>
        <ul className="list-disc pl-5">{s.stakeholders.map((p) => <li key={p.id}>{p.name}, {p.role}</li>)}</ul>
      </section>
      <section>
        <h3 className="font-semibold">Your deliverable (due day {s.deliverable.dueDay})</h3>
        <p>{s.deliverable.prompt}</p>
      </section>
      <p className="text-xs text-muted">
        Sim time only moves when you press End day. Everything you do saves automatically.
      </p>
    </article>
  );
}
