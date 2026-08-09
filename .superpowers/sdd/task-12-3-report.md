# Task 12.3 Browser Coverage Report

## Status

- Implementation commit: `a5a9ac7` (`test: cover mobile AI conversation layout`)
- Scope: production `AiChatWorkspace` browser fixture, real production CSS, and the required Playwright viewport matrix
- Deployment: not performed
- Existing `output/`: preserved and not staged

## RED evidence

Command:

```bash
cd app/frontend
npm run test:mobile-ai-browser
```

Result after adding the new contract and before fixture/config changes: **2 failed**.

- `744px portrait` failed because it was not one of the required target viewports.
- `844x390 coarse` failed because the fixture did not expose a stable `.chat-system-note` sample for computed alignment inspection.

The production visual rules from `6f082a1` already contained the requested grid, note alignment, and selected-state styling, so RED exposed browser-coverage/fixture gaps rather than a product CSS defect.

Historical bundled mutation check:

```bash
cd app/frontend
MOBILE_AI_INJECT_DESKTOP_LEAK=1 npm run test:mobile-ai-browser
```

Result: **4 failed**. This one test-only style bundle simultaneously injected desktop row geometry, desktop-only copy/hint controls, an oversized composer, horizontal prompt scrolling, and a centered note. The 4 project failures therefore show that the suite rejected the aggregate bundle; they are not isolated mutation results for each individual regression.

## GREEN evidence

| Command | Result |
| --- | ---: |
| `npm run test:mobile-ai-browser` | 4 passed |
| `npm run test:mobile-interactions-browser` | 14 passed |
| `npm run test:mobile-focus-browser` | 2 passed |
| `npm run test:mobile-tour-browser` | 27 passed |
| `git diff --check` | clean |

The final fresh layout run after all implementation changes completed with **4 passed in 12.1s**.

## Viewport matrix

| Project | Prompt contract | Composer contract | State/overflow contract | Result |
| --- | --- | --- | --- | ---: |
| 360×800 | 2-column grid; no X scroll; CSS and WebKit scrollbar hidden | `<145px` and `<55%` of chat main | welcome note left; root/body overflow ≤1px; paper → green → paper history state; no page errors | pass |
| 390×844 | 2-column grid; no X scroll; CSS and WebKit scrollbar hidden | `<145px` and `<55%` of chat main | same | pass |
| 430×932 | 2-column grid; no X scroll; CSS and WebKit scrollbar hidden | `<145px` and `<55%` of chat main | same | pass |
| 844×390 coarse | intentionally `display: none` under the retained short coarse rule | `<120px` | pre-navigation CDP touch emulation; root/body overflow ≤1px; same action-state cycle; no page errors | pass |

Computed toolbar colors are asserted exactly:

- Inactive: background `rgb(255, 253, 247)`, foreground `rgb(32, 39, 36)`
- Selected history: background `rgb(40, 92, 80)`, foreground `rgb(255, 253, 247)`
- Closed history: computed colors return to the original inactive values

All four removed labels are asserted absent: `1 个 Agent 持续跟进`, `会话灵感`, `消息总结`, and `全部知识`.

## Concerns

- No real product defect or blocker was found in this task.
- The empty composer measures 114–138px across the portrait fixtures because production auto-grow accounts for the wrapping placeholder; it remains inside the explicit compact bound and well below 55% of the chat main.
- Playwright emits the existing `NO_COLOR`/`FORCE_COLOR` warning; tests have zero browser page errors.
