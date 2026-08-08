import { expect, test } from "@playwright/test";

type HistoryCase = {
  mode: string;
  openLabel: string;
  closeLabel: string;
  nextOpenLabel: string;
  nextCloseLabel: string;
};

async function historySnapshot(page: import("@playwright/test").Page) {
  return page.evaluate(() => ({
    mobileSheet: history.state?.mobileSheet ?? null,
    popCount: (window as typeof window & { __mobileHistoryPopCount: number }).__mobileHistoryPopCount,
    url: location.href,
  }));
}

async function expectSettledAtCount(page: import("@playwright/test").Page, expectedCount: number) {
  await expect.poll(async () => (await historySnapshot(page)).popCount).toBe(expectedCount);
  await page.waitForTimeout(100);
  expect((await historySnapshot(page)).popCount).toBe(expectedCount);
}

async function verifyHistoryCycle(page: import("@playwright/test").Page, historyCase: HistoryCase) {
  const { mode, openLabel, closeLabel, nextOpenLabel, nextCloseLabel } = historyCase;
  await page.goto(`/browser/mobile-history.html?mode=${mode}`);
  await page.evaluate(() => {
    const browserWindow = window as typeof window & { __mobileHistoryPopCount: number };
    browserWindow.__mobileHistoryPopCount = 0;
    window.addEventListener("popstate", () => { browserWindow.__mobileHistoryPopCount += 1; });
  });
  const businessUrl = page.url();
  await page.getByRole("button", { name: openLabel }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  const firstSentinel = await page.evaluate(() => history.state?.mobileSheet);
  expect(firstSentinel).toEqual(expect.any(String));

  await page.evaluate(({ openLabel, closeLabel }) => {
    document.querySelector<HTMLButtonElement>(`[aria-label="${closeLabel}"]`)!.click();
    queueMicrotask(() => document.querySelector<HTMLButtonElement>(`[aria-label="${openLabel}"]`)!.click());
  }, { openLabel, closeLabel });

  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(150);
  await expect(page.getByRole("dialog")).toBeVisible();
  const reopenedSentinel = await page.evaluate(() => history.state?.mobileSheet);
  expect(reopenedSentinel).toEqual(expect.any(String));
  expect(reopenedSentinel).not.toBe(firstSentinel);

  await page.evaluate(() => history.back());
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectSettledAtCount(page, 4);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 4, url: businessUrl });

  await page.evaluate(() => history.forward());
  await expectSettledAtCount(page, 5);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 5, url: businessUrl });

  await page.getByRole("button", { name: nextOpenLabel }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect((await historySnapshot(page)).mobileSheet).toEqual(expect.any(String));
  await page.getByRole("dialog").getByRole("button", { name: nextCloseLabel }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectSettledAtCount(page, 6);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 6, url: businessUrl });

  // The newest button-closed generation is the immediate forward entry.
  // Visit it explicitly before exercising the surrounding Back/Forward pair.
  await page.evaluate(() => history.forward());
  await expectSettledAtCount(page, 7);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 7, url: businessUrl });

  await page.evaluate(() => history.back());
  await expectSettledAtCount(page, 8);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 8, url: businessUrl });

  await page.evaluate(() => history.forward());
  await expectSettledAtCount(page, 9);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await historySnapshot(page)).toEqual({ mobileSheet: null, popCount: 9, url: businessUrl });
}

test("More survives rapid close and reopen, then real Back closes it", async ({ page }) => {
  await verifyHistoryCycle(page, {
    mode: "more", openLabel: "打开更多功能", closeLabel: "关闭更多功能",
    nextOpenLabel: "打开更多功能", nextCloseLabel: "关闭更多功能",
  });
});

test("AI history survives rapid close and reopen, then real Back closes it", async ({ page }) => {
  await verifyHistoryCycle(page, {
    mode: "ai", openLabel: "打开历史问答", closeLabel: "关闭历史问答",
    nextOpenLabel: "打开经营上下文", nextCloseLabel: "关闭本轮经营上下文",
  });
});

test("AI context survives rapid close and reopen, then real Back closes it", async ({ page }) => {
  await verifyHistoryCycle(page, {
    mode: "ai", openLabel: "打开经营上下文", closeLabel: "关闭本轮经营上下文",
    nextOpenLabel: "打开历史问答", nextCloseLabel: "关闭历史问答",
  });
});
