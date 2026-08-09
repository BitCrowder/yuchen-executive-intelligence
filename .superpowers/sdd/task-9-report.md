# Task 9 Report: Browser Verification and Deployment Gate

Date: 2026-08-08 (Asia/Shanghai)

## Result

- Verified commit: `4eaf76bba3a0c9296c51509379cfcc68661064af` (`feature/mobile-executive-experience`).
- Local frontend tests/build: PASS.
- Existing focused Playwright suites: PASS.
- Comprehensive authenticated local browser QA: PASS, 198/198 checks across all five required viewports.
- Browser defects requiring source changes: the short-landscape chart tooltip/dock overlap was found, fixed, and independently re-reviewed with no remaining finding.
- Server backup: the final pre-deployment frontend backup was created and verified at `/opt/yuchen-executive-intelligence/backups/frontend-dist-20260808-234145.tar.gz` (507,584 bytes). Earlier timestamped backups remain available.
- Deployment: **DEPLOYED WITH EXPLICIT PUBLIC-AUTH LIMITATION**. Commit `4eaf76bba3a0c9296c51509379cfcc68661064af` frontend dist is live; frontend-only `rsync` to the exact current dist, Nginx validation/reload/active-state, and server-local root/API checks passed.
- Public artifact/health gate: PASS. Public root and API health return 200, and public/local `index.html` SHA-256 values match.
- Authenticated public browser smoke: NOT RUN. The production app login differs from the authenticated local harness, and no existing authenticated in-app/Chrome browser session was available. No account reset/create was performed; no credential-bearing screenshot or result was retained.
- Public machine-readable deployment/smoke status: `output/mobile-verification/public-results.json`.
- Verification artifact audit: PASS. `output/mobile-verification/` contains 36 final files (34 curated PNG screenshots plus local/public JSON); no failure or account-field screenshots remain.
- Exact deployed dist audit: PASS. Local and remote dist each contain 12 files and share aggregate SHA-256 manifest `f85745def8f4e3b8ace07c1e62547482bf82a7e6bed028f563c1107fa9dccde1`.

## Clean baseline and final verification

Commands run from `app/frontend`:

```bash
npm test
VITE_API_BASE_URL=/api npm run build
```

Initial result:

- Vitest: 12 files passed, 87 tests passed.
- Production build: PASS; `dist/index.html` and hashed assets generated.

Fresh final gate:

```bash
npm test
npm run test:mobile-ai-browser
npm run test:mobile-focus-browser
VITE_API_BASE_URL=/api npm run build
```

Final result:

- Vitest: 12 files passed, 87 tests passed.
- Mobile AI browser layout: 2/2 passed, including 844x390 coarse pointer.
- Mobile focus browser suite: 2/2 passed.
- TypeScript/Vite production build: PASS; final generated entry assets include `index-CgcBvMB2.css` and `index-CYBNosnT.js`.

Tracked source state after verification:

```text
HEAD 1cb25485e86c92794bd65507d829f4cc56eae298
Only output/ verification artifacts and this report are uncommitted; no source files were changed.
```

## Local bootstrap evidence

Command:

```bash
OPEN_BROWSER=0 bash scripts/bootstrap-local.sh
```

Evidence:

- Existing bootstrap completed successfully.
- `GET http://127.0.0.1:8000/api/health` returned `200` with `{"status":"ok"}`.
- `http://127.0.0.1:5173/` returned `200`.
- Backend listened on `127.0.0.1:8000`; frontend listened on `127.0.0.1:5173`.
- The bootstrap created only ignored local runtime/environment files; it did not change tracked files.

Native Python Playwright was not installed globally. A task-only virtual environment was created under `/tmp/yuchen-task9-playwright`; system Python and project dependencies were not modified for this runner. Every dynamic-page inspection waited for `networkidle` (with bounded fallback for pages that retain activity), and every browser/context was closed in `finally` blocks.

## Comprehensive browser matrix

Machine-readable result: `output/mobile-verification/local-results.json`

| Viewport | Pointer/layout | Checks | Result |
| --- | --- | ---: | --- |
| 360x800 | mobile, touch, coarse | 42/42 | PASS |
| 390x844 | mobile, touch, coarse | 42/42 | PASS |
| 430x932 | mobile, touch, coarse | 42/42 | PASS |
| 844x390 | mobile, touch, genuinely coarse | 42/42 | PASS |
| 1440x900 | desktop | 30/30 | PASS |
| **Total** |  | **198/198** | **PASS** |

