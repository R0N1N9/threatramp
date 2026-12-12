import { expect, test } from "@playwright/test";

test("Scenario 1 end to end: brief, injects, flag, End day, write, rate, submit, debrief", async ({ page }) => {
  // Start from the library: Home shows "Continue" instead if another test left a run open.
  await page.goto("/library");
  await page.getByRole("listitem").filter({ hasText: "Something in the queue" }).getByRole("button", { name: "Start new run" }).click();
  await page.getByRole("button", { name: /Assessment mode/ }).click();
  await expect(page.getByRole("heading", { name: "Something in the queue" }).first()).toBeVisible();
  await expect(page.getByText(/Sim day 1 of 4/)).toBeVisible();

  // Day 1: triage the feed and flag the stale rows.
  await page.getByRole("navigation", { name: "Inbox" }).getByRole("button", { name: /Sector sharing feed/ }).click();
  await expect(page.getByRole("cell", { name: "192.0.2.77" })).toBeVisible();
  await page.getByRole("button", { name: /Flag as suspect/ }).click();
  await page.getByLabel("Why is this suspect?").fill("Two IPs last seen 2024, generic tag");
  await page.getByRole("button", { name: "Save flag" }).click();
  await expect(page.getByText(/Flagged as suspect: Two IPs/)).toBeVisible();

  // Notebook autosaves, and survives a reload (closing the tab never loses work).
  await page.getByRole("textbox", { name: "Notebook" }).fill("Sender domains are the key pivot.");
  await expect(page.getByRole("status").filter({ hasText: "Saved" }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Notebook" })).toHaveValue("Sender domains are the key pivot.");

  // Advance to day 4.
  for (const d of [1, 2, 3]) {
    await page.getByRole("button", { name: `End day ${d}` }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.getByRole("status").filter({ hasText: "Sim day" }).click().catch(() => {}); // dismiss the day card
    await expect(page.getByRole("button", { name: `End day ${d + 1}` }).or(page.getByText("Deliverable due today"))).toBeVisible();
  }

  // Day 2 email from the SOC lead is in the stakeholder pane.
  await page.getByRole("tab", { name: /Marcus/ }).click();
  await expect(page.getByText("Is this the campaign? Need a yes or no by 10").first()).toBeVisible();

  // Write both deliverable parts.
  await page.getByRole("tab", { name: "Draft product" }).click();
  await page.getByRole("textbox", { name: /Finding for the SOC lead/ }).fill(
    "We almost certainly received the Microsoft code-of-conduct campaign. One user's credential was phished; every replay was blocked. We found no access to data (high confidence). Reset and revoke are done. Close as a contained credential phish.",
  );
  await page.getByRole("textbox", { name: /Answer for the CISO/ }).fill(
    "Targeted, not breached: one password phished, every use of it blocked.\nNo evidence of patient data exposure (high confidence).\nNo credible attribution; fund phishing-resistant MFA.",
  );
  await expect(page.getByText("5 of 5 sentences")).toBeVisible();
  // The live linter runs in Assessment mode too.
  await expect(page.getByText(/cites no evidence/).first()).toBeVisible();

  // Rate every key judgment.
  await page.getByRole("tab", { name: "Judgments and submit" }).click();
  const ratings = [95, 90, 10, 5, 5, 15, 5];
  const sliders = page.getByRole("slider", { name: "Probability" });
  await expect(sliders).toHaveCount(ratings.length);
  for (let i = 0; i < ratings.length; i++) await sliders.nth(i).fill(String(ratings[i]));
  await expect(page.getByText("7 of 7 rated")).toBeVisible();

  await page.getByRole("button", { name: "Submit and see the debrief" }).click();
  await expect(page).toHaveURL(/\/debrief$/);

  // Debrief: ground truth, scores, red herrings, provenance.
  await expect(page.getByRole("heading", { name: "Ground truth", exact: true })).toBeVisible();
  await expect(page.getByText(/Unattributed/).first()).toBeVisible();
  await expect(page.getByText("Your mean Brier score")).toBeVisible();
  const feedHerring = page.getByRole("listitem").filter({ hasText: "Sector sharing feed" }).filter({ hasText: "stale ioc" });
  await expect(feedHerring.getByText("Caught")).toBeVisible();
  await expect(page.getByText("Flagged \"Sector sharing feed")).toBeVisible();

  // Home now lists the debrief.
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Open debrief" }).or(page.getByRole("link", { name: "Open debrief" }))).toBeVisible();
});

test("Coach mode: walkthrough advances when you act, hints are Socratic, nudges catch 'definitely'", async ({ page }) => {
  await page.goto("/library");
  await page.getByRole("button", { name: "Start new run" }).first().click();
  await page.getByRole("button", { name: /Coach mode/ }).click();
  await page.waitForURL(/\/run\//);

  const coach = page.getByRole("dialog", { name: /You're the CTI desk/ });
  await expect(coach).toBeVisible();
  await coach.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Triage the feed first" })).toBeVisible();

  await page.getByRole("navigation", { name: "Inbox" }).getByRole("button", { name: /Sector sharing feed/ }).click();
  await expect(page.getByRole("heading", { name: "Not every row belongs" })).toBeVisible();

  await page.getByRole("button", { name: /^💡 Hint/ }).click();
  await expect(page.getByText(/Hint 1:.*\?$/)).toBeVisible();

  await page.getByRole("dialog", { name: "Not every row belongs" }).getByRole("button", { name: "Hide" }).click();
  await page.getByRole("tab", { name: "Draft product" }).click();
  const box = page.getByRole("textbox", { name: "Finding for the SOC lead" });
  await box.fill("This is definitely the campaign.");
  await expect(page.getByRole("note").filter({ hasText: /What's your actual confidence/ })).toBeVisible();

  // Autofill: [ offers evidence, Enter inserts it.
  await box.press("End");
  await box.pressSequentially(" See [d1-f");
  await expect(page.getByRole("option", { name: /d1-feed/ })).toBeVisible();
  await box.press("Enter");
  await expect(box).toHaveValue(/\[d1-feed\]/);
});
