import { getSettings } from "@/server/runs";
import { SettingToggle } from "./toggle";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const s = await getSettings();
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-6 py-10">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <SettingToggle
        name="funMode"
        value={s.funMode}
        title="Fun mode"
        description="Ops-room look: darker screen, glowing accent, monospace headings and a grid background. Off by default."
      />
      <SettingToggle
        name="achievements"
        value={s.achievements}
        disabled={!s.funMode}
        title="XP, badges and achievements"
        description="Optional, fun mode only, off by default. They arrive with the progress screens in Milestone 5; your choice is saved now."
      />
      <p className="text-xs text-muted">Light or dark follows your operating system. Animations follow its reduce-motion setting.</p>
    </div>
  );
}