Across the four phone/coarse-pointer targets, the run verified:

- 经营、分析、行动、AI、更多、数据中心、系统管理 all load and remain navigable.
- Exactly four dock items are present with labels 经营 / 分析 / 行动 / AI.
- `document.documentElement.scrollWidth === document.documentElement.clientWidth` and body width stays within the viewport on every checked page.
- Dashboard judgment, KPI, risk, and action text is present and not clipped.
- Action conclusion, priority summary, items, and action text are present and not clipped.
- More rows are unselected/pale on primary views; only the current Data Center or System Management row has the active/dark state.
- Data Center exposes all three tabs.
- Chart tooltip containment passed at the first, middle, last, highest, and lowest points.
- AI context notice appears and auto-dismisses after two seconds.
- AI workspace width stays within 1 px before/after the notice and while history/context sheets open and close.
- Composer remains visible after simulated phone-keyboard viewport contraction.
- No uncaught page errors, console errors, or HTTP 4xx/5xx responses were observed.

At 1440x900, the run navigated dashboard, analytics, action, data center, AI, and settings. For each page it verified the desktop sidebar remains visible, the mobile shell/dock is absent, and document/body horizontal overflow is absent. This is the automated desktop regression comparison available in the task workspace; no approved pixel-diff image fixture was present. A temporary attempt to serve commit `b391659` on a second origin was blocked by the local backend's origin policy, so that exploratory baseline was discarded and did not affect the clean 198/198 result.

## Screenshot inventory

Curated screenshots are under `output/mobile-verification/` and remain uncommitted.

Final artifact cleanup moved eight exploratory/debug artifacts to the recoverable temporary directory `/tmp/yuchen-verification-debug.ZalTAF`. The remaining verification directory contains exactly 36 files: 34 curated PNG screenshots plus `local-results.json` and `public-results.json`. No failure screenshots or screenshots containing login/account fields remain.

For each mobile/coarse viewport (`360x800`, `390x844`, `430x932`, `844x390-coarse`):

- `local-<viewport>-dashboard.png`
- `local-<viewport>-analysis-tooltip.png`
- `local-<viewport>-action.png`
- `local-<viewport>-ai-notice.png`
- `local-<viewport>-ai-keyboard.png`
- `local-<viewport>-more.png`
- `local-<viewport>-settings.png`

Desktop screenshots:

- `local-1440x900-dashboard.png`
- `local-1440x900-analytics.png`
- `local-1440x900-action.png`
- `local-1440x900-data.png`
- `local-1440x900-ai.png`
- `local-1440x900-settings.png`

## SSH preflight, backup, and deployment status

BatchMode read-only preflight attempted:

```bash
ssh -o BatchMode=yes -o ConnectTimeout=10 root@8.147.70.48 '<read-only target/path/stat/nginx checks>'
```

Result: exit 255, `Permission denied (publickey,...,password)`. Read-only local checks found no identities in `ssh-agent`, no configured ControlMaster session, and the default local public-key identity was rejected. Per the task requirement, this task stopped before backup, `rsync --delete`, Nginx reload, or any server mutation.

The parent task subsequently authenticated interactively without storing credentials and reported a verified backup of the exact current frontend dist at:

```text
/opt/yuchen-executive-intelligence/backups/frontend-dist-20260808-001438.tar.gz
```

The parent later completed the frontend-only deployment from generated `app/frontend/dist/` and supplied this deployment evidence:

- Deployed commit: `1cb25485e86c92794bd65507d829f4cc56eae298`.
- `rsync` completed to the exact current frontend dist at `/opt/yuchen-executive-intelligence/current/app/frontend/dist/`.
- `nginx -t`: PASS.
- Nginx reload: PASS.
- Nginx active-state check: PASS.
- Server-local root: HTTP 200.
- Server-local API health: `{"status":"ok"}`.
- Public root: HTTP 200.
- Public API health: HTTP 200, `{"status":"ok"}`.
- Local generated dist file count: 12.
- Remote exact deployed dist file count: 12.
- Deterministic local aggregate SHA-256 manifest: `bc152c15196f2c0733b2a525e53ef077be1be25d463d8851e40ebb0a6cce0502`.
- Deterministic remote aggregate SHA-256 manifest from server disk: `bc152c15196f2c0733b2a525e53ef077be1be25d463d8851e40ebb0a6cce0502`.

