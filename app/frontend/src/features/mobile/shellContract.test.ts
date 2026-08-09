// @ts-expect-error -- Vitest runs in Node; the browser-only frontend tsconfig intentionally omits Node types.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const appSource = readFileSync(new URL("../../App.tsx", import.meta.url), "utf8");
const shellSource = readFileSync(new URL("./MobileAppShell.tsx", import.meta.url), "utf8");
const sheetSource = readFileSync(new URL("./MobileBottomSheet.tsx", import.meta.url), "utf8");
const mobileCss = readFileSync(new URL("./mobile.css", import.meta.url), "utf8");

function ruleBody(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return mobileCss.match(new RegExp(`${escaped} \\{([^}]*)\\}`))?.[1] ?? "";
}

function customProperty(name: string) {
  return mobileCss.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6});`))?.[1] ?? "";
}

function declaredProperty(selector: string, property: string) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return ruleBody(selector).match(new RegExp(`(?:^|\\n)\\s*${escaped}:\\s*([^;]+);`))?.[1].trim() ?? "";
}

function resolveHexColor(value: string) {
  const customPropertyName = value.match(/^var\((--[^)]+)\)$/)?.[1];
  return customPropertyName ? customProperty(customPropertyName) : value;
}

function relativeLuminance(hex: string) {
  const channels = hex.slice(1).match(/../g)?.map((channel) => Number.parseInt(channel, 16) / 255) ?? [];
  const [red, green, blue] = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string) {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort((left, right) => right - left);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe("mobile Help integration", () => {
  it("mounts ProductTour alongside the phone shell", () => {
    const phoneBranch = appSource.slice(
      appSource.indexOf("if (isPhoneLayout)"),
      appSource.indexOf('<main className="app-frame">'),
    );
    expect(phoneBranch).toMatch(/<\/MobileAppShell>\s*<ProductTour\b/);
  });

  it("closes More before invoking the Help callback", () => {
    const helpHandler = shellSource.match(/onClick=\{\(\) => \{([\s\S]*?)\}\}\s*>\s*<CircleHelp/)?.[1] ?? "";
    expect(helpHandler.indexOf("closeMore();")).toBeGreaterThanOrEqual(0);
    expect(helpHandler.indexOf("props.onOpenHelp();")).toBeGreaterThan(helpHandler.indexOf("closeMore();"));
  });
});

describe("mobile shell CSS contracts", () => {
  it("keeps the More trigger and dialog id in sync", () => {
    expect(shellSource).toContain('aria-controls="mobile-more-sheet"');
    expect(shellSource).toMatch(/<MobileBottomSheet[\s\S]*?id="mobile-more-sheet"/);
    expect(sheetSource).toContain("id={id}");
  });

  it("uses landscape safe-area insets for every shell edge", () => {
    expect(ruleBody(".mobile-app-header")).toContain(
      "padding: env(safe-area-inset-top) max(12px, env(safe-area-inset-right)) 0 max(12px, env(safe-area-inset-left));",
    );
    expect(ruleBody(".mobile-content")).toContain(
      "padding: 12px max(12px, env(safe-area-inset-right)) calc(78px + env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));",
    );
    expect(ruleBody(".mobile-bottom-nav")).toContain("right: max(8px, env(safe-area-inset-right));");
    expect(ruleBody(".mobile-bottom-nav")).toContain("left: max(8px, env(safe-area-inset-left));");
    expect(ruleBody(".mobile-sheet-body")).toContain(
      "padding: 10px max(12px, env(safe-area-inset-right)) 18px max(12px, env(safe-area-inset-left));",
    );
    expect(ruleBody(".mobile-bottom-sheet > header")).toContain(
      "padding: 8px max(14px, env(safe-area-inset-right)) 10px max(14px, env(safe-area-inset-left));",
    );
  });

  it("uses sans-serif for the More sheet heading", () => {
    const heading = ruleBody(".mobile-bottom-sheet > header h2");
    expect(heading).toContain("sans-serif");
    expect(heading).not.toMatch(/Songti|STSong|,\s*serif;/);
  });

  it("uses 140ms state transitions and removes them for reduced motion", () => {
    expect(ruleBody(".mobile-bottom-nav button")).toContain(
      "transition: color 140ms ease, background-color 140ms ease;",
    );
    expect(ruleBody(".mobile-more-row")).toContain(
      "transition: color 140ms ease, border-color 140ms ease, background-color 140ms ease;",
    );
    expect(mobileCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.mobile-more-button,[\s\S]*\.mobile-bottom-nav button,[\s\S]*\.mobile-more-row[\s\S]*transition: none;/,
    );
  });

  it("applies the final mobile interaction and readability states", () => {
    expect(ruleBody(".mobile-app-shell button, .mobile-app-shell a")).toContain("-webkit-tap-highlight-color: transparent;");
    expect(ruleBody(".mobile-app-shell button:active, .mobile-app-shell a:active")).toContain("transform: translateY(1px);");
    expect(ruleBody(".mobile-app-shell :focus-visible")).toContain("outline: 3px solid var(--mobile-focus-ring);");
    expect(ruleBody(".mobile-app-shell :focus-visible")).toContain("box-shadow: 0 0 0 2px var(--mobile-focus-halo);");
    expect(mobileCss).not.toMatch(/:focus-visible\s*\{[^}]*mobile-ledger-brass/);
    expect(ruleBody(".mobile-app-shell .notice, .mobile-app-shell .loading-panel")).toContain("border-radius: 6px;");
    expect(ruleBody(".mobile-app-shell .panel-kicker")).toContain("color: var(--mobile-ledger-red);");
    expect(ruleBody(".mobile-app-shell h1, .mobile-app-shell h2, .mobile-app-shell h3, .mobile-app-shell p")).toContain("overflow-wrap: anywhere;");
    expect(ruleBody(".mobile-app-shell img, .mobile-app-shell svg, .mobile-app-shell canvas")).toContain("max-width: 100%;");
    expect(ruleBody(".mobile-app-shell button:disabled")).toContain("opacity: 0.56;");
    expect(mobileCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.mobile-app-shell \*,[\s\S]*transition-duration: \.01ms !important;/,
    );
  });

  it("meets contrast requirements for muted labels and the two-tone focus indicator", () => {
    const paper = customProperty("--mobile-ledger-paper");
    const sheet = customProperty("--mobile-ledger-sheet");
    const green = customProperty("--mobile-ledger-green");
    const muted = customProperty("--mobile-ledger-muted");
    const focusRing = customProperty("--mobile-focus-ring");
    const focusHalo = customProperty("--mobile-focus-halo");

    expect(contrastRatio(muted, paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(muted, sheet)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(focusRing, paper)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(focusRing, sheet)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(focusHalo, green)).toBeGreaterThanOrEqual(3);
  });

  it.each([
    ["inactive bottom navigation", ".mobile-bottom-nav button"],
    ["KPI helper", ".mobile-daily-kpi small"],
  ])("checks the actual %s color against its mobile surface", (_label, selector) => {
    const sheet = customProperty("--mobile-ledger-sheet");
    const color = resolveHexColor(declaredProperty(selector, "color"));

    expect(color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(contrastRatio(color, sheet)).toBeGreaterThanOrEqual(4.5);
  });

  it("reserves Songti for the page title and executive conclusions", () => {
    expect(mobileCss.match(/"Songti SC"/g)).toHaveLength(3);
    expect(ruleBody(".mobile-ai-title h3")).toContain("sans-serif");
    expect(mobileCss).toMatch(/\.mobile-secondary-page \{[^}]*font-family:/);
  });

  it("keeps inactive secondary choices quiet and reserves dark fills for selection", () => {
    const inactiveTab = ruleBody(".mobile-secondary-page .data-center-tab");
    const activeTab = ruleBody(".mobile-secondary-page .data-center-tab[aria-selected=\"true\"]");
    expect(inactiveTab).toContain("background: transparent;");
    expect(activeTab).toContain("background: var(--mobile-ledger-green);");
    expect(ruleBody(".mobile-secondary-page select, .mobile-secondary-page input")).toContain(
      "background-color: var(--mobile-ledger-sheet);",
    );
  });

  it("replaces connected desktop glass surfaces with crisp mobile ledger surfaces", () => {
    const groupedSurfaces = ruleBody(
      ".mobile-secondary-page .workspace, .mobile-secondary-page .quality-panel, .mobile-secondary-page .hero-panel, .mobile-secondary-page .table-lens-controls, .mobile-secondary-page .statement-table-panel, .mobile-secondary-page .governance-panel, .mobile-secondary-page .settings-ops-panel, .mobile-secondary-page .metric-layer-panel",
    );
    expect(groupedSurfaces).toContain("border: 1px solid var(--mobile-ledger-line);");
    expect(groupedSurfaces).toContain("border-radius: 6px;");
    expect(groupedSurfaces).toContain("background: var(--mobile-ledger-sheet);");
    expect(groupedSurfaces).toContain("backdrop-filter: none;");
    expect(groupedSurfaces).not.toContain("gradient");

    for (const selector of [
      ".mobile-secondary-page .data-center-lens-panel .table-lens-hero",
      ".mobile-secondary-page .financial-statement-book",
      ".mobile-secondary-page .formal-statement-title",
      ".mobile-secondary-page .statement-expand-button",
    ]) {
      const body = ruleBody(selector);
      expect(body).toContain("background: var(--mobile-ledger-sheet);");
      expect(body).not.toContain("gradient");
    }
    expect(ruleBody(".mobile-secondary-page .statement-expand-button")).toContain("border-radius: 4px;");
    expect(ruleBody(".mobile-secondary-page .statement-expand-button")).toContain("box-shadow: none;");
  });

  it("announces dynamic interface failures without duplicating visible copy", () => {
    expect(appSource).toContain('<section className="notice error" role="alert">');
    expect(appSource.match(/<section className="notice error" role="alert">/g)).toHaveLength(1);
  });
});

describe("mobile operations hierarchy", () => {
  it("routes phone actions through the mobile variant and wraps every secondary page", () => {
    const phoneBranch = appSource.slice(
      appSource.indexOf("if (isPhoneLayout)"),
      appSource.indexOf('<main className="app-frame">'),
    );
    expect(phoneBranch).toMatch(/<ActionCenterView[\s\S]*?variant="mobile"/);
    expect(phoneBranch.match(/className="mobile-secondary-page"/g)).toHaveLength(4);
  });

  it("keeps the phone action flow ordered and excludes desktop columns", () => {
    const mobileActionBranch = appSource.slice(
      appSource.indexOf('if (variant === "mobile")'),
      appSource.indexOf('<section className="hero-panel action-hero">'),
    );
    const sequence = [
      "mobile-action-conclusion",
      "mobile-action-summary",
      "mobile-action-form",
      "mobile-action-list",
      "mobile-action-actions",
    ].map((className) => mobileActionBranch.indexOf(className));
    expect(sequence.every((index) => index >= 0)).toBe(true);
    expect(sequence).toEqual([...sequence].sort((a, b) => a - b));
    expect(mobileActionBranch).not.toContain("action-board");
  });

  it("renders mobile counts and conclusions from the explicit action view state", () => {
    const mobileActionBranch = appSource.slice(
      appSource.indexOf('if (variant === "mobile")'),
      appSource.indexOf('<section className="hero-panel action-hero">'),
    );
    expect(appSource).toContain("buildMobileActionViewState(actionCenter, isLoadingActions, actionFetchError)");
    expect(mobileActionBranch).toContain("mobileActionState.summary.total");
    expect(mobileActionBranch).toContain("mobileActionState.headline");
    expect(mobileActionBranch).toContain("mobileActionState.canRetry");
    expect(mobileActionBranch).not.toContain("actionCenter?.summary");
  });

  it("clears fetch failures on retry and keeps mutation failures out of fetch state", () => {
    const loadActionCenter = appSource.slice(
      appSource.indexOf("const loadActionCenter"),
      appSource.indexOf("useEffect(() =>", appSource.indexOf("const loadActionCenter")),
    );
    expect(loadActionCenter).toContain("setIsLoadingActions(true)");
    expect(loadActionCenter).toContain("setActionFetchError(null)");
    expect(loadActionCenter.indexOf("setActionFetchError(null)")).toBeLessThan(loadActionCenter.indexOf("fetchActionCenter(controller.signal)"));
    expect(loadActionCenter).toContain("const generation = ++loadGenerationRef.current");
    expect(loadActionCenter).toContain("generation === loadGenerationRef.current");
    expect(appSource).toContain("const [actionMutationError, setActionMutationError]");
    expect(appSource).toContain("buildMobileActionViewState(actionCenter, isLoadingActions, actionFetchError)");
    expect(appSource).not.toContain("buildMobileActionViewState(actionCenter, isLoadingActions, actionMutationError)");
  });

  it("contains table scroll hints only behind the mobile variant", () => {
    expect(appSource).toMatch(/variant === "mobile"\s*&&\s*<p className="mobile-table-scroll-hint">左右滑动查看完整表格<\/p>/);
  });

  it("makes every mobile financial table a labelled keyboard-scroll region", () => {
    const tableLens = appSource.slice(
      appSource.indexOf("function StatementTableLensView"),
      appSource.indexOf("function StatementFullscreenModal"),
    );
    expect(tableLens.match(/aria-label=\{variant === "mobile" \? "完整财务报表，可左右滑动" : undefined\}/g)).toHaveLength(3);
    expect(tableLens.match(/role=\{variant === "mobile" \? "region" : undefined\}/g)).toHaveLength(3);
    expect(tableLens.match(/tabIndex=\{variant === "mobile" \? 0 : undefined\}/g)).toHaveLength(3);
  });
});

describe("mobile operations overflow contracts", () => {
  it("uses two compact action columns and one ordered list", () => {
    expect(ruleBody(".mobile-action-summary")).toContain("grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(ruleBody(".mobile-action-list")).toContain("display: grid;");
    expect(ruleBody(".mobile-action-list .action-card")).toContain("min-width: 0;");
  });

  it("stacks health cards and confines wide tables to their wrappers", () => {
    expect(ruleBody(".mobile-secondary-page .system-health-grid")).toContain("grid-template-columns: 1fr;");
    const tableWrappers = ruleBody(".mobile-secondary-page .formal-table-wrap, .mobile-secondary-page .statement-table-wrap");
    expect(tableWrappers).toContain("max-width: 100%;");
    expect(tableWrappers).toContain("overflow-x: auto;");
    expect(ruleBody(".mobile-secondary-page .formal-statement-table")).toContain("min-width: 680px;");
    expect(ruleBody(".mobile-secondary-page .formal-balance-table, .mobile-secondary-page .statement-table")).toContain("min-width: 920px;");
  });

  it("preserves 44px mobile operation targets", () => {
    expect(ruleBody(".mobile-action-page button, .mobile-secondary-page button, .mobile-secondary-page input, .mobile-secondary-page select"))
      .toContain("min-height: 44px;");
  });
});

describe("mobile AI workspace contracts", () => {
  const phoneBranch = appSource.slice(
    appSource.indexOf("if (isPhoneLayout)"),
    appSource.indexOf('<main className="app-frame">'),
  );
  const aiWorkspace = appSource.slice(
    appSource.indexOf("function AiChatWorkspace"),
    appSource.indexOf("function ChatMessageView"),
  );

  it("routes only the phone AI view through the mobile variant", () => {
    expect(phoneBranch).toMatch(/view === "ai-diagnosis"[\s\S]*?<AiChatWorkspace[\s\S]*?variant="mobile"/);
    expect(phoneBranch).not.toContain("<AiDiagnosisView");
    expect(appSource).toContain('variant?: "page" | "drawer" | "mobile"');
  });

  it("keeps history and context in mutually exclusive bottom sheets", () => {
    expect(aiWorkspace).toContain('const [mobileLayer, setMobileLayer] = useState<MobileLayer>("none")');
    expect(aiWorkspace).toContain('setMobileLayer((current) => openMobileLayer(current, "history"))');
    expect(aiWorkspace).toContain('setMobileLayer((current) => openMobileLayer(current, "context"))');
    expect(aiWorkspace).toContain('open={mobileLayer === "history"}');
    expect(aiWorkspace).toContain('open={mobileLayer === "context"}');
    expect(aiWorkspace).toMatch(/switchConversation\(item\.conversation\.id\);[\s\S]*?dismissMobileLayer\(\)/);
    expect(aiWorkspace).toMatch(/variant === "page" && !isHistoryCollapsed && \(\s*<aside className="ai-history-panel"/);
  });

  it("renders the two-second context notice outside the scrolling message list", () => {
    expect(aiWorkspace).toContain("setShowMobileContextToast(true)");
    expect(aiWorkspace).toContain("scheduleAutoDismiss(() => setShowMobileContextToast(false), 2000)");
    const toastIndex = aiWorkspace.indexOf('className="mobile-context-toast"');
    const messageListIndex = aiWorkspace.indexOf('className="ai-message-list"');
    expect(toastIndex).toBeGreaterThan(aiWorkspace.indexOf('className="ai-chat-main"'));
    expect(toastIndex).toBeLessThan(messageListIndex);
    expect(aiWorkspace).toContain('className="mobile-context-toast" role="status"');
    expect(aiWorkspace.match(/className="mobile-context-toast"[^>]*>/)?.[0]).not.toContain("tabIndex");
  });

  it("gives Chinese labels to mobile icon-only history, context, and close controls", () => {
    expect(aiWorkspace).toContain('aria-label="打开历史问答"');
    expect(aiWorkspace).toContain('aria-label="打开经营上下文"');
    expect(sheetSource).toContain('aria-label={`关闭${title}`}');
  });

  it("tracks and cleans up the mobile visual viewport height", () => {
    expect(aiWorkspace).toContain("if (!isMobile || !window.visualViewport) return");
    expect(aiWorkspace).toContain('style.setProperty("--mobile-visual-height"');
    expect(aiWorkspace).toContain('viewport.addEventListener("resize", update)');
    expect(aiWorkspace).toContain('viewport.removeEventListener("resize", update)');
    expect(aiWorkspace).toContain('style.removeProperty("--mobile-visual-height")');
  });

  it("keeps chat full width while sheets and the notice stay out of layout flow", () => {
    expect(ruleBody(".ai-chat-shell.mobile")).toContain("display: block;");
    expect(ruleBody(".ai-chat-shell.mobile")).toContain("min-width: 0;");
    const main = ruleBody(".ai-chat-shell.mobile .ai-chat-main");
    expect(main).toContain("position: relative;");
    expect(main).toContain("width: 100%;");
    expect(ruleBody(".ai-chat-shell.mobile .ai-message-list")).toContain("min-width: 0;");
    const toast = ruleBody(".mobile-context-toast");
    expect(toast).toContain("position: absolute;");
    expect(toast).toContain("pointer-events: none;");
  });

  it("keeps mobile controls, composer, and reduced motion accessible", () => {
    expect(ruleBody(".mobile-ai-toolbar button")).toContain("min-height: 44px;");
    expect(ruleBody(".ai-chat-shell.mobile textarea")).toContain("font-size: 16px;");
    expect(mobileCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.mobile-context-toast[\s\S]*animation: none;/,
    );
  });

  it("contains compact chat overrides across the complete phone query", () => {
    const phoneQuery = mobileCss.slice(
      mobileCss.indexOf("@media (max-width: 767px), (pointer: coarse) and (max-height: 540px)"),
      mobileCss.indexOf("@media (prefers-reduced-motion: reduce)"),
    );
    expect(phoneQuery).toContain(".ai-chat-shell.mobile .chat-row.user .chat-avatar");
    expect(phoneQuery).toMatch(/\.ai-chat-shell\.mobile \.chat-row\.user \.chat-avatar[\s\S]*?grid-column: 1;/);
    expect(phoneQuery).toMatch(/\.ai-chat-shell\.mobile \.chat-copy[\s\S]*?display: none;/);
    expect(phoneQuery).toMatch(/\.ai-chat-shell\.mobile \.composer-hint[\s\S]*?display: none;/);
    expect(phoneQuery).toMatch(/\.ai-chat-shell\.mobile \.chat-avatar[\s\S]*?width: 30px;/);
    expect(aiWorkspace).not.toContain('className="composer-tools"');
    for (const removedLabel of ["1 个 Agent 持续跟进", "会话灵感", "消息总结", "全部知识"]) {
      expect(aiWorkspace).not.toContain(removedLabel);
    }
    expect(mobileCss).not.toContain(".composer-tools");
    expect(phoneQuery).toMatch(
      /@media \(pointer: coarse\) and \(max-height: 540px\)[\s\S]*?\.ai-chat-shell\.mobile \.ai-message-list > \.quick-prompts\s*\{[\s\S]*?display: none;/,
    );
  });
});
