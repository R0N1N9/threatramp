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
      <section className="space-y-2 border border-border bg-panel p-4">
        <h2 className="eyebrow">Dictation</h2>
        <p className="text-sm">
          Every writing box has a 🎙 button (or press <kbd className="border border-border px-1 font-mono text-xs">Ctrl+Shift+Space</kbd>
          while typing). Say “comma”, “full stop”, “question mark”, “new line” or “open bracket” for punctuation.
        </p>
        <p className="text-sm text-muted">
          It uses your browser&apos;s built-in speech recognition: Chrome and Edge on Windows, macOS and Linux, and Safari. Chrome and Edge
          send your audio to Google or Microsoft to transcribe it. Firefox has none; use your operating system instead: <strong>Win+H</strong> on
          Windows, or press <strong>Fn</strong> (Globe) twice on a Mac.
        </p>
      </section>
      <p className="text-xs text-muted">Animations follow your operating system&apos;s reduce-motion setting.</p>
    </div>
  );
}
