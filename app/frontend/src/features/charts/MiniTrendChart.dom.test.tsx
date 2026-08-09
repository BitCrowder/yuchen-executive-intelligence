// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MiniTrendChart } from "./MiniTrendChart";

const points = [
  { period_key: "2026-05", value: 900 },
  { period_key: "2026-06", value: 943.5 },
];
const densePoints = Array.from({ length: 12 }, (_, index) => ({
  period_key: `2025-${String(index + 1).padStart(2, "0")}`,
  value: 800 + index * 10,
}));
const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

function bounds(left: number, top: number, width: number, height: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  };
}

describe("MiniTrendChart DOM interactions", () => {
  let container: HTMLDivElement;
  let root: Root;
  let shellBounds: DOMRect;
  let tooltipBounds: DOMRect;
  let bottomNavBounds: DOMRect;

  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    shellBounds = bounds(20, 100, 320, 180);
    tooltipBounds = bounds(0, 92, 112, 58);
    bottomNavBounds = bounds(0, 10_000, 0, 0);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const className = this.getAttribute("class") ?? "";
      if (className.includes("mini-chart-shell")) return shellBounds;
      if (className.includes("mini-chart-tooltip")) return tooltipBounds;
      if (className.includes("mobile-bottom-nav")) return bottomNavBounds;
      return bounds(0, 0, 0, 0);
    });
    Object.defineProperty(SVGSVGElement.prototype, "createSVGPoint", {
      configurable: true,
      value() {
        return {
          x: 0,
          y: 0,
          matrixTransform() {
            return { x: this.x, y: this.y };
          },
        };
      },
    });
    Object.defineProperty(SVGSVGElement.prototype, "getScreenCTM", {
      configurable: true,
      value() {
        return { inverse: () => ({}) };
      },
    });
    act(() => root.render(<MiniTrendChart points={points} unit="万元" />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.querySelectorAll(".mobile-bottom-nav").forEach((node) => node.remove());
    vi.restoreAllMocks();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("applies measured clamp coordinates and recalculates them on resize", () => {
    const hitTarget = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface");
    expect(hitTarget).not.toBeNull();

    act(() => hitTarget?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true })));

    let tooltip = container.querySelector<HTMLElement>(".mini-chart-tooltip");
    expect(tooltip?.style.left).toBe("8px");
    expect(tooltip?.style.top).toBe("8px");
    expect(tooltip?.style.right).toBe("auto");
    expect(tooltip?.style.transform).toBe("none");

    tooltipBounds = bounds(320, 270, 112, 58);
    act(() => window.dispatchEvent(new Event("resize")));

    tooltip = container.querySelector<HTMLElement>(".mini-chart-tooltip");
    expect(tooltip?.style.left).toBe("200px");
    expect(tooltip?.style.top).toBe("114px");
  });

  it("keeps a measured tooltip above the fixed mobile dock", () => {
    const dock = document.createElement("nav");
    dock.className = "mobile-bottom-nav";
    document.body.append(dock);
    shellBounds = bounds(20, 200, 320, 180);
    tooltipBounds = bounds(320, 320, 112, 58);
    bottomNavBounds = bounds(0, 322, 844, 60);

    const hitTarget = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface")!;
    act(() => hitTarget.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true })));

    expect(container.querySelector<HTMLElement>(".mini-chart-tooltip")?.style.top).toBe("56px");

    bottomNavBounds = bounds(0, 380, 844, 60);
    act(() => window.dispatchEvent(new Event("scroll")));
    expect(container.querySelector<HTMLElement>(".mini-chart-tooltip")?.style.top).toBe("114px");
    dock.remove();
  });

  it("selects a point when its visible dot receives the pointer event", () => {
    const pointerSurface = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface");
    expect(pointerSurface).not.toBeNull();

    act(() => pointerSurface?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 28 })));

    expect(container.querySelector(".mini-chart-tooltip")).not.toBeNull();
    expect(container.querySelector(".active-ring")?.getAttribute("pointer-events")).toBe("none");
  });

  it("uses one plot-sized pointer surface while keyboard points do not intercept it", () => {
    act(() => root.render(<MiniTrendChart points={densePoints} unit="万元" />));

    const pointerSurfaces = container.querySelectorAll<SVGRectElement>(".mini-chart-pointer-surface");
    const keyboardPoints = container.querySelectorAll<SVGElement>(".mini-chart-keyboard-point");
    expect(pointerSurfaces).toHaveLength(1);
    expect(Number(pointerSurfaces[0].getAttribute("width"))).toBeGreaterThanOrEqual(314);
    expect(Number(pointerSurfaces[0].getAttribute("height"))).toBeGreaterThanOrEqual(104);
    expect(keyboardPoints).toHaveLength(12);
    expect([...keyboardPoints].every((point) => point.getAttribute("pointer-events") === "none")).toBe(true);

    act(() => pointerSurfaces[0].dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 198.7 })));
    expect(container.querySelector(".mini-chart-tooltip")?.textContent).toContain("2025-07");
  });

  it("dismisses an active tooltip when the pointer lands outside the chart", () => {
    const pointerSurface = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface")!;
    act(() => pointerSurface.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 28 })));
    expect(container.querySelector(".mini-chart-tooltip")).not.toBeNull();

    act(() => document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true })));
    expect(container.querySelector(".mini-chart-tooltip")).toBeNull();
  });

  it("selects only observations while retaining their original time coordinates", () => {
    const gapPoints = [
      { period_key: "2026-01", value: 10 },
      { period_key: "2026-02", value: null },
      { period_key: "2026-03", value: null },
      { period_key: "2026-04", value: 40 },
    ];
    act(() => root.render(<MiniTrendChart points={gapPoints} unit="万元" />));

    const circles = container.querySelectorAll<SVGCircleElement>(".mini-chart circle:not(.active-ring)");
    expect(circles).toHaveLength(2);
    expect(Number(circles[0].getAttribute("cx"))).toBe(28);
    expect(Number(circles[1].getAttribute("cx"))).toBe(342);

    const pointerSurface = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface")!;
    act(() => pointerSurface.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 190 })));
    expect(container.querySelector(".mini-chart-tooltip")?.textContent).toContain("2026-04");
  });
});
