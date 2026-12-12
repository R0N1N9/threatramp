/**
 * A small bordered mono code, like rootkit's [CTI] track chips. Used for tiers, phases,
 * inject types and source grades so the eye can sort things by kind at a glance.
 */
import { cn } from "@/lib/utils";

export type Tone = "accent" | "red" | "blue" | "green" | "purple" | "yellow" | "muted";

const TONES: Record<Tone, string> = {
  accent: "text-accent border-accent/60",
  red: "text-tone-red border-tone-red/60",
  blue: "text-tone-blue border-tone-blue/60",
  green: "text-tone-green border-tone-green/60",
  purple: "text-tone-purple border-tone-purple/60",
  yellow: "text-tone-yellow border-tone-yellow/60",
  muted: "text-muted border-border",
};

export function Tag({ tone = "accent", className, children, ...rest }: { tone?: Tone } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-[0.6875rem] font-medium uppercase leading-none tracking-wider", TONES[tone], className)}
      {...rest}
    >
      {children}
    </span>
  );
}

/** Tier codes and tones, shared by the Academy and Home. */
export const TIER_TAG: Record<number, { code: string; tone: Tone }> = {
  1: { code: "T1 ANL", tone: "green" },
  2: { code: "T2 SNR", tone: "blue" },
  3: { code: "T3 LEAD", tone: "purple" },
  4: { code: "T4 PRN", tone: "yellow" },
};
