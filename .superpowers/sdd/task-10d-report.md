# Task 10D Report: Final Cross-Account, Accessibility, and Context Hardening

Base: `211b257`

## Outcome

Implemented all three final-review findings without deployment or backend mutation.

### 1. Cross-account mutation continuations

- App rescan and metric-snapshot refresh now create account-registered `AbortController`s.
- Their POSTs receive the signal, and each chain checks App mount state, captured account epoch, and signal state immediately after the mutation resolves—before starting any follow-up GET.
- Every rescan/snapshot follow-up receives the same signal, and state publication is guarded again after the grouped reads resolve.
- Rescan and snapshot refresh share one active-operation boundary: starting either aborts the older operation, so out-of-order same-account completions cannot issue stale reads or publish stale dashboard state.
- UploadReviewCenter now consumes the parent account boundary. Initial list reads, path registration, direct file upload, activation, and their follow-up list reads all receive account-registered signals.
- UploadReviewCenter checks mount/signal/epoch after every await and before every next request or state/message publication.
- Per-register, per-file, and per-activation generations prevent superseded mutations from clearing or publishing over newer work. A shared upload-list read generation prevents older refreshes from overwriting newer lists.
- Five real-App fixtures hold account A mutations while their owning UI remains mounted: rescan, snapshot, path registration, file upload, and activation. Each proves logout aborts the pending signal, B data is visible before release, and releasing the cancellation-ignoring A response causes no B-token follow-up GET or stale publication. A sixth ordering regression proves a newer snapshot refresh aborts and supersedes an older same-account rescan.

### 2. MiniTrendChart accessibility semantics

- The interactive SVG now exposes a labelled `group` rather than an image role that forbids focusable interactive descendants.
- Observation points remain focusable `button` controls with their period/value labels, and existing pointer, keyboard, gap, and tooltip behavior is unchanged.
- Server-render and production-browser regressions require the labelled chart group, reject the old image role, discover observation buttons by role/name, and verify keyboard focus.

### 3. AI context consistency

- A single ordered metric catalog now drives both AI availability and context badges.
- The four primary metrics remain first, followed by every supported finite business metric, including inventory, receivables, cumulative results, costs, expenses, balance-sheet values, ratios, turnover, leverage, and ROE.
- Metadata numbers remain excluded. A latest period is usable only when the catalog yields at least one finite business observation.
- Mobile toast, desktop/mobile context badges, unavailable messages, and composer capability state now use the same derived metric list.
- Inventory-only and receivable-only DOM regressions prove non-core partial contexts render honestly and keep AI enabled. A desktop empty-context regression proves the same unavailable state, and a production mobile browser case verifies inventory-only rendering and capability availability.

## TDD evidence

- Chart semantics failed first because the server markup still contained `role="img"`; the group-role implementation made unit and browser role queries green.
- Inventory-only and receivable-only tests failed first because `canAskAi` was true while the context sheet rendered the unavailable state. The shared catalog resolved both sides of that contradiction.
- The desktop empty-context test failed first because its panel showed evidence/gap sections without an unavailable message.
- Held rescan and path-registration tests failed first with `aborted: 0`, confirming their POSTs were outside the logout abort registry. The same signal/guard pattern was then applied to all five mutation chains.
- The completion review found that rescan and snapshot refresh could still race inside one account; their shared active-operation boundary and overlap regression close that ordering gap.

## Verification

- Full Vitest: 20 files, 135 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed.
- Mobile AI browser suite: 2 passed.
- Mobile focus browser suite: 2 passed.
- Mobile tour/history/security suite: 26 passed.
- Mobile interactions/sticky-scroll suite: 10 passed.
- `git diff --check` passed.

## Notes

- No deployment was performed.
- No backend/server state was changed.
- Browser fixtures expose account labels only; credentials and tokens are not logged or screenshotted.
- Pre-existing untracked `output/` artifacts were not added.

## Follow-up review fixes

- Added one shared AI context view state that requires both a confirmed latest period and at least one finite supported metric. `canAskAi`, mobile toast copy, desktop/mobile context panels, metric badges, initial assistant copy, and empty states now consume that same state. Inventory with a null period is unavailable and never renders as active context; inventory with a valid period remains available.
- Strengthened the same-account rescan-to-snapshot ordering proof. Snapshot follow-up reads now return a unique dashboard marker absent from initial and stale-rescan data; the browser test waits for that publication before releasing the old rescan and verifies it remains afterward.
- TDD evidence: the null-period DOM/browser regressions first exposed the contradictory active-context toast and badges. The strengthened ordering assertion first failed because no unique snapshot value existed. A mutation check removing snapshot overview publication made the ordering test fail on the unique marker, and restoring publication made it pass.

### Follow-up verification

- Full Vitest: 20 files, 136 tests passed.
- TypeScript and production build passed.
- Mobile AI browser suite: 2 passed.
- Mobile focus browser suite: 2 passed.
- Mobile tour/history/security suite: 27 passed.
- Mobile interactions suite was run twice: chart and navigation cases passed, while the pre-existing sticky-scroll cases remained timing-dependent and missed their synthetic-scroll assertion after the stream itself completed. This suite was green before the follow-up and the reviewed changes do not touch sticky scrolling; it was not expanded under the bounded-fix instruction.
