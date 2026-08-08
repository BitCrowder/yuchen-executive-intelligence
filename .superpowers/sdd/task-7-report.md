# Task 7 Report — Mobile AI Workspace

## Status

Complete. The phone AI route now uses a dedicated full-width `AiChatWorkspace` mobile variant. History and operating context are mutually exclusive accessible bottom sheets, and the two-second context notice is an absolute overlay that does not add a chat column or a message-list row. Desktop `page` and `drawer` branches remain in place.

## Commits

- `dc13b78 feat: add full-width mobile AI workspace`
- Report commit: recorded by the follow-up documentation commit containing this file.

## Verification

- Timer regression lock:
  - `cd app/frontend && npm test -- src/features/ui/layout.test.ts`
  - PASS: 1 file, 10 tests.
- TDD red check for the new mobile contracts:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts`
  - Expected RED observed: 6 new tests failed before implementation.
- Focused mobile verification:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts src/features/ui/layout.test.ts src/features/mobile/layerState.test.ts`
  - PASS: 3 files, 31 tests.
- Type check:
  - `cd app/frontend && npx tsc --noEmit`
  - PASS, exit 0 with no diagnostics.
- Full frontend suite:
  - `cd app/frontend && npm test`
  - PASS: 9 files, 64 tests.
- Production build:
  - `cd app/frontend && npm run build`
  - PASS: TypeScript and Vite build completed; 2,378 modules transformed.
- Diff hygiene:
  - `git diff --check`
  - PASS before the implementation commit.

Browser QA was not run because neither the frontend nor backend service was active locally; without the authenticated report data path, the AI workspace is not reachable beyond the login/loading layer. Task 9 owns final multi-size browser QA.

## Files

- `app/frontend/src/App.tsx`
  - Added the mobile variant, exclusive sheet state, transient context notice, visual viewport lifecycle, mobile toolbar, and phone-route wiring.
  - Preserved honest model/local-rule labels through `describeDiagnosisModel()` and reused real metric, evidence, gap, conversation, reset, and stop state.
- `app/frontend/src/features/mobile/mobile.css`
  - Added scoped full-width AI layout, safe-area composer, 16 px textarea, 44 px controls, non-flow toast, sheet content styling, and reduced-motion behavior.
- `app/frontend/src/styles.css`
  - Removed obsolete phone-only history/context and floating-AI overrides; desktop rules outside the phone media block are unchanged.
- `app/frontend/src/features/ui/layout.test.ts`
  - Added the stale-timer replacement regression.
- `app/frontend/src/features/mobile/shellContract.test.ts`
  - Added phone routing, sheet exclusivity, toast placement/timing, visual viewport cleanup, full-width/non-compression, target-size, and reduced-motion contracts.

## Decisions and concerns

- Mobile quick prompts are rendered inside the measured composer. This lets the existing `ResizeObserver` include their actual height, so the message list reserves the right amount of space and no prompt row is hidden behind the absolute composer.
- The mobile context strip is not mounted. Period/model status stays in the compact toolbar and the context notice/sheet, preventing an extra layout row from reducing conversation space.
- Opening history or context always replaces the prior AI sheet via the shared `MobileLayer` helpers. Selecting a history item or creating a conversation closes the history sheet.
- The toast uses the brief's fixed two-second timer and absolute positioning. It is outside `.ai-message-list`, has no pointer interaction, and is disabled under reduced motion.
- No fabricated diagnosis or process output was added; all context values and status labels are derived from existing response/session state.

## Review follow-up — 2026-08-07

Status: all four Important review findings addressed.

### Fixes

