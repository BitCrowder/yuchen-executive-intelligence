# Public UI Readability and Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make trend tooltips readable, de-emphasize the idle sidebar scrollbar, rebuild the system-health section as a compact status grid, and show AI context as a two-second overlay without resizing the chat workspace.

**Architecture:** Add a focused UI layout helper module for deterministic tooltip placement and auto-dismiss timers, then consume it from the existing React workspace. Keep data APIs unchanged; markup changes are limited to `SystemHealthPanel` and `AiChatWorkspace`, while responsive behavior remains CSS-driven.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, CSS Grid, SVG, browser visual verification.

## Global Constraints

- Preserve existing uncommitted work in `app/frontend/src/App.tsx` and `app/frontend/src/styles.css`; apply only targeted patches.
- Do not change financial calculations, system-health API responses, or AI context data.
- Do not add UI or animation runtime dependencies.
- AI context must auto-dismiss after exactly 2000ms and must never participate in desktop grid sizing.
- Respect `prefers-reduced-motion` and keep UI transitions below 300ms.

---

### Task 1: Testable layout helpers

**Files:**
- Create: `app/frontend/src/features/ui/layout.ts`
- Create: `app/frontend/src/features/ui/layout.test.ts`
- Modify: `app/frontend/package.json`
- Modify: `app/frontend/package-lock.json`

**Interfaces:**
- Produces: `getTrendTooltipPlacement(xRatio: number, yRatio: number): TrendTooltipPlacement`
- Produces: `scheduleAutoDismiss(callback: () => void, delayMs?: number): () => void`

- [ ] **Step 1: Add Vitest and write failing helper tests**

```ts
import { describe, expect, it, vi } from "vitest";
import { getTrendTooltipPlacement, scheduleAutoDismiss } from "./layout";

describe("getTrendTooltipPlacement", () => {
  it.each([
    [0.1, "start"],
    [0.5, "center"],
    [0.9, "end"],
  ])("maps x ratio %s to %s alignment", (xRatio, horizontal) => {
    expect(getTrendTooltipPlacement(xRatio, 0.5).horizontal).toBe(horizontal);
  });

  it("places a tooltip below a high data point", () => {
    expect(getTrendTooltipPlacement(0.5, 0.08).vertical).toBe("below");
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
});
```

Add `"test": "vitest run"` and `vitest` as a development dependency.

- [ ] **Step 2: Run the test and verify RED**

Run: `cd app/frontend && npm test -- src/features/ui/layout.test.ts`

Expected: FAIL because `./layout` does not exist.

- [ ] **Step 3: Implement the minimal helpers**

```ts
export type TrendTooltipPlacement = {
  horizontal: "start" | "center" | "end";
  vertical: "above" | "below";
};

export function getTrendTooltipPlacement(xRatio: number, yRatio: number): TrendTooltipPlacement {
  const horizontal = xRatio <= 0.3 ? "start" : xRatio >= 0.7 ? "end" : "center";
  return { horizontal, vertical: yRatio <= 0.3 ? "below" : "above" };
}

export function scheduleAutoDismiss(callback: () => void, delayMs = 2000) {
  const timer = globalThis.setTimeout(callback, delayMs);
  return () => globalThis.clearTimeout(timer);
}
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `cd app/frontend && npm test -- src/features/ui/layout.test.ts`

Expected: 2 suites and 7 cases pass.

### Task 2: Boundary-aware trend tooltip and subtle sidebar scrollbar

**Files:**
- Modify: `app/frontend/src/App.tsx:3982-4069`
- Modify: `app/frontend/src/styles.css:362-373`
- Modify: `app/frontend/src/styles.css:2387-2481`
- Test: `app/frontend/src/features/ui/layout.test.ts`

**Interfaces:**
- Consumes: `getTrendTooltipPlacement()` from Task 1.
- Produces: hover/focus-only tooltip with `anchor-*` and `placement-*` classes.

- [ ] **Step 1: Capture the failing tooltip reproduction**

At desktop width, hover the highest trend data point and record that `.mini-chart-tooltip` has a negative top edge or clipped text. This is the failing reproduction paired with the Task 1 placement tests.

- [ ] **Step 2: Use the helper in `MiniTrendChart`**

Import `getTrendTooltipPlacement`, initialize `hoverIndex` to `null`, and keep `active` null until pointer or keyboard focus selects a point. Derive classes from the helper:

```tsx
const active = hoverIndex === null ? null : coordinates[hoverIndex];
const placement = active ? getTrendTooltipPlacement(active.x / width, active.y / height) : null;

