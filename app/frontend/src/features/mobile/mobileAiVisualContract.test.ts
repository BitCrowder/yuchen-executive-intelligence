// @ts-expect-error -- Vitest runs in Node; the browser-only frontend tsconfig intentionally omits Node types.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./mobile.css", import.meta.url), "utf8");
const mobileMediaStart = css.indexOf("@media (max-width: 767px)");
const mobileMediaEnd = css.indexOf("\n@media (pointer: coarse)", mobileMediaStart);
const cssOutsidePrimaryMobileMedia = `${css.slice(0, mobileMediaStart)}${css.slice(mobileMediaEnd)}`;

function selectorsOutsidePrimaryMobileMedia(source: string) {
  const withoutComments = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors: string[] = [];

  function matchingBrace(openIndex: number) {
    let depth = 1;
    for (let index = openIndex + 1; index < withoutComments.length; index += 1) {
      if (withoutComments[index] === "{") depth += 1;
      if (withoutComments[index] === "}") depth -= 1;
      if (depth === 0) return index;
    }
    return withoutComments.length - 1;
  }

  function collect(start: number, end: number) {
    let cursor = start;
    while (cursor < end) {
      while (/\s/.test(withoutComments[cursor] ?? "")) cursor += 1;
      const openIndex = withoutComments.indexOf("{", cursor);
      if (openIndex < 0 || openIndex >= end) return;
      const semicolonIndex = withoutComments.indexOf(";", cursor);
      if (semicolonIndex >= 0 && semicolonIndex < openIndex) {
        cursor = semicolonIndex + 1;
        continue;
      }
      const header = withoutComments.slice(cursor, openIndex).trim();
      const closeIndex = matchingBrace(openIndex);
      if (header.startsWith("@")) {
        collect(openIndex + 1, closeIndex);
      } else if (header) {
        selectors.push(header);
      }
      cursor = closeIndex + 1;
    }
  }

  collect(0, withoutComments.length);
  return selectors;
}

describe("mobile AI visual system CSS contract", () => {
  it("uses ledger action states and conversation surfaces", () => {
    expect(css).toMatch(/\.mobile-ai-actions button\[aria-pressed="true"\]/);
    expect(css).toMatch(/\.ai-chat-shell\.mobile \.chat-system-note/);
    expect(css).not.toMatch(/\.ai-chat-shell\.mobile \.send-button\s*\{[^}]*linear-gradient/s);
  });

  it("lays quick prompts out as a scrollbar-free two-column grid", () => {
    expect(css).toMatch(/\.ai-chat-shell\.mobile \.ai-message-list > \.quick-prompts\s*\{[^}]*position:\s*static[^}]*display:\s*grid/s);
    expect(css).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    expect(css).toMatch(/\.ai-chat-shell\.mobile \.ai-message-list > \.quick-prompts\s*\{[^}]*scrollbar-width:\s*none/s);
    expect(css).toMatch(/\.ai-chat-shell\.mobile \.quick-prompts::-webkit-scrollbar\s*\{[^}]*display:\s*none/s);
    expect(css).toMatch(
      /@media \(pointer: coarse\) and \(max-height: 540px\)[\s\S]*?\.ai-chat-shell\.mobile textarea\s*\{[^}]*max-height:\s*72px;/,
    );
  });

  it("keeps redesigned rules inside the mobile media query or the mobile chat shell", () => {
    expect(mobileMediaStart).toBeGreaterThanOrEqual(0);
    expect(mobileMediaEnd).toBeGreaterThan(mobileMediaStart);

    const redesignedClassNames = [
      "mobile-ai-toolbar",
      "mobile-ai-model",
      "mobile-ai-actions",
      "ai-message-list",
      "chat-system-note",
      "chat-row",
      "chat-message-tools",
      "quick-prompts",
      "chat-composer",
      "send-button",
    ];
    const selectorGroups = selectorsOutsidePrimaryMobileMedia(cssOutsidePrimaryMobileMedia);

    for (const selectorGroup of selectorGroups) {
      for (const selector of selectorGroup.split(",").map((part) => part.trim())) {
        if (redesignedClassNames.some((className) => selector.includes(`.${className}`))) {
          expect(selector).toContain(".ai-chat-shell.mobile");
        }
      }
    }
  });

  it("inspects the first selector inside every secondary media block", () => {
    const isolatedMutation = `
      @media (prefers-contrast: more) {
        .quick-prompts { position: absolute; }
        .scope-sentinel { display: block; }
      }
    `;

    expect(selectorsOutsidePrimaryMobileMedia(isolatedMutation)).toContain(".quick-prompts");
  });
});
