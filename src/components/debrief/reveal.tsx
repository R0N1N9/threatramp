"use client";
/**
 * Debrief choreography: sections reveal one after another, ground truth first,
 * so the debrief reads like a reveal rather than a report dump.
 */
import { animate, motion, useInView, useMotionValue, useTransform } from "motion/react";
import { useEffect, useRef } from "react";

export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.5, delay, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}

/** Number that counts up to its value the first time it scrolls into view. */
export function CountUp({ value, decimals = 3 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => v.toFixed(decimals));
  useEffect(() => {
    if (!inView) return;
    const c = animate(mv, value, { duration: 1.2, ease: "easeOut" });
    return () => c.stop();
  }, [inView, mv, value]);
  return <motion.span ref={ref}>{text}</motion.span>;
}

/** A horizontal bar showing stated vs target probability on a 0-100 track. */
export function ProbabilityBar({ stated, target, outcome }: { stated: number; target: number; outcome: boolean }) {
  return (
    <div className="relative h-3 w-40 rounded bg-panel-2" role="img"
      aria-label={`You ${Math.round(stated * 100)}%, evidence ${Math.round(target * 100)}%, outcome ${outcome ? "true" : "false"}`}>
      <span className="absolute top-0 h-3 w-0.5 bg-muted" style={{ left: `${target * 100}%` }} />
      <motion.span className="absolute top-0.5 size-2 -translate-x-1/2 rounded-full bg-accent"
        initial={{ left: "50%" }} whileInView={{ left: `${stated * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, ease: "easeOut" }} />
      <span className={`absolute -top-0.5 size-4 -translate-x-1/2 text-[10px] ${outcome ? "text-good" : "text-bad"}`} style={{ left: outcome ? "100%" : "0%" }} aria-hidden>◆</span>
    </div>
  );
}
