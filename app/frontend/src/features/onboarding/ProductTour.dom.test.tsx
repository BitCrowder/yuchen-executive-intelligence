// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductTour } from "./ProductTour";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

function rect(width = 120, height = 48): DOMRect {
  return { x: 20, y: 20, left: 20, top: 20, width, height, right: 20 + width, bottom: 20 + height, toJSON: () => ({}) };
}

describe("ProductTour focus boundary", () => {
  let app: HTMLDivElement;
  let portalHostSibling: HTMLDivElement;
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    app = document.createElement("div");
    app.id = "app-under-test";
    portalHostSibling = document.createElement("div");
    portalHostSibling.setAttribute("aria-hidden", "false");
    portalHostSibling.inert = true;
    portalHostSibling.setAttribute("inert", "");
    container = document.createElement("div");
    const opener = document.createElement("button");
    opener.textContent = "打开帮助";
    const target = document.createElement("button");
    target.dataset.tour = "nav-dashboard";
    app.append(opener, target);
    document.body.append(app, portalHostSibling, container);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return this.dataset.tour ? rect() : rect(320, 200);
    });
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    opener.focus();
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    app.remove();
    portalHostSibling.remove();
    container.remove();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("moves focus in, traps Tab, inerts siblings, and restores the actual opener and prior states", () => {
    const opener = app.querySelector<HTMLButtonElement>("button")!;
    act(() => root.render(<ProductTour open onClose={() => root.render(<ProductTour open={false} onClose={() => undefined} onNavigate={() => undefined} />)} onNavigate={() => undefined} />));
    act(() => vi.advanceTimersByTime(100));

    const dialog = document.querySelector<HTMLElement>(".product-tour")!;
    const controls = [...dialog.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(app.inert).toBe(true);
    expect(app.getAttribute("aria-hidden")).toBe("true");
    expect(portalHostSibling.inert).toBe(true);

    controls[controls.length - 1].focus();
    act(() => controls[controls.length - 1].dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(controls[0]);

    act(() => dialog.querySelector<HTMLButtonElement>('[aria-label="关闭导引"]')!.click());
    expect(document.activeElement).toBe(opener);
    expect(Boolean(app.inert)).toBe(false);
    expect(app.hasAttribute("aria-hidden")).toBe(false);
    expect(portalHostSibling.inert).toBe(true);
    expect(portalHostSibling.getAttribute("inert")).toBe("");
    expect(portalHostSibling.getAttribute("aria-hidden")).toBe("false");
  });

  it("shows target-unavailable recovery without inventing a spotlight", () => {
    app.querySelector<HTMLElement>('[data-tour="nav-dashboard"]')!.remove();
    act(() => root.render(<ProductTour open onClose={() => undefined} onNavigate={() => undefined} />));
    act(() => vi.advanceTimersByTime(900));

    expect(document.querySelector(".product-tour-spotlight")).toBeNull();
    expect(document.body.textContent).toContain("暂时找不到导引目标");
    expect(document.querySelector<HTMLButtonElement>('[aria-label="重试定位导引目标"]')).not.toBeNull();
  });
});
