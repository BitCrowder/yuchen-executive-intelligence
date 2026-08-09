# Public Demo Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the public production login page prefill `demo_owner / demo-password-change-me` and allow that explicitly configured demo account to authenticate without weakening the default security behavior of other deployments.

**Architecture:** Add a backend opt-in flag that narrowly bypasses the existing production demo-credential startup guard, while leaving the guard enabled by default. Add a frontend build-time public-demo configuration resolver and inject its complete credentials into the existing login form only when all required values are present. Deploy the backend flag/code and the opt-in frontend build only after backups, then verify a real public authenticated session.

**Tech Stack:** Python 3.11+, Pydantic, unittest/FastAPI tests, React 19, TypeScript, Vite, Vitest/jsdom, Playwright, systemd, nginx, rsync.

## Global Constraints

- Public demo mode is opt-in; all unspecified deployments retain blank login fields and the production demo-credential startup rejection.
- The public page retains the login form and requires a click on “进入系统”; it must not auto-login.
- Frontend prefill is all-or-nothing: missing username or password produces two blank fields.
- The password remains a masked input but is intentionally present in the public frontend bundle for this approved demo deployment.
- The current `owner_admin` permissions are unchanged.
- Back up the exact server environment and backend source before mutation; stop and restore if the backend fails to restart.
- Do not log or retain session tokens in commands, reports, JSON, screenshots, or test artifacts.

---

### Task 1: Add an explicit production demo-credential opt-in

**Files:**
- Create: `app/backend/tests/test_public_demo_config.py`
- Modify: `app/backend/app/core/config.py`
- Modify: `.env.example`
- Modify: `README.md`

**Interfaces:**
- Consumes: existing `Settings`, `DEMO_LOGIN_USERNAME`, and `DEMO_LOGIN_PASSWORD` from `app.core.config`.
- Produces: `_env_bool(name: str, default: bool = False) -> bool`, `Settings.allow_demo_credentials_in_production: bool`, and `validate_settings(candidate: Settings) -> Settings`.

- [ ] **Step 1: Write the failing backend configuration tests**

Create `app/backend/tests/test_public_demo_config.py`:

```python
import os
import unittest
from unittest.mock import patch

from app.core.config import (
    DEMO_LOGIN_PASSWORD,
    DEMO_LOGIN_USERNAME,
    Settings,
    _env_bool,
    validate_settings,
)


class PublicDemoConfigTest(unittest.TestCase):
    def production_settings(self, *, allow: bool) -> Settings:
        return Settings(
            app_env="production",
            login_username=DEMO_LOGIN_USERNAME,
            login_password=DEMO_LOGIN_PASSWORD,
            allow_demo_credentials_in_production=allow,
        )

    def test_production_rejects_demo_credentials_by_default(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "不允许使用示例登录凭据"):
            validate_settings(self.production_settings(allow=False))

    def test_explicit_production_opt_in_allows_demo_credentials(self) -> None:
        candidate = self.production_settings(allow=True)
        self.assertIs(validate_settings(candidate), candidate)

    def test_non_demo_production_credentials_do_not_require_opt_in(self) -> None:
        candidate = Settings(
            app_env="production",
            login_username="owner",
            login_password="private-production-password",
            allow_demo_credentials_in_production=False,
        )
        self.assertIs(validate_settings(candidate), candidate)

    def test_boolean_environment_parser_fails_closed(self) -> None:
        for raw, expected in [("true", True), ("1", True), ("yes", True), ("on", True), ("false", False), ("unexpected", False)]:
            with self.subTest(raw=raw), patch.dict(os.environ, {"APP_TEST_BOOLEAN": raw}):
                self.assertEqual(_env_bool("APP_TEST_BOOLEAN"), expected)


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```bash
cd app/backend
python -m unittest tests.test_public_demo_config -v
```

Expected: import failure because `_env_bool` and `validate_settings` do not exist and `Settings` has no opt-in field.

- [ ] **Step 3: Implement the minimal guarded opt-in**

Update `app/backend/app/core/config.py`:

```python
TRUE_ENV_VALUES = {"1", "true", "yes", "on"}


def _env_bool(name: str, default: bool = False) -> bool:
    value = _env(name)
    if value is None:
        return default
    return value.lower() in TRUE_ENV_VALUES
