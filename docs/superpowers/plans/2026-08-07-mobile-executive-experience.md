# Mobile Executive Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a phone-specific executive dashboard, analytics flow, action layout, and full-width AI workspace using the approved “现代实业经营日报” visual system, while preserving the existing desktop experience and business logic.

**Architecture:** `App` remains the owner of authentication, report data, overview data, view selection, and AI session state. A shared viewport hook selects a dedicated `MobileAppShell`; focused mobile components consume the same API response objects and callbacks as desktop components. Pure model functions own navigation mapping, dashboard selection, chart summaries, and transient-layer state so the high-risk behavior is testable without duplicating financial calculations.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, ECharts 6, lucide-react, CSS media queries, existing FastAPI `/api` endpoints.

## Global Constraints

- Phone shell activates at `max-width: 767px`, or on a coarse-pointer landscape viewport with `max-height: 540px`.
- Bottom navigation contains exactly four items in this order: 经营、分析、行动、AI.
- Data Center, Settings, rescan, snapshot refresh, help, account, and logout live in the top “更多” bottom sheet.
- Unselected “更多” entries are transparent or pale; only the current/active entry uses the dark seal-red state.
- Mobile AI is full width; history and context are bottom sheets; the context-connected notice overlays content for about two seconds and never changes chat width.
- No page-level horizontal scrolling; only full financial tables may scroll inside their own labeled container.
- All primary touch targets are at least 44×44px and respect safe-area insets.
- Use existing API values and calculations; do not fabricate OEE, capacity, delivery-rate, or production metrics.
- Use system fonts only. Songti is limited to brand, page title, and the single executive conclusion.
- Use Lucide icons with text/accessible names; do not mix in emoji.
- Motion durations are about 140ms for state transitions and 200ms for sheets; no bounce; honor `prefers-reduced-motion`.
- Preserve all existing unrelated working-tree changes. Stage only the exact files named by the current task.

---

## File Structure

### New focused files

- `app/frontend/src/features/mobile/model.ts` — view types, phone query, navigation mapping, dashboard display model.
- `app/frontend/src/features/mobile/model.test.ts` — pure model tests.
- `app/frontend/src/features/mobile/layerState.ts` — mutually exclusive mobile sheet state.
- `app/frontend/src/features/mobile/layerState.test.ts` — sheet state and top-layer close tests.
- `app/frontend/src/features/mobile/usePhoneLayout.ts` — `matchMedia` subscription using the shared query.
- `app/frontend/src/features/mobile/MobileBottomSheet.tsx` — accessible shared sheet container.
- `app/frontend/src/features/mobile/MobileAppShell.tsx` — phone header, four-item navigation, and More sheet.
- `app/frontend/src/features/mobile/MobileDashboard.tsx` — decision-first phone home.
- `app/frontend/src/features/mobile/MobileDashboard.test.tsx` — static semantic rendering tests.
- `app/frontend/src/features/mobile/analyticsModel.ts` — trend selection and readable summary.
- `app/frontend/src/features/mobile/analyticsModel.test.ts` — trend model tests.
- `app/frontend/src/features/mobile/MobileAnalytics.tsx` — phone-specific filter/chart/conclusion flow.
- `app/frontend/src/features/charts/MiniTrendChart.tsx` — shared accessible touch/mouse/keyboard chart.
- `app/frontend/src/features/mobile/mobile.css` — scoped visual tokens and all phone-only layout rules.

### Existing files modified

- `app/frontend/src/App.tsx` — import the mobile shell/components, move `ViewKey` to the shared model, select desktop/mobile render branches, and add mobile AI sheet behavior.
- `app/frontend/src/styles.css` — remove obsolete phone-shell overrides that would fight `mobile.css`; keep desktop rules intact.
- `app/frontend/src/features/ui/layout.ts` — add bounded tooltip coordinates while retaining the existing placement API.
- `app/frontend/src/features/ui/layout.test.ts` — add mobile tooltip boundary cases and stale timer coverage.

---

### Task 1: Lock the Phone Breakpoint, Navigation, and Dashboard Display Model

**Files:**
- Create: `app/frontend/src/features/mobile/model.ts`
- Create: `app/frontend/src/features/mobile/model.test.ts`

**Interfaces:**
- Consumes: `DashboardOverviewResponse` and `KpiCard` from `src/api.ts`.
- Produces: `ViewKey`, `PHONE_LAYOUT_QUERY`, `MOBILE_PRIMARY_NAV`, `MOBILE_SECONDARY_VIEWS`, `isPhoneViewport()`, `isMobileMoreSelected()`, and `buildMobileDashboardModel()`.

- [ ] **Step 1: Write the failing model tests**

```ts
// app/frontend/src/features/mobile/model.test.ts
import { describe, expect, it } from "vitest";
import type { DashboardOverviewResponse } from "../../api";
import {
  MOBILE_PRIMARY_NAV,
  buildMobileDashboardModel,
  isMobileMoreSelected,
  isPhoneViewport,
} from "./model";

const overview = {
  latest_period: "2026-06",
  latest_metric: null,
  period_metrics: [],
  report_coverage_note: null,
  kpis: [
    { key: "revenue", label: "本月营收", value: 9435000, unit: "万元", display_value: "943.5 万", helper: "利润表", status: "good", change_label: "+4.8%" },
    { key: "profit_total", label: "本月利润", value: 1382000, unit: "万元", display_value: "138.2 万", helper: "利润表", status: "neutral", change_label: null },
    { key: "cash", label: "现金余额", value: 16978000, unit: "万元", display_value: "1697.8 万", helper: "资产负债表", status: "neutral", change_label: null },
    { key: "debt_ratio", label: "负债率", value: 0.496, unit: "%", display_value: "49.6%", helper: "总负债 / 总资产", status: "warn", change_label: null },
  ],
  trends: [],
  risk_signals: [{ key: "inventory", level: "warning", title: "库存占用偏高", detail: "库存增长仍在占用现金。", evidence: "库存余额", action: "核对前五大库存科目对应订单。" }],
  management_summary: ["毛利率改善带来缓冲。"],
  data_quality_summary: "数据完整",
} satisfies DashboardOverviewResponse;

describe("mobile navigation", () => {
  it("contains exactly four primary views in the approved order", () => {
    expect(MOBILE_PRIMARY_NAV.map((item) => item.view)).toEqual(["dashboard", "analytics", "action-center", "ai-diagnosis"]);
  });

  it("marks More only for an open sheet or a secondary page", () => {
    expect(isMobileMoreSelected("dashboard", false)).toBe(false);
    expect(isMobileMoreSelected("dashboard", true)).toBe(true);
    expect(isMobileMoreSelected("data-center", false)).toBe(true);
    expect(isMobileMoreSelected("settings", false)).toBe(true);
  });
});

describe("phone viewport", () => {
  it.each([
    [{ width: 390, height: 844, pointerCoarse: true }, true],
    [{ width: 844, height: 390, pointerCoarse: true }, true],
    [{ width: 844, height: 390, pointerCoarse: false }, false],
    [{ width: 1024, height: 768, pointerCoarse: true }, false],
  ])("maps %o to %s", (viewport, expected) => {
    expect(isPhoneViewport(viewport)).toBe(expected);
  });
});

describe("buildMobileDashboardModel", () => {
  it("selects the four approved metrics and the first evidenced risk", () => {
    const model = buildMobileDashboardModel(overview, "2026-06");
    expect(model.period).toBe("2026-06");
    expect(model.kpis.map((item) => item.key)).toEqual(["revenue", "profit_total", "cash", "debt_ratio"]);
    expect(model.risk?.title).toBe("库存占用偏高");
    expect(model.action.title).toBe("核对前五大库存科目对应订单。");
  });

  it("uses explicit empty values rather than demo numbers", () => {
    const model = buildMobileDashboardModel(null, null);
    expect(model.kpis.every((item) => item.display_value === "—")).toBe(true);
    expect(model.risk).toBeNull();
    expect(model.action.meta).toBe("暂无待处理动作");
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail because the model does not exist**

Run: `cd app/frontend && npm test -- src/features/mobile/model.test.ts`

Expected: FAIL with a module resolution error for `./model`.

- [ ] **Step 3: Implement the shared phone model**

```ts
// app/frontend/src/features/mobile/model.ts
import type { DashboardOverviewResponse, KpiCard, RiskSignal } from "../../api";

