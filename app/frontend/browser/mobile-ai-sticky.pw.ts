import { expect, test, type Locator, type Page } from "@playwright/test";

const externalNavigationKeys = ["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"] as const;

type GatedStreamFixture = { chunks: number; completed: boolean; releaseNext: () => boolean };
type GatedStreamWindow = Window & { __stickyStreamFixture?: GatedStreamFixture };
type TouchEventTrace = { type: string; isTrusted: boolean; scrollTop: number };
type TouchTraceElement = HTMLElement & { __touchEventTrace?: TouchEventTrace[] };

async function releaseStreamChunk(page: Page, expectedChunk: number) {
  const released = await page.evaluate(() => (window as GatedStreamWindow).__stickyStreamFixture?.releaseNext() ?? false);
  expect(released).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as GatedStreamWindow).__stickyStreamFixture?.chunks ?? 0)).toBe(expectedChunk);
  await expect(page.locator(".chat-row.assistant .chat-bubble").last()).toContainText(`第${expectedChunk}段回复`);
  await expect.poll(() => page.evaluate(() => (window as GatedStreamWindow).__stickyStreamFixture?.completed)).toBe(false);
}

async function waitForFollowToSettle(page: Page, scroller: Locator) {
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(48);
  await page.evaluate(() => new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
  }));
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(48);
}

async function armNextScrollCheckpoint(scroller: Locator) {
  await scroller.evaluate((element) => {
    element.dataset.testScrollCheckpoint = "pending";
    element.addEventListener("scroll", () => {
      element.dataset.testScrollCheckpoint = "seen";
    }, { once: true });
  });
}

async function installTouchEventTrace(scroller: Locator) {
  await scroller.evaluate((element: TouchTraceElement) => {
    element.__touchEventTrace = [];
    for (const type of ["pointermove", "touchmove", "pointercancel", "scroll"]) {
      element.addEventListener(type, (event) => {
        element.__touchEventTrace?.push({ type, isTrusted: event.isTrusted, scrollTop: element.scrollTop });
      }, { passive: true });
    }
  });
}

async function touchEventTrace(scroller: Locator) {
  return scroller.evaluate((element: TouchTraceElement) => element.__touchEventTrace ?? []);
}

async function touchPan(page: Page, scroller: Locator, yDistance: number) {
  const bounds = await scroller.boundingBox();
  expect(bounds).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("Input.synthesizeScrollGesture", {
      x: Math.round(bounds!.x + 12),
      y: Math.round(bounds!.y + bounds!.height / 2),
      yDistance,
      speed: 800,
      gestureSourceType: "touch",
    });
  } finally {
    await session.detach();
  }
}

async function touchPanToBottom(page: Page, scroller: Locator) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await touchPan(page, scroller, -800);
    const remaining = await scroller.evaluate(
      (element) => element.scrollHeight - element.scrollTop - element.clientHeight,
    );
    if (remaining <= 48) return;
  }
}

async function touchTap(page: Page, scroller: Locator) {
  const bounds = await scroller.boundingBox();
  expect(bounds).not.toBeNull();
  const session = await page.context().newCDPSession(page);
  const touchPoint = {
    x: Math.round(bounds!.x + 24),
    y: Math.round(bounds!.y + 24),
    id: 1,
    radiusX: 1,
    radiusY: 1,
    force: 1,
  };
  try {
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [touchPoint] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await session.detach();
  }
}