className={`mini-chart-tooltip anchor-${placement?.horizontal} placement-${placement?.vertical}`}
```

Use `onFocus`, `onBlur`, and `tabIndex={0}` on the SVG hit targets so keyboard users receive the same tooltip. Remove the old `tooltipAnchor()` and `tooltipOffset()` helpers.

- [ ] **Step 3: Update tooltip and scrollbar CSS**

```css
.side-nav {
  scrollbar-color: transparent transparent;
}
.side-nav:hover {
  scrollbar-color: rgb(35 97 90 / 30%) transparent;
}
.side-nav::-webkit-scrollbar { width: 8px; }
.side-nav::-webkit-scrollbar-track { background: transparent; }
.side-nav::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: transparent;
  background-clip: padding-box;
}
.side-nav:hover::-webkit-scrollbar-thumb { background-color: rgb(35 97 90 / 24%); }
.side-nav::-webkit-scrollbar-thumb:hover,
.side-nav::-webkit-scrollbar-thumb:active { background-color: rgb(35 97 90 / 62%); }

.mini-chart-tooltip.placement-above { transform: translate(-50%, calc(-100% - 12px)); }
.mini-chart-tooltip.placement-below { transform: translate(-50%, 12px); }
```

Edge alignment variants must remove the horizontal `-50%` translation while preserving vertical direction. Keep the tooltip inside `.mini-chart-shell` and increase the shell's safe top/bottom space only as needed.

- [ ] **Step 4: Run focused tests and type-check**

Run: `cd app/frontend && npm test -- src/features/ui/layout.test.ts && npx tsc --noEmit`

Expected: all helper tests pass and TypeScript exits 0.

### Task 3: Compact system-health status section

**Files:**
- Modify: `app/frontend/src/App.tsx:4475-4502`
- Modify: `app/frontend/src/App.tsx:3155`
- Modify: `app/frontend/src/styles.css:2818-2873`
- Modify: `app/frontend/src/styles.css` responsive sections near `@media (max-width: 1180px)` and mobile breakpoints.

**Interfaces:**
- Consumes: existing `SystemHealthResponse` and `systemHealthLabel()`.
- Produces: `.system-health-summary`, `.system-health-meta`, and compact `.system-health-grid` markup.

- [ ] **Step 1: Capture the failing browser measurements**

At desktop width, record that the summary heading's bounding box is narrower than 160px or that any health card is taller than 240px. This is the failing reproduction.

- [ ] **Step 2: Restructure `SystemHealthPanel` without changing data**

```tsx
<section className="settings-ops-panel system-health-panel">
  <header className="system-health-summary">
    <div>
      <p className="panel-kicker">系统健康</p>
      <h2>{/* existing overall status */}</h2>
    </div>
    <div className={`system-health-overall ${health?.status ?? "loading"}`}>{/* status */}</div>
    <p className="system-health-meta">{/* environment/version/time */}</p>
  </header>
  <div className="system-health-grid">{/* existing checks */}</div>
