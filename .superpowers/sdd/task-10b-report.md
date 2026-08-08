# Task 10B Report: Chart and AI Interaction Gaps

Base: `ba8e893`

## Result

Implemented the remaining chart pointer/filter-reset and AI sticky-bottom interaction fixes without changing backend APIs, financial calculations, desktop chart data, or deployment state.

### Chart interaction

- Replaced dense per-point pointer rectangles with one plot-sized SVG pointer surface.
- Converts pointer coordinates through the rendered SVG screen transform (`getScreenCTM().inverse()`), with a bounded viewBox fallback, then resolves the nearest drawable point including both edges.
- Kept separate focusable point controls and screen-reader labels; those controls and visible dots use `pointer-events="none"` so the single surface owns pointer/touch selection.
- Preserved measured tooltip clamping, active dots, crosshair, responsive scaling, desktop consumers, and the honest insufficient-data fallback.
- Added outside-chart dismissal.
- Keyed the production mobile chart by selected series so filter changes immediately discard the prior tooltip state.

### AI sticky-bottom behavior

- Replaced end-marker `scrollIntoView()` with direct inspection and scrolling of `.ai-message-list`.
- Added a documented 48 px near-bottom threshold.
- User send, initial render, new session, and conversation switch restore follow mode.
- Streaming/typing ticks only scroll while sticky mode remains enabled.
- Wheel/touch/pointer user intent cancels a programmatic smooth-follow guard, preventing intermediate smooth-scroll events from being misclassified as user detachment.
- Detached users receive an absolute-positioned, non-compressing `role="status"` affordance with an accessible “有新回复，回到最新消息” button.
- Manual return to the bottom hides the affordance and restores follow mode.
- Reduced-motion requests use instant scrolling.
- Scroll, wheel, touch, pointer, timer, visualViewport, and ResizeObserver lifecycles clean up on teardown.

## TDD evidence

- Chart red: pure nearest-point import missing; full pointer surface/keyboard separation absent; filter DOM tooltip remained unavailable for the desired interaction path. Focused run: 5 expected failures.
- Chart green: nearest-point, component pointer surface, measured clamp, outside dismissal, and production filter-reset regressions pass.
- AI red: sticky-scroll helper missing and detached new-response status/button absent.
- AI green: helper/component regressions pass, including no forced typing-tick scroll, listener cleanup, reduced motion, and session reset/switch.
- Browser red/green found two integration issues before completion:
  - composer measurement changed scroll height after initial positioning;
  - intermediate smooth-scroll events could falsely detach follow mode during a long stream.
  Both were fixed and retained in the browser regression.
- Final CSS review found a stale `.mini-chart-hit-area` mobile selector; a failing contract test was added before retargeting it to `.mini-chart-pointer-surface`.

## Verification

- Focused chart/analytics tests: 15 passed.
- Focused AI lifecycle/helper tests: 15 passed.
- Full Vitest: 19 files, 118 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: 2 passed.
- Existing Task 8 focus browser suite: 2 passed.
- Existing Task 10A tour/history browser suite: 5 passed.
- New chart/AI interaction browser suite: 4 passed at 360×800 and 390×844.
- `git diff --check`: passed.

Browser output includes only Playwright/Node `NO_COLOR` environment warnings; there were no application test failures in the final runs.

## Scope and concerns

- No deployment or server mutation was performed.
- The pre-existing untracked `output/` directory was not modified or staged.
- No known functional concerns remain.

## Follow-up review fixes

### Keyboard and focus history reading

- Added a keyboard-navigation intent path for `Tab`, arrow keys, Page Up/Down, Home, and End inside the chat workspace.
- A trusted keyboard move into an older message action now freezes any in-flight smooth follow, switches to detached mode, and keeps that control in view while later streaming chunks arrive.
- Programmatic focus, plus keyboard activity in the composer and toolbar outside the message list, does not falsely detach follow mode.
- The existing new-response affordance remains available while detached; activating it returns to the latest message and resumes follow mode.
- Listener, timer, and animation-frame cleanup coverage now includes the keyboard/focus path.

### SVG transform resilience

- Wrapped SVG CTM inversion and point transformation in a safe conversion boundary.
- A thrown `inverse()`, a thrown `matrixTransform()`, or a non-finite transformed coordinate now falls through to the bounded responsive viewBox calculation.
- The fallback remains clamped at both chart edges.