```

Add this field to `Settings`:

```python
    allow_demo_credentials_in_production: bool = Field(
        default_factory=lambda: _env_bool("APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION")
    )
```

Replace the module-level guard with:

```python
def validate_settings(candidate: Settings) -> Settings:
    if (
        candidate.is_production
        and candidate.uses_demo_credentials
        and not candidate.allow_demo_credentials_in_production
    ):
        raise RuntimeError(
            "APP_ENV=production 时不允许使用示例登录凭据。"
            "请设置独立登录凭据；仅公开演示部署可显式开启 "
            "APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true。"
        )
    return candidate


settings = validate_settings(Settings())
```

- [ ] **Step 4: Document the opt-in without changing defaults**

Add to `.env.example` after the login fields:

```dotenv
# 仅公开演示部署可开启。开启后生产环境允许使用上面的公开示例凭据。
APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=false
```

Update the README deployment warning to state that production still rejects demo credentials unless the operator deliberately enables `APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true`, and that doing so makes the owner account public.

- [ ] **Step 5: Run focused and full backend tests**

Run:

```bash
cd app/backend
python -m unittest tests.test_public_demo_config -v
python -m unittest discover -s tests -v
```

Expected: focused tests PASS; all backend tests PASS.

- [ ] **Step 6: Commit the backend boundary**

```bash
git add app/backend/app/core/config.py app/backend/tests/test_public_demo_config.py .env.example README.md
git commit -m "feat: allow explicit production demo login"
```

---

### Task 2: Prefill the login form only in complete public-demo builds

**Files:**
- Create: `app/frontend/src/features/auth/publicDemoLogin.ts`
- Create: `app/frontend/src/features/auth/publicDemoLogin.test.ts`
- Create: `app/frontend/src/features/auth/LoginView.dom.test.tsx`
- Modify: `app/frontend/src/App.tsx`
- Modify: `app/frontend/src/styles.css`
- Modify: `app/frontend/src/vite-env.d.ts`

**Interfaces:**
- Consumes: Vite `ImportMetaEnv` values `VITE_PUBLIC_DEMO_LOGIN_ENABLED`, `VITE_PUBLIC_DEMO_LOGIN_USERNAME`, and `VITE_PUBLIC_DEMO_LOGIN_PASSWORD`.
- Produces: `PublicDemoLoginDefaults`, `resolvePublicDemoLoginDefaults(env)`, exported `LoginView`, and optional `demoLogin` injection for real DOM tests.

- [ ] **Step 1: Write RED tests for all-or-nothing build configuration**

Create `app/frontend/src/features/auth/publicDemoLogin.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { resolvePublicDemoLoginDefaults } from "./publicDemoLogin";

describe("public demo login defaults", () => {
  it("returns complete credentials only for an explicitly enabled complete configuration", () => {
    expect(resolvePublicDemoLoginDefaults({
      VITE_PUBLIC_DEMO_LOGIN_ENABLED: "true",
      VITE_PUBLIC_DEMO_LOGIN_USERNAME: "demo_owner",
      VITE_PUBLIC_DEMO_LOGIN_PASSWORD: "demo-password-change-me",
    })).toEqual({ enabled: true, username: "demo_owner", password: "demo-password-change-me" });
  });

  it.each([
    {},
    { VITE_PUBLIC_DEMO_LOGIN_ENABLED: "false", VITE_PUBLIC_DEMO_LOGIN_USERNAME: "demo_owner", VITE_PUBLIC_DEMO_LOGIN_PASSWORD: "demo-password-change-me" },
    { VITE_PUBLIC_DEMO_LOGIN_ENABLED: "true", VITE_PUBLIC_DEMO_LOGIN_USERNAME: "demo_owner" },
    { VITE_PUBLIC_DEMO_LOGIN_ENABLED: "true", VITE_PUBLIC_DEMO_LOGIN_PASSWORD: "demo-password-change-me" },
  ])("fails closed with blank fields for %o", (env) => {
    expect(resolvePublicDemoLoginDefaults(env)).toEqual({ enabled: false, username: "", password: "" });
  });
});
```

- [ ] **Step 2: Run the focused resolver test and verify RED**

Run:

```bash
cd app/frontend
npx vitest run src/features/auth/publicDemoLogin.test.ts
```

Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the resolver**

Create `app/frontend/src/features/auth/publicDemoLogin.ts`:

```ts
export interface PublicDemoLoginEnvironment {
  VITE_PUBLIC_DEMO_LOGIN_ENABLED?: string;
  VITE_PUBLIC_DEMO_LOGIN_USERNAME?: string;
  VITE_PUBLIC_DEMO_LOGIN_PASSWORD?: string;
}

