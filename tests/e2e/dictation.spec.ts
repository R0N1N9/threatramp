import { expect, test } from "@playwright/test";

// The real Web Speech API needs a microphone and a speech service, so this fakes the browser
// object and checks ThreatRamp's side: start, splice the phrase at the caret, punctuation, stop.
test("Dictation inserts spoken text into the notebook", async ({ page }) => {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = ""; continuous = false; interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: "sender domains match comma high confidence full stop" }], { isFinal: true })] }), 50);
      }
      stop() { this.onend?.(); }
      abort() { this.onend?.(); }
    }
    const w = window as unknown as { webkitSpeechRecognition: unknown; SpeechRecognition: unknown };
    w.webkitSpeechRecognition = FakeRecognition;
    w.SpeechRecognition = FakeRecognition;
  });
  // Start from the library: Home shows "Continue" instead if another test left a run open.
  await page.goto("/library");
  await page.getByRole("listitem").filter({ hasText: "Something in the queue" }).getByRole("button", { name: "Start new run" }).click();
  await page.getByRole("button", { name: /Assessment mode/ }).click();
  const notebook = page.getByRole("textbox", { name: "Notebook" });
  await notebook.click();
  await page.getByRole("button", { name: "Start dictation for Notebook" }).click();
  await expect(notebook).toHaveValue("Sender domains match, high confidence.");
  await page.getByRole("button", { name: "Stop dictation for Notebook" }).click();
  await expect(page.getByRole("button", { name: "Start dictation for Notebook" })).toBeVisible();
});
