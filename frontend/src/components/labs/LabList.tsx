"use client";

import { Tick } from "@/components/ui";

export interface LabListItem {
  id: string;
  title: string;
  meta: string;
  done: boolean;
  note?: string;
}

/** Lab picker: a list on wide screens, a select on narrow ones. */
export function LabList({
  label,
  items,
  selectedId,
  onSelect,
}: {
  label: string;
  items: LabListItem[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <div className="lg:hidden">
        <label className="label mb-1 block" htmlFor="lab-select">
          {label}
        </label>
        <select
          id="lab-select"
          className="field w-full"
          value={selectedId}
          onChange={(e) => onSelect(e.target.value)}
        >
          {items.map((it) => (
            <option key={it.id} value={it.id}>
              {it.done ? "✓ " : ""}
              {it.meta}: {it.title}
            </option>
          ))}
        </select>
      </div>
      <nav aria-label={label} className="hidden lg:block">
        <ol className="border-t border-ink">
          {items.map((it) => {
            const active = it.id === selectedId;
            return (
              <li key={it.id} className="border-b border-rule">
                <button
                  type="button"
                  onClick={() => onSelect(it.id)}
                  aria-current={active ? "true" : undefined}
                  className={`flex w-full items-start gap-3 px-2 py-2.5 text-left ${
                    active ? "bg-sheet" : "hover:bg-ink/5"
                  }`}
                >
                  <span className="mt-0.5">
                    <Tick done={it.done} label={it.done ? "Done" : undefined} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-dim">
                      {it.meta}
                      {it.note ? `, ${it.note}` : ""}
                    </span>
                    <span className={`block text-sm leading-snug ${active ? "font-semibold" : ""}`}>
                      {it.title}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