export interface PublicDemoLoginDefaults {
  enabled: boolean;
  username: string;
  password: string;
}

const enabledValues = new Set(["1", "true", "yes", "on"]);
const blankDefaults: PublicDemoLoginDefaults = { enabled: false, username: "", password: "" };

export function resolvePublicDemoLoginDefaults(env: PublicDemoLoginEnvironment): PublicDemoLoginDefaults {
  const enabled = enabledValues.has((env.VITE_PUBLIC_DEMO_LOGIN_ENABLED ?? "").trim().toLowerCase());
  const username = (env.VITE_PUBLIC_DEMO_LOGIN_USERNAME ?? "").trim();
  const password = env.VITE_PUBLIC_DEMO_LOGIN_PASSWORD ?? "";
  if (!enabled || !username || !password) return { ...blankDefaults };
  return { enabled: true, username, password };
}
```

- [ ] **Step 4: Write a RED real-DOM prefill and submit test**

Create `app/frontend/src/features/auth/LoginView.dom.test.tsx`:

```tsx
// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { LoginView } from "../../App";

describe("public demo LoginView", () => {
  it("prefills the approved credentials and submits them from the existing button", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onLogin = vi.fn().mockResolvedValue(undefined);

    act(() => root.render(<LoginView
      onLogin={onLogin}
      demoLogin={{ enabled: true, username: "demo_owner", password: "demo-password-change-me" }}
    />));

    const inputs = container.querySelectorAll<HTMLInputElement>("input");
    expect(inputs[0].value).toBe("demo_owner");
    expect(inputs[1].value).toBe("demo-password-change-me");
    expect(inputs[1].type).toBe("password");
    expect(container.textContent).toContain("公开演示账号已预填");

    await act(async () => {
      container.querySelector<HTMLFormElement>("form")!.dispatchEvent(new SubmitEvent("submit", { bubbles: true, cancelable: true }));
      await Promise.resolve();
    });
    expect(onLogin).toHaveBeenCalledWith({ username: "demo_owner", password: "demo-password-change-me" });

    act(() => root.unmount());
    container.remove();
  });
});
```

- [ ] **Step 5: Run the DOM test and verify RED**

Run:

```bash
npx vitest run src/features/auth/LoginView.dom.test.tsx
```

Expected: FAIL because `LoginView` is not exported and has no `demoLogin` prop.

- [ ] **Step 6: Wire the resolver into the existing login page**

In `app/frontend/src/App.tsx`, import the resolver and add a module default:

```ts
import { resolvePublicDemoLoginDefaults, type PublicDemoLoginDefaults } from "./features/auth/publicDemoLogin";