Safe read-only public checks:

```text
GET http://8.147.70.48/            -> 200
GET http://8.147.70.48/api/health  -> 200, {"status":"ok"}
local dist/index.html SHA-256      -> a0aae51e8393a2072c04821f22d0c284634ec7c75127077d6be43acccf766f54
public index.html SHA-256          -> a0aae51e8393a2072c04821f22d0c284634ec7c75127077d6be43acccf766f54
indexes match                      -> yes
```

Commit `1cb25485e86c92794bd65507d829f4cc56eae298` is live. Anonymous public static/API/hash smoke passed. Authenticated public browser smoke at 390x844 and 1440x900 could not run: the ignored local credential source used successfully for local QA returns HTTP 401 from the production login endpoint, and there was no existing authenticated in-app/Chrome browser session. The probe recorded only status/boolean fields and never logged a username, password, token, or response body. Automatic login failure screenshots were deleted immediately because they could contain an account identifier. No production account was reset or created.

## Concerns / follow-up

1. Complete authenticated public smoke at 390x844 and 1440x900 when an already-authenticated browser session or ephemeral credential injection is available. Never place a password/token in a command, file, screenshot, result, report, or shell history.
2. The focused verification found no application defect, so no TDD fix cycle or source commit was created.

## Final current-head release verification and redeployment

This section supersedes the earlier `1cb2548` deployment evidence above while retaining it as deployment history.

Final deployed commit:

```text
26506a555c5fb559ae904bda6f96f139a5d93c29
```

Fresh parent verification from `app/frontend`:

- `npm test`: PASS, 20 files / 137 tests.
- `npx tsc --noEmit`: PASS.
- `VITE_API_BASE_URL=/api npm run build`: PASS, 2,381 modules transformed.
- Mobile AI browser: 2/2.
- Mobile focus browser: 2/2.
- Mobile tour/history/account-boundary browser: 27/27.
- Mobile chart/AI interaction browser: three consecutive runs, each 14/14 (42/42 total), using a temporary non-conflicting port because another user-owned worktree occupied port 4181. The temporary config was removed and the unrelated process was not stopped.
- Independent final review also reported no Critical, Important, or Minor findings and marked the release ready to deploy.

Fresh authenticated local application matrix at the final commit:

| Viewport | Checks | Result |
| --- | ---: | --- |
| 360x800 | 42/42 | PASS |
| 390x844 | 42/42 | PASS |
| 430x932 | 42/42 | PASS |
| 844x390 coarse/touch | 42/42 | PASS |
| 1440x900 desktop | 30/30 | PASS |
| **Total** | **198/198** | **PASS** |

The matrix revalidated all primary and secondary mobile pages, desktop navigation, chart first/middle/last/high/low tooltip containment, AI two-second notice, history/context sheets, simulated keyboard visibility, active/inactive More states, root/body overflow, text clipping, browser console errors, page errors, and HTTP failures. The 34 curated screenshots and both JSON result files under `output/mobile-verification/` were regenerated for the final commit; no credential-bearing or failure screenshots were retained.

Final deployment evidence:

- Pre-deployment target resolved to `/opt/yuchen-executive-intelligence/releases/20260807-102010/app/frontend/dist`.
- New verified backup: `/opt/yuchen-executive-intelligence/backups/frontend-dist-20260808-215133.tar.gz` (499,430 bytes).
- Previous live index SHA-256 before sync: `a0aae51e8393a2072c04821f22d0c284634ec7c75127077d6be43acccf766f54`.
- Final local/remote file count: 12 / 12.
- Final local/remote deterministic manifest SHA-256: `86bba9143b99f0be182ab72fe7f58940217dbcc26c2b7eb9b4cfbd3c8fd803d3`.
- Final local/remote/public `index.html` SHA-256: `e940e83c558547afd4cd6269eab4810fabf8476a42aa5d3888f676c6c1f6fb74`.
- `nginx -t`: PASS; reload: PASS; active state: `active`.
- Server-local root: HTTP 200; server-local API health: HTTP 200 with `{"status":"ok"}`.
- Public root: HTTP 200; public API health: HTTP 200 with `{"status":"ok"}`.
- Anonymous public Playwright smoke at 390x844 and 1440x900: PASS, including no horizontal overflow, no console/page errors, no HTTP failures, visible brand/login entry, and exact public artifact hash.

