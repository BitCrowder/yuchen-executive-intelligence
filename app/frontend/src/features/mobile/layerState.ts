export type MobileLayer = "none" | "more" | "history" | "context";

export function openMobileLayer(
  _current: MobileLayer,
  next: Exclude<MobileLayer, "none">,
): MobileLayer {
  return next;
}

export function closeMobileLayer(
  current: MobileLayer,
  layer: Exclude<MobileLayer, "none">,
): MobileLayer {
  return current === layer ? "none" : current;
}
