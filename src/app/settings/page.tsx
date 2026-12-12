import { getSettings } from "@/server/runs";
import { SettingToggle } from "./toggle";
import { ThemePicker } from "./theme-picker";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-6 py-10">
      <div>
        <p className="eyebrow">Preferences</p>
        <h1 className="mt-1 text-3xl font-semibold">Settings</h1>
      </div>
      <ThemePicker value={s.theme} />
      <section className="space-y-3">
        <h2 className="eyebrow">Fun mode</h2>
        <SettingToggle
          name="funMode"
          value={s.funMode}
          title="Screen effects"
          description="Grid background, scanlines, glowing accent and monospace headings, on top of any theme. Off by default."
        />
        <SettingToggle
          name="achievements"
          value={s.achievements}
          disabled={!s.funMode}
          title="XP, badges and achievements"
          description="Optional, fun mode only, off by default. They arrive with the progress screens in Milestone 5; your choice is saved now."
        />
      </section>
      <p className="text-xs text-muted">Animations follow your operating system&apos;s reduce-motion setting.</p>
    </div>
  );
}
