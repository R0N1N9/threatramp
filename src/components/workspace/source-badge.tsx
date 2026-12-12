import { Badge } from "@/components/ui/badge";

/**
 * Admiralty code, e.g. "B2": source reliability (A-F) + information credibility (1-6).
 * Colour only reflects the reliability letter, and the full meaning is in the tooltip
 * and screen-reader text, never in colour alone.
 */
const RELIABILITY: Record<string, string> = {
  A: "completely reliable", B: "usually reliable", C: "fairly reliable",
  D: "not usually reliable", E: "unreliable", F: "reliability cannot be judged",
};
const CREDIBILITY: Record<number, string> = {
  1: "confirmed", 2: "probably true", 3: "possibly true", 4: "doubtful", 5: "improbable", 6: "truth cannot be judged",
};

export function SourceBadge({ reliability, credibility }: { reliability: string; credibility: number }) {
  const label = `Source ${RELIABILITY[reliability]}, information ${CREDIBILITY[credibility]}`;
  const tone = reliability <= "B" ? "good" : reliability <= "C" ? "neutral" : reliability === "F" ? "neutral" : "warn";
  return (
    <Badge tone={tone} title={label}>
      <span aria-hidden>{reliability}{credibility}</span>
      <span className="sr-only">{label}</span>
    </Badge>
  );
}