### Follow-up TDD evidence

- CTM red: three new cases failed because the conversion helper was not exported and exceptional/non-finite transform behavior had no directly testable contract.
- Keyboard red: with a tall delayed streaming chunk, a real `Tab` move to an old message action was pulled back and showed no detached-state affordance.
- A concurrent browser run then exposed a second integration detail: canceling the follow guard alone did not stop an already-running native smooth scroll. Freezing the scroller at its current position closed that gap and is covered by the regression.

### Follow-up verification

- Focused chart, AI lifecycle, and helper tests: 26 passed.
- Full Vitest: 19 files, 121 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: 2 passed.
- Existing Task 8 focus browser suite: 2 passed.
- Existing Task 10A tour/history browser suite: 5 passed.
- Chart/AI interaction browser suite: 6 passed at 360×800 and 390×844, including keyboard history detachment and return-to-latest.
- Browser output includes only Playwright/Node `NO_COLOR` environment warnings.

## Re-review keyboard scope fix

### Root cause and correction

- The chat-level `keydown` listener canceled an active smooth follow before checking whether the key originated in message history. During a delayed stream, trusted Arrow, Home/End, and Page keys in the composer or external toolbar could therefore freeze the scroller mid-follow and later expose the new-response affordance.
- Non-Tab navigation keys now affect sticky state only when their event target is inside `.ai-message-list`.
- An external `Tab` records short-lived navigation intent without canceling follow. It only cancels and detaches if the resulting trusted `focusin` actually lands inside message history.
- This preserves real Tab navigation to an older message action while textarea editing and header, history, context, composer, or toolbar controls remain neutral.

### Re-review TDD and verification

- Chromium red: trusted navigation keys in the composer and toolbar left the scroller approximately 2,600–2,850 px behind the delayed stream at the 360 px viewport; the 390 px composer case reproduced as well.
- Chromium green: ArrowUp, ArrowDown, Home, End, PageUp, and PageDown remain within the 48 px follow threshold and never show the affordance from both external targets at both viewport widths.
- The positive trusted `Tab` regression still focuses the oldest message action, detaches, remains visually stable during later chunks, and returns to the latest message on demand.
- Full Vitest: 19 files, 121 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: 2 passed.
- Existing Task 8 focus browser suite: 2 passed.
- Existing Task 10A tour/history browser suite: 5 passed.
- Chart/AI interaction browser suite: 10 passed at 360×800 and 390×844.
- No deployment or server mutation was performed; the pre-existing untracked `output/` directory remains untouched.

## Final-gate deterministic streaming fix

### Diagnosis

- Temporary browser-side lifecycle counters showed that every failing manual/keyboard detach checkpoint ran after the timer fixture had emitted all 20 chunks and closed (`chunks: 20`, `completed: true`) at both 360 px and 390 px. Those assertions therefore had no later response from which to display the new-response affordance.
- The fixture now exposes an explicit `releaseNext()` gate. Each assertion releases a named chunk, waits for the matching DOM checkpoint, and verifies the stream is still open; no sticky assertion depends on elapsed time or a presumed chunk count.
- Deterministic gating also exposed a product race: native smooth scrolling could enter the 48 px threshold and clear the programmatic guard while the animation was still emitting trusted scroll events. A following chunk increased the distance, and a residual event could falsely mark the reader detached before the new follow effect ran.
- The scroll listener now retains the programmatic guard until its existing timer expires or explicit wheel, touch, pointer, keyboard, or synthetic user intent cancels it. It still updates the near-bottom UI immediately.

### Preserved behavior

- Manual history reading stays detached across explicitly released later chunks and returns to follow mode on demand.
- Trusted Tab navigation to an old message action remains detached and position-stable across later chunks.
- Arrow, Home/End, and Page keys in the composer and toolbar remain neutral while subsequent chunks continue following.
- Programmatic focus is checked with `focus({ preventScroll: true })`, separating focus intent from browser-created viewport movement.

### Final-gate verification

- Chart/AI interaction browser suite: three consecutive complete runs, each 10/10 passed at 360×800 and 390×844.
- Full Vitest: 20 files, 136 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: 2 passed.
- Existing Task 8 focus browser suite: 2 passed.
- Task 10A–10D tour/history/account-boundary browser suite: 27 passed.
- Browser output contains only the existing Node `NO_COLOR`/`FORCE_COLOR` warnings; Vitest also reports its existing local-storage path warning.
- No deployment or server mutation was performed; the pre-existing untracked `output/` directory remains untouched.

