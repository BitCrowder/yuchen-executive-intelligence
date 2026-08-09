# Mobile AI Conversation Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the mobile AI conversation page as a compact industrial “经营会商台”, remove all low-value capability chips, and eliminate dark default scrollbars without changing desktop behavior or AI business logic.

**Architecture:** Keep `AiChatWorkspace` and its existing conversation/session APIs intact. Make one semantic JSX change for active mobile layers and removal of the unused composer toolbar, then express the redesign through mobile-scoped CSS. Extend the real DOM and Playwright fixtures so component structure, active states, overflow, scrollbar appearance, and responsive composer geometry are protected.

**Tech Stack:** React 19, TypeScript, Vite, Vitest + jsdom, Playwright Chromium, mobile-scoped CSS.

## Global Constraints

- Visual direction: traditional industrial business daily report; warm paper, ink green, restrained brick red, 1px ledger borders, modest radii, no purple gradients or glass effects.
- Delete “1 个 Agent 持续跟进”, “会话灵感”, “消息总结”, and “全部知识”, including the empty toolbar container.
- History and context buttons are light by default and dark only while their matching mobile sheet is open.
- Primary touch targets remain at least 44×44px.
- Validate 360×800, 390×844, 430×932, and 844×390 coarse-pointer landscape.
- Preserve current stream following, touch intent, keyboard/IME behavior, sheet exclusivity, account isolation, and desktop AI layout.
- Do not introduce a page-level horizontal scrollbar.

---

### Task 1: Remove Low-Value Actions and Add Layer State Semantics

**Files:**
- Modify: `app/frontend/src/features/mobile/AiChatWorkspace.dom.test.tsx`
- Modify: `app/frontend/src/App.tsx:290-301, 3395-3415, 3599-3632, 3765-3781`

**Interfaces:**
- Consumes: existing `mobileLayer: "history" | "context" | null` state and `openMobileLayer` behavior.
- Produces: `aria-pressed` on the history/context triggers; no `.composer-tools` element in the rendered AI workspace.

- [ ] **Step 1: Write failing DOM tests for removed actions and mobile active state**

Add focused assertions to `AiChatWorkspace.dom.test.tsx`:

```tsx
it("removes low-value capability actions from the composer", () => {
  render();
  expect(container.querySelector(".composer-tools")).toBeNull();
  for (const label of ["1 个 Agent 持续跟进", "会话灵感", "消息总结", "全部知识"]) {
    expect(container.textContent).not.toContain(label);
  }
});

it("marks only the open mobile layer trigger as selected", () => {
  render();
  const history = container.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!;
  const context = container.querySelector<HTMLButtonElement>('[aria-label="打开经营上下文"]')!;
  expect(history.getAttribute("aria-pressed")).toBe("false");
  expect(context.getAttribute("aria-pressed")).toBe("false");

  act(() => history.click());
  expect(history.getAttribute("aria-pressed")).toBe("true");
  expect(context.getAttribute("aria-pressed")).toBe("false");

  act(() => context.click());
  expect(history.getAttribute("aria-pressed")).toBe("false");
  expect(context.getAttribute("aria-pressed")).toBe("true");
});
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
cd app/frontend
npx vitest run src/features/mobile/AiChatWorkspace.dom.test.tsx
```

Expected: the new tests fail because `.composer-tools` still exists and the mobile layer buttons do not expose `aria-pressed`.

- [ ] **Step 3: Implement the minimal semantic JSX change**

In `App.tsx`:

- Remove the `aiCapabilityChips` constant.
- Remove the `useCapability` function.
- Remove the complete `<div className="composer-tools">…</div>` block.
- Add `aria-pressed={mobileLayer === "history"}` to the history trigger.
- Add `aria-pressed={mobileLayer === "context"}` to the context trigger.
- Remove icon imports only when `rg` confirms they have no remaining use.

The resulting trigger shape must remain:

```tsx
<button
  type="button"
  onClick={() => setMobileLayer((current) => openMobileLayer(current, "history"))}
  aria-label="打开历史问答"
  aria-pressed={mobileLayer === "history"}
>
  <History size={18} />
</button>
```

- [ ] **Step 4: Run the focused test and verify GREEN**

Run the same Vitest command. Expected: all `AiChatWorkspace.dom.test.tsx` tests pass with no React warnings.

- [ ] **Step 5: Commit the semantic change**

```bash
git add app/frontend/src/App.tsx app/frontend/src/features/mobile/AiChatWorkspace.dom.test.tsx
git commit -m "refactor: simplify mobile AI conversation controls"
```

