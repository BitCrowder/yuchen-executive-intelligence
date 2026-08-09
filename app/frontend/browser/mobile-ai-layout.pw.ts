import { expect, test, type Page, type TestInfo } from "@playwright/test";

const expectedViewports: Record<string, { width: number; height: number }> = {
  "360x800": { width: 360, height: 800 },
  "390x844": { width: 390, height: 844 },
  "430x932": { width: 430, height: 932 },
  "844x390 coarse": { width: 844, height: 390 },
};
const saturatedInput = Array.from(
  { length: 10 },
  (_, index) => `第 ${index + 1} 行：继续核对现金、库存、应收和负责人动作。`,
).join("\n");

async function openFixture(page: Page, testInfo: TestInfo, state: "welcome" | "tools") {
  const isCoarseLandscape = testInfo.project.name === "844x390 coarse";
  if (isCoarseLandscape) {
    expect(testInfo.project.use.hasTouch).toBe(true);
    expect(testInfo.project.use.isMobile).toBe(true);
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  }
  expect(expectedViewports).toHaveProperty(testInfo.project.name);
  await page.goto(`/browser/mobile-ai.html?state=${state}`);
  await page.locator(".ai-chat-shell.mobile").waitFor();
  if (isCoarseLandscape) {
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
  }
  return isCoarseLandscape;
}

