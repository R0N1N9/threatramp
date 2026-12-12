import { GLOSSARY } from "@/engine/glossary";
import { GlossaryList } from "./glossary-list";

export const metadata = { title: "Glossary · ThreatRamp" };

export default function GlossaryPage() {
  const entries = [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-10">
      <div>
        <p className="eyebrow">man threatramp</p>
        <h1 className="mt-1 text-3xl font-semibold">Glossary</h1>
        <p className="mt-2 text-muted">Short manual pages for the terms the simulator and Academy use.</p>
      </div>
      <GlossaryList entries={entries} />
    </div>
  );
}