export const PHONE_LAYOUT_QUERY = "(max-width: 767px), (pointer: coarse) and (max-height: 540px)";

export type ViewKey =
  | "dashboard"
  | "analytics"
  | "action-center"
  | "ai-diagnosis"
  | "data-center"
  | "settings"
  | "table-lens"
  | "architecture";

export const MOBILE_PRIMARY_NAV = [
  { view: "dashboard", label: "经营" },
  { view: "analytics", label: "分析" },
  { view: "action-center", label: "行动" },
  { view: "ai-diagnosis", label: "AI" },
] as const satisfies ReadonlyArray<{ view: ViewKey; label: string }>;

export const MOBILE_SECONDARY_VIEWS = new Set<ViewKey>(["data-center", "settings", "table-lens", "architecture"]);

export type PhoneViewport = { width: number; height: number; pointerCoarse: boolean };

export function isPhoneViewport({ width, height, pointerCoarse }: PhoneViewport) {
  return width <= 767 || (pointerCoarse && height <= 540);
}

export function isMobileMoreSelected(view: ViewKey, sheetOpen: boolean) {
  return sheetOpen || MOBILE_SECONDARY_VIEWS.has(view);
}

type MobileKpi = Pick<KpiCard, "key" | "label" | "display_value" | "helper" | "status" | "change_label">;

export type MobileDashboardModel = {
  period: string;
  headline: string;
  summary: string;
  kpis: MobileKpi[];
  risk: RiskSignal | null;
  action: { title: string; meta: string };
};

