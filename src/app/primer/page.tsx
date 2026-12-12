import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/tag";

export const metadata = { title: "60-second primer · ThreatRamp" };

const STEPS = [
  { code: "BRIEF", title: "You're the CTI analyst", body: "Each scenario retells a real 2025-2026 incident at a renamed organisation. The brief gives you the company, the people and their intelligence requirements." },
  { code: "INBOX", title: "Injects arrive by sim day", body: "Reports, feeds, logs and emails land in the inbox. Time only moves when you press End day, so you can stop any time; everything autosaves." },
  { code: "WORK", title: "Turn data into judgments", body: "Flag stale or hyped items, pin evidence to the board, rate it against competing hypotheses, and reply to stakeholders who want certainty." },
  { code: "RATE", title: "Put a number on it", body: "Each key judgment gets a probability (with its ICD 203 word) and a separate confidence with a reason. Calibration is the core skill being measured." },
  { code: "SHIP", title: "Write the product", body: "Short, BLUF-first products for a named reader. A live linter flags absolute words, hedge stacks and missing confidence as you type." },
  { code: "DEBRIEF", title: "See what really happened", body: "Ground truth from published reporting, your Brier score, the red herrings you caught or fell for, and what a senior would have done." },
];

export default function PrimerPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-6 py-10">
      <div>
        <p className="eyebrow">New here</p>
        <h1 className="mt-1 text-3xl font-semibold">The 60-second primer</h1>
      </div>
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.code} className="flex gap-4 border border-border bg-panel p-4">
            <span className="font-mono text-2xl font-bold text-accent/70 tabular-nums">{String(i + 1).padStart(2, "0")}</span>
            <div>
              <p className="flex items-center gap-2 font-semibold"><Tag>{s.code}</Tag>{s.title}</p>
              <p className="mt-1 text-sm text-muted">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted">
        <strong className="text-text">Coach mode</strong> adds a walkthrough, Socratic hints and nudges.
        <strong className="text-text"> Assessment mode</strong> has none and is the one that counts. Short on time? Do a 7-minute
        Academy lesson instead.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="primary"><Link href="/">Start from Home</Link></Button>
        <Button asChild><Link href="/academy">Open the Academy</Link></Button>
        <Button asChild variant="ghost"><Link href="/glossary">Glossary</Link></Button>
      </div>
    </div>
  );
}
