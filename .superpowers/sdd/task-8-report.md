# Task 8 Report — Mobile Visual States, Accessibility, and Desktop Isolation

## Status

Complete. The final mobile polish pass keeps the approved warm-paper, dark-ink/industrial-green, restrained seal-red direction while tightening interaction states, typography, overflow protection, reduced motion, and accessibility semantics. No data, desktop visual styling, or product scope changed. No deployment was performed.

## Commit

- `7c9d340 fix: harden mobile accessibility and visual states`
- Report commit: recorded by the follow-up documentation commit containing this file.

## Changes

- Added the brief-required honest empty-dashboard assertion and primary-dock boundary assertion. No OEE, capacity, delivery-rate, or other fabricated manufacturing metrics were introduced.
- Extended `MobileBottomSheet` with an optional stable `id` and wired the More dialog to `mobile-more-sheet`, matching the trigger's `aria-controls` value.
- Kept Data Center panels conditionally mounted, removed dangling `aria-controls` from inactive tabs, labelled active panels from their tabs, added a roving tab stop, and implemented Arrow Left/Right plus Home/End keyboard navigation.
- Made all three mobile financial-table scroll wrappers keyboard-focusable labelled regions. Desktop variants receive no added table-region attributes.
- Confirmed active dock buttons continue to use `aria-current="page"`, the context notice remains a non-focusable `role="status"`, and history/context/close icon buttons retain explicit Chinese accessible names.
- Added mobile-only tap, active, disabled, focus-visible, loading/error surface, text/image overflow, safe interaction transition, and comprehensive reduced-motion rules.
- Restyled mobile Data Center tabs and selects so inactive choices are transparent/paper-toned and dark industrial green is reserved for the selected tab. Existing More rows remain transparent when inactive and seal red only when selected/current.
- Restricted Songti usage in `mobile.css` to the page title and executive conclusions; AI and secondary operational headings use the modern sans stack.

## TDD and verification

- Brief-required focused state tests:
  - `cd app/frontend && npm test -- src/features/mobile/MobileDashboard.test.tsx src/features/mobile/model.test.ts`
  - PASS: 2 files, 23 tests.
- Accessibility/polish RED check:
  - `cd app/frontend && npm test -- src/features/mobile/MobileBottomSheet.dom.test.tsx src/features/mobile/shellContract.test.ts`
  - Expected RED observed before implementation: 6 failures for sheet ID integration, final state CSS, selected/inactive styling, tab semantics, and table regions.
- Focused GREEN check:
  - Same command after implementation.
  - PASS: 2 files, 27 tests at the first green checkpoint; later contract additions also passed.
- Full frontend suite on the final implementation tree:
  - `cd app/frontend && npm test`
  - PASS: 11 files, 82 tests.
- Standalone type check:
  - `cd app/frontend && npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- Production build:
  - `cd app/frontend && npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.
- Task 7 exact-query Playwright regression:
  - `cd app/frontend && npm run test:mobile-ai-browser`
  - PASS: 2 projects (`744px portrait`, `844x390 coarse`), 2 tests in 19.4 seconds.
- Diff hygiene:
  - `git diff --check`
  - PASS before the implementation commit.

## Desktop isolation

- `app/frontend/src/styles.css`, browser fixtures, Playwright configuration, APIs, and data models are unchanged.
- All visual changes are scoped to the existing phone media query or `.mobile-app-shell` inside the reduced-motion query.
- Shared `App.tsx` changes are semantic/keyboard behavior only. The three table-region attributes resolve to `undefined` for desktop variants, so desktop table markup and visuals remain unchanged.
- The Data Center keyboard tab behavior also works on desktop, but no desktop class names, selected-state classes, layout, color, typography, or spacing were changed.

## Concerns and handoff

- The Playwright web server printed the existing Node warning that `NO_COLOR` is ignored when `FORCE_COLOR` is set. It did not affect either project and is unrelated to application behavior.
- Task 9 still owns comprehensive authenticated browser QA, real-device/safe-area inspection, and deployment. This task ran only the existing exact-query browser regression and did not deploy.

## Review follow-up

- Replaced the translucent brass focus outline with an opaque two-tone indicator: `#704817` ring plus `#fffdf7` halo. Computed contrast is 7.021:1 on paper, 7.855:1 on sheets, and 7.543:1 for the halo against the selected green tab; all exceed the 3:1 non-text threshold.
- Darkened `--mobile-ledger-muted` to `#625e55`. Computed contrast is 5.675:1 on paper and 6.349:1 on sheets, exceeding the 4.5:1 text threshold.
- Added left and right safe-area insets to the bottom-sheet header while retaining a 14px minimum gutter.
- Explicitly neutralized inherited glass, gradient, large-radius, and multi-column desktop treatments across Data Center, architecture, settings, table-lens, financial-statement, and upload surfaces inside the existing exact phone query.
- Added `role="alert"` to the shared dynamic error notice without duplicating its visible message.
- Replaced the Data Center source-string keyboard assertion with a jsdom interaction test that exercises Arrow Left/Right, wraparound, Home, and End. Every transition checks focus, the selected roving tab, active-only `aria-controls`, and the single mounted labelled panel.

### Follow-up TDD and verification

- Focused RED check before the follow-up implementation:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts src/features/mobile/DataCenterTabs.dom.test.tsx`
  - Expected RED observed: 6 failures covering sheet-header safe areas, focus styling, contrast, connected surface resets, error announcements, and Data Center behavior.
- Focused final check:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts src/features/mobile/DataCenterTabs.dom.test.tsx src/features/mobile/MobileBottomSheet.dom.test.tsx`
  - PASS: 3 files, 32 tests.