const KPI_ORDER = ["revenue", "profit_total", "cash", "debt_ratio"] as const;
const KPI_FALLBACKS: Record<(typeof KPI_ORDER)[number], MobileKpi> = {
  revenue: { key: "revenue", label: "本月营收", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  profit_total: { key: "profit_total", label: "本月利润", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  cash: { key: "cash", label: "现金余额", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
  debt_ratio: { key: "debt_ratio", label: "负债率", display_value: "—", helper: "暂无数据", status: "neutral", change_label: null },
};

export function buildMobileDashboardModel(overview: DashboardOverviewResponse | null, fallbackPeriod: string | null): MobileDashboardModel {
  const period = overview?.latest_period ?? fallbackPeriod ?? "待确认";
  const risk = overview?.risk_signals[0] ?? null;
  const byKey = new Map((overview?.kpis ?? []).map((item) => [item.key, item]));
  return {
    period,
    headline: risk ? `${period} 先处理「${risk.title}」` : `${period} 先看利润、现金、库存和负债四件事`,
    summary: risk?.detail ?? overview?.management_summary[0] ?? "指标数据尚未完整，先到数据中心核对报表。",
    kpis: KPI_ORDER.map((key) => byKey.get(key) ?? KPI_FALLBACKS[key]),
    risk,
    action: risk
      ? { title: risk.action, meta: "进入行动中心确认责任人与时间" }
      : { title: "保持月度经营复盘", meta: "暂无待处理动作" },
  };
}
```

- [ ] **Step 4: Run the model tests**

Run: `cd app/frontend && npm test -- src/features/mobile/model.test.ts`

Expected: PASS, 8 tests.

- [ ] **Step 5: Commit only the new model files**

```bash
git add app/frontend/src/features/mobile/model.ts app/frontend/src/features/mobile/model.test.ts
git commit -m "feat: define mobile executive view model"
```

---

### Task 2: Build Mutually Exclusive, Accessible Mobile Bottom Sheets

**Files:**
- Create: `app/frontend/src/features/mobile/layerState.ts`
- Create: `app/frontend/src/features/mobile/layerState.test.ts`
- Create: `app/frontend/src/features/mobile/MobileBottomSheet.tsx`

**Interfaces:**
- Consumes: none beyond React.
- Produces: `MobileLayer`, `openMobileLayer()`, `closeMobileLayer()`, and `<MobileBottomSheet open title onClose>`.

- [ ] **Step 1: Write the failing layer-state tests**

```ts
// app/frontend/src/features/mobile/layerState.test.ts
import { describe, expect, it } from "vitest";
import { closeMobileLayer, openMobileLayer } from "./layerState";

describe("mobile layer state", () => {
  it("keeps only one sheet open", () => {
    expect(openMobileLayer("history", "context")).toBe("context");
    expect(openMobileLayer("more", "history")).toBe("history");
  });

  it("closes only the top matching layer", () => {
    expect(closeMobileLayer("history", "history")).toBe("none");
    expect(closeMobileLayer("context", "history")).toBe("context");
  });
});
```

- [ ] **Step 2: Run the test and verify the missing-module failure**

Run: `cd app/frontend && npm test -- src/features/mobile/layerState.test.ts`

Expected: FAIL resolving `./layerState`.

- [ ] **Step 3: Implement the pure layer reducer**

```ts
// app/frontend/src/features/mobile/layerState.ts
export type MobileLayer = "none" | "more" | "history" | "context";

export function openMobileLayer(_current: MobileLayer, next: Exclude<MobileLayer, "none">): MobileLayer {
  return next;
}

export function closeMobileLayer(current: MobileLayer, layer: Exclude<MobileLayer, "none">): MobileLayer {
  return current === layer ? "none" : current;
}
```

- [ ] **Step 4: Implement the reusable sheet with focus restoration and Escape handling**

```tsx
// app/frontend/src/features/mobile/MobileBottomSheet.tsx
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

type Props = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
};

const FOCUSABLE = "button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])";

export function MobileBottomSheet({ open, title, onClose, children, className = "" }: Props) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    (panel?.querySelector(FOCUSABLE) as HTMLElement | null)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className={`mobile-sheet-layer ${className}`.trim()} role="presentation">
      <button className="mobile-sheet-backdrop" type="button" onClick={onClose} aria-label={`关闭${title}`} />
      <div className="mobile-bottom-sheet" ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="mobile-sheet-handle" aria-hidden="true" />
        <header><h2 id={titleId}>{title}</h2><button type="button" onClick={onClose} aria-label={`关闭${title}`}><X size={18} /></button></header>
        <div className="mobile-sheet-body">{children}</div>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Run focused and full tests**

Run: `cd app/frontend && npm test -- src/features/mobile/layerState.test.ts && npm test`

Expected: both commands PASS.

- [ ] **Step 6: Commit the layer primitives**

```bash
git add app/frontend/src/features/mobile/layerState.ts app/frontend/src/features/mobile/layerState.test.ts app/frontend/src/features/mobile/MobileBottomSheet.tsx
git commit -m "feat: add accessible mobile bottom sheets"
```

---

### Task 3: Add the Dedicated Mobile App Shell and Four-Item Navigation

**Files:**
- Create: `app/frontend/src/features/mobile/usePhoneLayout.ts`
- Create: `app/frontend/src/features/mobile/MobileAppShell.tsx`
- Create: `app/frontend/src/features/mobile/mobile.css`
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/styles.css`

**Interfaces:**
- Consumes: `ViewKey`, navigation constants, `MobileBottomSheet`, existing App callbacks.
- Produces: `usePhoneLayout()` and `<MobileAppShell>` with stable header, More sheet, and four-item dock.

- [ ] **Step 1: Extend `model.test.ts` with the shared media-query contract**

```ts
import { PHONE_LAYOUT_QUERY } from "./model";

it("exports the exact CSS and matchMedia query", () => {
  expect(PHONE_LAYOUT_QUERY).toBe("(max-width: 767px), (pointer: coarse) and (max-height: 540px)");
});
```

- [ ] **Step 2: Run the focused test before writing the hook**

Run: `cd app/frontend && npm test -- src/features/mobile/model.test.ts`

Expected: PASS for the constant already created in Task 1; this locks the hook/CSS contract before integration.

- [ ] **Step 3: Implement the media-query hook**

```ts
// app/frontend/src/features/mobile/usePhoneLayout.ts
import { useEffect, useState } from "react";
import { PHONE_LAYOUT_QUERY } from "./model";

export function usePhoneLayout() {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(PHONE_LAYOUT_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE_LAYOUT_QUERY);
    const update = () => setMatches(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return matches;
}
```

- [ ] **Step 4: Implement `MobileAppShell`**

Create `MobileAppShell.tsx` with this public contract:

```tsx
export type MobileAppShellProps = {
  view: ViewKey;
  period: string | null;
  roleLabel: string;
  userName: string;
  isLoading: boolean;
  isRescanning: boolean;
  isRefreshingSnapshot: boolean;
  onNavigate: (view: ViewKey) => void;
  onRescan: () => void;
  onRefreshSnapshot: () => void;
  onOpenHelp: () => void;
  onLogout: () => void;
  children: ReactNode;
};
```

Use `Factory`, `ChartNoAxesCombined`, `ClipboardCheck`, `Bot`, `Database`, `Settings`, `RefreshCw`, `CircleHelp`, and `LogOut` from Lucide. The header More button uses `isMobileMoreSelected(view, layer === "more")`; primary dock buttons map only `MOBILE_PRIMARY_NAV`; More rows call `onNavigate("data-center")` or `onNavigate("settings")` and then close. Action rows await/call the existing callbacks without navigating.

Use this complete component body; split the icon map or title map only if the resulting values remain identical:

```tsx
import { Bot, ChartNoAxesCombined, ChevronRight, CircleHelp, ClipboardCheck, Database, Ellipsis, Factory, LogOut, RefreshCw, Settings } from "lucide-react";
import { useState, type ReactNode } from "react";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { closeMobileLayer, openMobileLayer, type MobileLayer } from "./layerState";
import { isMobileMoreSelected, MOBILE_PRIMARY_NAV, type ViewKey } from "./model";

const TITLES: Record<ViewKey, string> = {
  dashboard: "经营日报", analytics: "经营分析", "action-center": "行动中心", "ai-diagnosis": "经营问答",
  "data-center": "数据中心", settings: "系统管理", "table-lens": "报表透视", architecture: "系统架构",
};
const NAV_ICONS = { dashboard: Factory, analytics: ChartNoAxesCombined, "action-center": ClipboardCheck, "ai-diagnosis": Bot } as const;

export function MobileAppShell(props: MobileAppShellProps) {
  const [layer, setLayer] = useState<MobileLayer>("none");
  const openMore = () => setLayer((current) => openMobileLayer(current, "more"));
  const closeMore = () => setLayer((current) => closeMobileLayer(current, "more"));
  const navigateSecondary = (view: ViewKey) => { props.onNavigate(view); closeMore(); };
  const moreSelected = isMobileMoreSelected(props.view, layer === "more");
  return (
    <main className="mobile-app-shell">
      <header className="mobile-app-header">
        <span className="mobile-brand-seal" aria-hidden="true">YR</span>
        <div className="mobile-header-copy"><h1>{TITLES[props.view]}</h1><p>{props.period ?? "经营月份待确认"}</p></div>
        <button className={`mobile-more-button${moreSelected ? " active" : ""}`} type="button" onClick={openMore} aria-label="打开更多功能" aria-expanded={layer === "more"} aria-controls="mobile-more-sheet"><Ellipsis size={22} /></button>
      </header>
      <section className="mobile-content">{props.children}</section>
      <nav className="mobile-bottom-nav" aria-label="手机主导航">
        {MOBILE_PRIMARY_NAV.map((item) => { const Icon = NAV_ICONS[item.view]; return <button type="button" key={item.view} onClick={() => props.onNavigate(item.view)} aria-current={props.view === item.view ? "page" : undefined}><Icon size={19} /><span>{item.label}</span></button>; })}
      </nav>
      <MobileBottomSheet open={layer === "more"} title="更多功能" onClose={closeMore}>
        <button className={`mobile-more-row${props.view === "data-center" ? " active" : ""}`} type="button" onClick={() => navigateSecondary("data-center")}><Database size={19} /><span><b>数据中心</b><small>上传、透视与证据</small></span><ChevronRight size={16} /></button>
        <button className={`mobile-more-row${props.view === "settings" ? " active" : ""}`} type="button" onClick={() => navigateSecondary("settings")}><Settings size={19} /><span><b>系统管理</b><small>目标、权限与健康</small></span><ChevronRight size={16} /></button>
        <button className="mobile-more-row" type="button" onClick={props.onRefreshSnapshot} disabled={props.isLoading || props.isRefreshingSnapshot}><RefreshCw size={19} /><span><b>{props.isRefreshingSnapshot ? "正在刷新快照" : "刷新指标快照"}</b><small>更新首页经营指标</small></span></button>
        <button className="mobile-more-row" type="button" onClick={props.onRescan} disabled={props.isLoading || props.isRescanning}><RefreshCw size={19} /><span><b>{props.isRescanning ? "正在扫描报表" : "重新扫描报表"}</b><small>重新识别公开库报表</small></span></button>
        <button className="mobile-more-row" type="button" onClick={() => { closeMore(); props.onOpenHelp(); }}><CircleHelp size={19} /><span><b>帮助</b><small>打开产品导引</small></span><ChevronRight size={16} /></button>
        <div className="mobile-more-account"><span><b>{props.roleLabel}</b><small>{props.userName}</small></span></div>
        <button className="mobile-more-row" type="button" onClick={props.onLogout}><LogOut size={19} /><span><b>退出登录</b><small>结束当前会话</small></span></button>
      </MobileBottomSheet>
    </main>
  );
}
```

- [ ] **Step 5: Add the isolated visual token foundation**

```css
/* app/frontend/src/features/mobile/mobile.css */
:root {
  --mobile-ledger-ink: #202724;
  --mobile-ledger-muted: #746f64;
  --mobile-ledger-paper: #f4f0e6;
  --mobile-ledger-sheet: #fffdf7;
  --mobile-ledger-line: #d6cdbd;
  --mobile-ledger-red: #813a32;
  --mobile-ledger-red-soft: #f1e1dc;
  --mobile-ledger-green: #285c50;
  --mobile-ledger-brass: #aa7a3d;
  --mobile-ledger-amber: #ad6725;
}

@media (max-width: 767px), (pointer: coarse) and (max-height: 540px) {
  html, body, #root { width: 100%; min-width: 0; overflow-x: clip; }
  .mobile-app-shell { min-height: 100svh; color: var(--mobile-ledger-ink); background: var(--mobile-ledger-paper); }
  .mobile-app-header { position: sticky; top: 0; z-index: 40; display: grid; grid-template-columns: 44px minmax(0,1fr) 44px; gap: 10px; align-items: center; min-height: calc(66px + env(safe-area-inset-top)); padding: env(safe-area-inset-top) 12px 0; border-bottom: 1px solid var(--mobile-ledger-line); background: rgb(255 253 247 / 96%); backdrop-filter: blur(14px); }
  .mobile-brand-seal { display: grid; width: 38px; height: 38px; place-items: center; border-radius: 4px; color: #fff9ef; background: var(--mobile-ledger-red); font: 900 11px Georgia, serif; }
  .mobile-header-copy { min-width: 0; }
  .mobile-header-copy h1 { margin: 0; overflow: hidden; font: 700 17px/1.2 "Songti SC","STSong",serif; text-overflow: ellipsis; white-space: nowrap; }
  .mobile-header-copy p { margin: 3px 0 0; color: var(--mobile-ledger-muted); font-size: 11px; }
  .mobile-more-button { width: 44px; height: 44px; color: var(--mobile-ledger-ink); border: 1px solid transparent; border-radius: 6px; background: transparent; }
  .mobile-more-button.active { color: #fffaf1; border-color: var(--mobile-ledger-red); background: var(--mobile-ledger-red); }
  .mobile-content { min-width: 0; padding: 12px 12px calc(78px + env(safe-area-inset-bottom)); }
  .mobile-bottom-nav { position: fixed; right: 8px; bottom: max(7px, env(safe-area-inset-bottom)); left: 8px; z-index: 45; display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); padding: 4px; border: 1px solid var(--mobile-ledger-line); border-radius: 8px; background: rgb(255 253 247 / 96%); box-shadow: 0 8px 20px rgb(41 35 24 / 14%); backdrop-filter: blur(12px); }
  .mobile-bottom-nav button { position: relative; display: grid; min-width: 0; min-height: 52px; place-items: center; gap: 2px; color: #817c72; border: 0; background: transparent; font-size: 11px; font-weight: 800; }
  .mobile-bottom-nav button[aria-current="page"] { color: var(--mobile-ledger-red); background: rgb(129 58 50 / 6%); }
  .mobile-bottom-nav button[aria-current="page"]::before { content: ""; position: absolute; top: 0; width: 26px; height: 2px; background: var(--mobile-ledger-brass); }
  .mobile-sheet-layer { position: fixed; inset: 0; z-index: 80; }
  .mobile-sheet-backdrop { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: rgb(24 27 25 / 42%); }
  .mobile-bottom-sheet { position: absolute; right: 0; bottom: 0; left: 0; max-height: 82svh; padding-bottom: env(safe-area-inset-bottom); overflow: hidden; border-radius: 14px 14px 0 0; background: var(--mobile-ledger-sheet); box-shadow: 0 -16px 40px rgb(27 25 18 / 20%); animation: mobile-sheet-in 200ms ease-out both; }
  .mobile-sheet-handle { width: 38px; height: 4px; margin: 8px auto 4px; border-radius: 2px; background: #c8c0b3; }
  .mobile-bottom-sheet > header { display: flex; align-items: center; justify-content: space-between; padding: 8px 14px 10px; border-bottom: 1px solid var(--mobile-ledger-line); }
  .mobile-bottom-sheet > header h2 { margin: 0; font: 700 19px "Songti SC","STSong",serif; }
  .mobile-bottom-sheet > header button { width: 44px; height: 44px; border: 0; border-radius: 6px; background: transparent; }
  .mobile-sheet-body { max-height: calc(82svh - 66px); padding: 10px 12px 18px; overflow-y: auto; overscroll-behavior: contain; }
  .mobile-more-row { display: grid; grid-template-columns: 24px minmax(0,1fr) auto; gap: 10px; align-items: center; width: 100%; min-height: 52px; padding: 8px 10px; color: var(--mobile-ledger-ink); border: 0; border-bottom: 1px solid #e7e1d7; border-radius: 4px; background: transparent; text-align: left; }
  .mobile-more-row.active { color: #fffaf1; border-bottom-color: var(--mobile-ledger-red); background: var(--mobile-ledger-red); }
  @keyframes mobile-sheet-in { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-bottom-sheet { animation: none; }
}
```

- [ ] **Step 6: Integrate the shell without changing desktop render behavior**

In `App.tsx`:

1. Import `ViewKey` from `features/mobile/model` and delete the local `type ViewKey`.
2. Import `MobileAppShell`, `usePhoneLayout`, and `./features/mobile/mobile.css`.
3. Compute `const isPhoneLayout = usePhoneLayout();` before the early `if (!user)` return so hook order never changes after login.
4. Build the existing active view once as `activeContent`.
5. Return `MobileAppShell` when `isPhoneLayout` is true; return the existing `.app-frame` markup otherwise.
6. Render `FloatingAiAssistant` only in the desktop branch.

Use this branch shape:

```tsx
if (isPhoneLayout) {
  return (
    <MobileAppShell
      view={view}
      period={overview?.latest_period ?? data?.summary.latest_period ?? null}
      roleLabel={user.roleLabel}
      userName={user.name}
      isLoading={isLoading}
      isRescanning={isRescanning}
      isRefreshingSnapshot={isRefreshingSnapshot}
      onNavigate={setView}
      onRescan={handleRescan}
      onRefreshSnapshot={handleRefreshMetricSnapshot}
      onOpenHelp={() => setIsTourOpen(true)}
      onLogout={() => { setAuthToken(null); setUser(null); }}
    >
      {error && <ErrorNotice message={error} />}
      {isLoading && <LoadingPanel />}
      {activeContent}
    </MobileAppShell>
  );
}
```

- [ ] **Step 7: Remove only the obsolete phone shell rules**

From the existing `@media (max-width: 720px)` block in `styles.css`, delete the phone definitions for `.app-frame`, `.sidebar`, `.brand-block`, `.brand-mark`, `.side-nav`, `.nav-item`, `.nav-group*`, `.side-operator-panel*`, and `.floating-ai-button`. Keep content-specific mobile rules until their dedicated replacements land in later tasks.

- [ ] **Step 8: Run tests and build**

Run: `cd app/frontend && npm test && npm run build`

Expected: all Vitest tests PASS; TypeScript and Vite build complete successfully.

- [ ] **Step 9: Commit the shell**

```bash
git add app/frontend/src/App.tsx app/frontend/src/styles.css app/frontend/src/features/mobile/usePhoneLayout.ts app/frontend/src/features/mobile/MobileAppShell.tsx app/frontend/src/features/mobile/mobile.css app/frontend/src/features/mobile/model.test.ts
git commit -m "feat: add dedicated mobile app shell"
```

---

### Task 4: Implement the Decision-First Mobile Dashboard

**Files:**
- Create: `app/frontend/src/features/mobile/MobileDashboard.tsx`
- Create: `app/frontend/src/features/mobile/MobileDashboard.test.tsx`
- Modify: `app/frontend/src/features/mobile/mobile.css`
- Modify: `app/frontend/src/App.tsx`

**Interfaces:**
- Consumes: `DashboardOverviewResponse | null`, fallback period, and navigation callbacks.
- Produces: `<MobileDashboard>` with judgment, four KPIs, one risk, and one action.

- [ ] **Step 1: Write the failing static rendering test**

```tsx
// app/frontend/src/features/mobile/MobileDashboard.test.tsx
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DashboardOverviewResponse } from "../../api";
import { MobileDashboard } from "./MobileDashboard";

it("renders decision, four KPI cards, risk, and action in that order", () => {
  const overview = {
    latest_period: "2026-06", latest_metric: null, period_metrics: [], report_coverage_note: null,
    kpis: ["revenue", "profit_total", "cash", "debt_ratio"].map((key) => ({ key, label: key, value: 1, unit: "", display_value: "1", helper: "已核验", status: "neutral", change_label: null })),
    trends: [], risk_signals: [{ key: "inventory", level: "warning", title: "库存占用", detail: "占用现金", evidence: "库存", action: "核对订单" }],
    management_summary: [], data_quality_summary: "完整",
  } as DashboardOverviewResponse;
  const html = renderToStaticMarkup(<MobileDashboard overview={overview} fallbackPeriod={null} onOpenAnalytics={() => undefined} onOpenActionCenter={() => undefined} />);
  expect(html.indexOf("本月经营判断")).toBeLessThan(html.indexOf("关键经营数据"));
  expect(html.indexOf("关键经营数据")).toBeLessThan(html.indexOf("首要风险"));
  expect(html.indexOf("首要风险")).toBeLessThan(html.indexOf("负责人动作"));
  expect((html.match(/class="mobile-daily-kpi [^"]+"/g) ?? []).length).toBe(4);
});
```

- [ ] **Step 2: Run the test and verify the missing component failure**

Run: `cd app/frontend && npm test -- src/features/mobile/MobileDashboard.test.tsx`

Expected: FAIL resolving `./MobileDashboard`.

- [ ] **Step 3: Implement the mobile dashboard**

```tsx
// app/frontend/src/features/mobile/MobileDashboard.tsx
import { ChartNoAxesCombined, CircleAlert, ClipboardCheck, Factory, Landmark, Percent, TrendingUp } from "lucide-react";
import type { DashboardOverviewResponse } from "../../api";
import { buildMobileDashboardModel } from "./model";

const KPI_ICONS = { revenue: TrendingUp, profit_total: ChartNoAxesCombined, cash: Landmark, debt_ratio: Percent } as const;

export function MobileDashboard({ overview, fallbackPeriod, onOpenAnalytics, onOpenActionCenter }: {
  overview: DashboardOverviewResponse | null;
  fallbackPeriod: string | null;
  onOpenAnalytics: () => void;
  onOpenActionCenter: () => void;
}) {
  const model = buildMobileDashboardModel(overview, fallbackPeriod);
  return (
    <div className="mobile-ledger-page mobile-dashboard">
      <div className="mobile-section-label"><b>本月经营判断</b><span>{model.period}</span></div>
      <section className="mobile-daily-brief">
        <h2>{model.headline}</h2><p>{model.summary}</p>
        {model.risk && <button className="mobile-production-alert" type="button" onClick={onOpenAnalytics}><Factory size={18} /><span><b>{model.risk.title}</b><small>{model.risk.evidence}</small></span><em>查看</em></button>}
      </section>
      <div className="mobile-section-label"><b>关键经营数据</b><span>已核验指标</span></div>
      <section className="mobile-daily-kpis">
        {model.kpis.map((kpi) => { const Icon = KPI_ICONS[kpi.key as keyof typeof KPI_ICONS] ?? ChartNoAxesCombined; return <article className={`mobile-daily-kpi ${kpi.status}`} key={kpi.key}><label><Icon size={15} />{kpi.label}</label><strong>{kpi.display_value}</strong><small>{kpi.change_label ?? kpi.helper}</small></article>; })}
      </section>
      <div className="mobile-section-label"><b>首要风险</b><span>只显示一项</span></div>
      <button className="mobile-risk-row" type="button" onClick={onOpenAnalytics}><CircleAlert size={19} /><span><b>{model.risk?.title ?? "当前无明显风险"}</b><small>{model.risk?.detail ?? "继续保持月度复盘。"}</small></span><i>→</i></button>
      <div className="mobile-section-label"><b>负责人动作</b><span>第 01 项</span></div>
      <button className="mobile-action-row" type="button" onClick={onOpenActionCenter}><ClipboardCheck size={19} /><span><b>{model.action.title}</b><small>{model.action.meta}</small></span><i>→</i></button>
    </div>
  );
}
```

- [ ] **Step 4: Add the approved ledger layout styles**

Append phone-scoped rules to `mobile.css` for `.mobile-ledger-page`, `.mobile-section-label`, `.mobile-daily-brief`, `.mobile-production-alert`, `.mobile-daily-kpis`, `.mobile-daily-kpi`, `.mobile-risk-row`, and `.mobile-action-row`. Use these fixed visual decisions:

```css
.mobile-ledger-page { display: grid; gap: 10px; min-width: 0; }
.mobile-section-label { display: flex; align-items: center; justify-content: space-between; color: var(--mobile-ledger-muted); font-size: 11px; font-weight: 800; letter-spacing: .04em; }
.mobile-section-label b { color: #5f342f; }
.mobile-daily-brief { position: relative; padding: 16px 14px 14px 20px; border: 1px solid var(--mobile-ledger-line); border-radius: 6px; background: var(--mobile-ledger-sheet); box-shadow: 0 5px 14px rgb(54 44 26 / 5%); }
.mobile-daily-brief::before { content: ""; position: absolute; top: 0; bottom: 0; left: 9px; width: 2px; background: #c79287; }
.mobile-daily-brief h2 { margin: 0 0 8px; font: 700 23px/1.3 "Songti SC","STSong",serif; letter-spacing: .01em; }
.mobile-daily-brief p { margin: 0; color: var(--mobile-ledger-muted); font-size: 14px; line-height: 1.65; }
.mobile-production-alert, .mobile-risk-row, .mobile-action-row { width: 100%; min-height: 52px; text-align: left; }
.mobile-production-alert { display: grid; grid-template-columns: 28px minmax(0,1fr) auto; gap: 9px; align-items: center; margin-top: 12px; padding: 9px; color: #65371e; border: 0; border-radius: 4px; background: #f1e3cf; }
.mobile-daily-kpis { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); overflow: hidden; border: 1px solid var(--mobile-ledger-line); border-radius: 6px; background: var(--mobile-ledger-sheet); }
.mobile-daily-kpi { min-width: 0; min-height: 104px; padding: 12px; border-right: 1px solid #ded7ca; border-bottom: 1px solid #ded7ca; }
.mobile-daily-kpi:nth-child(2n) { border-right: 0; }
.mobile-daily-kpi:nth-child(n+3) { border-bottom: 0; }
.mobile-daily-kpi label { display: flex; align-items: center; gap: 6px; color: var(--mobile-ledger-muted); font-size: 12px; font-weight: 800; }
.mobile-daily-kpi strong { display: block; margin-top: 12px; overflow-wrap: anywhere; font-size: clamp(21px,6vw,28px); font-variant-numeric: tabular-nums; letter-spacing: -.03em; }
.mobile-daily-kpi small { display: block; margin-top: 7px; color: #8a857a; font-size: 11px; }
.mobile-risk-row, .mobile-action-row { display: grid; grid-template-columns: 28px minmax(0,1fr) 20px; gap: 9px; align-items: center; padding: 11px; color: var(--mobile-ledger-ink); border: 1px solid var(--mobile-ledger-line); border-radius: 5px; background: var(--mobile-ledger-sheet); }
.mobile-risk-row small, .mobile-action-row small { display: block; margin-top: 4px; color: var(--mobile-ledger-muted); font-size: 11px; line-height: 1.45; }
```

- [ ] **Step 5: Switch only the phone dashboard branch**

In `App.tsx`, render `MobileDashboard` when `isPhoneLayout && view === "dashboard"`; leave the desktop `DashboardView` call unchanged. Wire analysis and action callbacks to `setView`.

- [ ] **Step 6: Run tests and build**

Run: `cd app/frontend && npm test -- src/features/mobile/MobileDashboard.test.tsx src/features/mobile/model.test.ts && npm run build`

Expected: focused tests PASS and the production build succeeds.

- [ ] **Step 7: Commit the dashboard**

```bash
git add app/frontend/src/App.tsx app/frontend/src/features/mobile/MobileDashboard.tsx app/frontend/src/features/mobile/MobileDashboard.test.tsx app/frontend/src/features/mobile/mobile.css
git commit -m "feat: add decision-first mobile dashboard"
```

---

### Task 5: Extract the Shared Trend Chart and Build Mobile Analytics

**Files:**
- Create: `app/frontend/src/features/charts/MiniTrendChart.tsx`
- Create: `app/frontend/src/features/mobile/analyticsModel.ts`
- Create: `app/frontend/src/features/mobile/analyticsModel.test.ts`
- Create: `app/frontend/src/features/mobile/MobileAnalytics.tsx`
- Modify: `app/frontend/src/features/ui/layout.ts`
- Modify: `app/frontend/src/features/ui/layout.test.ts`
- Modify: `app/frontend/src/features/mobile/mobile.css`
- Modify: `app/frontend/src/App.tsx`

**Interfaces:**
- Consumes: existing `TrendSeries`, `getTrendTooltipPlacement()`, and `DashboardOverviewResponse`.
- Produces: shared `<MiniTrendChart>`, `getMobileTrendOptions()`, `buildMobileTrendSummary()`, and `<MobileAnalytics>`.

- [ ] **Step 1: Write failing mobile analytics tests**

```ts
// app/frontend/src/features/mobile/analyticsModel.test.ts
import { describe, expect, it } from "vitest";
import type { TrendSeries } from "../../api";
import { buildMobileTrendSummary, getMobileTrendOptions } from "./analyticsModel";

const trends: TrendSeries[] = [
  { key: "gross_margin", label: "毛利率", unit: "%", points: [{ period_key: "2026-05", value: 31.6 }, { period_key: "2026-06", value: 31.2 }] },
  { key: "revenue", label: "营收", unit: "万元", points: [{ period_key: "2026-05", value: 900 }, { period_key: "2026-06", value: 943.5 }] },
];

describe("mobile analytics model", () => {
  it("keeps approved trends in business order", () => {
    expect(getMobileTrendOptions(trends).map((item) => item.key)).toEqual(["revenue", "gross_margin"]);
  });
  it("returns readable latest, peak, low, and range labels", () => {
    expect(buildMobileTrendSummary(trends[0])).toEqual({ latest: "31.2%", peak: "31.6%", low: "31.2%", range: "2026-05 至 2026-06" });
  });
});
```

- [ ] **Step 2: Add a failing clamp test to `layout.test.ts`**

```ts
import { clampTooltipPosition } from "./layout";

it("keeps a mobile tooltip inside its chart card", () => {
  expect(clampTooltipPosition({ left: -20, top: -8 }, { width: 320, height: 180 }, { width: 112, height: 58 }, 8)).toEqual({ left: 8, top: 8 });
  expect(clampTooltipPosition({ left: 300, top: 170 }, { width: 320, height: 180 }, { width: 112, height: 58 }, 8)).toEqual({ left: 200, top: 114 });
});
```

- [ ] **Step 3: Run focused tests and verify missing exports**

Run: `cd app/frontend && npm test -- src/features/mobile/analyticsModel.test.ts src/features/ui/layout.test.ts`

Expected: FAIL resolving `analyticsModel` and `clampTooltipPosition`.

- [ ] **Step 4: Implement the pure analytics functions**

```ts
// app/frontend/src/features/mobile/analyticsModel.ts
import type { TrendSeries } from "../../api";

const ORDER = ["revenue", "profit_total", "gross_margin", "cash", "debt_ratio"];

export function getMobileTrendOptions(trends: TrendSeries[]) {
  return [...trends].filter((trend) => ORDER.includes(trend.key)).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
}

function format(value: number | null, unit: string) {
  if (value === null) return "—";
  if (unit === "%") return `${value.toFixed(1)}%`;
  return `${value.toFixed(1)} ${unit}`.trim();
}

export function buildMobileTrendSummary(trend: TrendSeries) {
  const points = trend.points.filter((point): point is typeof point & { value: number } => point.value !== null);
  const values = points.map((point) => point.value);
  return {
    latest: format(points.at(-1)?.value ?? null, trend.unit),
    peak: format(values.length ? Math.max(...values) : null, trend.unit),
    low: format(values.length ? Math.min(...values) : null, trend.unit),
    range: points.length ? `${points[0].period_key} 至 ${points.at(-1)?.period_key}` : "暂无可绘制数据",
  };
}
```

```ts
// append to app/frontend/src/features/ui/layout.ts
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
```

- [ ] **Step 5: Extract `MiniTrendChart` from `App.tsx`**

Move the existing `MiniTrendChart` implementation into `features/charts/MiniTrendChart.tsx`. Export it and its existing props. Keep mouse and keyboard behavior, and add touch/pointer behavior to each hit target:

```tsx
onPointerDown={(event) => { event.preventDefault(); setHoverIndex(index); }}
```

Add `onPointerDown={() => setHoverIndex(null)}` to the chart shell and call `event.stopPropagation()` on each hit target. Preserve `role="button"`, `tabIndex={0}`, and the readable `aria-label`. Import the component back into `App.tsx` and delete only the old local function.

- [ ] **Step 6: Implement `MobileAnalytics`**

The component holds only `selectedKey` state. Implement the complete body below. It uses the first matching existing risk or the first management summary and never generates a new conclusion.

```tsx
import { Bot, CircleAlert, LineChart } from "lucide-react";
import { useEffect, useState } from "react";
import type { DashboardOverviewResponse } from "../../api";
import { MiniTrendChart } from "../charts/MiniTrendChart";
import { buildMobileTrendSummary, getMobileTrendOptions } from "./analyticsModel";

export function MobileAnalytics({ overview, onOpenAi }: { overview: DashboardOverviewResponse | null; onOpenAi: () => void }) {
  const options = getMobileTrendOptions(overview?.trends ?? []);
  const [selectedKey, setSelectedKey] = useState(options[0]?.key ?? "");
  const selected = options.find((trend) => trend.key === selectedKey) ?? options[0] ?? null;
  const summary = selected ? buildMobileTrendSummary(selected) : null;
  const risk = overview?.risk_signals.find((item) => item.key === selected?.key) ?? overview?.risk_signals[0] ?? null;
  useEffect(() => { if (options.length && !options.some((item) => item.key === selectedKey)) setSelectedKey(options[0].key); }, [options, selectedKey]);
  return (
    <div className="mobile-ledger-page mobile-analytics">
      <div className="mobile-analysis-filters" aria-label="分析指标">
        {options.map((trend) => <button type="button" key={trend.key} aria-pressed={selected?.key === trend.key} onClick={() => setSelectedKey(trend.key)}>{trend.label}</button>)}
      </div>
      {selected && summary ? (
        <section className="mobile-analysis-chart">
          <header><span><small>{selected.label}</small><strong>{summary.latest}</strong></span><LineChart size={19} /></header>
          <MiniTrendChart points={selected.points} unit={selected.unit} />
          <div className="mobile-analysis-legend"><span>范围 {summary.range}</span><span>峰值 {summary.peak}</span><span>低点 {summary.low}</span></div>
        </section>
      ) : <section className="mobile-analysis-empty">暂无可绘制的经营趋势。</section>}
      <section className="mobile-analysis-note"><CircleAlert size={19} /><span><b>{risk?.title ?? "本期分析结论"}</b><p>{risk?.detail ?? overview?.management_summary[0] ?? "数据不足，先到数据中心核对报表。"}</p></span></section>
      <button className="mobile-analysis-ai" type="button" onClick={onOpenAi}><Bot size={18} />让 AI 解读这项趋势</button>
    </div>
  );
}
```

The rendered labels are exactly `范围`, `峰值`, and `低点`; each filter button uses `aria-pressed`; the AI button text is `让 AI 解读这项趋势`.

- [ ] **Step 7: Add phone chart styles**

Add `.mobile-analysis-filters`, `.mobile-analysis-chart`, `.mobile-analysis-legend`, and `.mobile-analysis-note` to `mobile.css`. Filters use container-only horizontal scrolling. The chart card uses `overflow: visible`; `.mini-chart-tooltip` has `max-width: calc(100% - 16px)`, a solid `#303632` background, and white text. Ensure `.mini-chart-shell` itself does not clip the tooltip.

- [ ] **Step 8: Switch the phone analytics branch and verify**

Render `MobileAnalytics` only for `isPhoneLayout && view === "analytics"`. Run:

`cd app/frontend && npm test -- src/features/mobile/analyticsModel.test.ts src/features/ui/layout.test.ts && npm run build`

Expected: tests PASS and the build succeeds.

- [ ] **Step 9: Commit the chart and analytics task**

```bash
git add app/frontend/src/App.tsx app/frontend/src/features/charts/MiniTrendChart.tsx app/frontend/src/features/mobile/analyticsModel.ts app/frontend/src/features/mobile/analyticsModel.test.ts app/frontend/src/features/mobile/MobileAnalytics.tsx app/frontend/src/features/mobile/mobile.css app/frontend/src/features/ui/layout.ts app/frontend/src/features/ui/layout.test.ts
git commit -m "feat: add readable mobile analytics"
```

---

### Task 6: Give Actions and Secondary Pages Phone-Specific Hierarchy

**Files:**
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/features/mobile/mobile.css`

**Interfaces:**
- Consumes: existing `ActionCenterView`, `DataCenterView`, `SettingsView`, and their current API logic.
- Produces: an explicit `variant="mobile"` action layout and scoped phone wrappers for secondary pages.

- [ ] **Step 1: Add a failing pure ordering test to `model.test.ts`**

Add and export this function from `model.ts` only after the test fails:

```ts
it("orders mobile actions by P0, P1, then P2 without mutating input", () => {
  const input = [{ id: "2", priority: "P2" }, { id: "0", priority: "P0" }, { id: "1", priority: "P1" }];
  expect(orderMobileActions(input).map((item) => item.id)).toEqual(["0", "1", "2"]);
  expect(input.map((item) => item.id)).toEqual(["2", "0", "1"]);
});
```

Implementation:

```ts
export function orderMobileActions<T extends { priority: string }>(items: readonly T[]) {
  const rank: Record<string, number> = { P0: 0, P1: 1, P2: 2 };
  return [...items].sort((a, b) => (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3));
}
```

- [ ] **Step 2: Run the focused test red then green**

Run before implementation: `cd app/frontend && npm test -- src/features/mobile/model.test.ts`

Expected before: FAIL because `orderMobileActions` is not exported.
Expected after: PASS.

- [ ] **Step 3: Add a mobile variant to `ActionCenterView` without duplicating API state**

Change the signature to:

```tsx
function ActionCenterView({ onOpenAi, onOpenDataCenter, variant = "desktop" }: {
  onOpenAi: () => void;
  onOpenDataCenter: () => void;
  variant?: "desktop" | "mobile";
})
```

After the existing data/state handlers, compute `const orderedItems = orderMobileActions(items);`. When `variant === "mobile"`, return a phone-specific branch in this exact sequence:

1. compact conclusion: first action or stable empty message;
2. 2×2 summary for total/P0/P1/P2;
3. one `新增行动项` button and the same existing form when expanded;
4. a single ordered list using the existing `ActionCard` and update callback;
5. bottom actions `让 AI 细化动作` and `核对证据`.

Do not render desktop `.action-board` columns in the mobile branch. Render `ActionCenterView variant="mobile"` only from the phone App branch.

- [ ] **Step 4: Wrap secondary pages and add scoped mobile rules**

In the phone branch, wrap `DataCenterView`, `SettingsView`, `StatementTableLensView`, and `ArchitectureView` with `<div className="mobile-secondary-page">`.

Add these exact structural rules to `mobile.css`:

```css
.mobile-action-summary { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
.mobile-action-list { display: grid; gap: 8px; }
.mobile-action-list .action-card { min-width: 0; border-radius: 6px; }
.mobile-action-actions, .mobile-action-form, .mobile-action-form .manual-action-row { display: grid; grid-template-columns: 1fr; gap: 8px; }
.mobile-secondary-page { min-width: 0; }
.mobile-secondary-page .system-health-layout, .mobile-secondary-page .system-health-summary, .mobile-secondary-page .system-health-grid { grid-template-columns: 1fr; }
.mobile-secondary-page .system-health-card { min-height: 0; height: auto; }
.mobile-secondary-page .formal-table-wrap, .mobile-secondary-page .statement-table-wrap { position: relative; max-width: 100%; overflow-x: auto; overscroll-behavior-x: contain; -webkit-overflow-scrolling: touch; }
.mobile-secondary-page .formal-statement-table { min-width: 680px; }
.mobile-secondary-page .formal-balance-table, .mobile-secondary-page .statement-table { min-width: 920px; }
.mobile-table-scroll-hint { margin: 0 0 6px; color: var(--mobile-ledger-muted); font-size: 11px; }
```

Before each complete financial table wrapper, render `<p className="mobile-table-scroll-hint">左右滑动查看完整表格</p>` only in the phone branch.

- [ ] **Step 5: Verify action and secondary views**

Run: `cd app/frontend && npm test -- src/features/mobile/model.test.ts && npm run build`

Expected: test PASS; build succeeds; no new API calls or financial calculations were added.

- [ ] **Step 6: Commit the phone hierarchy**

```bash
git add app/frontend/src/App.tsx app/frontend/src/features/mobile/model.ts app/frontend/src/features/mobile/model.test.ts app/frontend/src/features/mobile/mobile.css
git commit -m "feat: adapt mobile actions and secondary views"
```

---

### Task 7: Convert AI to a Full-Width Mobile Workspace with Sheets and a Two-Second Overlay

**Files:**
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/features/ui/layout.test.ts`
- Modify: `app/frontend/src/features/mobile/mobile.css`

**Interfaces:**
- Consumes: existing `AiChatWorkspace` session/update logic, `MobileBottomSheet`, `scheduleAutoDismiss()`.
- Produces: `variant="mobile"`, full-width chat, mutually exclusive history/context sheets, transient context notice, and keyboard-aware height.

- [ ] **Step 1: Add the stale-timer regression test**

Append to `layout.test.ts`:

```ts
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
```

- [ ] **Step 2: Run the existing timer tests**

Run: `cd app/frontend && npm test -- src/features/ui/layout.test.ts`

Expected: PASS. This locks the timer cleanup behavior before the UI branch is changed.

- [ ] **Step 3: Add the mobile variant and transient-layer state**

Change `AiChatWorkspace` variant to `"page" | "drawer" | "mobile"`. Add:

Import `MobileBottomSheet`, `MobileLayer`, `openMobileLayer`, `closeMobileLayer`, and Lucide `History`/`PanelTopOpen` at the top of `App.tsx`, then add:

```tsx
const isMobile = variant === "mobile";
const [mobileLayer, setMobileLayer] = useState<MobileLayer>("none");
const [showMobileContextToast, setShowMobileContextToast] = useState(false);

useEffect(() => {
  if (!isMobile) return;
  setShowMobileContextToast(true);
  return scheduleAutoDismiss(() => setShowMobileContextToast(false), 2000);
}, [isMobile, overview?.latest_period]);
```

Desktop `isContextCollapsed` behavior remains unchanged. Do not mount the desktop `.ai-history-panel` or `.ai-context-overlay` when `isMobile` is true.

- [ ] **Step 4: Render the full-width mobile toolbar and sheets**

For `variant="mobile"`, the toolbar contains:

- title `经营问答`;
- current period and actual model/local-rule label;
- 44px history button opening `mobileLayer="history"`;
- 44px context button opening `mobileLayer="context"`;
- existing reset/stop control.

Render `MobileBottomSheet` for history using the existing `historyItems`, `switchConversation()`, and `resetChat()`. Render another for context using the existing four `MetricBadge` values, evidence, and gaps. Selecting a conversation closes the sheet. Opening one sheet replaces the other through `openMobileLayer()`.

Render the context notice as a sibling immediately inside `.ai-chat-main`:

```tsx
{isMobile && showMobileContextToast && (
  <div className="mobile-context-toast" role="status">
    <PanelTopOpen size={18} />
    <span><b>已接入本月经营上下文</b><small>{overview?.latest_period ?? "待确认"} · {data?.summary.discovered_files ?? 0} 个报表</small></span>
  </div>
)}
```

The notice must not be inserted into `.ai-message-list` and must not add grid columns.

- [ ] **Step 5: Make the composer keyboard-aware**

Add an effect only for `isMobile`:

```tsx
useEffect(() => {
  if (!isMobile || !window.visualViewport) return;
  const viewport = window.visualViewport;
  const update = () => document.documentElement.style.setProperty("--mobile-visual-height", `${Math.round(viewport.height)}px`);
  update();
  viewport.addEventListener("resize", update);
  return () => { viewport.removeEventListener("resize", update); document.documentElement.style.removeProperty("--mobile-visual-height"); };
}, [isMobile]);
```

Keep textarea font size at 16px. Preserve the existing composer `ResizeObserver` so the message list receives the actual composer height.

- [ ] **Step 6: Add mobile AI CSS and remove conflicting old phone AI rules**

Add to `mobile.css`:

```css
.ai-chat-shell.mobile { display: block; min-width: 0; min-height: calc(var(--mobile-visual-height,100svh) - 142px); }
.ai-chat-shell.mobile .ai-chat-main { position: relative; width: 100%; height: calc(var(--mobile-visual-height,100svh) - 142px); min-height: 0; border: 1px solid var(--mobile-ledger-line); border-radius: 6px; background: var(--mobile-ledger-sheet); }
.ai-chat-shell.mobile .ai-message-list { min-width: 0; padding: 14px 10px calc(var(--ai-composer-height,150px) + 12px); }
.ai-chat-shell.mobile .chat-row, .ai-chat-shell.mobile .chat-row.user { grid-template-columns: 30px minmax(0,1fr); }
.ai-chat-shell.mobile .chat-message-body { min-width: 0; max-width: 100%; }
.ai-chat-shell.mobile .chat-bubble { max-width: 100%; border-radius: 5px 10px 10px; }
.ai-chat-shell.mobile .quick-prompts { overflow-x: auto; flex-wrap: nowrap; overscroll-behavior-x: contain; }
.ai-chat-shell.mobile .chat-composer { position: absolute; right: 0; bottom: 0; left: 0; padding: 9px 10px calc(10px + env(safe-area-inset-bottom)); background: var(--mobile-ledger-sheet); }
.ai-chat-shell.mobile textarea { min-height: 72px; max-height: 150px; border-radius: 7px; font-size: 16px; }
.mobile-context-toast { position: absolute; z-index: 12; top: 68px; right: 10px; left: 10px; display: grid; grid-template-columns: 24px minmax(0,1fr); gap: 8px; align-items: center; padding: 10px; color: #f3f8f5; border-radius: 5px; background: rgb(40 72 63 / 97%); box-shadow: 0 9px 20px rgb(29 50 44 / 18%); animation: mobile-toast-in 140ms ease-out both; pointer-events: none; }
.mobile-context-toast small { display: block; margin-top: 3px; color: #cbd9d3; }
@keyframes mobile-toast-in { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
```

Delete the obsolete `.ai-history-panel { display:none; }`, mobile `.ai-context-overlay`, and mobile floating-AI rules from the old `@media (max-width:720px)` block in `styles.css`; the desktop rules outside that media block remain untouched.

- [ ] **Step 7: Wire the mobile App branch and verify**

Render the mobile call exactly as follows for phone `ai-diagnosis`; desktop continues to render `AiDiagnosisView` and the page variant:

```tsx
<AiChatWorkspace
  data={data}
  overview={overview}
  variant="mobile"
  session={aiChatSession}
  onSessionChange={setAiChatSession}
/>
```

Run: `cd app/frontend && npm test -- src/features/ui/layout.test.ts src/features/mobile/layerState.test.ts && npm run build`

Expected: tests PASS; build succeeds.

- [ ] **Step 8: Commit the mobile AI task**

```bash
git add app/frontend/src/App.tsx app/frontend/src/styles.css app/frontend/src/features/mobile/mobile.css app/frontend/src/features/ui/layout.test.ts
git commit -m "feat: add full-width mobile AI workspace"
```

---

### Task 8: Complete Visual States, Accessibility, and Desktop Isolation

**Files:**
- Modify: `app/frontend/src/features/mobile/mobile.css`
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/features/mobile/MobileAppShell.tsx`
- Modify: `app/frontend/src/features/mobile/MobileBottomSheet.tsx`

**Interfaces:**
- Consumes: all components from Tasks 1–7.
- Produces: final approved visual polish and keyboard/screen-reader behavior without changing data.

- [ ] **Step 1: Add semantic-state assertions to static tests**

Add to `MobileDashboard.test.tsx`:

```tsx
it("does not expose demo manufacturing metrics", () => {
  const html = renderToStaticMarkup(<MobileDashboard overview={null} fallbackPeriod={null} onOpenAnalytics={() => undefined} onOpenActionCenter={() => undefined} />);
  expect(html).not.toMatch(/OEE|产能|交付率/);
  expect(html).toContain("暂无数据");
});
```

Add to `model.test.ts`:

```ts
it("keeps secondary navigation outside the primary dock", () => {
  expect(MOBILE_PRIMARY_NAV.some((item) => item.view === "data-center" || item.view === "settings")).toBe(false);
});
```

- [ ] **Step 2: Run tests and confirm current behavior**

Run: `cd app/frontend && npm test -- src/features/mobile/MobileDashboard.test.tsx src/features/mobile/model.test.ts`

Expected: PASS if prior tasks obeyed the spec; otherwise fix the smallest violating markup/model before continuing.

- [ ] **Step 3: Finish interaction-state CSS**

Add the following state rules to `mobile.css`:

```css
@media (max-width: 767px), (pointer: coarse) and (max-height: 540px) {
  .mobile-app-shell button, .mobile-app-shell a { -webkit-tap-highlight-color: transparent; transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease, transform 140ms ease, box-shadow 140ms ease; }
  .mobile-app-shell button:active, .mobile-app-shell a:active { transform: translateY(1px); box-shadow: inset 0 2px 3px rgb(35 31 23 / 10%); }
  .mobile-app-shell :focus-visible { outline: 3px solid rgb(170 122 61 / 50%); outline-offset: 2px; }
  .mobile-app-shell .notice, .mobile-app-shell .loading-panel { border-radius: 6px; }
  .mobile-app-shell .panel-kicker { color: var(--mobile-ledger-red); letter-spacing: .06em; }
  .mobile-app-shell h1, .mobile-app-shell h2, .mobile-app-shell h3, .mobile-app-shell p { overflow-wrap: anywhere; }
  .mobile-app-shell img, .mobile-app-shell svg, .mobile-app-shell canvas { max-width: 100%; }
}

@media (prefers-reduced-motion: reduce) {
  .mobile-app-shell *, .mobile-app-shell *::before, .mobile-app-shell *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
}
```

- [ ] **Step 4: Complete ARIA and focus behavior**

Verify and implement these exact attributes:

- active dock button: `aria-current="page"`;
- More button: `aria-expanded`, `aria-controls="mobile-more-sheet"`;
- sheet dialog: stable `id="mobile-more-sheet"` when used for More;
- icon-only history/context/close buttons: explicit Chinese `aria-label`;
- chart points: existing period/value `aria-label`;
- transient context notice: `role="status"` and no focus;
- table scroll region: `tabIndex={0}`, `role="region"`, `aria-label="完整财务报表，可左右滑动"`.

To make `aria-controls` resolve, extend `MobileBottomSheet` with an optional `id?: string`, apply `id={id}` to `.mobile-bottom-sheet`, and call the More instance with `id="mobile-more-sheet"`.

- [ ] **Step 5: Run the complete frontend suite**

Run: `cd app/frontend && npm test && npm run build`

Expected: all tests PASS; `tsc` and Vite production build succeed with no warnings that indicate missing keys, invalid nesting, or unresolved imports.

- [ ] **Step 6: Commit final polish**

```bash
git add app/frontend/src/App.tsx app/frontend/src/features/mobile/MobileAppShell.tsx app/frontend/src/features/mobile/MobileBottomSheet.tsx app/frontend/src/features/mobile/MobileDashboard.test.tsx app/frontend/src/features/mobile/model.test.ts app/frontend/src/features/mobile/mobile.css
git commit -m "fix: harden mobile accessibility and visual states"
```

---

### Task 9: Browser Verification, Desktop Regression, and Public Redeployment

**Files:**
- Create: `output/mobile-verification/` screenshots (verification artifacts only; do not commit unless requested).
- Modify: no source files unless verification exposes a defect; any defect follows a new red-green test cycle and a focused commit.

**Interfaces:**
- Consumes: production build from Tasks 1–8 and the existing public Nginx deployment.
- Produces: verified local/public phone layouts and updated static frontend at `http://8.147.70.48/`.

- [ ] **Step 1: Establish a clean verification baseline**

Run:

```bash
cd app/frontend
npm test
VITE_API_BASE_URL=/api npm run build
```

Expected: all tests PASS and `dist/index.html` is generated.

- [ ] **Step 2: Start the local app using the existing project bootstrap**

Run from the repository root: `bash scripts/bootstrap-local.sh`

Expected: backend health responds at `http://127.0.0.1:8000/api/health` and the frontend development URL printed by the script loads successfully.

- [ ] **Step 3: Verify all required viewport sizes in a real browser**

Inspect and save screenshots for:

- 360×800
- 390×844
- 430×932
- 844×390 with touch/coarse-pointer emulation
- 1440×900 desktop

At each phone width verify经营、分析、行动、AI、更多、数据中心、系统管理. Check:

- `document.documentElement.scrollWidth === document.documentElement.clientWidth` outside table scroll containers;
- four dock items only;
- all judgment/KPI/risk/action text is visible;
- More unselected rows are pale and only the current row is dark;
- chart tooltip stays within the chart card at first, middle, last, high, and low points;
- AI chat width is unchanged before/during/after the two-second notice and sheet open/close;
- composer remains visible with a simulated phone keyboard;
- browser console has no uncaught errors.

At 1440×900 compare the sidebar, dashboard, analytics, action, data/settings, and AI layout with the pre-task baseline; phone CSS must not leak.

- [ ] **Step 4: Fix any browser-discovered defect using a red-green cycle**

For each defect, first add a reproducing pure/static test to the nearest existing test file, run it to see FAIL, implement the minimum fix, then run `npm test && npm run build`. Commit each independent fix with `fix: ...` and stage only its exact files.

- [ ] **Step 5: Deploy only the generated frontend to the existing public root**

Use the existing authenticated SSH access; never place credentials in shell history or repository files.

Run from the repository root:

```bash
rsync -az --delete app/frontend/dist/ root@8.147.70.48:/opt/yuchen-executive-intelligence/current/app/frontend/dist/
ssh root@8.147.70.48 'nginx -t && systemctl reload nginx && curl -fsS http://127.0.0.1/ >/dev/null && curl -fsS http://127.0.0.1/api/health'
curl -fsS http://8.147.70.48/ >/dev/null
```

Expected: `nginx -t` reports success, both server-local checks return success, and the public root returns HTTP 200.

- [ ] **Step 6: Re-run public smoke checks**

Open `http://8.147.70.48/` at 390×844 and 1440×900. Verify login, mobile navigation, one chart tooltip, More sheet, AI notice/sheets, desktop sidebar, and API-backed dashboard loading. Record the deployed commit hash and final screenshots in the handoff message.

---

## Plan Self-Review Checklist

- Every design-spec section is covered: responsive boundary (Tasks 1/3), four-item navigation and More states (Task 3), dashboard decision flow (Task 4), chart readability (Task 5), actions/secondary pages/system health (Task 6), AI full-width/sheets/two-second notice/keyboard (Task 7), visual/accessibility rules (Task 8), and all required viewport/deployment checks (Task 9).
- The mobile branch reuses `DashboardOverviewResponse`, current callbacks, current `ActionCenterView` state, and the existing AI session; no financial formula or manufacturing metric is recreated.
- `ViewKey`, `PHONE_LAYOUT_QUERY`, `MobileLayer`, and chart helper names remain consistent across tasks.
- No placeholder implementation steps remain. Any browser-discovered defect is required to enter a new failing-test cycle before source changes.
