import { useCallback, useEffect, useRef } from "react";

let sentinelSequence = 0;

type ForwardSanitization = {
  cycle: string;
  phase: "forward" | "back";
};

/** Keeps one same-URL history entry behind an open mobile sheet. */
export function useMobileSheetHistory(open: boolean, onDismiss: () => void) {
  const openRef = useRef(open);
  const mountedRef = useRef(false);
  const activeCycleRef = useRef<string | null>(null);
  const pendingTraversalRef = useRef<string | null>(null);
  const forwardSanitizationRef = useRef<ForwardSanitization | null>(null);
  const onDismissRef = useRef(onDismiss);
  openRef.current = open;
  onDismissRef.current = onDismiss;

  const pushCurrentCycle = () => {
    if (
      !mountedRef.current
      || !openRef.current
      || activeCycleRef.current
      || pendingTraversalRef.current
      || forwardSanitizationRef.current
    ) return;
    const cycle = `mobile-sheet-${++sentinelSequence}`;
    activeCycleRef.current = cycle;
    window.history.pushState({ ...(window.history.state ?? {}), mobileSheet: cycle }, "", window.location.href);
  };

  const stripCurrentCycle = (cycle: string) => {
    const state = window.history.state;
    if (state?.mobileSheet !== cycle) return false;
    const { mobileSheet: _mobileSheet, ...rest } = state;
    window.history.replaceState(Object.keys(rest).length ? rest : null, "", window.location.href);
    return true;
  };

  const consumeCurrentCycle = () => {
    const cycle = activeCycleRef.current;
    if (!cycle) return;
    activeCycleRef.current = null;
    // A programmatic close still owns the sentinel entry, so invalidate it
    // before going back. It may remain as an unavoidable same-URL forward
    // entry, but it can no longer act like an open sheet generation.
    if (stripCurrentCycle(cycle)) {
      pendingTraversalRef.current = cycle;
      window.history.back();
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    let unmounting = false;
    let traversalTimer: number | null = null;

    const scheduleTraversal = (direction: "forward" | "back", cycle: string) => {
      if (traversalTimer !== null) window.clearTimeout(traversalTimer);
      traversalTimer = window.setTimeout(() => {
        traversalTimer = null;
        const sanitization = forwardSanitizationRef.current;
        if (!sanitization || sanitization.cycle !== cycle || sanitization.phase !== direction) return;
        window.history[direction]();
      }, 0);
    };

    const detachAfterTraversal = () => {
      if (!unmounting || pendingTraversalRef.current || forwardSanitizationRef.current) return;
      window.removeEventListener("popstate", onPopState);
    };

    const onPopState = () => {
      if (pendingTraversalRef.current) {
        pendingTraversalRef.current = null;
        // A new open cycle may have rendered while the previous same-URL back
        // traversal was queued. Register it only after that old traversal lands.
        pushCurrentCycle();
        detachAfterTraversal();
        return;
      }

      const sanitization = forwardSanitizationRef.current;
      if (sanitization?.phase === "forward") {
        if (!stripCurrentCycle(sanitization.cycle)) {
          forwardSanitizationRef.current = null;
          detachAfterTraversal();
          return;
        }
        sanitization.phase = "back";
        scheduleTraversal("back", sanitization.cycle);
        return;
      }
      if (sanitization?.phase === "back") {
        forwardSanitizationRef.current = null;
        pushCurrentCycle();
        detachAfterTraversal();
        return;
      }

      if (!activeCycleRef.current) return;
      const cycle = activeCycleRef.current;
      activeCycleRef.current = null;
      if (openRef.current) onDismissRef.current();
      // A real browser Back has already left the sentinel in the forward
      // stack. Briefly revisit it, strip this generation, and return to the
      // business entry so a later Forward cannot resurrect stale sheet state.
      forwardSanitizationRef.current = { cycle, phase: "forward" };
      scheduleTraversal("forward", cycle);
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      mountedRef.current = false;
      unmounting = true;
      const cycle = activeCycleRef.current;
      activeCycleRef.current = null;
      if (cycle && stripCurrentCycle(cycle)) {
        pendingTraversalRef.current = cycle;
        window.history.back();
      }
      detachAfterTraversal();
    };
  }, []);

  useEffect(() => {
    if (open) pushCurrentCycle();
    else consumeCurrentCycle();
  }, [open]);

  return useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    consumeCurrentCycle();
    onDismissRef.current();
  }, []);
}