Authenticated public browser smoke remains intentionally not run because the production login differs from the ignored local QA credentials and no already-authenticated production browser session was available. No production account was reset or created, and no secret was written to a command, report, artifact, screenshot, or repository file.

## Final dock-occlusion hotfix deployment

This section supersedes all earlier deployed-commit statements in this report while preserving them as release history.

Final live product commit:

```text
4eaf76bba3a0c9296c51509379cfcc68661064af
```

The final fix makes mobile chart tooltips clamp to the actually visible viewport above the fixed four-item dock. It also remeasures an open tooltip when the window or `visualViewport` moves or resizes. The production-styled 844x390 coarse-pointer regression proves the tooltip remains at least 8 px above the dock; the authenticated five-viewport matrix checks first/middle/last/high/low points against both chart-card and dock bounds.

Fresh final release evidence:

- Vitest: 20 files / 139 tests PASS.
- `npx tsc --noEmit`: PASS.
- `VITE_API_BASE_URL=/api npm run build`: PASS, 2,381 modules.
- Mobile AI layout browser: 2/2 PASS.
- Mobile focus browser: 2/2 PASS.
- Tour/history/account-boundary browser: 27/27 PASS.
- Chart/AI interactions: three consecutive runs, 42/42 PASS.
- Dedicated dock-occlusion browser: parent 1/1 PASS and independent reviewer three consecutive PASS runs.
- Authenticated local matrix: 198/198 PASS across 360x800, 390x844, 430x932, genuine-coarse 844x390, and desktop 1440x900.
- Final independent review: Critical 0, Important 0, Minor 0; ready to deploy.

Final deployment evidence:

- Exact target resolved to `/opt/yuchen-executive-intelligence/releases/20260807-102010/app/frontend/dist` through `/opt/yuchen-executive-intelligence/current/app/frontend/dist`.
- Verified pre-deployment backup: `/opt/yuchen-executive-intelligence/backups/frontend-dist-20260808-234145.tar.gz` (507,584 bytes), non-empty and successfully listed with `tar -tzf`.
- Previous live `index.html` SHA-256: `e940e83c558547afd4cd6269eab4810fabf8476a42aa5d3888f676c6c1f6fb74`.
- Final local/remote file count: 12 / 12.
- Final local/remote deterministic manifest SHA-256: `f85745def8f4e3b8ace07c1e62547482bf82a7e6bed028f563c1107fa9dccde1`.
- Final local/remote/public `index.html` SHA-256: `717b5aad3cdb43167b0b7f19ba89142ca0ae5cfd946af4297d3fa3d1aea90cde`.
- `nginx -t`: PASS; reload: PASS; active state: `active`.
- Server-local root and API health: PASS, API body `{"status":"ok"}`.
- Public root and API health: HTTP 200; final favicon, JavaScript, and CSS assets: HTTP 200.

Authenticated public browser smoke remains unavailable because no authenticated production browser session or valid ephemeral production-login injection was available. The release therefore relies on the full authenticated local 198/198 matrix plus exact remote/public artifact hashes and anonymous public health/assets. No production account was reset or created, and no credentials or tokens were retained in reports, files, screenshots, or verification JSON.

## Public demo authentication deployment

The prior authenticated-public limitation is now superseded by Task 11. At the user's explicit request, commit `46195ed5cf15fbb40544a6c51af819fb7e7231a4` adds an opt-in production demo-credential exception and an explicitly configured public-demo frontend build. Real public authenticated browser smoke passed at 390x844 and 1440x900, including login, API-backed dashboard load, logout, restored prefill, zero horizontal overflow, and zero browser/API errors.

See `.superpowers/sdd/task-11-report.md` for the three new rollback artifacts, backend and frontend hashes, full test matrix, readiness-race rollback evidence, and the intentional public-owner credential exposure statement.
