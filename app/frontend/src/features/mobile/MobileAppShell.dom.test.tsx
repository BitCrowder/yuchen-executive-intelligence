// @vitest-environment jsdom

import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MobileAppShell } from "./MobileAppShell";
import type { ViewKey } from "./model";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

function Harness({ rescanError = null, refreshError = null }: { rescanError?: string | null; refreshError?: string | null }) {
  const [view, setView] = useState<ViewKey>("dashboard");
  return <MobileAppShell view={view} period="2026-06" roleLabel="老板" userName="测试用户"
    isLoading={false} isRescanning={false} isRefreshingSnapshot={false}
    rescanError={rescanError} refreshSnapshotError={refreshError}
    onNavigate={setView} onRescan={() => undefined} onRefreshSnapshot={() => undefined}
    onOpenHelp={() => undefined} onLogout={() => undefined}><span>内容</span></MobileAppShell>;
}

describe("MobileAppShell mobile navigation and sheet history", () => {
  let container: HTMLDivElement;
  let root: Root;
  let mounted: boolean;
  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    history.replaceState({}, "", "/mobile-shell");
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    mounted = true;
    act(() => root.render(<Harness />));
  });
  afterEach(() => {
    if (mounted) act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("closes More on popstate, preserves the business view, and restores focus", () => {
    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="打开更多功能"]')!;
    trigger.focus();
    act(() => trigger.click());
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(history.state).toMatchObject({ mobileSheet: expect.any(String) });

    act(() => window.dispatchEvent(new PopStateEvent("popstate", { state: {} })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toContain("经营");
  });

  it("consumes the sentinel exactly once when Escape closes More", () => {
    const trigger = container.querySelector<HTMLButtonElement>('[aria-label="打开更多功能"]')!;
    trigger.focus();
    act(() => trigger.click());
    const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(back).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(trigger);
  });

  it("consumes an active sentinel safely when the shell unmounts", () => {
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开更多功能"]')!.click());
    const cycle = history.state?.mobileSheet;
    expect(cycle).toEqual(expect.any(String));
    const back = vi.spyOn(history, "back").mockImplementation(() => undefined);
    act(() => root.unmount());
    mounted = false;
    expect(back).toHaveBeenCalledOnce();
  });

  it("keeps operation failures beside their own retry and clears neither by opening More", () => {
    act(() => root.render(<Harness rescanError="目录权限不足" refreshError="快照服务超时" />));
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开更多功能"]')!.click());
    const sheet = container.querySelector('[role="dialog"]')!;
    expect(sheet.textContent).toContain("目录权限不足");
    expect(sheet.textContent).toContain("快照服务超时");
    expect(sheet.querySelector('[aria-label="重试重新扫描报表"]')).not.toBeNull();
    expect(sheet.querySelector('[aria-label="重试刷新指标快照"]')).not.toBeNull();

    act(() => root.render(<Harness rescanError="目录权限不足" refreshError={null} />));
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("目录权限不足");
    expect(container.querySelector('[role="dialog"]')?.textContent).not.toContain("快照服务超时");

    act(() => root.render(<Harness rescanError={null} refreshError="后发生的快照失败" />));
    expect(container.querySelector('[role="dialog"]')?.textContent).not.toContain("目录权限不足");
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("后发生的快照失败");
  });

  it("places an initial load failure and retry directly below the mobile title", () => {
    const retry = vi.fn();
    act(() => root.render(<MobileAppShell view="dashboard" period={null} roleLabel="老板" userName="测试用户"
      isLoading={false} isRescanning={false} isRefreshingSnapshot={false} loadError="报表接口超时"
      onRetryLoad={retry} onNavigate={() => undefined} onRescan={() => undefined} onRefreshSnapshot={() => undefined}
      onOpenHelp={() => undefined} onLogout={() => undefined}><span>内容</span></MobileAppShell>));
    const error = container.querySelector(".mobile-load-error")!;
    expect(error.previousElementSibling?.classList.contains("mobile-app-header")).toBe(true);
    expect(error.textContent).toContain("报表接口超时");
    act(() => error.querySelector<HTMLButtonElement>("button")!.click());
    expect(retry).toHaveBeenCalledOnce();
  });

  it.each([
    ["数据中心", "返回经营分析"],
    ["系统管理", "返回经营分析"],
  ])("returns %s to the previous primary view without changing the dock", (secondaryLabel, backLabel) => {
    const dockLabels = () => [...container.querySelectorAll(".mobile-bottom-nav button")].map((node) => node.textContent);
    const originalDock = dockLabels();
    act(() => container.querySelectorAll<HTMLButtonElement>(".mobile-bottom-nav button")[1].click());
    act(() => container.querySelector<HTMLButtonElement>('[aria-label="打开更多功能"]')!.click());
    act(() => [...container.querySelectorAll<HTMLButtonElement>(".mobile-more-row")].find((button) => button.textContent?.includes(secondaryLabel))!.click());
    expect(container.querySelector(".mobile-header-copy h1")?.textContent).toBe(secondaryLabel);
    const back = container.querySelector<HTMLButtonElement>(`[aria-label="${backLabel}"]`)!;
    expect(back).not.toBeNull();
    act(() => back.click());
    expect(container.querySelector(".mobile-header-copy h1")?.textContent).toBe("经营分析");
    expect(dockLabels()).toEqual(originalDock);
  });
});
