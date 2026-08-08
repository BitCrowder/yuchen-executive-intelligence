# Task 10C Report: Session Security and Final Correctness Hardening

Base: `69e32ae`

## Outcome

Implemented all Task 10C findings without deployment or server mutation.

### 1. Logout/account isolation

- Replaced the desktop and mobile inline logout handlers with one `handleLogout` boundary.
- The boundary aborts the registered production AI stream before clearing auth and UI state.
- It clears the auth token, `aiChatSession`, conversation selection, drafts, tour/view/filter state, operation errors, user-scoped report/metric/action data, page-memory BYOK runtime config through `setAiRuntimeConfig(null)`, and the page-memory local-rule choice.
- Account epochs prevent late report/rescan/snapshot responses from an old account from repopulating state after logout or a subsequent login.
- Production App browser coverage verifies account A conversation/draft/runtime configuration does not appear after logout and login B. The fixture never prints or persists the test credential.

### 2. Reset/switch during streaming

- Active stream ownership now records request ID, conversation ID, assistant message ID, and the exact controller.
- Reset, switch, stop, unmount, and logout abort that exact controller and atomically finalize or remove only its old placeholder.
- Stream status/delta/final/error/finally callbacks validate the full ownership tuple before updating the scoped conversation.
- Sticky-scroll logic was left intact and its legacy browser suite remains green.
- Component tests cover switch after a partial delta, reset before content, placeholder finalization, and rejected late callbacks. A production browser `ReadableStream` fixture repeats delayed switch/reset phases.

### 3. Analytics risk matching

- Removed fallback to the first unrelated risk.
- Selected metrics match compatible risk keys only, including `profit` ↔ `profit_total` aliases.
- No-match UI uses the management summary or the existing honest data fallback.

### 4 and 8. Product tour focus, inertness, and unavailable targets

- Captures the opener, moves focus into the portal, traps Tab/Shift+Tab, and restores a still-connected opener.
- Inerts and hides body siblings while leaving the portal interactive, then restores each sibling's prior `inert` and `aria-hidden` values.
- Keeps navigation, target measurement, ResizeObserver, and history behavior.
- Missing targets now show explicit retry/skip/close recovery with no fabricated spotlight.
- Tour close is 44×44px on desktop and mobile.
- jsdom and production keyboard browser tests cover first-run and More→Help lifecycles.

### 5. Missing chart periods

- Observation x-coordinates use original source indices across the full time domain.
- Line and area geometry are split into contiguous observation segments and never bridge a null period.
- Pointer nearest-selection and keyboard focus expose observations only while retaining true time coordinates.
- Accessible text identifies every missing period and states that the line is broken at gaps.
- Tests cover leading, middle, trailing, and consecutive nulls in server render, DOM, and browser paths.

### 6. AI IME and capability guards

- Enter ignores both `nativeEvent.isComposing` and the IME `keyCode === 229` compatibility path.
- A single `guardCanAskAi` runs before user-message mutation or diagnosis for Enter, click, quick prompts, regeneration, editing, retries, and capability actions.
- `canAskAi` requires a latest period and at least one observed business metric, excluding metadata-only numeric fields.
- Missing context renders an announced recovery state and disables unavailable capability actions.

### 7. Mobile action form accessibility

- Added visible labels and programmatic names for every control.
- Required title/evidence/next-action fields now expose native required semantics.
- Due date uses `type="date"` while retaining the existing `YYYY-MM-DD`/nullable payload.
- Validation renders an assertive visible summary plus linked per-field errors; correction clears errors and successful submission preserves the API payload shape.
- Existing mobile target sizing and desktop form behavior are retained.

## TDD evidence

Initial focused run produced 9 expected failures across chart gaps, risk matching, tour focus/missing target, stream switch/reset, IME, and missing context. The action-form browser test also failed first because labels and linked validation were absent. A later metadata-only context test failed before the observed-value guard was added.

Focused green evidence:

- Stream/IME/context/tour/chart/risk Vitest slice: 41/41 before the final metadata case; final full suite below includes all cases.
- New production browser cases: account isolation, tour focus/inert/44px, missing target, chart gaps, IME composition, action form invalid→correction→success, and delayed stream switch/reset.

## Verification

