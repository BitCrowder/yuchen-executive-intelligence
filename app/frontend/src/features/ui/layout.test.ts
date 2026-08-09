import { describe, expect, it, vi } from "vitest";

import { clampTooltipPosition, getTrendTooltipPlacement, scheduleAutoDismiss } from "./layout";

it("keeps a mobile tooltip inside its chart card", () => {
  expect(
    clampTooltipPosition({ left: -20, top: -8 }, { width: 320, height: 180 }, { width: 112, height: 58 }, 8),
  ).toEqual({ left: 8, top: 8 });
  expect(
    clampTooltipPosition({ left: 300, top: 170 }, { width: 320, height: 180 }, { width: 112, height: 58 }, 8),
  ).toEqual({ left: 200, top: 114 });
});

describe("getTrendTooltipPlacement", () => {
  it.each([
    [0.1, "start"],
    [0.5, "center"],
    [0.79, "center"],
    [0.9, "end"],
  ] as const)("maps x ratio %s to %s alignment", (xRatio, horizontal) => {
    expect(getTrendTooltipPlacement(xRatio, 0.5).horizontal).toBe(horizontal);
  });

  it("places a tooltip below a high data point", () => {
    expect(getTrendTooltipPlacement(0.5, 0.08).vertical).toBe("below");
    expect(getTrendTooltipPlacement(0.5, 0.36).vertical).toBe("below");
    expect(getTrendTooltipPlacement(0.5, 0.41).vertical).toBe("below");
  });

  it("places a tooltip above a data point with enough headroom", () => {
    expect(getTrendTooltipPlacement(0.5, 0.55).vertical).toBe("above");
  });
});

describe("scheduleAutoDismiss", () => {
  it("dismisses after two seconds", () => {
    vi.useFakeTimers();
    const callback = vi.fn();

    scheduleAutoDismiss(callback);
    vi.advanceTimersByTime(1999);
    expect(callback).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("returns a cleanup that cancels stale timers", () => {
    vi.useFakeTimers();
    const callback = vi.fn();

    const cleanup = scheduleAutoDismiss(callback);
    cleanup();
    vi.advanceTimersByTime(2000);
    expect(callback).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("allows a replacement timer to survive cleanup of the stale timer", () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    const clearFirst = scheduleAutoDismiss(first);
    scheduleAutoDismiss(second);
    clearFirst();
    vi.advanceTimersByTime(2000);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
