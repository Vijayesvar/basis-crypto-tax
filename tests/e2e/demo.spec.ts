import { expect, test } from "@playwright/test";

test("landing page shows the core copy and no hype words", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("reconciled by an agent");
  await expect(page.getByText("Launch pricing, pay when it's ready")).toBeVisible();
  await expect(page.getByText("Past years: $149 per year of history.")).toBeVisible();
  const text = (await page.locator("body").innerText()).toLowerCase();
  for (const w of ["revolutionary", "seamless", "unlock", "supercharge", "guaranteed", "irs-compliant", "\u2014"]) expect(text).not.toContain(w);
});

test("Try the demo on the landing page goes straight into a workspace", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.waitForURL(/\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Waiting for your answers").first()).toBeVisible({ timeout: 60_000 });
});

test("privacy and terms don't show internal drafting notes", async ({ page }) => {
  for (const path of ["/privacy", "/terms"]) {
    await page.goto(path);
    expect((await page.locator("body").innerText()).toLowerCase()).not.toContain("lawyer");
  }
});

test("demo: run, answer questions, review, approve, download", async ({ page }) => {
  await page.goto("/app?demo=1");
  await page.waitForURL(/\/w\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Bookmark your private link")).toBeVisible();
  await expect(page.getByText("Waiting for your answers").first()).toBeVisible({ timeout: 60_000 });

  await page.getByRole("link", { name: /^Questions/ }).click();
  await expect(page.getByRole("button", { name: "Save answer" }).first()).toBeVisible();
  for (let i = 0; i < 6; i++) {
    const card = page.locator("form").filter({ has: page.getByRole("button", { name: "Save answer" }) }).first();
    if (!(await card.count())) break;
    const notSure = card.getByLabel(/Not sure|I don't know/).first();
    await (await notSure.count() ? notSure : card.getByRole("radio").first()).check();
    await card.getByRole("button", { name: "Save answer" }).click();
    await expect(card.getByRole("button", { name: /Saving/ })).toHaveCount(0);
    await page.waitForTimeout(500);
  }
  await expect(page.getByText("Nothing left to answer.")).toBeVisible({ timeout: 30_000 });

  await page.getByRole("link", { name: "Go to review" }).click();
  await page.waitForURL(/\/review$/);
  await expect(page.getByText("Ready for review").first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Software output, not tax advice.").first()).toBeVisible();
  const draft = await page.request.get(page.url().replace("/review", "").replace("/w/", "/api/w/") + "/reports/form8949");
  expect(await draft.text()).toContain("DRAFT");

  await page.getByLabel(/I reviewed these results/).check();
  await page.getByRole("button", { name: "Approve results" }).click();
  await expect(page.getByText(/^Approved/).first()).toBeVisible();
  const final = await page.request.get(page.url().replace("/review", "").replace("/w/", "/api/w/") + "/reports/form8949");
  const body = await final.text();
  expect(body).not.toContain("DRAFT");
  expect(body).toContain("Total,");
});

test("workspace API refuses requests without the private link", async ({ request }) => {
  const res = await request.get("/api/w/00000000-0000-4000-8000-000000000000");
  expect([401, 404]).toContain(res.status());
});
