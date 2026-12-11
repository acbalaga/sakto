import { expect, test } from "@playwright/test";

type Peek = { mode: string; remaining: number; score: number; stack: number };
const peek = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __tusok: () => Peek }).__tusok());

test("plays a run at phone width and shows a share line", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Tusok" })).toBeVisible();
  await page.screenshot({ path: "test-results/menu.png" });

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.locator("#hud")).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.touchscreen.tap(200, 500);
    await page.waitForTimeout(350);
  }
  await page.screenshot({ path: "test-results/play.png" });
  const mid = await peek(page);
  expect(mid.mode).toBe("playing");
  expect(mid.remaining).toBeLessThan(60);

  await expect(page.locator("#result")).toBeVisible({ timeout: 75_000 });
  await page.screenshot({ path: "test-results/result.png" });
  await expect(page.locator("#share-preview")).toContainText("Tusok #");
  expect(errors).toEqual([]);
});