- Added scoped mobile chat overrides under the complete phone query, not only the legacy `max-width:720px` query. User avatars remain in column 1, message bodies remain in column 2, copy controls and composer hints stay hidden, and compact avatar/bubble/tool sizing applies at 744 px portrait and coarse-pointer landscape widths.
- Moved mobile quick prompts back outside the measured composer and positioned them above it. On coarse-pointer viewports at or below 540 px height, quick prompts and optional capability chips are hidden so the textarea and conversation retain usable space.
- Changed `MobileBottomSheet` focus lifecycle to depend only on `open`; a latest-callback ref supplies the current close handler without tearing down focus trapping during parent rerenders. Focus now remains inside an open sheet through toast/stream-style rerenders and restores once on close.
- Replaced the unverified `暂无关键缺口。` state with `尚未生成诊断，数据缺口待确认。`. The verified zero-gap copy appears only when a real diagnosis exists with an empty `gaps` array.
- Added real jsdom lifecycle coverage for toast retrigger/unmount cleanup, mocked `visualViewport` recalculation and listener cleanup, exclusive mobile dialogs, focus preservation/restoration, quick-prompt placement, and honest gap states. Retained a source-level CSS contract only where jsdom cannot evaluate media queries.

### TDD evidence

- Initial review regression run:
  - `npm test -- src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/MobileBottomSheet.dom.test.tsx src/features/mobile/shellContract.test.ts`
  - Expected RED: 3 failures for false gap copy, focus reset, and missing complete-query overrides.
- Compact composer follow-up:
  - `npm test -- src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/shellContract.test.ts`
  - Expected RED: 2 failures for quick prompts inside the measured composer and missing low-height coarse-pointer compaction.
- Focused final:
  - `npm test -- src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/MobileBottomSheet.dom.test.tsx src/features/mobile/shellContract.test.ts src/features/ui/layout.test.ts src/features/mobile/layerState.test.ts`
  - PASS: 5 files, 39 tests.
- Full final before commit:
  - `npm test`
  - PASS: 11 files, 72 tests.
  - `npx tsc --noEmit`
  - PASS with no diagnostics.
  - `npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.

## Cumulative review follow-up — 2026-08-07

Status: both remaining Important test gaps addressed.

### Coverage added

- Strengthened the real `MobileBottomSheet` lifecycle test with distinct initial and latest close callbacks. The test opens the sheet, moves focus inside, rerenders while still open, dispatches Escape through the window listener, verifies only the latest callback runs, and verifies trigger focus is restored exactly once.
- Added a Playwright regression page that mounts the production `AiChatWorkspace` mobile component with the production stylesheet cascade.
- Added two browser projects: 744×1133 portrait and 844×390 coarse-pointer landscape. The latter uses touch/mobile emulation and asserts `matchMedia("(pointer: coarse)").matches` is true.
- The browser regression asserts computed styles and element geometry for the full-width one-column shell, the exact two-column message row, avatar/body column placement, hidden copy/hint controls, absolute compact composer, retained message space, reserved message padding, and absence of horizontal overflow.

### Regression evidence

- Escape stale-callback mutation:
  - Temporarily replaced the Escape listener's `onCloseRef.current()` call with the render-captured `onClose()` call.
  - Expected RED observed: the initial callback ran after rerender, so the new assertion failed.
  - Restored the ref-backed implementation; focused lifecycle coverage passed.
- Desktop-cascade mutation:
  - `MOBILE_AI_INJECT_DESKTOP_LEAK=1 npm run test:mobile-ai-browser`
  - Expected RED observed in both projects: computed message rows exposed three grid columns instead of two.
- Focused DOM and contract suite:
  - `npm test -- src/features/mobile/MobileBottomSheet.dom.test.tsx src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/shellContract.test.ts`
  - PASS: 3 files, 27 tests.
- Browser suite:
  - `npm run test:mobile-ai-browser`
  - PASS: 2 projects, including the matching coarse-pointer query.
- Full frontend suite:
  - `npm test`
  - PASS: 11 files, 72 tests.
- Type check:
  - `npx tsc --noEmit`
  - PASS with no diagnostics.
- Production build:
  - `npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.
- Diff hygiene:
  - `git diff --check`
  - PASS before commit.
