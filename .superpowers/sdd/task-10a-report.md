# Task 10A Report — Structural Mobile Acceptance Gaps

## Status

Complete on the local source branch. The mobile Help tour now uses mounted phone targets; More, AI history, and AI context sheets participate in same-URL browser history; the dashboard reads real Action Center items; operation errors stay beside their More actions; empty AI context routes to Data Center; external web fonts are removed; initial loading uses a dashboard skeleton; and Data Center/Settings expose a mobile Back control. No backend, API, formula, permission, deployment, or server state changed.

## TDD evidence

- Initial focused regression run:
  - `cd app/frontend && npm test -- --run src/features/mobile/model.test.ts src/features/mobile/MobileDashboard.test.tsx src/features/mobile/MobileAppShell.dom.test.tsx src/features/mobile/AiChatWorkspace.dom.test.tsx`
  - Expected RED observed: 12 failures covering Action Center mapping/empty truth, the mobile hierarchy skeleton, all three sheet popstate paths, operation-local errors, secondary Back, and empty/partial AI context.
- Tour/font regression run:
  - `cd app/frontend && npm test -- --run src/features/onboarding/tourSteps.test.ts src/features/mobile/fontDelivery.test.ts`
  - Expected RED observed: 2 failures for absent mobile steps and the Google Fonts/Sora/Literata delivery.
- Focused GREEN checkpoint:
  - `cd app/frontend && npm test -- --run src/features/mobile/model.test.ts src/features/mobile/MobileDashboard.test.tsx src/features/mobile/MobileAppShell.dom.test.tsx src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/onboarding/tourSteps.test.ts src/features/mobile/fontDelivery.test.ts`
  - PASS: 6 files, 43 tests.
- Browser tour RED/GREEN:
  - The first `npm run test:mobile-tour-browser` run failed when the rendered spotlight was still transitioning from the preceding target; the regression was tightened to wait for the final rendered geometry and the tour measurement was changed to scroll synchronously before reading the target rectangle.
  - Final PASS: 2 tests, including all five mobile steps and desktop/mobile external-font request capture.

## Final verification

Run from `app/frontend` on the final implementation tree:

- `npm test`
  - PASS: 15 files, 102 tests.
