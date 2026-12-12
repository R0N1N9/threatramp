"use client";
import { useOptimistic, useTransition } from "react";
import { updateSetting } from "@/server/actions";
import { cn } from "@/lib/utils";

export function SettingToggle({ name, value, title, description, disabled }: {
  name: "funMode" | "achievements"; value: boolean; title: string; description: string; disabled?: boolean;
}) {
  const [on, setOn] = useOptimistic(value);
  const [, start] = useTransition();
  return (
    <div className={cn("flex items-start justify-between gap-6 rounded-lg border border-border bg-panel p-4", disabled && "opacity-60")}>
      <div>
        <p id={`${name}-label`} className="font-medium">{title}</p>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <button
        role="switch"
        aria-checked={on}
        aria-labelledby={`${name}-label`}
        disabled={disabled}
        onClick={() => start(async () => { setOn(!on); await updateSetting(name, !on); })}
        className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors cursor-pointer disabled:cursor-not-allowed",
          on ? "border-accent bg-accent" : "border-border bg-panel-2")}
      >
        <span className={cn("absolute top-0.5 size-4.5 rounded-full bg-text transition-all", on ? "left-5.5 bg-accent-fg" : "left-0.5")} />
      </button>
    </div>
  );
}