async function installGatedStream(page: Page) {
  await page.addInitScript(() => {
    const fixtureWindow = window as GatedStreamWindow;
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      if (!String(input).includes("/ai/diagnosis/stream")) return originalFetch(input, init);
      const encoder = new TextEncoder();
      const responseParts = Array.from(
        { length: 20 },
        (_, index) => `第${index + 1}段回复正在补充经营证据：${"核对指标来源、月份口径和管理动作。".repeat(6)}`,
      );
      let index = 0;
      let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          streamController = controller;
        },
        cancel() { streamController = null; },
      });
      fixtureWindow.__stickyStreamFixture = {
        chunks: 0,
        completed: false,
        releaseNext() {
          if (!streamController || index >= responseParts.length) return false;
          streamController.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "delta", text: responseParts[index] })}\n\n`));
          index += 1;
          this.chunks = index;
          return true;
        },
      };
      return new Response(body, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    };
  });
}

async function startStreamingQuestion(page: Page) {
  await page.goto("/browser/mobile-ai.html");
  const scroller = page.locator(".ai-message-list");
  await expect(scroller).toBeVisible();
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);

  await page.locator(".chat-composer textarea").fill("请继续核对现金风险。");
  await page.locator(".send-button").click();
  await expect(page.getByText("请继续核对现金风险。")).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean((window as GatedStreamWindow).__stickyStreamFixture))).toBe(true);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);
  return scroller;
}

async function expectExternalNavigationKeepsFollowing(page: Page, scroller: Locator, target: Locator) {
  const streamedReply = page.locator(".chat-row.assistant .chat-bubble").last();
  await target.focus();
  for (const [index, key] of externalNavigationKeys.entries()) {
    await releaseStreamChunk(page, index + 1);
    await expect(streamedReply).toContainText(`第${index + 1}段回复`);
    await page.keyboard.press(key);
    await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
    await waitForFollowToSettle(page, scroller);
    await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  }
}

test("real wheel history reading and both return paths remain stable during streaming", async ({ page }) => {
  await installGatedStream(page);

  const scroller = await startStreamingQuestion(page);
  await releaseStreamChunk(page, 1);
  await waitForFollowToSettle(page, scroller);

  const heightBefore = await scroller.evaluate((element) => element.getBoundingClientRect().height);
  await scroller.hover({ position: { x: 12, y: 12 } });
  await page.mouse.wheel(0, -2_000);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeGreaterThan(48);
  const detachedTop = await scroller.evaluate((element) => element.scrollTop);
  await releaseStreamChunk(page, 2);
  await expect(page.getByRole("status").getByRole("button", { name: "有新回复，回到最新消息" })).toBeVisible();
  await releaseStreamChunk(page, 3);
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - detachedTop)).toBeLessThan(30);
  expect(await scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeGreaterThan(48);
  expect(Math.abs((await scroller.evaluate((element) => element.getBoundingClientRect().height)) - heightBefore)).toBeLessThanOrEqual(1);

  await scroller.hover({ position: { x: 12, y: 12 } });
  await page.mouse.wheel(0, 10_000);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  await releaseStreamChunk(page, 4);
  await waitForFollowToSettle(page, scroller);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);

  await scroller.hover({ position: { x: 12, y: 12 } });
  await page.mouse.wheel(0, -2_000);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeGreaterThan(48);
  await releaseStreamChunk(page, 5);
  const returnButton = page.getByRole("status").getByRole("button", { name: "有新回复，回到最新消息" });
  await expect(returnButton).toBeVisible();
  await returnButton.click();
  await releaseStreamChunk(page, 6);
  await waitForFollowToSettle(page, scroller);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
});

test("a real content click without movement cannot detach the next streaming chunks", async ({ page }) => {
  await installGatedStream(page);
  const scroller = await startStreamingQuestion(page);
  await releaseStreamChunk(page, 1);
  await waitForFollowToSettle(page, scroller);
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(1);

  const scrollTopBeforeClick = await scroller.evaluate((element) => element.scrollTop);
  const scrollerBounds = await scroller.boundingBox();
  expect(scrollerBounds).not.toBeNull();
  await page.mouse.click(scrollerBounds!.x + 24, scrollerBounds!.y + 24);
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - scrollTopBeforeClick)).toBeLessThanOrEqual(1);

  await armNextScrollCheckpoint(scroller);
  await releaseStreamChunk(page, 2);
  await expect.poll(() => scroller.getAttribute("data-test-scroll-checkpoint")).toBe("seen");
  await releaseStreamChunk(page, 3);
  await waitForFollowToSettle(page, scroller);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
});

test("trusted touch pan detaches, returns to bottom, and a touch tap stays attached during streaming", async ({ page }) => {
  await installGatedStream(page);
  const scroller = await startStreamingQuestion(page);
  await releaseStreamChunk(page, 1);
  await waitForFollowToSettle(page, scroller);
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(1);
  await installTouchEventTrace(scroller);

  await touchPan(page, scroller, 500);
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeGreaterThan(48);
  const detachedTop = await scroller.evaluate((element) => element.scrollTop);
  await expect.poll(async () => {
    const events = await touchEventTrace(scroller);
    const cancelIndex = events.findIndex((entry) => entry.type === "pointercancel");
    return cancelIndex >= 0 && events.slice(cancelIndex + 1).some((entry) => entry.type === "scroll");
  }).toBe(true);
  const trace = await touchEventTrace(scroller);
  for (const type of ["pointermove", "touchmove", "pointercancel", "scroll"]) {
    expect(trace.some((entry) => entry.type === type && entry.isTrusted)).toBe(true);
  }
  const cancelIndex = trace.findIndex((entry) => entry.type === "pointercancel");
  expect(trace.slice(cancelIndex + 1).findIndex((entry) => entry.type === "scroll")).toBeGreaterThanOrEqual(0);

  await releaseStreamChunk(page, 2);
  await expect(page.locator('.ai-new-response[role="status"]')).toBeVisible();
  await releaseStreamChunk(page, 3);
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - detachedTop)).toBeLessThan(30);

  await touchPanToBottom(page, scroller);
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(48);
  await releaseStreamChunk(page, 4);
  await waitForFollowToSettle(page, scroller);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  await expect.poll(
    () => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight),
  ).toBeLessThanOrEqual(1);

  const topBeforeTap = await scroller.evaluate((element) => element.scrollTop);
  await touchTap(page, scroller);
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - topBeforeTap)).toBeLessThanOrEqual(1);
  await releaseStreamChunk(page, 5);
  await releaseStreamChunk(page, 6);
  await waitForFollowToSettle(page, scroller);
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
});

test("composer navigation keys do not detach streaming follow", async ({ page }) => {
  await installGatedStream(page);
  const scroller = await startStreamingQuestion(page);

  await expectExternalNavigationKeepsFollowing(page, scroller, page.locator(".chat-composer textarea"));
});

test("toolbar navigation keys do not detach streaming follow", async ({ page }) => {
  await installGatedStream(page);
  const scroller = await startStreamingQuestion(page);

  await expectExternalNavigationKeepsFollowing(page, scroller, page.locator(".mobile-ai-actions button").last());
});

test("keyboard focus on old message actions detaches streaming until return to latest", async ({ page }) => {
  await installGatedStream(page);
  const scroller = await startStreamingQuestion(page);
  await releaseStreamChunk(page, 1);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);

  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  const oldestCopy = page.locator(".chat-row").first().locator(".chat-message-tools button").first();
  await oldestCopy.evaluate((element) => element.focus({ preventScroll: true }));
  await page.evaluate(() => new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve())));
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);

  await page.locator(".mobile-ai-actions button").last().focus();
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(oldestCopy).toBeFocused();
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeGreaterThan(48);
  const historyOffset = await oldestCopy.evaluate((element) => {
    const scroller = element.closest(".ai-message-list")!;
    return element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });

  await releaseStreamChunk(page, 2);
  await expect(page.locator('.ai-new-response[role="status"]')).toBeVisible();
  await releaseStreamChunk(page, 3);
  expect(Math.abs((await oldestCopy.evaluate((element) => {
    const scroller = element.closest(".ai-message-list")!;
    return element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  })) - historyOffset)).toBeLessThan(30);
  expect(await scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeGreaterThan(48);

  await page.getByRole("status").getByRole("button", { name: "有新回复，回到最新消息" }).click();
  await expect(page.locator('.ai-new-response[role="status"]')).toHaveCount(0);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);
  await releaseStreamChunk(page, 4);
  await expect.poll(() => scroller.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight)).toBeLessThanOrEqual(48);
});
