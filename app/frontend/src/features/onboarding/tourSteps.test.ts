import { describe, expect, it } from "vitest";
import { MOBILE_PRODUCT_TOUR_STEPS } from "./tourSteps";

describe("mobile product tour", () => {
  it("uses only mounted mobile controls and omits desktop/floating targets", () => {
    expect(MOBILE_PRODUCT_TOUR_STEPS.map((step) => step.target)).toEqual([
      "mobile-dashboard-summary",
      "mobile-nav-analytics",
      "mobile-nav-action-center",
      "mobile-data-center",
      "mobile-nav-ai-diagnosis",
      "mobile-more",
    ]);
    expect(MOBILE_PRODUCT_TOUR_STEPS.every((step) => !/^(nav-|home-focus|floating-ai)/.test(step.target))).toBe(true);
  });
});
