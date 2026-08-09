# Task 10D Final Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent old-account mutation continuations, expose valid interactive chart semantics, and make AI availability agree with displayed business context.

**Architecture:** Reuse the App-owned account epoch and abort registry for all mutation chains. Give UploadReviewCenter the same boundary contract plus per-workflow generations. Keep MiniTrendChart SVG interaction but expose it as a labelled group, and derive both AI availability and metric badges from one supported-metric catalog.

**Tech Stack:** React 19, TypeScript, Vitest/jsdom, Playwright, Vite.

## Global Constraints

- TDD: every production change follows a failing regression.
- No deployment or backend mutation outside mocked browser fixtures.
- Preserve the pre-existing untracked `output/` directory.
- Finish with full Vitest, explicit TypeScript, build, every browser suite, and `git diff --check`.

---

### Task 1: Account-scoped mutation continuations

**Files:**
- Modify: `app/frontend/src/api.ts`
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/features/settings/UploadReviewCenter.tsx`
- Test: `app/frontend/browser/mobile-tour-font.pw.ts`

**Interfaces:**
- API reads/mutations accept optional `AbortSignal` and pass it to `request`.
- `UploadReviewCenter` consumes `AccountAsyncBoundary`-equivalent props: `accountEpoch`, `isAccountEpochCurrent`, and `registerAccountAbort`.
- Every mutation checks mount, signal, epoch, and workflow generation after each await.

- [ ] Add held-mutation real-App tests for rescan, snapshot, register-path upload, file upload, and activate upload; assert no B-token follow-up GET.
- [ ] Run the focused browser tests and confirm the stale follow-up requests occur before the fix.
- [ ] Add signals and boundary checks to App rescan/snapshot chains.
- [ ] Add mount/abort/epoch/generation ownership to UploadReviewCenter mutation/read chains.
- [ ] Re-run focused tests and confirm they pass.

### Task 2: MiniTrendChart accessibility semantics

**Files:**
- Modify: `app/frontend/src/features/charts/MiniTrendChart.tsx`
- Modify: `app/frontend/src/features/charts/MiniTrendChart.test.tsx`
- Modify: `app/frontend/browser/mobile-tour-font.pw.ts`

**Interfaces:**
- The chart root exposes `role="group"` with its existing accessible label.
- Observation controls retain `role="button"`, `tabIndex=0`, and existing focus/pointer behavior.

- [ ] Change server-render and browser expectations to require a labelled chart group and discoverable point buttons, while rejecting `role="img"`.
- [ ] Run focused tests and observe the semantic failure.
- [ ] Replace the conflicting SVG role with group semantics.
- [ ] Re-run focused tests and confirm keyboard/pointer behavior remains green.

### Task 3: Shared AI context metric catalog

**Files:**
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/features/mobile/AiChatWorkspace.dom.test.tsx`
- Test: `app/frontend/browser/mobile-tour-font.pw.ts`

**Interfaces:**
- A single helper returns finite supported context metrics in stable order: revenue, profit, cash, debt ratio, then additional business metrics such as inventory.
- `hasUsableAiContext`, desktop/mobile badges, toast, empty state, and composer capability all consume that helper.

- [ ] Add inventory-only and another non-core partial metric DOM/browser regressions.
- [ ] Run them and observe that AI is enabled while the context sheet claims it is empty.
- [ ] Implement the shared catalog and render all returned badges in desktop and mobile context UIs.
- [ ] Re-run focused tests, then the complete verification matrix.
- [ ] Append `.superpowers/sdd/task-10d-report.md` and commit Task 10D separately.
