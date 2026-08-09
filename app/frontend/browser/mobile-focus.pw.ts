import { expect, test, type Locator } from "@playwright/test";

type Rgba = { red: number; green: number; blue: number; alpha: number };

function parseColor(value: string): Rgba | null {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const channels = match[1].replace("/", " ").split(/[\s,]+/).filter(Boolean).map(Number);
  if (channels.length < 3 || channels.some(Number.isNaN)) return null;
  return {
    red: channels[0],
    green: channels[1],
    blue: channels[2],
    alpha: channels[3] ?? 1,
  };
}

function luminance(color: Rgba) {
  const channels = [color.red, color.green, color.blue].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(left: Rgba, right: Rgba) {
  const [lighter, darker] = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

async function focusedStyle(locator: Locator) {
  await expect(locator).toBeFocused();
  expect(await locator.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
  return locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backgroundColor: style.backgroundColor,
      boxShadow: style.boxShadow,
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
    };
  });
}

function expectOpaqueTwoToneIndicator(style: Awaited<ReturnType<typeof focusedStyle>>) {
  const ring = parseColor(style.outlineColor);
  const halo = parseColor(style.boxShadow);

  expect(style.outlineStyle).toBe("solid");
  expect(style.outlineWidth).toBe("3px");
  expect(ring).toEqual({ red: 112, green: 72, blue: 23, alpha: 1 });
  expect(halo).toEqual({ red: 255, green: 253, blue: 247, alpha: 1 });
  expect(contrastRatio(ring!, halo!)).toBeGreaterThanOrEqual(3);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/browser/mobile-focus.html");
});

test("keeps the selected Data Center tab focus indicator opaque after the final cascade", async ({ page }) => {
  const selectedTab = page.locator('.data-center-tab[aria-selected="true"]');

  await page.keyboard.press("Tab");
  const selectedStyle = await focusedStyle(selectedTab);
  expectOpaqueTwoToneIndicator(selectedStyle);
  const selectedBackground = parseColor(selectedStyle.backgroundColor);
  const selectedHalo = parseColor(selectedStyle.boxShadow);
  expect(contrastRatio(selectedHalo!, selectedBackground!)).toBeGreaterThanOrEqual(3);
});

test("keeps the statement expand focus indicator opaque after the final cascade", async ({ page }) => {
  const expandButton = page.locator(".statement-expand-button");

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const expandStyle = await focusedStyle(expandButton);
  expectOpaqueTwoToneIndicator(expandStyle);
  const expandBackground = parseColor(expandStyle.backgroundColor);
  const expandRing = parseColor(expandStyle.outlineColor);
  expect(contrastRatio(expandRing!, expandBackground!)).toBeGreaterThanOrEqual(3);
});
