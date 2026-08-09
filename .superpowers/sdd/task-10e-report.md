# Task 10E Report: Mobile chart tooltip dock avoidance

Date: 2026-08-08 (Asia/Shanghai)

## Result

The mobile trend tooltip now clamps to the actually visible vertical region, not only the full chart shell. In short coarse-pointer landscape layouts it stays at least 8 px above the fixed four-item dock, while preserving the existing chart-card edge clamp on portrait and desktop layouts.

The component remeasures an active tooltip after window scroll/resize and `visualViewport` scroll/resize, so a fixed dock or viewport movement cannot leave stale coordinates behind.

## Root cause

`MiniTrendChart` previously measured and clamped only against `mini-chart-shell`. At 844x390 the chart shell extended below the visual viewport and the fixed mobile dock started at about 321 px. A low-point tooltip was therefore valid relative to the card but rendered to 360.7 px and was obscured by the dock.

## TDD evidence

RED was observed before the production change:

- focused Vitest: expected local top `56px`, received `114px` in both the pure clamp and rendered DOM regression;
- real Chromium 844x390: expected tooltip bottom `<= 313px`, received `360.703125px`.

GREEN after the production change:

- focused chart tests: 2 files / 17 tests passed;
- dedicated real Chromium dock-occlusion regression: 1/1 passed;
- full Vitest: 20 files / 139 tests passed;
- TypeScript: passed;
- `VITE_API_BASE_URL=/api` production build: passed, 2,381 modules;
- mobile AI browser: 2/2;
- mobile focus browser: 2/2;
- tour/history/account-boundary browser: 27/27;
- mobile interactions: three consecutive runs, 42/42 total;
- current authenticated five-viewport matrix: 198/198 (360x800, 390x844, 430x932, genuine-coarse 844x390, desktop 1440x900).

The final matrix now checks first/middle/last/high/low chart points against both the chart card and the mobile dock. The 844x390 screenshot shows the tooltip fully legible above the dock.

## Scope

Product behavior changed only in `MiniTrendChart` tooltip measurement. Test-only additions provide a production-styled short-landscape fixture and a dedicated Playwright gate. No backend or server state was changed in this task.
