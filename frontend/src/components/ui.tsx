import { Check } from "lucide-react";

/** A round tick: filled when done. Decorative unless given a label. */
export function Tick({ done, label }: { done: boolean; label?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
        done ? "border-ink bg-ink text-marker" : "border-ink/35 bg-sheet text-transparent"
      }`}
    >
      <Check className="h-3 w-3" strokeWidth={3.5} />
    </span>
  );
}

export function PageHeader({
  title,
  children,
  aside,
}: {
  title: string;
  children?: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-3xl font-semibold">{title}</h1>
        {children && <p className="mt-2 max-w-prose text-dim">{children}</p>}
      </div>
      {aside}
    </header>
  );
}

/** Says plainly whether content came from a feed or was written for training. */
export function Origin({ kind }: { kind: "feed" | "authored" }) {
  return kind === "feed" ? (
    <span className="label inline-flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full bg-clear" aria-hidden />
      Copied from the public feed
    </span>
  ) : (
    <span className="label inline-flex items-center gap-1.5">
      <span className="h-1.5 w-1.5 rounded-full border border-dim" aria-hidden />
      Written for training, not feed data
    </span>
  );
}

/** Renders authored text, turning `backticked` spans into code. */
export function Prose({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/g).map((part, i) =>
        part.startsWith("`") && part.endsWith("`") && part.length > 2 ? (
          <code key={i} className="rounded bg-ink/5 px-1">
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        )
      )}
    </>
  );
}

export function Loading() {
  return <p className="py-16 text-dim">Loading your progress…</p>;
}