- `npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- `npm run build`
  - PASS: Vite production build, 2,379 modules transformed.
- `npm run test:mobile-ai-browser`
  - PASS: 2 projects (`744px portrait`, `844x390 coarse`).
- `npm run test:mobile-focus-browser`
  - PASS: 2 rendered-focus tests.
- `npm run test:mobile-tour-browser`
  - PASS: 2 tests (complete production-component mobile tour; desktop/mobile system-font request isolation).
- `git diff --check`
  - PASS.

Playwright printed the existing `NO_COLOR`/`FORCE_COLOR` Node warning. It did not affect results.

## Files and behavior

- `app/frontend/src/App.tsx`
  - Separates initial, rescan, and metric-refresh errors; loads Action Center data for the mobile dashboard; keeps action updates synchronized; routes empty AI context to Data Center; mounts the mobile skeleton and mobile tour.
- `app/frontend/src/features/mobile/model.ts`
  - Orders existing Action Center items by priority and maps owner plus due date/label without recomputing business values; distinguishes populated, verified-empty, and unavailable states.
- `app/frontend/src/features/mobile/MobileDashboard.tsx`
  - Renders real action content and the dashboard-shaped loading skeleton; adds the mounted first mobile tour target.
- `app/frontend/src/features/mobile/useMobileSheetHistory.ts`
  - Adds a reusable same-URL sentinel. Browser Back consumes the sentinel and dismisses one sheet; button, mask, and Escape dismissals consume it once without changing the business view.
- `app/frontend/src/features/mobile/MobileAppShell.tsx`
  - Uses sentinel history for More, keeps rescan/refresh errors and retries local, exposes the initial-load retry below the title, mounts mobile tour targets, and returns Data Center/Settings to the last primary view while leaving the four-item dock unchanged.
- `app/frontend/src/features/onboarding/tourSteps.ts` and `ProductTour.tsx`
  - Add a five-step mobile sequence using only mounted phone controls and remove the absent desktop/floating target dependency from phone tours.
- `app/frontend/index.html`, `src/styles.css`, and `src/features/mobile/mobile.css`
  - Remove external font requests and Sora/Literata, use system Chinese sans/serif stacks, and add mobile-only skeleton/error/Back/context styles with 44px and reduced-motion behavior.
- `app/frontend/browser/mobile-tour.*`, `browser/mobile-tour-font.pw.ts`, and `playwright.mobile-tour.config.ts`
  - Mount production mobile components, finish every tour step, verify spotlight/target correspondence, and assert no external font request in phone and desktop cascades.
- Mobile DOM/model tests
  - Cover Action Center order/mapping/empty states; More/history/context history and focus; Escape sentinel cleanup; operation error isolation; initial retry placement; secondary Back; skeleton hierarchy; and empty/partial/populated AI context.

## Concerns and handoff

- The dashboard intentionally treats an unavailable Action Center request differently from a verified empty queue. Entering Action Center remains the recovery path; no risk-derived fallback action is fabricated.
- External font removal necessarily changes font metrics slightly on platforms with different system fonts. The desktop browser check confirms the final cascade loads with no external request; no desktop layout selectors were added for this task.
- The reusable sentinel assumes in-app view changes keep the current document URL, which matches the existing state-driven navigation architecture.
- No deployment was performed.

## Important review follow-up — 2026-08-08

### Fixes

- Reworked `useMobileSheetHistory` into a generation-aware lifecycle. UI dismissal records the active cycle as a pending traversal, keeps the popstate listener mounted, and delays a rapid reopen's new `pushState` until the older queued Back lands. Each reopen receives a new sentinel token. A real Back without a pending UI traversal closes only the current sheet, while unmount consumes only the active current sentinel.
- Added real Chromium history coverage for More, AI history, and AI context. Every case uses actual `history.back()`, performs close plus microtask reopen before the queued popstate, waits for browser traversal, verifies the dialog remains open with a new history generation, and then verifies real Back closes it and leaves no sentinel state.
- Replaced the desktop null-coalescing error choice with independent operation notices. A reducer preserves rescan and metric-refresh failures separately in either arrival order; start/success clears only that operation. Mobile keeps the same local More-sheet errors and retries.
- Replaced the always-open tour placeholder with the real production `App`. Playwright now logs in through intercepted API responses, starts from clean first-run storage, completes six real mobile steps across Dashboard, Analytics, Action Center, Data Center, and AI, then reopens Help through the real More sheet. The desktop case mounts the real desktop branch and checks sidebar/content geometry.
- Added Data Center as a real mobile tour step and target. The tour no longer relies on placeholder action/AI content.
- Extended secondary Back behavior coverage to both Data Center and Settings.

### Follow-up TDD evidence

- Real history race RED:
  - `cd app/frontend && npm run test:mobile-tour-browser`
  - Expected RED observed in all 3 new Chromium cases: More, AI history, and AI context were closed by the old queued popstate after rapid reopen.
- Operation error RED:
  - `cd app/frontend && npm test -- --run src/features/mobile/operationErrors.test.ts src/features/mobile/DesktopOperationErrors.dom.test.tsx src/features/mobile/MobileAppShell.dom.test.tsx`
  - Expected RED observed: the reducer module and desktop independent-notice component did not exist; 3 test files recorded the missing behavior.
- Real App fixture RED:
  - The rewritten Playwright acceptance initially failed against the old placeholder entry because no production login form was mounted.
- Data Center step RED:
  - `cd app/frontend && npm test -- --run src/features/onboarding/tourSteps.test.ts`
  - Expected RED observed because the production Data Center target/step was absent.
- Focused final:
  - `cd app/frontend && npm test -- --run src/features/mobile/MobileAppShell.dom.test.tsx src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/operationErrors.test.ts src/features/mobile/DesktopOperationErrors.dom.test.tsx src/features/onboarding/tourSteps.test.ts`
  - PASS: 5 files, 22 tests.

### Follow-up final verification

Run from `app/frontend` on the final follow-up tree:

- `npm test`
  - PASS: 17 files, 108 tests.
- `npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- `npm run build`
  - PASS: Vite production build, 2,380 modules transformed.
