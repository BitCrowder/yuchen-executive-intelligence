import { expect, test } from "@playwright/test";

test("keeps a low-point tooltip above the fixed dock in coarse landscape", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await page.goto("/browser/mobile-chart-occlusion.html");
  await expect.poll(() => page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

  await page.locator(".mini-chart-keyboard-point").nth(6).focus();
  const tooltip = page.locator(".mini-chart-tooltip");
  const dock = page.locator(".mobile-bottom-nav");
  await expect(tooltip).toBeVisible();

  const geometry = await page.evaluate(() => {
    const tooltipRect = document.querySelector<HTMLElement>(".mini-chart-tooltip")!.getBoundingClientRect();
    const dockRect = document.querySelector<HTMLElement>(".mobile-bottom-nav")!.getBoundingClientRect();
    return { tooltipBottom: tooltipRect.bottom, dockTop: dockRect.top };
  });
  expect(geometry.tooltipBottom).toBeLessThanOrEqual(geometry.dockTop - 8);
});
