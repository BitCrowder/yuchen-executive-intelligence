// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardOverviewResponse } from "../../api";
import { MobileAnalytics } from "./MobileAnalytics";

const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
const overview = {
  latest_period: "2026-06",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [],
  trends: [
    { key: "revenue", label: "营收", unit: "万元", points: [{ period_key: "2026-05", value: 900 }, { period_key: "2026-06", value: 943.5 }] },
    { key: "gross_margin", label: "毛利率", unit: "%", points: [{ period_key: "2026-05", value: 31.6 }, { period_key: "2026-06", value: 31.2 }] },
  ],
  risk_signals: [],
  management_summary: [],
  data_quality_summary: "数据完整",
} satisfies DashboardOverviewResponse;

describe("MobileAnalytics DOM behavior", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    Object.defineProperty(SVGSVGElement.prototype, "createSVGPoint", {
      configurable: true,
      value() {
        return { x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } };
      },
    });
    Object.defineProperty(SVGSVGElement.prototype, "getScreenCTM", {
      configurable: true,
      value() { return { inverse: () => ({}) }; },
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 320, height: 180, right: 320, bottom: 180, toJSON: () => ({}),
    } as DOMRect);
    act(() => root.render(<MobileAnalytics overview={overview} onOpenAi={() => undefined} />));
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("closes the production tooltip immediately when the analysis filter changes", () => {
    const pointerSurface = container.querySelector<SVGRectElement>(".mini-chart-pointer-surface");
    expect(pointerSurface).not.toBeNull();
    act(() => pointerSurface?.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, clientX: 28 })));
    expect(container.querySelector(".mini-chart-tooltip")).not.toBeNull();

    const marginFilter = [...container.querySelectorAll<HTMLButtonElement>(".mobile-analysis-filters button")]
      .find((button) => button.textContent === "毛利率");
    act(() => marginFilter?.click());

    expect(container.querySelector(".mini-chart-tooltip")).toBeNull();
  });
});