const publicDemoLoginDefaults = resolvePublicDemoLoginDefaults(import.meta.env);
```

Export the component and initialize state from the injected/default configuration:

```tsx
export function LoginView({
  onLogin,
  demoLogin = publicDemoLoginDefaults,
}: {
  onLogin: (credentials: LoginCredentials) => Promise<void>;
  demoLogin?: PublicDemoLoginDefaults;
}) {
  const [username, setUsername] = useState(demoLogin.username);
  const [password, setPassword] = useState(demoLogin.password);
```

Insert above the form:

```tsx
{demoLogin.enabled && (
  <p className="login-demo-note">
    <strong>公开演示</strong>
    账号密码已预填，点击“进入系统”即可体验完整功能。
  </p>
)}
```

Add to `app/frontend/src/vite-env.d.ts`:

```ts
interface ImportMetaEnv {
  readonly VITE_PUBLIC_DEMO_LOGIN_ENABLED?: string;
  readonly VITE_PUBLIC_DEMO_LOGIN_USERNAME?: string;
  readonly VITE_PUBLIC_DEMO_LOGIN_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
```

- [ ] **Step 7: Add restrained responsive styling**

Add to `app/frontend/src/styles.css` near the other login rules:

```css
.login-demo-note {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 12px 14px;
  border: 1px solid rgba(33, 93, 82, 0.2);
  border-radius: 12px;
  background: #f2f6f1;
  color: #52615a;
  font-size: 14px;
  line-height: 1.5;
}

.login-demo-note strong {
  flex: 0 0 auto;
  color: #174f46;
}
```

Within the existing phone login media query, set `.login-demo-note { align-items: flex-start; }` so the copy wraps without compressing the label.

- [ ] **Step 8: Run focused tests, full frontend tests, typecheck, and both build modes**

Run:

```bash
npx vitest run src/features/auth/publicDemoLogin.test.ts src/features/auth/LoginView.dom.test.tsx
npm test
npx tsc --noEmit
VITE_API_BASE_URL=/api npm run build
VITE_API_BASE_URL=/api \
VITE_PUBLIC_DEMO_LOGIN_ENABLED=true \
VITE_PUBLIC_DEMO_LOGIN_USERNAME=demo_owner \
VITE_PUBLIC_DEMO_LOGIN_PASSWORD=demo-password-change-me \
npm run build
```

Expected: focused and full tests PASS; TypeScript PASS; both blank-default and public-demo production builds PASS.

- [ ] **Step 9: Commit the frontend behavior**

```bash
git add app/frontend/src/App.tsx app/frontend/src/styles.css app/frontend/src/vite-env.d.ts app/frontend/src/features/auth
git commit -m "feat: prefill public demo login"
```

---

### Task 3: Add a production-styled browser regression

**Files:**
- Create: `app/frontend/browser/public-demo-login.pw.ts`
- Create: `app/frontend/playwright.public-demo-login.config.ts`
- Modify: `app/frontend/package.json`

**Interfaces:**
- Consumes: the compiled public-demo environment and existing `/api/auth/login` request contract.
- Produces: `npm run test:public-demo-login-browser` as the release gate for prefill, masked password, single-click submission, and phone/desktop layout containment.

- [ ] **Step 1: Write the browser test before adding its runner**

Create `app/frontend/browser/public-demo-login.pw.ts`:

```ts
import { expect, test } from "@playwright/test";

for (const viewport of [{ name: "phone", width: 390, height: 844 }, { name: "desktop", width: 1440, height: 900 }]) {
  test(`${viewport.name} public demo login is prefilled and submits once`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let loginBody: unknown = null;
    let loginCount = 0;
    await page.route("**/api/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "fixture" }) }));
    await page.route("**/api/auth/login", async (route) => {
      loginCount += 1;
      loginBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ token: "browser-demo-token", user: { name: "老板演示账号", role: "owner_admin", role_label: "老板 / 管理员" } }),
      });
    });

    await page.goto("/");
    const username = page.getByLabel("账号");
    const password = page.getByLabel("密码");
    await expect(username).toHaveValue("demo_owner");
    await expect(password).toHaveValue("demo-password-change-me");
    await expect(password).toHaveAttribute("type", "password");
    await expect(page.getByText("公开演示账号已预填")).toBeVisible();
    await expect(page.locator("html")).toHaveJSProperty("scrollWidth", viewport.width);

    await page.getByRole("button", { name: "进入系统" }).click();
    await expect.poll(() => loginCount).toBe(1);
    expect(loginBody).toEqual({ username: "demo_owner", password: "demo-password-change-me" });
  });
}
```

- [ ] **Step 2: Add the dedicated production-build Playwright configuration and package script**

Create `app/frontend/playwright.public-demo-login.config.ts`:

```ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  testMatch: "public-demo-login.pw.ts",
  use: { baseURL: "http://127.0.0.1:4184" },
  webServer: {
    command: "VITE_API_BASE_URL=/api VITE_PUBLIC_DEMO_LOGIN_ENABLED=true VITE_PUBLIC_DEMO_LOGIN_USERNAME=demo_owner VITE_PUBLIC_DEMO_LOGIN_PASSWORD=demo-password-change-me npm run build && npx vite preview --host 127.0.0.1 --port 4184",
    url: "http://127.0.0.1:4184",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
```

Add to `package.json` scripts:

```json
"test:public-demo-login-browser": "playwright test --config playwright.public-demo-login.config.ts"
```

- [ ] **Step 3: Run the browser test and correct only observed fixture/product failures**

Run:

```bash
npm run test:public-demo-login-browser
```

Expected: 2/2 PASS. The broad API route is registered first and the specific login route second so Playwright’s latest matching route handles login.

- [ ] **Step 4: Run the full frontend regression matrix**

Run:

```bash
npm test
npx tsc --noEmit
npm run test:public-demo-login-browser
npm run test:mobile-ai-browser
npm run test:mobile-focus-browser
npm run test:mobile-chart-occlusion-browser
npm run test:mobile-tour-browser
npm run test:mobile-interactions-browser
```

Expected: all suites PASS; no tracked file changes from test fixtures.

- [ ] **Step 5: Commit the browser gate**

```bash
git add app/frontend/browser/public-demo-login.pw.ts app/frontend/playwright.public-demo-login.config.ts app/frontend/package.json
git commit -m "test: cover public demo login flow"
```

---

### Task 4: Back up, deploy, and verify the public demo login

**Files:**
- Modify: `.superpowers/sdd/progress.md`
- Modify: `.superpowers/sdd/task-9-report.md`
- Create: `.superpowers/sdd/task-11-report.md`

**Interfaces:**
- Consumes: backend opt-in, public-demo frontend build, `yuchen-backend.service`, `/opt/yuchen-executive-intelligence/shared/.env`, and current release paths.
- Produces: a live public demo login, timestamped rollback artifacts, matching frontend hashes, authenticated public phone/desktop smoke evidence, and a release report without tokens.

- [ ] **Step 1: Run final local release gates and record the exact commit**

Run:

```bash
git status --short
git rev-parse HEAD
cd app/backend && python -m unittest discover -s tests -v
cd ../frontend && npm test && npx tsc --noEmit
VITE_API_BASE_URL=/api \
VITE_PUBLIC_DEMO_LOGIN_ENABLED=true \
VITE_PUBLIC_DEMO_LOGIN_USERNAME=demo_owner \
VITE_PUBLIC_DEMO_LOGIN_PASSWORD=demo-password-change-me \
npm run build
```

Expected: only pre-existing ignored/untracked verification output; all gates PASS; the final `dist` is the public-demo build.

- [ ] **Step 2: Perform read-only server preflight**

Over an interactive SSH session, verify without printing secret values:

```bash
systemctl show yuchen-backend.service -p WorkingDirectory -p EnvironmentFiles -p ExecStart --no-pager
systemctl is-active yuchen-backend.service
systemctl is-active nginx
curl -fsS http://127.0.0.1/api/health
readlink -f /opt/yuchen-executive-intelligence/current
```

Expected: backend/nginx active, health `{"status":"ok"}`, current release resolves to `/opt/yuchen-executive-intelligence/releases/20260807-102010` unless a newer release was deliberately installed.

- [ ] **Step 3: Create verified rollback artifacts before mutation**

On the server:

```bash
set -eu
stamp=$(date +%Y%m%d-%H%M%S)
backup_dir=/opt/yuchen-executive-intelligence/backups
mkdir -p "$backup_dir"
cp -a /opt/yuchen-executive-intelligence/shared/.env "$backup_dir/shared-env-$stamp"
tar -C /opt/yuchen-executive-intelligence/current/app/backend -czf "$backup_dir/backend-source-$stamp.tar.gz" app
tar -C /opt/yuchen-executive-intelligence/current/app/frontend/dist -czf "$backup_dir/frontend-dist-$stamp.tar.gz" .
test -s "$backup_dir/shared-env-$stamp"
tar -tzf "$backup_dir/backend-source-$stamp.tar.gz" >/dev/null
tar -tzf "$backup_dir/frontend-dist-$stamp.tar.gz" >/dev/null
printf '%s\n' "$stamp"
```

Record the timestamp and all three verified paths in the report.

- [ ] **Step 4: Deploy the backend code and explicitly configure public demo mode**

Sync only the reviewed backend configuration module:

```bash
rsync -az -e 'ssh -o ConnectTimeout=15 -o PreferredAuthentications=password -o PubkeyAuthentication=no' \
  app/backend/app/core/config.py \
  root@8.147.70.48:/opt/yuchen-executive-intelligence/current/app/backend/app/core/config.py
```

On the server, update `/opt/yuchen-executive-intelligence/shared/.env` with one value per key, preserving unrelated settings:

```dotenv
APP_ENV=production
APP_LOGIN_USERNAME=demo_owner
APP_LOGIN_PASSWORD=demo-password-change-me
APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION=true
```

Use this idempotent key-update command:

```bash
set -eu
env_file=/opt/yuchen-executive-intelligence/shared/.env
update_env_key() {
  key=$1
  value=$2
  if grep -q "^${key}=" "$env_file"; then
    sed -i "s|^${key}=.*|${key}=${value}|" "$env_file"
  else
    printf '%s=%s\n' "$key" "$value" >> "$env_file"
  fi
}
update_env_key APP_ENV production
update_env_key APP_LOGIN_USERNAME demo_owner
update_env_key APP_LOGIN_PASSWORD demo-password-change-me
update_env_key APP_ALLOW_DEMO_CREDENTIALS_IN_PRODUCTION true
chmod 600 "$env_file"
```

Then validate and restart:

```bash
cd /opt/yuchen-executive-intelligence/current/app/backend
/opt/yuchen-executive-intelligence/shared/venv/bin/python -m py_compile app/core/config.py
systemctl restart yuchen-backend.service
systemctl is-active yuchen-backend.service
curl -fsS http://127.0.0.1/api/health
```

If restart or health fails, restore the backed-up environment file and backend source archive, restart the service, confirm health, and stop deployment.

- [ ] **Step 5: Verify backend authentication before publishing the prefilled frontend**

Submit the approved credentials to the server-local endpoint and record only status plus non-secret user metadata:

```bash
curl -fsS -X POST http://127.0.0.1/api/auth/login \
  -H 'Content-Type: application/json' \
  --data '{"username":"demo_owner","password":"demo-password-change-me"}'
```

Expected: HTTP 200, user role `owner_admin`. Do not write the returned token to disk or report it.

- [ ] **Step 6: Deploy the final public-demo frontend build**

From `app/frontend`, confirm the public-demo build is the current `dist`, then sync:

```bash
rsync -az --delete \
  -e 'ssh -o ConnectTimeout=15 -o PreferredAuthentications=password -o PubkeyAuthentication=no' \
  dist/ \
  root@8.147.70.48:/opt/yuchen-executive-intelligence/current/app/frontend/dist/
```

On the server:

```bash
nginx -t
systemctl reload nginx
systemctl is-active nginx
curl -fsS http://127.0.0.1/ -o /dev/null
curl -fsS http://127.0.0.1/api/health
```

- [ ] **Step 7: Verify exact artifacts and real public authenticated behavior**

Verify local, remote, and public `index.html` SHA-256 values match; compare deterministic 12-file manifests as in Task 9. Then run a real browser at 390x844 and 1440x900:

1. Confirm username is `demo_owner`, password has a non-empty masked value, and the public-demo note is visible.
2. Click “进入系统” once.
3. Confirm the dashboard loads real API-backed demo data and the expected mobile/desktop navigation appears.
4. Confirm no horizontal overflow, console errors, page errors, or HTTP failures.
5. Log out and confirm the login form is prefilled again.
6. Retain screenshots only after login; do not retain a screenshot that visually exposes account fields.

- [ ] **Step 8: Write the release report and commit documentation**

Record test counts, commit hashes, backup paths, backend/nginx status, artifact hashes, and authenticated public smoke results in `.superpowers/sdd/task-11-report.md`; update Task 9 history and progress. Do not include session tokens or any non-demo secret.

```bash
git add -f .superpowers/sdd/task-11-report.md .superpowers/sdd/task-9-report.md .superpowers/sdd/progress.md
git diff --cached --check
git commit -m "docs: record public demo login deployment"
```

- [ ] **Step 9: Final branch handoff**

Run:

```bash
git status --short
git log -5 --oneline
```

Expected: tracked tree clean; only the pre-existing untracked `output/` verification directory may remain. Report the public URL, deployed product commit, backup paths, test/browser evidence, and the fact that the approved demo owner credentials are intentionally public.