</section>
```

Each card uses a compact header containing its title and status badge, followed by the detail text.
Add `settings-page` to the root `page-stack` class in `SettingsView`.

- [ ] **Step 3: Replace the conflicting grid rules**

```css
.system-health-panel {
  grid-template-columns: 1fr;
  gap: 16px;
  padding: 20px;
}
.system-health-summary {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px 16px;
  align-items: center;
}
.system-health-meta { grid-column: 1 / -1; margin: 0; }
.system-health-grid {
  display: grid;
  min-width: 0;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.system-health-card { align-content: start; min-height: 126px; }
.settings-page { padding-bottom: 96px; }
```

Use two columns below 1500px and one column at the mobile breakpoint. Add bottom safe space to the settings page so the floating AI button cannot cover the final card.

- [ ] **Step 4: Re-run browser measurements**

Expected at desktop width: summary heading width is at least 240px; all cards are under 220px tall; no single-character vertical wrapping occurs.

### Task 4: Non-squeezing, two-second AI context overlay

**Files:**
- Modify: `app/frontend/src/App.tsx:2245-2293`
- Modify: `app/frontend/src/App.tsx:2567-2786`
- Modify: `app/frontend/src/styles.css:3484-3519`
- Modify: `app/frontend/src/styles.css:4376-4479`
- Modify: `app/frontend/src/styles.css:6434-6454`
- Test: `app/frontend/src/features/ui/layout.test.ts`

**Interfaces:**
- Consumes: `scheduleAutoDismiss()` from Task 1.
- Produces: `.ai-context-overlay` inside `.ai-chat-main`, never a sibling grid column.

- [ ] **Step 1: Add the exact 2000ms timer regression test**

Use the Task 1 fake-timer tests as the failing contract before replacing the existing 3000ms effect.

- [ ] **Step 2: Replace the context state/effect**

Initialize visibility with `useState(variant === "page")`. In an effect keyed by `variant`, `isContextVisible`, and `overview?.latest_period`, schedule auto-dismiss with `scheduleAutoDismiss(() => setIsContextVisible(false))` and return its cleanup. A manual reopen changes visibility back to `true` and starts a fresh two-second timer. Add an `Escape` key listener only while the overlay is open.

- [ ] **Step 3: Move context markup inside `.ai-chat-main`**

Render the context panel directly after the toolbar as:

```tsx
{variant === "page" && isContextVisible && (
  <aside className="ai-context-panel ai-context-overlay" aria-label="本轮对话上下文">
    {/* existing context content */}
  </aside>
)}
```

Keep the lightweight `.ai-context-peek` button in the context strip whenever the overlay is closed. Remove context-related grid-column classes and the old third-column sibling.

- [ ] **Step 4: Fix desktop and mobile layout CSS**

```css
.ai-chat-shell { grid-template-columns: clamp(260px, 22vw, 320px) minmax(0, 1fr); }
.ai-chat-shell.history-collapsed { grid-template-columns: minmax(0, 1fr); }
.ai-chat-main { position: relative; }
.ai-context-overlay {
  position: absolute;
  top: 82px;
  right: 18px;
  z-index: 12;
  width: min(390px, calc(100% - 36px));
  max-height: min(620px, calc(100% - 120px));
  overflow: auto;
}
```

At mobile width, anchor the overlay above the composer as an inset bottom sheet and keep it out of the grid flow. Use 160ms ease-out entry, 120ms exit where applicable, and disable movement under reduced motion.

- [ ] **Step 5: Verify width stability in the browser**

Measure `.ai-chat-main` before opening context, while context is visible, and after 2000ms. Expected: all three widths are identical; the overlay disappears after two seconds; the composer bounding box is not intersected by the overlay.

### Task 5: Full verification and visual review

**Files:**
- Verify all modified frontend files.

- [ ] **Step 1: Run unit tests, type-check, and production build**

Run: `cd app/frontend && npm test && npx tsc --noEmit && npm run build`

Expected: all tests pass, TypeScript exits 0, and Vite production build exits 0 without warnings introduced by this work.

- [ ] **Step 2: Run desktop browser checks**

At wide desktop and 1180px viewport widths verify tooltip boundaries, idle/active scrollbar appearance, compact system health cards, and AI context width stability.

- [ ] **Step 3: Run mobile browser checks**

At 390px viewport width verify the trend tooltip remains readable, system-health cards stack, and AI context behaves as an overlay without covering the composer.

- [ ] **Step 4: Inspect the final diff**

Run: `git diff --check && git diff -- app/frontend/src/features/ui/layout.ts app/frontend/src/features/ui/layout.test.ts app/frontend/src/App.tsx app/frontend/src/styles.css app/frontend/package.json app/frontend/package-lock.json`

Expected: no whitespace errors; changes stay within the four approved UI behaviors and test support.
