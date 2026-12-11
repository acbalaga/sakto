import { expect, test } from "@playwright/test";

type Peek = { mode: string; remaining: number; score: number; stack: number; frameMs: number; scale: number };
const peek = (page: import("@playwright/test").Page) => page.evaluate(() => (window as unknown as { __sakto: () => Peek }).__sakto());

test("plays a run at phone width and shows a share line", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sakto" })).toBeVisible();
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

  // Log the game clock against the wall clock, so a slow run shows why.
  const started = Date.now();
  while (!(await page.locator("#result").isVisible()) && Date.now() - started < 120_000) {
    const p = await peek(page);
    console.log(`wall ${((Date.now() - started) / 1000).toFixed(0)}s · left ${p.remaining.toFixed(1)}s · frame ${p.frameMs} ms · scale ${p.scale}`);
    await page.waitForTimeout(5_000);
  }
  await expect(page.locator("#result")).toBeVisible({ timeout: 1_000 });
  await page.screenshot({ path: "test-results/result.png" });
  await expect(page.locator("#share-preview")).toContainText("Sakto #");
  await expect(page.locator("#result-rank")).not.toBeEmpty();
  await expect(page.locator("#result-vendor")).not.toBeEmpty();
  expect(errors).toEqual([]);
});
