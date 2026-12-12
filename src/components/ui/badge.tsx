import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-panel-2 text-muted border-border",
  accent: "bg-panel-2 text-accent border-accent/40",
  warn: "bg-warn-bg text-warn border-warn/40",
  bad: "bg-bad-bg text-bad border-bad/40",
  good: "bg-good-bg text-good border-good/40",
} as const;

export function Badge({ tone = "neutral", className, children, title }: {
  tone?: keyof typeof tones; className?: string; children: React.ReactNode; title?: string;
}) {
  return (
    <span title={title} className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium", tones[tone], className)}>
      {children}
    </span>
  );
}