test("keeps the welcome, prompts, compact composer, and production dock in a safe mobile hierarchy", async ({ page }, testInfo) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const isCoarseLandscape = await openFixture(page, testInfo, "welcome");

  const shell = page.locator(".ai-chat-shell.mobile");
  await expect(page.locator(".mobile-bottom-nav")).toHaveCount(1);
  await expect(page.locator(".chat-system-note")).toHaveCount(1);
  for (const label of ["1 个 Agent 持续跟进", "会话灵感", "消息总结", "全部知识"]) {
    await expect(page.getByText(label, { exact: true })).toHaveCount(0);
  }

  const layout = await page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>(".ai-chat-shell.mobile")!;
    const main = shell.querySelector<HTMLElement>(".ai-chat-main")!;
    const toolbar = shell.querySelector<HTMLElement>(".mobile-ai-toolbar")!;
    const messages = shell.querySelector<HTMLElement>(".ai-message-list")!;
    const systemNote = shell.querySelector<HTMLElement>(".chat-system-note")!;
    const prompts = shell.querySelector<HTMLElement>(".quick-prompts")!;
    const composer = shell.querySelector<HTMLElement>(".chat-composer")!;
    const textarea = composer.querySelector<HTMLTextAreaElement>("textarea")!;
    const dock = document.querySelector<HTMLElement>(".mobile-bottom-nav")!;
    const history = shell.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!;
    const context = shell.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!;
    const mainRect = main.getBoundingClientRect();
    const systemRect = systemNote.getBoundingClientRect();
    const promptsRect = prompts.getBoundingClientRect();
    const composerRect = composer.getBoundingClientRect();
    const textareaRect = textarea.getBoundingClientRect();
    const dockRect = dock.getBoundingClientRect();
    const promptStyle = getComputedStyle(prompts);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      shellDisplay: getComputedStyle(shell).display,
      mainWidth: mainRect.width,
      shellWidth: shell.getBoundingClientRect().width,
      toolbarBottom: toolbar.getBoundingClientRect().bottom,
      systemBottom: systemRect.bottom,
      systemToPromptsGap: promptsRect.top - systemRect.bottom,
      promptsToComposerGap: composerRect.top - promptsRect.bottom,
      promptsInMessageFlow: prompts.parentElement === messages,
      promptDisplay: promptStyle.display,
      promptColumns: promptStyle.gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      promptOverflowX: promptStyle.overflowX,
      promptScrollbarWidth: promptStyle.scrollbarWidth,
      promptWebkitScrollbarDisplay: getComputedStyle(prompts, "::-webkit-scrollbar").display,
      promptsFitOwnWidth: prompts.scrollWidth <= prompts.clientWidth + 1,
      composerHeight: composerRect.height,
      composerTop: composerRect.top,
      composerBottom: composerRect.bottom,
      textareaHeight: textareaRect.height,
      dockTop: dockRect.top,
      systemNoteAlign: getComputedStyle(systemNote).textAlign,
      historyBackground: getComputedStyle(history).backgroundColor,
      historyColor: getComputedStyle(history).color,
      historyPressed: history.getAttribute("aria-pressed"),
      contextBackground: getComputedStyle(context).backgroundColor,
      contextColor: getComputedStyle(context).color,
      contextPressed: context.getAttribute("aria-pressed"),
      rootOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      noHorizontalOverflow:
        document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1,
    };
  });

  expect(layout.viewport).toEqual(expectedViewports[testInfo.project.name]);
  expect(layout.shellDisplay).toBe("block");
  expect(Math.abs(layout.shellWidth - layout.mainWidth)).toBeLessThanOrEqual(1);
  expect(layout.promptsInMessageFlow).toBe(true);
  expect(layout.textareaHeight).toBeGreaterThanOrEqual(56);
  expect(layout.textareaHeight).toBeLessThanOrEqual(72);
  expect(layout.composerHeight).toBeLessThanOrEqual(92);
  expect(layout.composerBottom).toBeLessThanOrEqual(layout.dockTop - 12);
  expect(layout.systemNoteAlign).toBe("left");
  expect(layout.rootOverflow).toBeLessThanOrEqual(1);
  expect(layout.noHorizontalOverflow).toBe(true);
  expect(layout.historyPressed).toBe("false");
  expect(layout.contextPressed).toBe("false");
  expect(layout.historyBackground).toBe("rgb(255, 253, 247)");
  expect(layout.contextBackground).toBe(layout.historyBackground);
  expect(layout.historyColor).toBe("rgb(32, 39, 36)");
  expect(layout.contextColor).toBe(layout.historyColor);

  if (isCoarseLandscape) {
    expect(layout.promptDisplay).toBe("none");
    expect(layout.systemBottom).toBeLessThanOrEqual(layout.composerTop - 8);
  } else {
    expect(layout.systemToPromptsGap).toBeGreaterThanOrEqual(8);
    expect(layout.systemToPromptsGap).toBeLessThanOrEqual(24);
    expect(layout.promptsToComposerGap).toBeGreaterThanOrEqual(8);
    expect(layout.promptDisplay).toBe("grid");
    expect(layout.promptColumns).toBe(2);
    expect(layout.promptOverflowX).not.toBe("scroll");
    expect(layout.promptScrollbarWidth).toBe("none");
    expect(layout.promptWebkitScrollbarDisplay).toBe("none");
    expect(layout.promptsFitOwnWidth).toBe(true);
  }

  const textarea = page.locator(".chat-composer textarea");
  await textarea.fill(saturatedInput);
  const grownComposer = await page.evaluate(() => {
    const textarea = document.querySelector<HTMLTextAreaElement>(".chat-composer textarea")!;
    const composer = document.querySelector<HTMLElement>(".chat-composer")!;
    const dock = document.querySelector<HTMLElement>(".mobile-bottom-nav")!;
    const toolbar = document.querySelector<HTMLElement>(".mobile-ai-toolbar")!;
    const systemNote = document.querySelector<HTMLElement>(".chat-system-note")!;
    const composerControls = [...composer.querySelectorAll<HTMLElement>(".attach-button, .voice-button, .send-button")];
    return {
      textareaHeight: textarea.getBoundingClientRect().height,
      composerTop: composer.getBoundingClientRect().top,
      composerBottom: composer.getBoundingClientRect().bottom,
      dockTop: dock.getBoundingClientRect().top,
      toolbarBottom: toolbar.getBoundingClientRect().bottom,
      systemBottom: systemNote.getBoundingClientRect().bottom,
      controlSizes: composerControls.map((control) => {
        const rect = control.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    };
  });
  expect(grownComposer.textareaHeight).toBeGreaterThan(layout.textareaHeight);
  expect(grownComposer.composerBottom).toBeLessThanOrEqual(grownComposer.dockTop - 12);
  expect(grownComposer.controlSizes).toHaveLength(3);
  for (const control of grownComposer.controlSizes) {
    expect(control.width).toBeGreaterThanOrEqual(44);
    expect(control.height).toBeGreaterThanOrEqual(44);
  }
  if (isCoarseLandscape) {
    expect(grownComposer.textareaHeight).toBeLessThanOrEqual(72);
    expect(grownComposer.composerTop - grownComposer.toolbarBottom).toBeGreaterThanOrEqual(56);
    expect(grownComposer.systemBottom).toBeLessThanOrEqual(grownComposer.composerTop - 8);
  } else {
    expect(grownComposer.textareaHeight).toBeLessThanOrEqual(132);
  }

  const historyTrigger = page.locator('[aria-label="打开历史问答"]');
  await historyTrigger.click();
  await expect(historyTrigger).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog", { name: "历史问答" })).toBeVisible();
  await expect(historyTrigger).toHaveCSS("background-color", "rgb(40, 92, 80)");
  await expect(historyTrigger).toHaveCSS("color", "rgb(255, 253, 247)");
  await page.getByRole("dialog", { name: "历史问答" }).getByRole("button", { name: "关闭历史问答" }).click();
  await expect(historyTrigger).toHaveAttribute("aria-pressed", "false");
  await expect(historyTrigger).toHaveCSS("background-color", layout.historyBackground);
  await expect(historyTrigger).toHaveCSS("color", layout.historyColor);
  expect(pageErrors).toEqual([]);
});