- Full frontend suite:
  - `cd app/frontend && npm test`
  - PASS: 12 files, 85 tests.
- Standalone type check:
  - `cd app/frontend && npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- Production build:
  - `cd app/frontend && npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.
- Task 7 exact-query Playwright regression:
  - `cd app/frontend && npm run test:mobile-ai-browser`
  - PASS: 2 projects (`744px portrait`, `844x390 coarse`), 2 tests in 8.5 seconds.
- Desktop isolation remains intact: all follow-up visual changes are inside the existing phone media query; the shared component changes only improve tab and alert semantics.
- No deployment was performed.

## Cumulative rereview — rendered focus cascade

- Confirmed the token-level tests did not represent the final cascade. The selected Data Center state rule cleared the halo with a higher-specificity `box-shadow: none`, while the later shared `.statement-expand-button:focus-visible` rule replaced the dark ring with an 18%-alpha green outline.
- Scanned every specialized `:focus`, `:focus-visible`, and `:focus-within` rule in the production stylesheets. The statement expand button was the only later rule that replaced the opaque outline; the other form-control rules alter borders or shadows while the dark mobile outline remains visible against their light sheet backgrounds.
- Added late, explicit selectors inside the existing exact phone query for the selected Data Center tab and statement expand button. Both now render the opaque `#704817` ring and `#fffdf7` halo regardless of selected-state or shared desktop declarations.
- Excluded `box-shadow` from transitions on those focus states. The browser regression initially revealed that the 140ms shared transition interpolated the restored halo from transparent, so the indicator now reaches its accessible colors immediately when keyboard focus lands.
- Added a dedicated production-CSS Playwright fixture and command, `npm run test:mobile-focus-browser`. It loads the real `App`/mobile and shared styles at a 744px phone viewport, uses keyboard Tab focus, reads final computed styles, asserts opaque ring and halo colors, and calculates rendered contrast for both representative controls.
- Rendered contrast assertions cover 7.543:1 for the selected tab halo against green, 7.855:1 for the dark ring against the light halo, and 7.855:1 for the statement button ring against its sheet background.

### Cumulative rereview TDD and verification

- Browser RED check before production changes:
  - `cd app/frontend && npm run test:mobile-focus-browser`
  - Expected RED observed: 2 failures. The selected tab computed no halo, and the statement button computed an `rgba(35, 97, 90, 0.18)` outline instead of the opaque ring.
- Browser GREEN check after the final cascade and transition fix:
  - `cd app/frontend && npm run test:mobile-focus-browser`
  - PASS: 2 tests in 4.6 seconds on Chromium at 744 × 1133.
- Focused DOM and contract suite:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts src/features/mobile/DataCenterTabs.dom.test.tsx src/features/mobile/MobileBottomSheet.dom.test.tsx`
  - PASS: 3 files, 32 tests.
- Full frontend suite:
  - `cd app/frontend && npm test`
  - PASS: 12 files, 85 tests.
- Task 7 exact-query Playwright regression:
  - `cd app/frontend && npm run test:mobile-ai-browser`
  - PASS: 2 projects (`744px portrait`, `844x390 coarse`), 2 tests in 6.0 seconds.
- Standalone type check:
  - `cd app/frontend && npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- Production build:
  - `cd app/frontend && npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.
- All visual declarations remain inside the exact phone media query. Shared desktop CSS is unchanged, and no deployment was performed.

## Final rereview — small muted text contrast

- Replaced the inactive bottom-navigation `#817c72` and KPI-helper `#8a857a` literals with the existing `--mobile-ledger-muted` token. Both 11px uses now reach 6.349:1 against the near-white mobile sheet while remaining visually subordinate to primary content.
- Audited every hardcoded normal-text color paired with a small font in `mobile.css`. Other in-scope literals are dark warning text on light surfaces, muted filter/legend text already above AA, or light selected/toast text on dark surfaces; no equivalent failing muted literal remained.
- Extended the contrast contract to resolve the actual `color` declaration used by `.mobile-bottom-nav button` and `.mobile-daily-kpi small`, including CSS variables or literals, before calculating contrast. A future hardcoded noncompliant literal at either use site now fails directly instead of being hidden by token-only coverage.

### Final rereview TDD and verification

- Selector-level RED check before production changes:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts`
  - Expected RED observed: inactive navigation failed at 4.081:1 and KPI helper text failed at 3.611:1.
- Selector-level GREEN check:
  - Same command after the token substitutions.
  - PASS: 1 file, 31 tests.
- Focused mobile suite:
  - `cd app/frontend && npm test -- src/features/mobile/shellContract.test.ts src/features/mobile/DataCenterTabs.dom.test.tsx src/features/mobile/MobileBottomSheet.dom.test.tsx`
  - PASS: 3 files, 34 tests.
- Full frontend suite:
  - `cd app/frontend && npm test`
  - PASS: 12 files, 87 tests.
- Rendered focus browser regression:
  - `cd app/frontend && npm run test:mobile-focus-browser`
  - PASS: 2 tests in 4.8 seconds.
- Task 7 exact-query Playwright regression:
  - `cd app/frontend && npm run test:mobile-ai-browser`
  - PASS: 2 projects (`744px portrait`, `844x390 coarse`), 2 tests in 6.3 seconds.
- Standalone type check:
  - `cd app/frontend && npx tsc --noEmit`
  - PASS: exit 0, no diagnostics.
- Production build:
  - `cd app/frontend && npm run build`
  - PASS: TypeScript and Vite production build completed; 2,378 modules transformed.
- The two visual substitutions remain inside the exact phone media query. Desktop CSS is unchanged, and no deployment was performed.