- Full Vitest: 20 files, 132 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed.
- Mobile AI browser suite: 2 passed.
- Mobile focus browser suite: 2 passed.
- Mobile tour/history/security/focus/gap/IME/form/stream suite: 12 passed.
- Mobile interactions/sticky-scroll suite: 10 passed.
- `git diff --check` passed.

## Notes

- No deployment was performed.
- No backend/server state was changed.
- Pre-existing untracked `output/` artifacts were not added to the commit.

## Review follow-up: cross-account async boundaries

Addressed every follow-up finding in a separate hardening pass:

- App now owns a registry of account-scoped `AbortController`s. Logout aborts the registry before advancing the account epoch, and child views unregister settled or aborted work.
- `ActionCenterView` combines mount state, monotonically increasing load generations, account-epoch validation, and abort signals. Initial loads and mutation-triggered refreshes cannot publish stale action data or call the parent `onActionsChange` after navigation/logout.
- Dashboard Markdown exports and Settings Markdown/PDF/Excel exports receive abort signals and re-check mount, epoch, and signal state immediately before every download side effect. Audit refreshes are guarded as well.
- Chart AI uses the same latest-period-plus-observed-business-metric capability rule as the main AI workspace. Metadata-only periods show an honest recovery message, disable each chart AI button, and do not call diagnosis.
- Invalid manual-action submits move focus to the first invalid control after linked errors render; after correcting the title, the next submit focuses evidence.
- The production App fixture now returns distinct A/B tokens, users, periods, overviews, and actions. It deliberately ignores cancellation while holding A's action refresh, AI stream, Markdown response, and PDF blob until B has signed in. Coverage verifies four aborts, zero stale downloads, no late A content, B data remains visible, chat/runtime configuration is cleared, and credentials/tokens never reach console output.

Follow-up red-to-green evidence:

- The action-form browser case first failed because the invalid title remained unfocused.
- The metadata-only chart case first failed because chart AI remained enabled.
- The delayed A/B production fixture exercises the account/mount/request guards against responses that resolve even after abort.

Follow-up verification:

- Full Vitest: 20 files, 132 tests passed.
- Production build/TypeScript: passed.
- Mobile AI browser suite: 2 passed.
- Mobile focus browser suite: 2 passed.
- Mobile tour/history/security suite: 14 passed.
- Mobile interactions/sticky-scroll suite: 10 passed.
- Download-site and credential-log audit: passed.
- `git diff --check`: passed.

## Rereview: owning-view logout proof and chart supersession

The combined account-boundary browser case was replaced by four independent real-App scenarios so every abort is attributable to logout rather than prior navigation:

- AI: keeps account A's streamed diagnosis active with the AI view mounted, records `pending: 1` and `aborted: 0`, logs out directly through the desktop operator control, then proves logout changed the stream signal to aborted before B signs in. A late chunk released after B cannot restore A chat or page-memory model configuration.
- Mobile Action Center: starts a mutation-triggered A refresh at phone width, keeps the Action Center mounted under the More sheet, and logs out there. After B's dashboard displays the B action, the intentionally cancellation-ignoring A response is released and cannot replace parent `mobileActions`.
- Dashboard Markdown: holds the A export while the Dashboard still shows its generating state, logs out through the same-shell operator control, and releases the response only after B's overview is visible. The fixture observes the body read but zero anchor download clicks.
- Settings PDF: repeats the same mounted-owner/logout sequence for the blob export and likewise proves zero download clicks after the late body is consumed.

Each scenario uses distinct A/B tokens, users, periods, overview risks, and actions. It asserts the request is pending immediately before logout, the abort count changes immediately after logout, and no credential or token reaches console output. No screenshots contain fixture credentials.

The chart insight supersession race also received a red-to-green browser regression. Two rapid chart requests are held independently; after request 2 aborts request 1, settling request 1 originally removed the loading UI. The `finally` block now clears loading only when its controller still owns `insightAbortRef`, so loading remains visible until request 2 settles.

Rereview verification:

- Full Vitest: 20 files, 132 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed.
- Mobile AI browser suite: 2 passed.
- Mobile focus browser suite: 2 passed.
- Mobile tour/history/security suite: 18 passed.
- Mobile interactions/sticky-scroll suite: 10 passed.
- `git diff --check`: passed.
- No deployment or backend mutation was performed; pre-existing untracked `output/` remains excluded.
