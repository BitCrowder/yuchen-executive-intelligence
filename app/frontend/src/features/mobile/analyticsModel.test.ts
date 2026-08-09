import { describe, expect, it } from "vitest";
import type { TrendSeries } from "../../api";
import { buildMobileTrendSummary, getMobileTrendOptions } from "./analyticsModel";

const trends: TrendSeries[] = [
  {
    key: "gross_margin",
    label: "毛利率",
    unit: "%",
    points: [
      { period_key: "2026-05", value: 31.6 },
      { period_key: "2026-06", value: 31.2 },
    ],
  },
  {
    key: "revenue",
    label: "营收",
    unit: "万元",
    points: [
      { period_key: "2026-05", value: 900 },
      { period_key: "2026-06", value: 943.5 },
    ],
  },
];

describe("mobile analytics model", () => {
  it("keeps approved trends in business order", () => {
    expect(getMobileTrendOptions(trends).map((item) => item.key)).toEqual(["revenue", "gross_margin"]);
  });

  it("returns readable latest, peak, low, and range labels", () => {
    expect(buildMobileTrendSummary(trends[0])).toEqual({
      latest: "31.2%",
      peak: "31.6%",
      low: "31.2%",
      range: "2026-05 至 2026-06",
    });
  });
});