## Release-candidate explicit user-intent refinement

### Product state model

- Sticky detachment is now gated by `userScrollIntentRef`; ordinary programmatic and native smooth-scroll events cannot detach follow mode on their own, even if a later chunk changes `scrollHeight` before a pending event is processed.
- Wheel and message-history keyboard/focus navigation begin user intent directly. While intent is active, away-from-bottom scroll events detach; reaching the 48 px bottom threshold restores sticky mode and clears intent.
- Pointer/touch start only arms a direct-manipulation gesture. Move activates it, actual scroll consumes it, and end/cancel clears an unconsumed gesture. A content tap/click without movement therefore cannot leave stale intent for a later streaming chunk.
- A user gesture freezes only an actually active smooth follow. Detached wheel-down is no longer canceled by an unnecessary `scrollTo(currentTop)` call.
- `followLatest()` clears user intent before user send, new/switch/reset session, and the return-to-latest button; subsequent chunks remain sticky regardless of late smooth-scroll events.

### Real-input TDD evidence

- Wheel red: the old handler canceled real wheel-down on the detached scroller; five repeated 360 px runs remained approximately 2,278 px from the bottom.
- Pointer red: after a raw Playwright content click with no scroll displacement, the first programmatic scroll plus the next gated chunk falsely stopped 115–139 px from the bottom at both widths.
- Green browser coverage uses only real Playwright wheel, pointer click, pointer button activation, and trusted keyboard Tab for user interaction. Direct `scrollTop` mutation and synthetic scroll dispatch were removed from the browser sticky test.
- The gated stream proves wheel-up detachment, stable history position across multiple chunks, real wheel-down restoration, next-chunk follow, affordance-button restoration, trusted Tab detachment, external-key neutrality, and no-movement click neutrality.
- DOM lifecycle coverage now models an input-intent event before scroll and verifies cleanup of pointer/touch move/end listeners.

### Release-candidate verification

- Chart/AI interaction browser suite: five consecutive complete final-model runs, each 12/12 passed at 360×800 and 390×844.
- Focused no-movement real-pointer browser regression: 2 passed.
- Focused real-wheel regression: 6 repeated cases passed.
- Focused AI lifecycle Vitest: 22 passed.
- Full Vitest: 20 files, 136 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: 2 passed.
- Existing Task 8 focus browser suite: 2 passed.
- Task 10A–10D tour/history/account-boundary browser suite: 27 passed.
- Browser output contains only the existing Node `NO_COLOR`/`FORCE_COLOR` warnings; Vitest also reports its existing local-storage path warning.
- No deployment or server mutation was performed; the pre-existing untracked `output/` directory remains untouched.

## Final trusted-touch cancellation correction

### Root cause and state model

- A real Chromium touch pan produced trusted `pointermove → touchmove → pointercancel → scroll`. The former shared end/cancel handler cleared the move-confirmed intent at `pointercancel`, before the first scroll could detach sticky mode; the next gated SSE chunk then pulled a reader roughly 444 px back to the bottom.
- Direct manipulation now has two phases. Start only arms a gesture; move confirms the direct-manipulation candidate and freezes an active smooth follow; actual scroll establishes user scroll intent.
- A touch `pointercancel` ends only the pointer-pending phase and preserves the confirmed touch candidate for the same touch stream. Terminal mouse cancellation and `touchcancel` still use normal cleanup.
- The candidate stays active throughout the direct gesture, so an initial small scroll that is still inside the 48 px threshold cannot discard intent before later pan scrolls move into history. Gesture end clears intent only when the scroller truly finishes near the bottom.
- A touch or pointer tap with no move never activates the candidate and therefore cannot make a later programmatic streaming scroll look user-driven.

### Red/green browser evidence