- `npm run test:mobile-ai-browser`
  - PASS: 2 Task 7 viewport projects.
- `npm run test:mobile-focus-browser`
  - PASS: 2 Task 8 rendered-focus tests.
- `npm run test:mobile-tour-browser`
  - PASS: 5 tests: 3 real-history races, 1 real-App mobile tour/Help flow, and 1 real desktop geometry/font-request flow.
- `git diff --check`
  - PASS.

The existing Playwright `NO_COLOR`/`FORCE_COLOR` warning remains non-blocking. No deployment or server changes were made.

## Second important review follow-up — 2026-08-08

### Fixes

- Closed mobile sheet generations are now made non-actionable in both directions. Button, mask, Escape, and unmount cleanup strip the current generation before traversing Back. A real browser Back briefly revisits the forward sentinel, strips only its `mobileSheet` field with `replaceState`, and returns to the same business entry. This bounded Chromium History round trip is necessary because the History API cannot delete or rewrite a non-current forward entry directly.
- A rapid reopen remains deferred until any older traversal or forward sanitization settles. Later Forward navigation can reach the unavoidable same-URL entry, but its sheet generation is gone, the dialog stays closed, the business URL is unchanged, and navigation does not loop.
- Real Chromium coverage now exercises, for More, AI history, and AI context: rapid close/reopen; real Back and its three-popstate sanitization sequence; real Forward over the invalidated entry; opening another sheet; close-button Back; immediate Forward into that newest closed entry; and a final Back/Forward pair. Each checkpoint asserts dialog state, business URL, `history.state.mobileSheet`, exact popstate count, and a quiet settling window.
- Product tour transitions now clear the previous spotlight rectangle before the delayed target measurement and observe the active target for later size changes. The production-App browser test checks stable two-sample containment of the current `data-tour` target by the rendered spotlight at every one of the six mobile steps and again after More → Help reopens the tour. It also grows and restores the first production target to prove the spotlight remeasures settled layout changes.

### Second follow-up TDD evidence

- Expanded history/tour browser RED:
  - `cd app/frontend && npm run test:mobile-tour-browser`
  - Expected RED observed: all three sheet cases stopped at 2 popstates instead of the required settled count of 4 after real Back, proving no forward-entry invalidation occurred. The real-App tour also failed target containment because the next step still rendered the prior spotlight rectangle (`bottom: false`).
- Focused GREEN:
  - `cd app/frontend && npm run test:mobile-tour-browser`
  - PASS: 5 tests, including all three extended history cycles, all mobile spotlight steps plus Help reopen, and desktop geometry/font isolation.
- Independent review hardening RED/GREEN:
  - The first review correctly noted that the test's post-button-close Back/Forward pair did not enter the newest forward entry. The flow now visits that entry directly and reaches a final count of 9 settled popstates in all three cases.
  - Before target observation, the production-App resize probe failed after increasing the dashboard tour target by 24 px: polling timed out with `covers: false`. After adding active-target `ResizeObserver` remeasurement, the stable geometry flow passed.

### Second follow-up final verification

Run from `app/frontend` on the final second-follow-up tree:

- `npm test`
  - PASS: 17 files, 108 tests.
- `npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- `npm run build`
  - PASS: Vite production build, 2,380 modules transformed.
- `npm run test:mobile-ai-browser`
  - PASS: 2 Task 7 viewport projects.
- `npm run test:mobile-focus-browser`
  - PASS: 2 Task 8 rendered-focus tests.
- `npm run test:mobile-tour-browser`
  - PASS: 5 tests (3 extended real-history cycles, 1 real-App tour/Help geometry flow, and 1 desktop geometry/font flow).
- `git diff --check`
  - PASS.

Playwright printed only the existing non-blocking `NO_COLOR`/`FORCE_COLOR` warning. No deployment or server changes were made.