test("keeps final message tools above in-flow prompts and the composer", async ({ page }, testInfo) => {
  const isCoarseLandscape = await openFixture(page, testInfo, "tools");
  const messages = page.locator(".ai-message-list");
  if (isCoarseLandscape) {
    await page.locator(".chat-composer textarea").fill(saturatedInput);
  }
  await messages.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "auto" }));

  const geometry = await page.evaluate(() => {
    const messages = document.querySelector<HTMLElement>(".ai-message-list")!;
    const prompts = document.querySelector<HTMLElement>(".quick-prompts")!;
    const composer = document.querySelector<HTMLElement>(".chat-composer")!;
    const tools = [...messages.querySelectorAll<HTMLElement>(".chat-message-tools")].at(-1)!;
    const userRow = [...messages.querySelectorAll<HTMLElement>(".chat-row.user")].at(-1)!;
    const userAvatar = userRow.querySelector<HTMLElement>(".chat-avatar")!;
    const userBody = userRow.querySelector<HTMLElement>(".chat-message-body")!;
    const toolbar = document.querySelector<HTMLElement>(".mobile-ai-toolbar")!;
    const textarea = composer.querySelector<HTMLTextAreaElement>("textarea")!;
    const dock = document.querySelector<HTMLElement>(".mobile-bottom-nav")!;
    return {
      promptsInMessageFlow: prompts.parentElement === messages,
      toolsBottom: tools.getBoundingClientRect().bottom,
      promptsTop: prompts.getBoundingClientRect().top,
      promptsBottom: prompts.getBoundingClientRect().bottom,
      composerTop: composer.getBoundingClientRect().top,
      composerBottom: composer.getBoundingClientRect().bottom,
      dockTop: dock.getBoundingClientRect().top,
      toolbarBottom: toolbar.getBoundingClientRect().bottom,
      textareaHeight: textarea.getBoundingClientRect().height,
      promptDisplay: getComputedStyle(prompts).display,
      userGridColumns: getComputedStyle(userRow).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
      userAvatarColumn: getComputedStyle(userAvatar).gridColumnStart,
      userBodyColumn: getComputedStyle(userBody).gridColumnStart,
      userCopyDisplay: getComputedStyle(userRow.querySelector<HTMLElement>(".chat-copy")!).display,
      composerHintDisplay: getComputedStyle(composer.querySelector<HTMLElement>(".composer-hint")!).display,
    };
  });

  expect(geometry.promptsInMessageFlow).toBe(true);
  expect(geometry.userGridColumns).toBe(2);
  expect(geometry.userAvatarColumn).toBe("1");
  expect(geometry.userBodyColumn).toBe("2");
  expect(geometry.userCopyDisplay).toBe("none");
  expect(geometry.composerHintDisplay).toBe("none");
  if (isCoarseLandscape) {
    expect(geometry.promptDisplay).toBe("none");
    expect(geometry.textareaHeight).toBeLessThanOrEqual(72);
    expect(geometry.composerTop - geometry.toolbarBottom).toBeGreaterThanOrEqual(56);
    expect(geometry.toolsBottom).toBeLessThanOrEqual(geometry.composerTop - 8);
    expect(geometry.composerBottom).toBeLessThanOrEqual(geometry.dockTop - 12);
  } else {
    expect(geometry.toolsBottom).toBeLessThanOrEqual(geometry.promptsTop - 8);
    expect(geometry.promptsBottom).toBeLessThanOrEqual(geometry.composerTop - 8);
  }
});