- DOM red: `pointerdown → pointermove → touch pointercancel → scroll` produced no new-response status because the cancellation erased intent; the same regression is green after the state split.
- Chromium red: both 360 px and 390 px real CDP pans visibly moved into history, but releasing the next gated SSE chunk showed no affordance under the old implementation.
- The retained browser test uses `Input.synthesizeScrollGesture` with touch input and `Input.dispatchTouchEvent` for a zero-displacement tap. It records `isTrusted` events and explicitly waits for the post-cancel scroll, without assigning `scrollTop` or dispatching synthetic scroll events.
- The gated flow proves touch-pan detachment, position stability across two later chunks, real touch-pan restoration to the bottom, next-chunk follow, and a no-movement touch tap followed by two more chunks without detachment. Existing real wheel, pointer, trusted Tab/history, external-key, and chart coverage remains intact.
- Exact-bottom and post-cancel event checkpoints separate the asserted gesture from residual smooth-scroll events; all SSE assertions remain explicit chunk gates rather than wall-clock timing.
- A final-gate audit also reproduced an existing AI layout harness race twice: the 844×390 coarse project occasionally sampled the base desktop grid as soon as the fixture DOM mounted, before the coarse media style became the final computed value. The layout test now waits for the expected final `display: block` before taking its one-shot geometry snapshot; product CSS and media queries are unchanged.

### Final verification

- Chart/AI interaction browser suite: five consecutive complete final-state runs, each 14/14 passed at 360×800 and 390×844 (70/70 total results).
- Focused trusted-touch browser regression: 2/2 passed; focused cancellation lifecycle Vitest: 1/1 passed.
- Full Vitest: 20 files, 137 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 7 AI browser suite: three consecutive complete post-checkpoint runs each passed 2/2 (6/6 total). Before the checkpoint, the requested three-run audit reproduced the coarse startup race on its third run after two 2/2 passes, confirming it was not safe to dismiss as a one-off retry.
- Existing Task 8 focus browser suite: 2/2 passed.
- Task 10A–10D tour/history/security suite: 27/27 passed.
- Browser output otherwise contains only the existing Node `NO_COLOR`/`FORCE_COLOR` warnings; Vitest reports its existing local-storage path warning.
- No deployment or server mutation was performed; the pre-existing untracked `output/` directory remains untouched.

## Coarse-context emulation blocker correction

### Corrected diagnosis

- A fresh review disproved the preceding “computed-style readiness” diagnosis: the 844×390 checkpoint could remain `display: grid` for 5–10 seconds, so waiting longer was not a valid fix.
- Failure instrumentation showed that the Vite stylesheets and the `.ai-chat-shell.mobile` media rule were already loaded. The configured viewport was 844×390 and the Playwright project declared `hasTouch: true` and `isMobile: true`, but the first Chromium context could still expose `navigator.maxTouchPoints === 0` and `matchMedia("(pointer: coarse)").matches === false`.
- Consequently `(max-width: 760px)` was false, `(max-height: 430px) and (pointer: coarse)` was false, and the product mobile query correctly did not match. The base desktop `display: grid` was therefore expected for that incorrectly emulated context; neither product CSS nor web-server cold-start timing caused the failure.

### Deterministic fixture contract

- Before navigation, the 844×390 project now explicitly calls CDP `Emulation.setTouchEmulationEnabled` with one touch point. This removes reliance on Playwright context defaults being propagated to the first Chromium target.
- After navigation, the test asserts the declared `hasTouch`/`isMobile` configuration plus the actual runtime contract: 844×390 viewport, one touch point, coarse pointer, false 760 px width query, true short-coarse query, and true product mobile query. It then checks the final mobile layout.
- Product CSS, breakpoints, and application runtime code are unchanged.

### Blocker verification

- Mobile AI browser suite: ten consecutive complete runs passed 2/2 (20/20 total), with runtime emulation/media assertions active in every coarse project.
- Chart/AI interaction browser suite: five consecutive complete runs passed 14/14 (70/70 total). Fixed port 4181 was occupied by an unrelated worktree's Python server, so these runs used an isolated temporary port; the temporary config change was reverted and is not part of the commit.
- Full Vitest: 20 files, 137 tests passed.
- TypeScript: `npx tsc --noEmit` passed.
- Production build: `npm run build` passed (2,381 modules transformed).
- Existing Task 8 focus browser suite: 2/2 passed.
- Task 10A–10D tour/history/security suite: 27/27 passed.
- Browser output contains only the existing Node `NO_COLOR`/`FORCE_COLOR` warnings; Vitest reports its existing local-storage path warning.
- No deployment or server mutation was performed; the pre-existing untracked `output/` directory remains untouched.
