import { expect, test } from "@playwright/test";

test("Scenario 2: pin evidence, rate the ACH matrix, it persists and a leader emerges", async ({ page }) => {
  await page.goto("/library");
  await page.getByRole("listitem").filter({ hasText: "Whose hands on the data?" }).getByRole("button", { name: "Start new run" }).click();
  await page.getByRole("button", { name: /Assessment mode/ }).click();
  await expect(page.getByText(/Sim day 1 of 5/)).toBeVisible();

  const inbox = page.getByRole("navigation", { name: "Inbox" });
  await inbox.getByRole("button", { name: /widespread data theft/ }).click();
  await page.getByRole("button", { name: /Pin to board/ }).click();
  await expect(page.getByRole("button", { name: "Pinned ✓" })).toBeVisible();

  await page.getByRole("tab", { name: /Evidence/ }).click();
  await page.getByLabel("e1 against Stolen Salesloft Drift OAuth tokens (third-party supply chain)").selectOption("C");
  await page.getByLabel("e1 against Bluff or recycled claim; no Northbeam data actually taken").selectOption("I");
  // Unrated hypotheses have nothing against them yet, so there's no single leader until they're rated too.
  await expect(page.getByRole("status").filter({ hasText: "Least inconsistent so far" })).toHaveCount(0);
  await page.getByLabel("e1 against Vishing of a Northbeam employee (malicious connected app)").selectOption("I");
  await page.getByLabel("e1 against Insider export").selectOption("I");
  await expect(page.getByRole("status").filter({ hasText: "Least inconsistent so far" })).toContainText("Stolen Salesloft Drift");

  await page.getByRole("textbox", { name: "New evidence or assumption" }).fill("Absence: no new connected app in the audit");
  await page.getByRole("textbox", { name: "New evidence or assumption" }).press("Enter");
  await expect(page.getByRole("textbox", { name: "Evidence e2" })).toHaveValue("Absence: no new connected app in the audit");

  // Objectives track the work.
  await page.getByRole("button", { name: /Tasks/ }).click();
  await expect(page.getByRole("region", { name: "Objectives" })).toContainText("Pin key evidence to the board");

  // Autosave: reload and the matrix is still there.
  await page.waitForTimeout(800);
  await page.reload();
  await page.getByRole("tab", { name: /Evidence/ }).click();
  await expect(page.getByLabel("e1 against Stolen Salesloft Drift OAuth tokens (third-party supply chain)")).toHaveValue("C");
  await expect(page.getByRole("textbox", { name: "Evidence e2" })).toBeVisible();
});

test("Scenario 2 through to the debrief: ACH report compares with a senior's matrix", async ({ page }) => {
  await page.goto("/library");
  await page.getByRole("listitem").filter({ hasText: "Whose hands on the data?" }).getByRole("button", { name: "Start new run" }).click();
  await page.getByRole("button", { name: /Assessment mode/ }).click();
  await expect(page.getByText(/Sim day 1 of 5/)).toBeVisible();

  for (const d of [1, 2, 3, 4]) {
    await page.getByRole("button", { name: `End day ${d}` }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.getByRole("status").filter({ hasText: "Sim day" }).click().catch(() => {});
    await expect(page.getByRole("button", { name: `End day ${d + 1}` }).or(page.getByText("Deliverable due today"))).toBeVisible();
  }

  // Pin the logs and the admin's audit, and rate them.
  const inbox = page.getByRole("navigation", { name: "Inbox" });
  for (const t of [/Event Monitoring extract/, /Connected apps and logins/]) {
    await inbox.getByRole("button", { name: t }).click();
    await page.getByRole("button", { name: /Pin to board/ }).click();
  }
  await page.getByRole("tab", { name: /Evidence/ }).click();
  const h = ["Stolen Salesloft Drift OAuth tokens (third-party supply chain)", "Vishing of a Northbeam employee (malicious connected app)",
    "Bluff or recycled claim; no Northbeam data actually taken", "Insider export"];
  const rows: Record<string, string[]> = { e1: ["CC", "I", "II", "I"], e2: ["C", "II", "N", "I"] };
  for (const [e, rs] of Object.entries(rows)) for (let i = 0; i < h.length; i++) await page.getByLabel(`${e} against ${h[i]}`).selectOption(rs[i]!);
  await page.waitForTimeout(600);

  await page.getByRole("tab", { name: "Draft product" }).click();
  await page.getByRole("textbox", { name: /Assessment for the incident record/ }).fill(
    "We assess it is very likely (90%) that our Salesforce data was exported with stolen Drift tokens (high confidence) [d2-sf-logs]. Google tracks this as UNC6395 [d1-gtig-drift].",
  );
  await page.getByRole("textbox", { name: /Lines for the board/ }).fill("Customer records left via our chatbot vendor's breach (high confidence).\nThe extortionists call themselves ShinyHunters; Google has named no group.");

  await page.getByRole("tab", { name: "Judgments and submit" }).click();
  const ratings = [90, 5, 95, 15, 85, 10, 5];
  const sliders = page.getByRole("slider", { name: "Probability" });
  await expect(sliders).toHaveCount(ratings.length);
  for (let i = 0; i < ratings.length; i++) await sliders.nth(i).fill(String(ratings[i]));
  await page.getByRole("button", { name: "Submit and see the debrief" }).click();
  await expect(page).toHaveURL(/\/debrief$/);

  const ach = page.getByRole("region", { name: "Analysis of competing hypotheses" });
  await expect(ach).toContainText("Your least-inconsistent hypothesis is the one reporting supports.");
  await expect(ach).toContainText("8 of 8");
  // The extortion email fits every hypothesis: not diagnostic.
  await expect(ach.getByRole("listitem").filter({ hasText: "Your Salesforce data" }).getByText("diagnostic", { exact: true })).toHaveCount(0);
  await expect(ach.getByText("not on your board").first()).toBeVisible();
  await expect(page.getByText(/UNC6395/).first()).toBeVisible();
});

test("Glossary and primer", async ({ page }) => {
  await page.goto("/glossary");
  await page.getByPlaceholder("ach, brier, tlp…").fill("brier");
  await expect(page.getByText("(probability - outcome)²", { exact: false })).toBeVisible();
  await page.goto("/primer");
  await expect(page.getByRole("heading", { name: "The 60-second primer" })).toBeVisible();
});
