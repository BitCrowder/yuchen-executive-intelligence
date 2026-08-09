# Task 12 Final-Review Fix Report

Date: 2026-08-09
Status: DONE
Deployment: not deployed

## Scope and commit

- Product/test implementation: `d0d50c96d69220a049585f78822051fbc4a88b0d` — `fix: close mobile AI layout gaps`
- Desktop AI placement, desktop/drawer auto-grow bounds, diagnosis APIs, session state, streaming rules, sheet behavior, and account isolation were preserved.
- The pre-existing untracked `output/` directory was preserved and excluded.

## Closed findings

1. Empty mobile textarea is deterministically `64px` even when the wrapping placeholder reports `scrollHeight=122`; typed multiline content grows safely through the real browser up to `132px`.
2. Mobile quick prompts are in natural message flow after the latest content. Desktop prompts retain their previous sibling placement outside `.ai-message-list`.
3. Prompt overlay is removed. Browser geometry compares final tools → prompts → composer and enforces non-overlap with a real gap.
4. The fixture mounts production `MobileAppShell` and the actual fixed `.mobile-bottom-nav`; empty and grown composers must remain at least `12px` above the dock.
5. The scrollbar and short-landscape selector assertions target the exact production selectors. The broader media-scope scanner was still regex-based at this point and could skip a secondary media block's first rule; that over-broad scope-validation claim is corrected by the rereview wave below. Historical bundled-mutation wording was corrected in both prior Task 12 reports.

## TDD evidence

### RED

- `npx vitest run src/features/mobile/AiChatWorkspace.dom.test.tsx src/features/mobile/mobileAiVisualContract.test.ts`
  - Exit `1`; `2` files failed; `3 failed / 26 passed`.
  - Exact defects: prompts were parented by `.ai-chat-main`, empty textarea style was `122px` rather than `64px`, and the in-flow CSS contract was absent.
- `npm run test:mobile-ai-browser`
  - Exit `1`; `8/8 failed` across the four required projects because the production component still placed prompts outside `.ai-message-list`.

### GREEN and regression refinement

- Focused DOM/CSS/shell: `3` files, `60/60` passed.
- Expanded AI browser: `8/8` passed (two cases × four required viewport projects).
- The first full interaction run exposed test-fixture drift at `12/14`: making welcome-only the fixture default removed the long history required by two keyboard-detach cases. Restoring the 14-round default history while keeping explicit `?state=welcome` and `?state=tools` modes returned the focused interaction suite to `14/14`.

## Final gate

All commands ran fresh from `app/frontend` after implementation commit `d0d50c9`:

| Command | Result |
| --- | --- |
| `npm test` | `23/23` files; `151/151` tests passed |
| `npx tsc --noEmit` | passed with no diagnostics |
| `npm run build` | passed; `2,382` modules transformed |
| `npm run test:mobile-ai-browser` | `8/8` passed |
| `npm run test:mobile-focus-browser` | `2/2` passed |
| `npm run test:mobile-tour-browser` | `27/27` passed |
| `npm run test:mobile-interactions-browser` | `14/14` passed |

Final hygiene: `git diff --check` passed; after the report commit, `git status --short` contains only the preserved untracked `output/` directory. Environment-only Node `--localstorage-file` and Playwright `NO_COLOR` / `FORCE_COLOR` notices remain accepted runner noise.

## Second rereview correction wave — 2026-08-09

Baseline: report commit `d852df6`. Product/test correction: `c048b6e1ccdf5d605ebc18e0cf94d86293530fe4` (`fix: cap short-landscape AI composer`).

### Findings closed

- Saturated 844×390 coarse composer: a ten-line real input previously rendered a `132px` textarea and consumed the complete toolbar-to-composer message viewport. The short-coarse media query now caps the rendered textarea at `72px`; empty short-coarse input remains `64px`, portrait remains `64–132px`, and context/voice/send controls remain `44px`.
- The production `MobileAppShell` browser fixture now saturates both welcome-only and 14-round long-history states. At 844×390 it requires at least `56px` readable toolbar-to-composer message space, `8px` welcome-note/final-tools-to-composer separation, and the existing `12px` composer-to-production-dock gap.
- Scope validation: the prior `/(?:^|})([^@{}]+)\{/g` collector skipped the first selector after a nested `@media {`. It was replaced with a brace-aware recursive style-rule collector that visits the first and subsequent rules inside every secondary media block.
- Claim correction: the first final-fix report tightened exact selector assertions but had not fully repaired the broader scope scanner. The statement above now distinguishes those two checks; this wave completes the scope validation.

### RED → GREEN evidence

- Scope RED: `npx vitest run src/features/mobile/mobileAiVisualContract.test.ts` exited `1` with `1 failed / 3 passed`. An isolated secondary-media mutation returned only `.scope-sentinel` and skipped its first `.quick-prompts` rule.
- Browser RED: `npm run test:mobile-ai-browser` exited `1` with `2 failed / 6 passed`. Both 844×390 coarse cases measured the saturated textarea at `132px` instead of the required maximum `72px`; all portrait projects passed.
- Focused GREEN: DOM/CSS/shell suites passed `61/61`; the complete browser matrix passed `8/8`; TypeScript and the production build passed.

### Fresh final gate

| Command | Result |
| --- | --- |
| `npm test` | `23/23` files; `152/152` tests passed |
| `npx tsc --noEmit` | passed with no diagnostics |
| `npm run build` | passed; `2,382` modules transformed |
| `npm run test:mobile-ai-browser` | `8/8` passed |
| `npm run test:mobile-focus-browser` | `2/2` passed |
| `npm run test:mobile-tour-browser` | `27/27` passed |
| `npm run test:mobile-interactions-browser` | `14/14` passed |

No deployment was performed. `output/` remained untouched. The two documented runner-noise warnings were ignored as instructed.
