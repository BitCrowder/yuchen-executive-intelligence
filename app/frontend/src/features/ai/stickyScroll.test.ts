import { describe, expect, it } from "vitest";
import { AI_STICKY_BOTTOM_THRESHOLD_PX, isAiScrollerNearBottom } from "./stickyScroll";

describe("AI sticky-bottom scroll metrics", () => {
  it("treats the documented threshold as near-bottom and one pixel beyond it as detached", () => {
    expect(AI_STICKY_BOTTOM_THRESHOLD_PX).toBe(48);
    expect(isAiScrollerNearBottom({ scrollHeight: 1000, scrollTop: 652, clientHeight: 300 })).toBe(true);
    expect(isAiScrollerNearBottom({ scrollHeight: 1000, scrollTop: 651, clientHeight: 300 })).toBe(false);
  });

  it("treats non-overflowing and slightly overscrolled content as bottom-aligned", () => {
    expect(isAiScrollerNearBottom({ scrollHeight: 280, scrollTop: 0, clientHeight: 300 })).toBe(true);
    expect(isAiScrollerNearBottom({ scrollHeight: 1000, scrollTop: 704, clientHeight: 300 })).toBe(true);
  });
});
