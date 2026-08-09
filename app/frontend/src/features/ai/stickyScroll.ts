/**
 * A small buffer avoids detaching sticky mode because of sub-pixel layout or
 * a final short line appearing while the user is already at the bottom.
 */
export const AI_STICKY_BOTTOM_THRESHOLD_PX = 48;

export function isAiScrollerNearBottom(
  scroller: Pick<HTMLElement, "scrollHeight" | "scrollTop" | "clientHeight">,
  threshold = AI_STICKY_BOTTOM_THRESHOLD_PX,
) {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= threshold;
}
