"use client";
import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SaveIndicator, useAutosave } from "./use-autosave";
import type { PlayerScenario, Workspace } from "@/server/runs";

type Inject = Workspace["injects"][number];

export function StakeholderPane({ scenario, injects, documents, onSave, onOpen }: {
  scenario: PlayerScenario;
  injects: Inject[];
  documents: Record<string, string>;
  onSave: (key: string, text: string, label: string) => Promise<void>;
  onOpen: (injectId: string) => void;
}) {
  const [active, setActive] = useState(scenario.stakeholders[0]?.id ?? "");
  const person = scenario.stakeholders.find((p) => p.id === active);
  const mail = injects.filter((i) => i.type === "email" && i.from === active).sort((a, b) => a.received.localeCompare(b.received));

  return (
    <aside aria-label="Stakeholders" className="flex h-full flex-col">
      <div className="border-b border-border px-3 py-2">
        <h2 className="text-sm font-semibold">Stakeholders</h2>
        <div role="tablist" aria-label="Stakeholder" className="mt-2 flex flex-wrap gap-1">
          {scenario.stakeholders.map((p) => {
            const unread = injects.some((i) => i.type === "email" && i.from === p.id && !i.read);
            return (
              <button key={p.id} role="tab" aria-selected={active === p.id} onClick={() => setActive(p.id)}
                className={cn("rounded border px-2 py-1 text-xs cursor-pointer", active === p.id ? "border-accent text-accent" : "border-border text-muted hover:text-text")}>
                {p.name.split(" ")[0]}{unread && <span aria-label="unread" className="ml-1 inline-block size-1.5 rounded-full bg-accent align-middle" />}
              </button>
            );
          })}
        </div>
      </div>
      {person && (
        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col">
          <p className="px-3 pt-3 text-xs text-muted">{person.name} · {person.role}</p>
          <ul className="min-h-0 flex-1 space-y-2 overflow-auto p-3">
            {mail.length === 0 && <li className="text-sm text-muted">No messages yet.</li>}
            {mail.map((m) => (
              <li key={m.id}>
                <button onClick={() => onOpen(m.id)} className="w-full rounded border border-border bg-panel-2 p-2 text-left text-sm cursor-pointer hover:border-accent">
                  <span className="block text-xs text-muted">Day {m.day} · {m.received}</span>
                  <span className={cn("block", !m.read && "font-semibold")}>{m.title}</span>
                  <span className="mt-1 line-clamp-3 block text-xs text-muted">{m.content}</span>
                </button>
              </li>
            ))}
          </ul>
          <ReplyBox key={person.id} id={person.id} name={person.name} initial={documents[`reply:${person.id}`] ?? ""} onSave={onSave} />
        </div>
      )}
    </aside>
  );
}

function ReplyBox({ id, name, initial, onSave }: {
  id: string; name: string; initial: string;
  onSave: (key: string, text: string, label: string) => Promise<void>;
}) {
  const a = useAutosave(initial, (v) => onSave(`reply:${id}`, v, `reply to ${name}`));
  return (
    <div className="border-t border-border p-3">
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={`reply-${id}`} className="text-xs font-medium">Your reply to {name.split(" ")[0]}</label>
        <SaveIndicator status={a.status} />
      </div>
      <Textarea id={`reply-${id}`} rows={5} value={a.value} onChange={(e) => a.onChange(e.target.value)} onBlur={a.flush}
        placeholder="Answer the question they asked. Lead with it." />
      <p className="mt-1 text-xs text-muted">Stakeholders reply in character from Milestone 3. For now your replies are saved for the debrief.</p>
    </div>
  );
}