---

### Task 2: Build the Mobile “经营会商台” Visual System

**Files:**
- Modify: `app/frontend/src/features/mobile/mobile.css:989-1220, 1390-1405`
- Create: `app/frontend/src/features/mobile/mobileAiVisualContract.test.ts`

**Interfaces:**
- Consumes: existing `.ai-chat-shell.mobile`, `.mobile-ai-toolbar`, `.mobile-ai-model`, `.mobile-ai-actions`, `.ai-message-list`, `.chat-system-note`, `.chat-row`, `.quick-prompts`, and `.chat-composer` classes.
- Produces: mobile-only paper/ledger styling, a two-column prompt grid, compact composer, light inactive/dark active mobile action states, and non-obtrusive scrollbars.

- [ ] **Step 1: Write failing CSS contract tests**

Add assertions that read `mobile.css` and require:

```ts
expect(css).toMatch(/\.mobile-ai-actions button\[aria-pressed="true"\]/);
expect(css).toMatch(/\.ai-chat-shell\.mobile \.quick-prompts\s*\{[^}]*display:\s*grid/s);
expect(css).toMatch(/grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
expect(css).toMatch(/\.ai-chat-shell\.mobile \.quick-prompts::?-webkit-scrollbar|scrollbar-width:\s*none/);
expect(css).toMatch(/\.ai-chat-shell\.mobile \.chat-system-note/);
expect(css).not.toMatch(/\.ai-chat-shell\.mobile \.send-button\s*\{[^}]*linear-gradient/s);
```

Also require all redesigned selectors to stay inside the mobile media query or `.ai-chat-shell.mobile` scope.

- [ ] **Step 2: Run the CSS contract suite and verify RED**

Run:

```bash
cd app/frontend
npx vitest run src/features/mobile/mobileAiVisualContract.test.ts
```

Expected: failures for missing selected-state styling, prompt grid, hidden scrollbar, and mobile system-note treatment.

- [ ] **Step 3: Implement the mobile-scoped visual redesign**

In `mobile.css`:

- Compress the toolbar and use `#fffdf7`, `var(--mobile-ledger-line)`, `var(--mobile-ledger-ink)`, and `var(--mobile-ledger-green)`.
- Keep action buttons light by default; add a dark selected state only for `[aria-pressed="true"]`.
- Style `.chat-system-note` as a left-aligned ledger note with a narrow brick-red rule, modest radius, and normal readable line length.
- Change mobile user bubbles to solid ink green; explicitly override shared purple gradients.
- Change `.quick-prompts` from flex/overflow to a two-column grid with compact rectangular suggestion cards.
- Remove default prompt/tool scrollbars via `scrollbar-width: none` and `::-webkit-scrollbar { display: none; }` where horizontal scrolling remains.
- Style the message list scrollbar as a thin transparent/light ledger line, with stronger contrast only on hover/active capable devices.
- Reduce composer textarea minimum height to the 56–72px range, keep 16px input text, and use a solid ink-green send button.
- Remove obsolete `.composer-tools` mobile rules.
- Preserve the existing coarse short-landscape rule that hides quick prompts.

Representative selected state:

```css
.mobile-ai-actions button[aria-pressed="true"] {
  color: #fffdf7;
  border-color: var(--mobile-ledger-green);
  background: var(--mobile-ledger-green);
}
```

Representative prompt grid:

```css
.ai-chat-shell.mobile .quick-prompts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
  overflow: visible;
  scrollbar-width: none;
}
```

- [ ] **Step 4: Run CSS and DOM suites and verify GREEN**

```bash
cd app/frontend
npx vitest run src/features/mobile/mobileAiVisualContract.test.ts src/features/mobile/AiChatWorkspace.dom.test.tsx
```

Expected: both suites pass.

- [ ] **Step 5: Commit the visual system**

```bash
git add app/frontend/src/features/mobile/mobile.css app/frontend/src/features/mobile/mobileAiVisualContract.test.ts
git commit -m "style: redesign mobile AI as an operating room"
```

---

### Task 3: Protect Real Mobile Geometry, Overflow, and Selected States

**Files:**
- Modify: `app/frontend/browser/mobile-ai-layout.pw.ts`
- Modify if required: `app/frontend/browser/mobile-ai.html` fixture only to expose stable sample content; do not fork production component markup.
- Modify if required: `app/frontend/playwright.mobile.config.ts` to add 360×800, 390×844, and 430×932 projects while retaining 844×390 coarse.

