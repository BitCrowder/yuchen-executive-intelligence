# Task 11 Report: Public Demo Login

Date: 2026-08-09 (Asia/Shanghai)

## Result

- Status: **DEPLOYED AND AUTHENTICATED PUBLICLY**.
- Deployed product commit: `46195ed5cf15fbb40544a6c51af819fb7e7231a4`.
- Public URL: `http://8.147.70.48/`.
- The login page now preloads the approved public demo account and masked password; one click on “进入系统” authenticates the existing `owner_admin` demo user.
- The production demo-credential exception remains opt-in. Other deployments still reject demo credentials in production unless `APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true` is deliberately configured.
- No automatic login was added, and existing roles/permissions were not changed.

Design: `docs/superpowers/specs/2026-08-09-public-demo-login-design.md`
Plan: `docs/superpowers/plans/2026-08-09-public-demo-login.md`

## TDD evidence

Backend RED:

- `tests.test_public_demo_config` failed to import because `_env_bool` and `validate_settings` did not exist.

Backend GREEN:

- Focused configuration tests: 4/4 PASS.
- Full backend suite using `app/backend/.venv/bin/python`: 106/106 PASS.
- Production rejects demo credentials by default, accepts them only with the explicit flag, keeps non-demo credentials unaffected, and parses unknown boolean values as false.

Frontend RED:

- `publicDemoLogin.test.ts` failed because the resolver module did not exist.
- `LoginView.dom.test.tsx` failed because `LoginView` was not exported and did not support public-demo defaults.

Frontend GREEN:

- Focused auth tests: 6/6 PASS.
- Full Vitest: 22 files / 145 tests PASS.
- `npx tsc --noEmit`: PASS.
- Blank/default production build: PASS.
- Explicit public-demo production build: PASS, 2,382 modules.
- Public-demo build remains all-or-nothing: disabled or incomplete configuration produces blank fields.

## Browser verification

Production-build fixture:

- 390x844: PASS.
- 1440x900: PASS.
- Both verified prefilled username, non-empty masked password, demo notice, no root overflow, exactly one login request, and the approved request payload.

Existing regressions after the login change:

- Mobile AI layout: 2/2 PASS.
- Mobile focus: 2/2 PASS.
- Mobile chart/dock occlusion: 1/1 PASS.
- Tour/history/account-boundary: 27/27 PASS.
- Chart/AI interactions: 14/14 PASS on temporary port 48181 because another worktree owned 4181; the temporary configuration was deleted and the unrelated process was not touched.

Real public authenticated browser smoke:

| Viewport | Prefilled | Login | Dashboard | Logout restores prefill | Overflow | Browser/API errors |
| --- | --- | --- | --- | --- | --- | --- |
| 390x844 | PASS | PASS | PASS | PASS | 0 px | none |
| 1440x900 | PASS | PASS | PASS | PASS | 0 px | none |

The smoke used a fresh ephemeral Chromium context, skipped the first-run product tour, clicked the real public login button, loaded API-backed dashboard data, logged out through the production UI, and confirmed the fields were prefilled again. No login-field screenshot, session token, or response body was retained.

## Server backup and deployment

Resolved current release:

```text
/opt/yuchen-executive-intelligence/releases/20260807-102010
```

Verified pre-mutation rollback artifacts:

- Environment: `/opt/yuchen-executive-intelligence/backups/shared-env-20260809-003232` (262 bytes, mode preserved).
- Backend source: `/opt/yuchen-executive-intelligence/backups/backend-source-20260809-003232.tar.gz` (57,978 bytes, archive listing verified).
- Frontend dist: `/opt/yuchen-executive-intelligence/backups/frontend-dist-20260809-003232.tar.gz` (507,743 bytes, archive listing verified).

The reviewed backend `config.py` was synchronized to the current release. The shared environment was updated idempotently with production mode, the approved demo login, and the explicit public-demo opt-in; file mode is `600 root:root`. The backend module compiled before restart.

The first restart probe hit nginx during uvicorn's startup window and returned 502. The deployment trap immediately restored both the environment and backend source and returned the old service to HTTP 200. Journal evidence showed no code/configuration exception: systemd had marked the new service active before uvicorn began listening. The second attempt used bounded health-condition polling; backend health and real login then passed. This was a readiness race, not an application failure.

Final service state:

- `yuchen-backend.service`: active.
- nginx: configuration test PASS, reload PASS, active.
- Server-local root/API health: PASS.
- Public root/API health: HTTP 200 with `{"status":"ok"}`.
- Public login: HTTP 200, user `老板演示账号`, role `owner_admin`; token presence verified without printing or retaining it.

## Artifact verification

- Backend local/remote `config.py` SHA-256: `d647a00523568df1f137311803a02174a3161aa3ecf54a42bb1227699dc90d70`.
- Previous public `index.html` SHA-256: `717b5aad3cdb43167b0b7f19ba89142ca0ae5cfd946af4297d3fa3d1aea90cde`.
- Final local/remote/public `index.html` SHA-256: `e0bf02238e67298087b7000869e20177857398ccd0adcf8b2ec22f2102cd3090`.
- Local/remote frontend file count: 12 / 12.
- Local/remote deterministic dist manifest SHA-256: `49c0e0af7d8b831f8071af82b1bff6bdb194d92dffcbb69f60a2fceb3b9ecf75`.
- Public favicon, JavaScript, and CSS assets: HTTP 200.

## Intentional exposure

This deployment intentionally publishes the demo owner credentials in the frontend bundle and permits them in production. Anyone who can reach the HTTP site can sign in with `owner_admin` demo permissions. This is the user-approved public showcase mode, not a secure private production configuration. The backend default remains safe for all deployments that do not enable the explicit exception.
