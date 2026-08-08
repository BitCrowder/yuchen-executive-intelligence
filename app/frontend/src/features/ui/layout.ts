export type TrendTooltipPlacement = {
  horizontal: "start" | "center" | "end";
  vertical: "above" | "below";
};

export function getTrendTooltipPlacement(xRatio: number, yRatio: number): TrendTooltipPlacement {
  const horizontal = xRatio <= 0.18 ? "start" : xRatio >= 0.82 ? "end" : "center";
  return { horizontal, vertical: yRatio <= 0.5 ? "below" : "above" };
}

export function scheduleAutoDismiss(callback: () => void, delayMs = 2000) {
  const timer = globalThis.setTimeout(callback, delayMs);
  return () => globalThis.clearTimeout(timer);
}

export function clampTooltipPosition(
  position: { left: number; top: number },
  container: { width: number; height: number },
  tooltip: { width: number; height: number },
  inset = 8,
) {
  return {
    left: Math.min(Math.max(position.left, inset), Math.max(inset, container.width - tooltip.width - inset)),
    top: Math.min(Math.max(position.top, inset), Math.max(inset, container.height - tooltip.height - inset)),
  };
}
