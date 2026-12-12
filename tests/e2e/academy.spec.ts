import { expect, test } from "@playwright/test";

test("Academy: work through lesson 1, drills gate progress, completion is saved", async ({ page }) => {
  await page.goto("/academy");
  await page.getByRole("link", { name: /^From indicator to finding/ }).click();
  await expect(page.getByRole("heading", { name: "An indicator is not a finding" })).toBeVisible();

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { name: "The same fact, three ways" })).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // Quiz: Next stays disabled until you answer; a wrong pick explains why.
  await expect(page.getByRole("heading", { name: "Which of these is a finding?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await page.getByRole("radio", { name: /serious threat to healthcare/ }).click();
  await expect(page.getByText(/Not quite\./)).toBeVisible();
  await page.getByRole("radio", { name: /very likely targeted/ }).click();
  await expect(page.getByText(/Right\./)).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // Rewrite: the live linter must clear before you can finish.
  await expect(page.getByRole("heading", { name: "Turn data into a finding" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish", exact: true })).toBeDisabled();
  await page.getByRole("textbox", { name: "Your rewrite" }).fill(
    "We assess it is very likely (85%) that staff received the reported phishing campaign (moderate confidence: sender domain match). Check sign-ins for anyone who clicked.",
  );
  await expect(page.getByText(/Clears every check/)).toBeVisible();
  await page.getByRole("button", { name: "Finish", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Takeaways" })).toBeVisible();
  await expect(page.getByText("Checks right first time: 0 of 1.")).toBeVisible();

  // Saved server-side: the Academy shows it done and suggests the next lesson.
  await page.goto("/academy");
  await expect(page.getByRole("link", { name: /^From indicator to finding/ })).toContainText("Done");
  await expect(page.getByRole("link", { name: /^Start: / })).toBeVisible();
});