**Interfaces:**
- Consumes: the production `AiChatWorkspace` fixture and production CSS.
- Produces: browser evidence for no page overflow, no dark prompt scrollbar, two-column suggestions, compact composer, and light/default versus dark/selected actions.

- [ ] **Step 1: Write failing Playwright assertions**

Extend the production fixture test to collect:

```ts
const ui = await page.evaluate(() => {
  const prompts = document.querySelector<HTMLElement>(".quick-prompts")!;
  const composer = document.querySelector<HTMLElement>(".chat-composer")!;
  const systemNote = document.querySelector<HTMLElement>(".chat-system-note")!;
  const history = document.querySelector<HTMLButtonElement>('[aria-label="打开历史问答"]')!;
  return {
    promptColumns: getComputedStyle(prompts).gridTemplateColumns.split(/\s+/).filter(Boolean).length,
    promptOverflowX: getComputedStyle(prompts).overflowX,
    composerHeight: composer.getBoundingClientRect().height,
    systemNoteAlign: getComputedStyle(systemNote).textAlign,
    historyBackground: getComputedStyle(history).backgroundColor,
    rootOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});

expect(ui.promptColumns).toBe(2);
expect(ui.promptOverflowX).not.toBe("scroll");
expect(ui.systemNoteAlign).toBe("left");
expect(ui.rootOverflow).toBeLessThanOrEqual(1);
```

Click the history trigger and assert its computed background changes from the light paper color to the dark selected color, then close it and assert it returns to the original light state. Assert the four removed labels never appear.

- [ ] **Step 2: Run Playwright and verify RED**

```bash
cd app/frontend
npm run test:mobile-ai-browser
```

Expected: the existing implementation fails prompt-column, system-note, or selected-state assertions.

- [ ] **Step 3: Make the smallest fixture/config adjustments needed for all target viewports**

- Reuse the existing CDP coarse-emulation setup before navigation for 844×390.
- Add only viewport projects required by the specification.
- Do not add test-only product classes or mock alternate markup.
- If the short landscape intentionally hides prompts, assert `display: none` there instead of expecting two columns.

- [ ] **Step 4: Run the browser test and verify GREEN**

Run `npm run test:mobile-ai-browser`. Expected: all target viewport projects pass with no page errors or horizontal overflow.

- [ ] **Step 5: Run interaction regressions**

```bash
cd app/frontend
npm run test:mobile-interactions-browser
npm run test:mobile-focus-browser
npm run test:mobile-tour-browser
```

Expected: all suites pass; streaming touch/wheel behavior and sheet history remain unchanged.

- [ ] **Step 6: Commit browser coverage**

```bash
git add app/frontend/browser/mobile-ai-layout.pw.ts app/frontend/playwright.mobile.config.ts
git commit -m "test: cover mobile AI conversation layout"
```

---

### Task 4: Final Verification and Delivery Record

**Files:**
- Create: `.superpowers/sdd/task-12-report.md`

**Interfaces:**
- Consumes: the complete Task 12 implementation and test outputs.
- Produces: a concise audit trail with exact commands, results, viewport evidence, commit hashes, and deployment status.

- [ ] **Step 1: Run the full frontend gate**

```bash
cd app/frontend
npm test
npx tsc --noEmit
npm run build
npm run test:mobile-ai-browser
npm run test:mobile-focus-browser
npm run test:mobile-tour-browser
npm run test:mobile-interactions-browser
```

Expected: every command exits 0.

- [ ] **Step 2: Run repository hygiene checks**

```bash
git diff --check
git status --short
```

Expected: no tracked worktree changes remain after commits; the pre-existing untracked `output/` directory may remain untouched.

- [ ] **Step 3: Write and self-review the report**

Record:

- chosen “经营会商台” direction and its signature “经营会签条”;
- removed controls and replacement hierarchy;
- exact files changed;
- RED and GREEN evidence;
- browser viewport results;
- desktop isolation status;
- explicit “not deployed” status unless the user separately authorizes deployment.

- [ ] **Step 4: Commit the report**

```bash
git add -f .superpowers/sdd/task-12-report.md
git commit -m "docs: record mobile AI redesign verification"
```

## Plan Self-Review

- Spec coverage: all design sections map to Tasks 1–3; final verification and audit map to Task 4.
- Placeholder scan: every change step includes exact behavior and commands; no deferred implementation markers remain.
- Type consistency: active mobile layer values remain `"history" | "context" | null`; no new business API is introduced.
- Scope: desktop layout and AI diagnosis logic are explicitly preserved; all visual changes are mobile-scoped.
