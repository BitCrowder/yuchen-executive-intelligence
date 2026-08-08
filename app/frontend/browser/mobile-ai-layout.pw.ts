import { expect, test } from "@playwright/test";

test("keeps the production mobile AI workspace compact across the complete phone query", async ({ page }, testInfo) => {
  const isCoarseLandscape = testInfo.project.name === "844x390 coarse";
  if (isCoarseLandscape) {
    expect(testInfo.project.use.hasTouch).toBe(true);
    expect(testInfo.project.use.isMobile).toBe(true);
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  }

  await page.goto("/browser/mobile-ai.html");
  const shell = page.locator(".ai-chat-shell.mobile");
  await shell.waitFor();

  if (process.env.MOBILE_AI_INJECT_DESKTOP_LEAK === "1") {
    await page.addStyleTag({
      content: `
        .ai-chat-shell.mobile .chat-row.user { grid-template-columns: 32px minmax(0, 680px) 34px; }
        .ai-chat-shell.mobile .chat-row.user .chat-avatar { grid-column: 3; }
        .ai-chat-shell.mobile .chat-copy { display: grid; }
        .ai-chat-shell.mobile .composer-hint { display: flex; }
        .ai-chat-shell.mobile .chat-composer { min-height: 227px; }
      `,
    });
  }

  await expect(shell).toHaveCSS("display", "block");
  if (isCoarseLandscape) {
    expect(await page.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight },
      maxTouchPoints: navigator.maxTouchPoints,
      coarse: matchMedia("(pointer: coarse)").matches,
      maxWidth760: matchMedia("(max-width: 760px)").matches,
      shortCoarse: matchMedia("(max-height: 430px) and (pointer: coarse)").matches,
      productMobile: matchMedia("(max-width: 767px), (pointer: coarse) and (max-height: 540px)").matches,
    }))).toEqual({
      viewport: { width: 844, height: 390 },
      maxTouchPoints: 1,
      coarse: true,
      maxWidth760: false,
      shortCoarse: true,
      productMobile: true,
    });
  }

  const layout = await page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>(".ai-chat-shell.mobile")!;
    const main = shell.querySelector<HTMLElement>(".ai-chat-main")!;
    const toolbar = shell.querySelector<HTMLElement>(".mobile-ai-toolbar")!;
    const row = shell.querySelector<HTMLElement>(".chat-row.user")!;
    const avatar = row.querySelector<HTMLElement>(".chat-avatar")!;
    const body = row.querySelector<HTMLElement>(".chat-message-body")!;
    const copy = row.querySelector<HTMLElement>(".chat-copy")!;
    const hint = shell.querySelector<HTMLElement>(".composer-hint")!;
    const composer = shell.querySelector<HTMLElement>(".chat-composer")!;
    const messages = shell.querySelector<HTMLElement>(".ai-message-list")!;
    const shellRect = shell.getBoundingClientRect();
    const mainRect = main.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const avatarRect = avatar.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    const composerRect = composer.getBoundingClientRect();
    const messagesRect = messages.getBoundingClientRect();
    const rowStyle = getComputedStyle(row);
    const composerStyle = getComputedStyle(composer);
    const messagesStyle = getComputedStyle(messages);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      coarsePointer: matchMedia("(pointer: coarse)").matches,
      shellDisplay: getComputedStyle(shell).display,
      shellWidth: shellRect.width,
      mainWidth: mainRect.width,
      gridColumns: rowStyle.gridTemplateColumns.split(/\s+/).filter(Boolean),
      avatarGridColumn: getComputedStyle(avatar).gridColumnStart,
      bodyGridColumn: getComputedStyle(body).gridColumnStart,
      avatarAtRowStart: Math.abs(avatarRect.left - rowRect.left),
      bodyAfterAvatar: bodyRect.left >= avatarRect.right,
      copyDisplay: getComputedStyle(copy).display,
      hintDisplay: getComputedStyle(hint).display,
      composerHeight: composerRect.height,
      composerTop: composerRect.top,
      composerBottom: composerRect.bottom,
      composerPosition: composerStyle.position,
      mainHeight: mainRect.height,
      mainBottom: mainRect.bottom,
      toolbarBottom: toolbarRect.bottom,
      messagesHeight: messagesRect.height,
      messagesPaddingBottom: Number.parseFloat(messagesStyle.paddingBottom),
      noHorizontalOverflow:
        document.documentElement.scrollWidth <= innerWidth + 1 && document.body.scrollWidth <= innerWidth + 1,
    };
  });

  expect(layout.shellDisplay).toBe("block");
  expect(Math.abs(layout.shellWidth - layout.mainWidth)).toBeLessThanOrEqual(1);
  expect(layout.gridColumns).toHaveLength(2);
  expect(layout.avatarGridColumn).toBe("1");
  expect(layout.bodyGridColumn).toBe("2");
  expect(layout.avatarAtRowStart).toBeLessThanOrEqual(1);
  expect(layout.bodyAfterAvatar).toBe(true);
  expect(layout.copyDisplay).toBe("none");
  expect(layout.hintDisplay).toBe("none");
  expect(layout.composerPosition).toBe("absolute");
  expect(layout.composerTop).toBeGreaterThan(layout.toolbarBottom + 24);
  expect(layout.composerBottom).toBeLessThanOrEqual(layout.mainBottom + 1);
  expect(layout.composerHeight / layout.mainHeight).toBeLessThan(0.55);
  expect(layout.messagesHeight).toBeGreaterThan(layout.composerHeight);
  expect(layout.messagesPaddingBottom).toBeGreaterThanOrEqual(layout.composerHeight + 10);
  expect(layout.noHorizontalOverflow).toBe(true);

  if (isCoarseLandscape) {
    expect(layout.viewport).toEqual({ width: 844, height: 390 });
    expect(layout.coarsePointer).toBe(true);
    expect(layout.composerHeight).toBeLessThan(120);
  } else {
    expect(layout.viewport).toEqual({ width: 744, height: 1133 });
  }
});
