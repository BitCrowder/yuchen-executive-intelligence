import { expect, test } from "@playwright/test";

test("selects every dense chart point through one full plot surface", async ({ page }) => {
  await page.goto("/browser/mobile-chart.html");
  const surface = page.locator(".mini-chart-pointer-surface");
  await expect(surface).toHaveCount(1);
  const surfaceBox = await surface.boundingBox();
  expect(surfaceBox).not.toBeNull();
  expect(surfaceBox!.width).toBeGreaterThan(270);
  expect(surfaceBox!.height).toBeGreaterThan(100);
  await expect(page.locator(".mini-chart-hit-area")).toHaveCount(0);
  await expect(page.locator(".mini-chart-keyboard-point")).toHaveCount(12);
  expect(await page.locator(".mini-chart-keyboard-point").evaluateAll((points) =>
    points.every((point) => getComputedStyle(point).pointerEvents === "none"),
  )).toBe(true);

  for (let index = 0; index < 12; index += 1) {
    const x = surfaceBox!.x + Math.min(surfaceBox!.width - 1, Math.max(1, (index / 11) * surfaceBox!.width));
    await page.touchscreen.tap(x, surfaceBox!.y + surfaceBox!.height / 2);
    await expect(page.locator(".mini-chart-tooltip strong")).toHaveText(`2025-${String(index + 1).padStart(2, "0")}`);
  }

  await expect(page.locator(".mini-chart-tooltip")).toBeVisible();
  await page.getByRole("button", { name: "毛利率" }).click();
  await expect(page.locator(".mini-chart-tooltip")).toHaveCount(0);
});
