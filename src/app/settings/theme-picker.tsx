"use client";
import { useOptimistic, useTransition } from "react";
import { updateTheme } from "@/server/actions";
import { cn } from "@/lib/utils";

const THEME_INFO = [
  { id: "classic", name: "Classic", desc: "Dark analyst console, green accent.", sw: ["#070b12", "#39e0a6", "#4cbcff", "#ff6b78"] },
  { id: "arctic", name: "Arctic", desc: "A cool, quiet SOC operations room.", sw: ["#050b15", "#6fd3ff", "#5ee6b5", "#ff7b8e"] },
  { id: "phosphor", name: "Phosphor", desc: "A green CRT terminal.", sw: ["#010a04", "#41ff7e", "#7af7ff", "#e6ff5c"] },
  { id: "amber", name: "Amber", desc: "A retro mainframe console.", sw: ["#0b0500", "#ffb000", "#ffd27a", "#ff7350"] },
  { id: "light", name: "Light", desc: "For bright rooms and printing.", sw: ["#f4f6f9", "#0f7a5a", "#1d5fb8", "#b42318"] },
] as const;

export function ThemePicker({ value }: { value: string }) {
  const [current, setCurrent] = useOptimistic(value);
  const [, start] = useTransition();
  return (
    <fieldset>
      <legend className="eyebrow mb-3">Theme</legend>
      <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-2">
        {THEME_INFO.map((t) => {
          const on = current === t.id;
          return (
            <button
              key={t.id}
              role="radio"
              aria-checked={on}
              onClick={() => start(async () => { setCurrent(t.id); document.documentElement.dataset.theme = t.id; await updateTheme(t.id); })}
              className={cn("flex items-center gap-3 border bg-panel p-3 text-left transition-colors cursor-pointer", on ? "border-accent" : "border-border hover:border-muted")}
            >
              <span className="flex shrink-0" aria-hidden>
                {t.sw.map((c) => <span key={c} className="h-8 w-3" style={{ background: c }} />)}
              </span>
              <span>
                <span className="block font-medium">{t.name}{on && <span className="ml-2 font-mono text-xs text-accent">[active]</span>}</span>
                <span className="block text-sm text-muted">{t.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
