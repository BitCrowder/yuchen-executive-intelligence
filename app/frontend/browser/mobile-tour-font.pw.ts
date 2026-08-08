import { expect, test, type Page } from "@playwright/test";

const reportResponse = {
  summary: {
    reports_dir: "/fixtures", data_source_status: "ready", data_source_message: "fixture", discovered_files: 1, ignored_files: 0,
    ignored_by_reason: {}, total_files: 1, ok_files: 1, failed_files: 0, complete_files: 1, partial_files: 0,
    missing_period_files: 0, duplicate_periods: [], periods: ["2026-06"], first_period: "2026-06", latest_period: "2026-06",
    issue_counts: {}, scanned_at: "2026-08-08T00:00:00Z",
  }, reports: [],
};
const metric = { period_key: "2026-06", revenue: 9435000, profit_total: 1382000, cash: 16978000, inventory: 18600000, debt_ratio: .496, metric_confidence: .98, evidence: {} };
const overview = {
  latest_period: "2026-06", latest_metric: metric, period_metrics: [metric], report_coverage_note: null,
  kpis: [
    { key: "revenue", label: "本月营收", value: 9435000, unit: "万元", display_value: "943.5 万", helper: "利润表", status: "good", change_label: "+4.8%" },
    { key: "profit_total", label: "本月利润", value: 1382000, unit: "万元", display_value: "138.2 万", helper: "利润表", status: "neutral", change_label: null },
    { key: "cash", label: "现金余额", value: 16978000, unit: "万元", display_value: "1697.8 万", helper: "资产负债表", status: "neutral", change_label: null },
    { key: "debt_ratio", label: "负债率", value: .496, unit: "%", display_value: "49.6%", helper: "总负债 / 总资产", status: "warn", change_label: null },
  ], trends: [{
    key: "revenue", label: "营收", unit: "万元", points: [
      { period_key: "2025-11", value: null }, { period_key: "2025-12", value: 810 }, { period_key: "2026-01", value: 830 },
      { period_key: "2026-02", value: null }, { period_key: "2026-03", value: null }, { period_key: "2026-04", value: 900 },
      { period_key: "2026-05", value: 920 }, { period_key: "2026-06", value: null },
    ],
  }], risk_signals: [{ key: "inventory", level: "warning", title: "库存占用偏高", detail: "库存增长仍在占用现金。", evidence: "库存余额", action: "核对前五大库存科目" }],
  management_summary: ["毛利率改善带来缓冲。"], data_quality_summary: "数据完整",
};
const actionResponse = {
  period_key: "2026-06", summary: { total: 1, p0_count: 1, p1_count: 0, p2_count: 0, generated_at: "2026-08-08T00:00:00Z" },
  items: [{ id: "p0", period_key: "2026-06", priority: "P0", title: "复核现金回款", source: "risk", owner_suggestion: "财务负责人", due_label: "今日", evidence: "现金下降", next_action: "核对前五大回款", status: "suggested", owner: null, due_date: null, review_note: null, updated_at: null }],
};
const uploadResponse = {
  id: 71, period_key: "2026-06", file_name: "账户A报表.xlsx", stored_path: "/fixtures/account-a.xlsx", sha256: "fixture-a",
  review_status: "pending", read_status: "ok", is_complete: true, issue_count: 0, uploaded_by: "owner-A",
  uploaded_at: "2026-08-08T00:00:00Z", reviewed_by: null, reviewed_at: null,
};

async function mockProductionApis(
  page: Page,
  onActionCreate?: (payload: Record<string, unknown>) => void,
  overviewResponse: unknown = overview,
) {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/actions/items") && route.request().method() === "POST") {
      onActionCreate?.(route.request().postDataJSON() as Record<string, unknown>);
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(actionResponse.items[0]) });
      return;
    }
    const payload = path.endsWith("/auth/login")
      ? { token: "browser-token", user: { id: "owner", name: "浏览器老板", role: "owner_admin", role_label: "老板" } }
      : path.endsWith("/data-sources/reports") ? reportResponse
      : path.endsWith("/dashboard/overview") ? overviewResponse
      : path.endsWith("/metrics/periods") ? { summary: { total_periods: 1, complete_periods: 1, partial_periods: 0, failed_periods: 0, latest_period: "2026-06", required_metric_count: 4, catalog_count: 0 }, catalog: [], periods: [metric] }
      : path.endsWith("/metrics/snapshots") ? []
      : path.endsWith("/statement-tables/lens") ? { summary: { entity_name: "昱辰精密", total_rows: 0, total_periods: 1, years: [2026], periods: ["2026-06"], latest_period: "2026-06", profit_rows: 0, balance_rows: 0, scanned_at: "2026-08-08T00:00:00Z", notes: [] }, columns: [], rows: [] }
      : path.endsWith("/actions/center") ? actionResponse
      : path.endsWith("/ai/providers") ? []
      : path.endsWith("/settings/management") ? { targets: { annual_revenue_target: 1, annual_profit_target: 1, gross_margin_target: .2, expense_ratio_target: .1 }, safety: { cash_floor: 1, inventory_ceiling: 1, debt_ratio_ceiling: .6, current_ratio_floor: 1 }, updated_by: null, updated_at: null }
      : path.endsWith("/exports/audit") ? []
      : {};
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
}

async function mockAccountBoundaryApis(page: Page) {
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const username = path.endsWith("/auth/login") ? String(request.postDataJSON()?.username ?? "") : "";
    const account = username.endsWith("-b") || request.headers().authorization?.endsWith("-b") ? "B" : "A";
    const accountMetric = { ...metric, period_key: account === "A" ? "2026-06" : "2026-07", revenue: account === "A" ? 9435000 : 11200000 };
    const accountOverview = {
      ...overview,
      latest_period: accountMetric.period_key,
      latest_metric: accountMetric,
      period_metrics: [accountMetric],
      risk_signals: [{ ...overview.risk_signals[0], title: `账户${account}库存风险` }],
    };
    const accountActions = {
      ...actionResponse,
      period_key: accountMetric.period_key,
      items: [{ ...actionResponse.items[0], id: `action-${account}`, period_key: accountMetric.period_key, title: `账户${account}行动` }],
    };
    const accountUpload = {
      ...uploadResponse,
      id: account === "A" ? 71 : 72,
      period_key: accountMetric.period_key,
      file_name: `账户${account}报表.xlsx`,
      stored_path: `/fixtures/account-${account.toLowerCase()}.xlsx`,
      sha256: `fixture-${account.toLowerCase()}`,
      uploaded_by: `owner-${account}`,
    };
    const payload = path.endsWith("/auth/login")
      ? { token: `boundary-token-${account.toLowerCase()}`, user: { id: `owner-${account}`, name: `账户${account}老板`, role: "owner_admin", role_label: "老板" } }
      : path.endsWith("/data-sources/reports") ? { ...reportResponse, summary: { ...reportResponse.summary, latest_period: accountMetric.period_key, periods: [accountMetric.period_key] } }
      : path.endsWith("/dashboard/overview") ? accountOverview
      : path.endsWith("/metrics/periods") ? { summary: { total_periods: 1, complete_periods: 1, partial_periods: 0, failed_periods: 0, latest_period: accountMetric.period_key, required_metric_count: 4, catalog_count: 0 }, catalog: [], periods: [accountMetric] }
      : path.endsWith("/metrics/snapshots") ? []
      : path.endsWith("/statement-tables/lens") ? { summary: { entity_name: `账户${account}公司`, total_rows: 0, total_periods: 1, years: [2026], periods: [accountMetric.period_key], latest_period: accountMetric.period_key, profit_rows: 0, balance_rows: 0, scanned_at: "2026-08-08T00:00:00Z", notes: [] }, columns: [], rows: [] }
      : path.endsWith("/actions/center") ? accountActions
      : path.includes("/actions/items/") ? accountActions.items[0]
      : path.endsWith("/report-uploads") ? [accountUpload]
      : path.includes("/report-uploads/") ? accountUpload
      : path.endsWith("/ai/providers") ? []
      : path.endsWith("/settings/management") ? { targets: { annual_revenue_target: 1, annual_profit_target: 1, gross_margin_target: .2, expense_ratio_target: .1 }, safety: { cash_floor: 1, inventory_ceiling: 1, debt_ratio_ceiling: .6, current_ratio_floor: 1 }, updated_by: null, updated_at: null }
      : path.endsWith("/exports/audit") || path.endsWith("/audit/events") ? []
      : path.endsWith("/system/health") ? { status: "ok", checks: [] }
      : {};
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
  });
}

type AccountBoundaryDelayKind = "stream" | "action" | "text" | "blob";

async function installAccountBoundaryDelayFixture(page: Page, selectedKind: AccountBoundaryDelayKind) {
  await page.addInitScript((kind: AccountBoundaryDelayKind) => {
    const originalFetch = window.fetch.bind(window);
    const releases: Array<() => void> = [];
    const encoder = new TextEncoder();
    let streamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    let accountAActionReads = 0;
    let started = 0;
    let aborted = 0;
    let released = 0;
    let consumed = 0;
    let downloadClicks = 0;
    HTMLAnchorElement.prototype.click = function boundaryDownloadClick() {
      downloadClicks += 1;
    };

    const authHeader = (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      return headers.get("Authorization") ?? "";
    };
    const instrumentBodyRead = (response: Response) => {
      const readJson = response.json.bind(response);
      const readBlob = response.blob.bind(response);
      response.json = async () => {
        const payload = await readJson();
        consumed += 1;
        return payload;
      };
      response.blob = async () => {
        const payload = await readBlob();
        consumed += 1;
        return payload;
      };
      return response;
    };
    const delayResponse = (signal: AbortSignal | null | undefined, response: () => Response) => {
      started += 1;
      signal?.addEventListener("abort", () => { aborted += 1; }, { once: true });
      return new Promise<Response>((resolve) => releases.push(() => {
        released += 1;
        resolve(instrumentBodyRead(response()));
      }));
    };

    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = new URL(url).pathname;
      const isAccountA = authHeader(input, init).endsWith("-a");
      if (kind === "action" && isAccountA && path.endsWith("/actions/center")) {
        accountAActionReads += 1;
        if (accountAActionReads >= 3) {
          return delayResponse(init?.signal, () => new Response(JSON.stringify({
            period_key: "2026-06",
            summary: { total: 1, p0_count: 1, p1_count: 0, p2_count: 0, generated_at: "2026-08-08T00:00:00Z" },
            items: [{ id: "late-a", period_key: "2026-06", priority: "P0", title: "账户A迟到行动", source: "risk", owner_suggestion: "财务负责人", due_label: "今日", evidence: "账户A私密证据", next_action: "账户A私密动作", status: "suggested", owner: null, due_date: null, review_note: null, updated_at: null }],
          }), { status: 200, headers: { "Content-Type": "application/json" } }));
        }
      }
      if (kind === "blob" && isAccountA && path.endsWith("/exports/management-report/file")) {
        return delayResponse(init?.signal, () => new Response(new Blob(["late-a-pdf"]), {
          status: 200,
          headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=account-a.pdf" },
        }));
      }
      if (kind === "text" && isAccountA && path.endsWith("/exports/management-report")) {
        return delayResponse(init?.signal, () => new Response(JSON.stringify({
          file_name: "account-a.md", content: "account A private report", content_type: "text/markdown", audit_id: 41, generated_at: "2026-08-08T00:00:00Z",
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }
      if (kind === "stream" && isAccountA && path.endsWith("/ai/diagnosis/stream")) {
        started += 1;
        init?.signal?.addEventListener("abort", () => { aborted += 1; }, { once: true });
        return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
          start(controller) { streamController = controller; },
        }), { status: 200, headers: { "Content-Type": "text/event-stream" } }));
      }
      return originalFetch(input, init);
    };

    Object.assign(window, {
      __task10cBoundaryState() { return { kind, started, aborted, released, consumed, pending: started - released, downloadClicks }; },
      __task10cBoundaryRelease() {
        if (kind === "stream" && released < started) {
          released += 1;
          try {
            streamController?.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "delta", text: "账户A迟到私密片段" })}\n\n`));
            streamController?.close();
          } catch {
            // A browser may already have closed the intentionally stale stream.
          }
          return;
        }
        releases.splice(0).forEach((release) => release());
      },
    });
  }, selectedKind);
}

async function prepareAccountBoundaryScenario(page: Page, kind: AccountBoundaryDelayKind, desktop = true) {
  const consoleMessages: string[] = [];
  page.on("console", (message) => consoleMessages.push(message.text()));
  if (desktop) await page.setViewportSize({ width: 1440, height: 900 });
  await installAccountBoundaryDelayFixture(page, kind);
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockAccountBoundaryApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page, "account-a");
  return consoleMessages;
}

async function logoutFromMountedDesktopView(page: Page) {
  const logoutButton = page.getByRole("button", { name: "退出登录" });
  if (!(await logoutButton.isVisible())) await page.getByRole("button", { name: "展开系统操作" }).click();
  await logoutButton.click();
  await expect(page.getByPlaceholder("请输入账号")).toBeVisible();
}

async function settleBrowserFrames(page: Page) {
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

function expectNoBoundarySecrets(consoleMessages: string[]) {
  expect(consoleMessages.join("\n")).not.toContain("boundary-token");
  expect(consoleMessages.join("\n")).not.toContain("fixture-password");
}

type MutationChainKind = "rescan" | "snapshot" | "register-upload" | "file-upload" | "activate-upload";

async function installMutationChainFixture(page: Page, selectedKind: MutationChainKind) {
  await page.addInitScript((kind: MutationChainKind) => {
    const originalFetch = window.fetch.bind(window);
    let releaseMutation: (() => void) | null = null;
    let started = 0;
    let aborted = 0;
    let released = 0;
    let consumed = 0;
    let snapshotRefreshCompleted = false;
    const followUps: Array<{ path: string; account: "A" | "B" | "none" }> = [];
    const accountFor = (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      const authorization = headers.get("Authorization") ?? "";
      return authorization.endsWith("-a") ? "A" : authorization.endsWith("-b") ? "B" : "none";
    };
    const isFollowUpPath = (path: string) => kind === "rescan"
      ? ["/dashboard/overview", "/metrics/periods", "/metrics/snapshots", "/statement-tables/lens", "/actions/center"].some((suffix) => path.endsWith(suffix))
      : kind === "snapshot"
        ? ["/dashboard/overview", "/metrics/snapshots/latest", "/metrics/snapshots"].some((suffix) => path.endsWith(suffix))
        : path.endsWith("/report-uploads");
    const heldResponse = (signal: AbortSignal | null | undefined, payload: unknown) => {
      started += 1;
      signal?.addEventListener("abort", () => { aborted += 1; }, { once: true });
      return new Promise<Response>((resolve) => {
        releaseMutation = () => {
          released += 1;
          const response = new Response(JSON.stringify(payload), { status: 200, headers: { "Content-Type": "application/json" } });
          const readJson = response.json.bind(response);
          response.json = async () => {
            const result = await readJson();
            consumed += 1;
            return result;
          };
          resolve(response);
        };
      });
    };
    const reportPayload = {
      summary: {
        reports_dir: "/fixtures/account-a-stale", data_source_status: "ready", data_source_message: "stale A", discovered_files: 0, ignored_files: 0,
        ignored_by_reason: {}, total_files: 0, ok_files: 0, failed_files: 0, complete_files: 0, partial_files: 0, missing_period_files: 0,
        duplicate_periods: [], periods: ["2026-06"], first_period: "2026-06", latest_period: "2026-06", issue_counts: {}, scanned_at: "2026-08-08T00:00:00Z",
      },
      reports: [],
    };
    const uploadPayload = {
      id: 91, period_key: "2026-06", file_name: "账户A迟到上传.xlsx", stored_path: "/fixtures/account-a-late.xlsx", sha256: "late-a",
      review_status: kind === "activate-upload" ? "effective" : "pending", read_status: "ok", is_complete: true, issue_count: 0,
      uploaded_by: "owner-A", uploaded_at: "2026-08-08T00:00:00Z", reviewed_by: null, reviewed_at: null,
    };

    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      const path = new URL(url).pathname;
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      const account = accountFor(input, init);
      if (released && method === "GET" && isFollowUpPath(path)) followUps.push({ path, account });
      if (kind === "rescan" && account === "A" && method === "POST" && path.endsWith("/metrics/snapshots/refresh")) {
        return originalFetch(input, init).then((response) => {
          snapshotRefreshCompleted = true;
          return response;
        });
      }
      if (kind === "rescan" && snapshotRefreshCompleted && account === "A" && method === "GET" && path.endsWith("/dashboard/overview")) {
        return originalFetch(input, init).then(async (response) => {
          const payload = await response.json();
          return new Response(JSON.stringify({
            ...payload,
            latest_metric: { ...payload.latest_metric, inventory: 77770000 },
            risk_signals: [{ ...payload.risk_signals[0], title: "快照刷新唯一标记", detail: "仅由新快照跟进读取发布。" }],
          }), { status: response.status, headers: { "Content-Type": "application/json" } });
        });
      }
      if (account === "A" && method === "POST") {
        if (kind === "rescan" && path.endsWith("/reports/rescan")) return heldResponse(init?.signal, reportPayload);
        if (kind === "snapshot" && path.endsWith("/metrics/snapshots/refresh")) {
          return heldResponse(init?.signal, { id: 81, latest_period: "2026-06", total_periods: 1, complete_periods: 1, partial_periods: 0, failed_periods: 0, generated_at: "2026-08-08T00:00:00Z" });
        }
        if (kind === "register-upload" && path.endsWith("/report-uploads/register")) return heldResponse(init?.signal, uploadPayload);
        if (kind === "file-upload" && path.endsWith("/report-uploads/upload")) return heldResponse(init?.signal, uploadPayload);
        if (kind === "activate-upload" && /\/report-uploads\/\d+\/activate$/.test(path)) return heldResponse(init?.signal, uploadPayload);
      }
      return originalFetch(input, init);
    };
    Object.assign(window, {
      __task10dMutationState: () => ({ kind, started, aborted, released, consumed, pending: started - released, followUps: [...followUps] }),
      __task10dMutationRelease: () => releaseMutation?.(),
    });
  }, selectedKind);
}

async function prepareMutationChainScenario(page: Page, kind: MutationChainKind) {
  const consoleMessages: string[] = [];
  page.on("console", (message) => consoleMessages.push(message.text()));
  await page.setViewportSize({ width: 1440, height: 900 });
  await installMutationChainFixture(page, kind);
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockAccountBoundaryApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page, "account-a");
  return consoleMessages;
}

async function login(page: Page, username = "demo_owner") {
  await page.getByPlaceholder("请输入账号").fill(username);
  await page.getByPlaceholder("请输入密码").fill("fixture-password");
  await page.getByRole("button", { name: "进入系统" }).click();
}

async function readSpotlightGeometry(page: Page, target: string) {
  return page.locator(".product-tour-spotlight").evaluate((spotlight, targetName) => {
    const targetNode = document.querySelector<HTMLElement>(`[data-tour="${targetName}"]`);
    if (!targetNode) return null;
    const spotlightRect = spotlight.getBoundingClientRect();
    const targetRect = targetNode.getBoundingClientRect();
    return {
      covers: spotlightRect.top <= targetRect.top
        && spotlightRect.left <= targetRect.left
        && spotlightRect.right >= targetRect.right
        && spotlightRect.bottom >= targetRect.bottom,
      spotlight: [spotlightRect.top, spotlightRect.left, spotlightRect.width, spotlightRect.height],
      target: [targetRect.top, targetRect.left, targetRect.width, targetRect.height],
    };
  }, target);
}

async function expectSpotlightCoversStableTarget(page: Page, target: string) {
  await expect.poll(async () => {
    const first = await readSpotlightGeometry(page, target);
    await page.waitForTimeout(250);
    const second = await readSpotlightGeometry(page, target);
    if (!first?.covers || !second?.covers) return false;
    return [...first.spotlight, ...first.target].every((value, index) => {
      const next = [...second.spotlight, ...second.target][index];
      return Math.abs(value - next) < 0.25;
    });
  }).toBe(true);
}

test("real App opens, completes, and reopens the production mobile tour", async ({ page }) => {
  const fontRequests: string[] = [];
  page.on("request", (request) => { if (/fonts\.(googleapis|gstatic)\.com/i.test(request.url())) fontRequests.push(request.url()); });
  await page.addInitScript(() => localStorage.removeItem("yuchen-onboarding-seen"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);

  const expected = [
    ["先看本月经营判断", "mobile-dashboard-summary", ".mobile-dashboard"],
    ["展开经营分析", "mobile-nav-analytics", ".mobile-analytics"],
    ["跟进负责人动作", "mobile-nav-action-center", ".mobile-action-page"],
    ["核对数据证据", "mobile-data-center", ".mobile-secondary-page .data-center-tabs"],
    ["追问经营助手", "mobile-nav-ai-diagnosis", ".ai-chat-shell.mobile"],
    ["更多管理功能", "mobile-more", ".ai-chat-shell.mobile"],
  ] as const;
  for (const [title, target, productionPage] of expected) {
    await expect(page.locator("#product-tour-title")).toHaveText(title);
    await expect(page.locator(productionPage)).toBeVisible();
    await expect(page.locator(`[data-tour="${target}"]`)).toBeVisible();
    await expectSpotlightCoversStableTarget(page, target);
    if (target === "mobile-dashboard-summary") {
      const targetNode = page.locator(`[data-tour="${target}"]`);
      const originalMinHeight = await targetNode.evaluate((node) => (node as HTMLElement).style.minHeight);
      await targetNode.evaluate((node) => {
        const element = node as HTMLElement;
        element.style.minHeight = `${element.getBoundingClientRect().height + 24}px`;
      });
      await expectSpotlightCoversStableTarget(page, target);
      await targetNode.evaluate((node, minHeight) => { (node as HTMLElement).style.minHeight = minHeight; }, originalMinHeight);
      await expectSpotlightCoversStableTarget(page, target);
    }
    await page.getByRole("button", { name: title === "更多管理功能" ? "完成" : "下一步" }).click();
  }
  await expect(page.locator(".product-tour")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("yuchen-onboarding-seen"))).toBe("1");

  await page.getByRole("button", { name: "打开更多功能" }).click();
  await page.locator(".mobile-more-row").filter({ hasText: "帮助" }).click();
  await expect(page.locator("#product-tour-title")).toHaveText("先看本月经营判断");
  await expect(page.locator(".mobile-dashboard")).toBeVisible();
  await expectSpotlightCoversStableTarget(page, "mobile-dashboard-summary");
  await expect.poll(() => page.evaluate(() => document.querySelector(".product-tour")?.contains(document.activeElement) ?? false)).toBe(true);
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => page.evaluate(() => document.querySelector(".product-tour")?.contains(document.activeElement) ?? false)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator(".product-tour")).toHaveCount(0);
  await expect(page.locator("#root")).not.toHaveAttribute("inert", "");
  expect(fontRequests).toEqual([]);
});

test("real desktop App keeps sidebar/content geometry and makes no external font request", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const externalFonts: string[] = [];
  page.on("request", (request) => { if (/fonts\.(googleapis|gstatic)\.com/i.test(request.url())) externalFonts.push(request.url()); });
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await expect(page.locator(".app-frame .sidebar")).toBeVisible();
  await expect(page.locator(".content-shell .dashboard-home")).toBeVisible();
  await expect(page.locator(".mobile-app-shell")).toHaveCount(0);
  const [sidebar, content] = await Promise.all([page.locator(".sidebar").boundingBox(), page.locator(".content-shell").boundingBox()]);
  expect(sidebar).not.toBeNull();
  expect(content).not.toBeNull();
  expect(sidebar!.width).toBeGreaterThan(240);
  expect(content!.x).toBeGreaterThanOrEqual(sidebar!.x + sidebar!.width - 1);
  expect(content!.width).toBeGreaterThan(sidebar!.width);
  expect(externalFonts).toEqual([]);
  expect(await page.locator("body").evaluate((node) => getComputedStyle(node).fontFamily)).not.toMatch(/Sora|Literata/);
});

test("mobile action form exposes persistent labels and announced linked validation", async ({ page }) => {
  let submittedPayload: Record<string, unknown> | null = null;
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page, (payload) => { submittedPayload = payload; });
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "行动", exact: true }).click();
  await page.getByRole("button", { name: "新增行动项" }).click();

  const form = page.locator(".manual-action-form");
  await expect(form.getByLabel("行动标题")).toBeVisible();
  await expect(form.getByLabel("优先级")).toBeVisible();
  await expect(form.getByLabel("负责人")).toBeVisible();
  await expect(form.getByLabel("截止日期")).toHaveAttribute("type", "date");
  await expect(form.getByLabel("行动证据")).toBeVisible();
  await expect(form.getByLabel("下一步动作")).toBeVisible();

  await form.getByRole("button", { name: "保存行动项" }).click();
  await expect(form.getByRole("alert")).toContainText("请检查 3 个必填项");
  await expect(form.getByLabel("行动标题")).toBeFocused();
  await expect(form.getByLabel("行动标题")).toHaveAttribute("aria-describedby", /manual-action-title-error/);
  await expect(form.getByLabel("行动证据")).toHaveAttribute("aria-invalid", "true");

  await form.getByLabel("行动标题").fill("复盘现金回款");
  await form.getByRole("button", { name: "保存行动项" }).click();
  await expect(form.getByLabel("行动证据")).toBeFocused();
  await form.getByLabel("负责人").fill("财务负责人");
  await form.getByLabel("截止日期").fill("2026-08-12");
  await form.getByLabel("行动证据").fill("现金余额连续下降");
  await form.getByLabel("下一步动作").fill("核对前五大逾期应收");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await form.getByRole("button", { name: "保存行动项" }).click();

  await expect(page.getByText("人工行动项已创建，并进入行动中心跟进队列。")).toBeVisible();
  expect(submittedPayload).toEqual({
    title: "复盘现金回款",
    period_key: "2026-06",
    priority: "P1",
    owner: "财务负责人",
    due_date: "2026-08-12",
    evidence: "现金余额连续下降",
    next_action: "核对前五大逾期应收",
  });
});

test("logout isolates production AI conversation, draft, and page-memory BYOK before account B", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "AI", exact: true }).click();

  await page.evaluate(async () => {
    const api = await import("/src/api.ts");
    api.setAiRuntimeConfig({
      provider: "openai",
      model: "account-a-model",
      api_key: "x".repeat(24),
      wire_api: "chat_completions",
      timeout_seconds: 30,
    });
  });
  await page.locator(".quick-prompts button").first().click();
  await page.locator(".chat-composer textarea").fill("account-a-draft");
  await expect(page.locator(".chat-row.user")).toHaveCount(1);

  await page.getByRole("button", { name: "打开更多功能" }).click();
  await page.locator(".mobile-more-row").filter({ hasText: "退出登录" }).click();
  await page.getByPlaceholder("请输入账号").fill("account-b");
  await page.getByPlaceholder("请输入密码").fill("fixture-password-b");
  await page.getByRole("button", { name: "进入系统" }).click();
  await page.getByRole("button", { name: "AI", exact: true }).click();

  await expect(page.locator(".chat-row.user")).toHaveCount(0);
  await expect(page.locator(".chat-composer textarea")).toHaveValue("");
  expect(await page.evaluate(async () => {
    const api = await import("/src/api.ts");
    return api.getAiRuntimeConfigSummary() === null;
  })).toBe(true);
  await expect(page.locator(".ai-config-dialog")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("account-a-draft");
});

test("logout aborts a pending account A stream while the real AI view remains mounted", async ({ page }) => {
  const consoleMessages = await prepareAccountBoundaryScenario(page, "stream");
  await page.getByRole("button", { name: "AI 分析师" }).click();
  await page.evaluate(async () => {
    const api = await import("/src/api.ts");
    api.setAiRuntimeConfig({ provider: "openai", model: "account-a-model", api_key: "x".repeat(24), wire_api: "chat_completions", timeout_seconds: 30 });
  });
  await page.locator(".quick-prompts button").first().click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".ai-chat-main")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  await page.evaluate(() => (window as any).__task10cBoundaryRelease());
  await settleBrowserFrames(page);
  await page.getByRole("button", { name: "AI 分析师" }).click();

  await expect(page.locator(".chat-row.user")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText("账户A迟到私密片段");
  expect(await page.evaluate(async () => {
    const api = await import("/src/api.ts");
    return api.getAiRuntimeConfigSummary() === null;
  })).toBe(true);
  expectNoBoundarySecrets(consoleMessages);
});

test("mobile logout aborts account A action refresh while Action Center remains mounted", async ({ page }) => {
  const consoleMessages = await prepareAccountBoundaryScenario(page, "action", false);
  await page.getByRole("button", { name: "行动", exact: true }).click();
  await expect(page.getByRole("heading", { name: "账户A行动", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "跟进中" }).first().click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".mobile-action-page")).toBeVisible();

  await page.getByRole("button", { name: "打开更多功能" }).click();
  await expect(page.locator(".mobile-action-page")).toBeVisible();
  await page.locator(".mobile-more-row").filter({ hasText: "退出登录" }).click();
  await expect(page.getByPlaceholder("请输入账号")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.locator(".mobile-dashboard")).toContainText("账户B行动");
  await page.evaluate(() => (window as any).__task10cBoundaryRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  await expect(page.locator(".mobile-dashboard")).toContainText("账户B行动");
  await expect(page.locator("body")).not.toContainText("账户A迟到行动");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A Markdown export while Dashboard remains mounted", async ({ page }) => {
  const consoleMessages = await prepareAccountBoundaryScenario(page, "text");
  await page.getByRole("button", { name: "导出经营会报告" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState())).toMatchObject({ started: 1, aborted: 0, pending: 1, downloadClicks: 0 });
  await expect(page.locator(".dashboard-home")).toBeVisible();
  await expect(page.getByRole("button", { name: "生成中" })).toBeDisabled();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  await page.evaluate(() => (window as any).__task10cBoundaryRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().downloadClicks)).toBe(0);
  await expect(page.locator("body")).not.toContainText("account A private report");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A PDF export while Settings remains mounted", async ({ page }) => {
  const consoleMessages = await prepareAccountBoundaryScenario(page, "blob");
  await page.getByRole("button", { name: "系统管理" }).click();
  await page.getByRole("button", { name: "PDF" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState())).toMatchObject({ started: 1, aborted: 0, pending: 1, downloadClicks: 0 });
  await expect(page.locator(".settings-page")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  await page.evaluate(() => (window as any).__task10cBoundaryRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  await expect.poll(() => page.evaluate(() => (window as any).__task10cBoundaryState().downloadClicks)).toBe(0);
  await expect(page.locator("body")).not.toContainText("account-a.pdf");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A rescan before any follow-up read can use account B", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "rescan");
  const rescanButton = page.getByRole("button", { name: "重新扫描报表目录" });
  if (!(await rescanButton.isVisible())) await page.getByRole("button", { name: "展开系统操作" }).click();
  await rescanButton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".dashboard-home")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A snapshot refresh before any follow-up read can use account B", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "snapshot");
  const snapshotButton = page.getByRole("button", { name: "刷新指标快照" });
  if (!(await snapshotButton.isVisible())) await page.getByRole("button", { name: "展开系统操作" }).click();
  await snapshotButton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".dashboard-home")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await login(page, "account-b");
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.getByText("账户B库存风险").first()).toBeVisible();
  expectNoBoundarySecrets(consoleMessages);
});

test("a newer snapshot refresh supersedes an older rescan before stale follow-up reads", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "rescan");
  const rescanButton = page.getByRole("button", { name: "重新扫描报表目录" });
  const snapshotButton = page.getByRole("button", { name: "刷新指标快照" });
  if (!(await rescanButton.isVisible())) await page.getByRole("button", { name: "展开系统操作" }).click();

  await rescanButton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await snapshotButton.click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await expect(page.locator(".dashboard-home")).toContainText("快照刷新唯一标记");
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.locator(".dashboard-home")).toContainText("快照刷新唯一标记");
  await expect(page.locator(".dashboard-home")).not.toContainText("stale A");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A path registration before its upload-list follow-up", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "register-upload");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户A报表.xlsx")).toBeVisible();
  await page.getByLabel("报表文件路径").fill("/fixtures/account-a-private.xlsx");
  await page.getByRole("button", { name: "登记报表" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".settings-page")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await login(page, "account-b");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户B报表.xlsx")).toBeVisible();
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.locator(".settings-page")).not.toContainText("账户A迟到上传.xlsx");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A file upload before its upload-list follow-up", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "file-upload");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户A报表.xlsx")).toBeVisible();
  await page.locator('.upload-dropzone input[type="file"]').setInputFiles({ name: "account-a-private.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("fixture") });
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".settings-page")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await login(page, "account-b");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户B报表.xlsx")).toBeVisible();
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.locator(".settings-page")).not.toContainText("账户A迟到上传.xlsx");
  expectNoBoundarySecrets(consoleMessages);
});

test("logout aborts account A activation before its upload-list follow-up", async ({ page }) => {
  const consoleMessages = await prepareMutationChainScenario(page, "activate-upload");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户A报表.xlsx")).toBeVisible();
  await page.getByRole("button", { name: "设为生效" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState())).toMatchObject({ started: 1, aborted: 0, pending: 1 });
  await expect(page.locator(".settings-page")).toBeVisible();

  await logoutFromMountedDesktopView(page);
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().aborted)).toBe(1);
  await login(page, "account-b");
  await page.getByRole("button", { name: "系统管理" }).click();
  await expect(page.getByText("账户B报表.xlsx")).toBeVisible();
  await page.evaluate(() => (window as any).__task10dMutationRelease());
  await expect.poll(() => page.evaluate(() => (window as any).__task10dMutationState().consumed)).toBe(1);
  await settleBrowserFrames(page);

  expect(await page.evaluate(() => (window as any).__task10dMutationState().followUps)).toEqual([]);
  await expect(page.locator(".settings-page")).not.toContainText("账户A迟到上传.xlsx");
  expectNoBoundarySecrets(consoleMessages);
});

test("production tour traps keyboard focus, inerts the app, and keeps the close target 44px", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("yuchen-onboarding-seen"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);

  const dialog = page.locator(".product-tour");
  await expect(dialog).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector(".product-tour")?.contains(document.activeElement) ?? false)).toBe(true);
  await expect(page.locator("#root")).toHaveAttribute("inert", "");
  const closeSize = await dialog.getByRole("button", { name: "关闭导引" }).evaluate((node) => {
    const rect = node.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  expect(closeSize.width).toBeGreaterThanOrEqual(44);
  expect(closeSize.height).toBeGreaterThanOrEqual(44);

  await dialog.getByRole("button", { name: "下一步" }).focus();
  await page.keyboard.press("Tab");
  await expect.poll(() => page.evaluate(() => document.querySelector(".product-tour")?.contains(document.activeElement) ?? false)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator("#root")).not.toHaveAttribute("inert", "");
});

test("production tour reports a missing target without a fabricated spotlight", async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem("yuchen-onboarding-seen"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await expect(page.locator(".product-tour-spotlight")).toBeVisible();
  await page.locator('[data-tour="mobile-dashboard-summary"]').evaluate((node) => node.remove());
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));

  await expect(page.getByRole("heading", { name: "暂时找不到导引目标" })).toBeVisible();
  await expect(page.locator(".product-tour-spotlight")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "重试定位导引目标" })).toBeVisible();
});

test("production chart retains missing-period spacing and exposes only observations", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "分析" }).click();

  await expect(page.locator(".mini-chart-line")).toHaveCount(2);
  await expect(page.locator(".mini-chart-area")).toHaveCount(2);
  await expect(page.locator(".mini-chart-keyboard-point")).toHaveCount(4);
  await expect(page.locator(".mini-chart-gap-summary")).toContainText("缺失 4 期");
  const xCoordinates = await page.locator(".mini-chart circle:not(.active-ring)").evaluateAll((nodes) => nodes.map((node) => Number(node.getAttribute("cx"))));
  expect(xCoordinates[0]).toBeGreaterThan(28);
  expect(xCoordinates[xCoordinates.length - 1]).toBeLessThan(342);
});

test("production trend chart exposes a labelled interactive group with focusable point buttons", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "分析" }).click();

  const chartGroup = page.getByRole("group", { name: /可交互趋势折线/ }).first();
  await expect(chartGroup).toBeVisible();
  await expect(chartGroup.locator('[role="img"]')).toHaveCount(0);
  const point = chartGroup.getByRole("button", { name: "2025-12 810.0万" });
  await point.focus();
  await expect(point).toBeFocused();
});

test("production chart AI stays disabled when the latest period has metadata only", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let diagnosisRequests = 0;
  const metadataOnlyMetric = {
    ...metric,
    revenue: null,
    profit_total: null,
    cash: null,
    inventory: null,
    debt_ratio: null,
  };
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page, undefined, {
    ...overview,
    latest_metric: metadataOnlyMetric,
    period_metrics: [metadataOnlyMetric],
  });
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/ai/diagnosis")) diagnosisRequests += 1;
  });
  await page.goto("/browser/mobile-tour.html");
  await login(page);

  const chartAiButtons = page.locator(".panorama-panel .chart-card button", { hasText: "AI 追问" });
  await expect(chartAiButtons.first()).toBeDisabled();
  await expect(page.locator(".panorama-panel")).toContainText("最新期间暂无可用于 AI 解读的经营指标");
  expect(diagnosisRequests).toBe(0);
});

test("production AI context renders inventory-only data and keeps asking available", async ({ page }) => {
  const inventoryOnlyMetric = {
    ...metric,
    revenue: null,
    profit_total: null,
    cash: null,
    debt_ratio: null,
    inventory: 18600000,
  };
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page, undefined, {
    ...overview,
    latest_metric: inventoryOnlyMetric,
    period_metrics: [inventoryOnlyMetric],
  });
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "AI", exact: true }).click();

  await expect(page.locator(".quick-prompts button").first()).toBeEnabled();
  await page.getByRole("button", { name: "打开经营上下文" }).click();
  const contextSheet = page.locator(".mobile-ai-sheet").filter({ hasText: "本轮经营上下文" });
  await expect(contextSheet.locator(".context-metric-grid > *")).toHaveCount(1);
  await expect(contextSheet).toContainText("库存");
  await expect(contextSheet).not.toContainText("暂无可用经营上下文");
});

test("production AI context rejects inventory metrics without a latest period", async ({ page }) => {
  const inventoryWithoutPeriod = {
    ...metric,
    revenue: null,
    profit_total: null,
    cash: null,
    debt_ratio: null,
    inventory: 18600000,
  };
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page, undefined, {
    ...overview,
    latest_period: null,
    latest_metric: inventoryWithoutPeriod,
    period_metrics: [inventoryWithoutPeriod],
  });
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.getByRole("button", { name: "AI", exact: true }).click();

  await expect(page.locator(".mobile-context-toast")).toContainText("暂无可用经营上下文");
  await expect(page.locator(".mobile-context-toast")).not.toContainText("已接入本月经营上下文");
  await expect(page.locator(".quick-prompts button").first()).toBeDisabled();
  await page.getByRole("button", { name: "打开经营上下文" }).click();
  const contextSheet = page.locator(".mobile-ai-sheet").filter({ hasText: "本轮经营上下文" });
  await expect(contextSheet.locator(".context-metric-grid > *")).toHaveCount(0);
  await expect(contextSheet).toContainText("暂无可用经营上下文");
  await expect(contextSheet).not.toContainText("库存");
});

test("production chart AI keeps the second request loading when the first request settles late", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    const releases: Array<() => void> = [];
    let started = 0;
    let aborted = 0;
    let consumed = 0;
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!new URL(url).pathname.endsWith("/api/ai/diagnosis")) return originalFetch(input, init);
      const requestNumber = ++started;
      init?.signal?.addEventListener("abort", () => { aborted += 1; }, { once: true });
      return new Promise<Response>((resolve) => releases.push(() => {
        const response = new Response(JSON.stringify({
          mode: "external_model", provider: "openai", model: "fixture-model", period_key: "2026-06",
          conclusion: `第 ${requestNumber} 个图表解读`, confidence: 0.9, evidence: [], actions: ["继续观察"], gaps: [], raw_text: null,
        }), { status: 200, headers: { "Content-Type": "application/json" } });
        const readJson = response.json.bind(response);
        response.json = async () => {
          const payload = await readJson();
          consumed += 1;
          return payload;
        };
        resolve(response);
      }));
    };
    Object.assign(window, {
      __task10cInsightState: () => ({ started, aborted, consumed }),
      __task10cInsightRelease: (index: number) => releases[index]?.(),
    });
  });
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.evaluate(async () => {
    const api = await import("/src/api.ts");
    api.setAiRuntimeConfig({ provider: "openai", model: "fixture-model", api_key: "x".repeat(24), wire_api: "chat_completions", timeout_seconds: 30 });
  });

  const chartAiButtons = page.locator(".panorama-panel .chart-card button", { hasText: "AI 追问" });
  await chartAiButtons.nth(0).click();
  await chartAiButtons.nth(1).click();
  await expect.poll(() => page.evaluate(() => (window as any).__task10cInsightState())).toMatchObject({ started: 2, aborted: 1 });
  await page.evaluate(() => (window as any).__task10cInsightRelease(0));
  await expect.poll(() => page.evaluate(() => (window as any).__task10cInsightState().consumed)).toBe(1);
  await expect(page.locator(".chart-insight-panel .inline-loading")).toBeVisible();

  await page.evaluate(() => (window as any).__task10cInsightRelease(1));
  await expect(page.locator(".chart-insight-panel")).toContainText("第 2 个图表解读");
  await expect(page.locator(".chart-insight-panel .inline-loading")).toHaveCount(0);
});

test("production composer ignores IME Enter and submits after compositionend", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.evaluate(async () => {
    const runtime = await import("/src/features/ai/useAiRuntimeConfig.ts");
    runtime.acceptLocalRules();
  });
  await page.getByRole("button", { name: "AI", exact: true }).click();
  const composer = page.locator(".chat-composer textarea");
  await composer.fill("检查本月利润");
  await composer.dispatchEvent("compositionstart");
  await composer.dispatchEvent("keydown", { key: "Enter", code: "Enter", isComposing: true });
  await expect(page.locator(".chat-row.user")).toHaveCount(0);
  await composer.dispatchEvent("compositionend");
  await composer.press("Enter");
  await expect(page.locator(".chat-row.user")).toHaveCount(1);
});

test("production stream fixture aborts and finalizes the old conversation on switch and reset", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    const encoder = new TextEncoder();
    let activeController: ReadableStreamDefaultController<Uint8Array> | null = null;
    let active = false;
    let aborted = 0;
    Object.assign(window, {
      __task10cStreamEmit(text: string) {
        if (!active || !activeController) return;
        try {
          activeController.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "delta", text })}\n\n`));
        } catch {
          // An aborted stream intentionally rejects late fixture chunks.
        }
      },
      __task10cStreamAborted() { return aborted; },
    });
    window.fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.includes("/api/ai/diagnosis/stream")) return originalFetch(input, init);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          activeController = controller;
          active = true;
          init?.signal?.addEventListener("abort", () => {
            aborted += 1;
            active = false;
            try { controller.error(new DOMException("Aborted", "AbortError")); } catch { /* already closed */ }
          }, { once: true });
        },
      });
      return Promise.resolve(new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    };
  });
  await page.addInitScript(() => localStorage.setItem("yuchen-onboarding-seen", "1"));
  await mockProductionApis(page);
  await page.goto("/browser/mobile-tour.html");
  await login(page);
  await page.evaluate(async () => {
    const runtime = await import("/src/features/ai/useAiRuntimeConfig.ts");
    runtime.acceptLocalRules();
  });
  await page.locator('[data-tour="nav-ai-diagnosis"]').click();
  await page.getByRole("button", { name: "新对话" }).click();
  await page.locator(".quick-prompts button").first().click();
  await page.evaluate(() => (window as typeof window & { __task10cStreamEmit: (text: string) => void }).__task10cStreamEmit("旧会话片段"));
  await expect(page.locator(".chat-bubble").filter({ hasText: "旧会话片段" })).toBeVisible();

  await page.locator(".ai-history-list > button").nth(1).click();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { __task10cStreamAborted: () => number }).__task10cStreamAborted())).toBe(1);
  await page.evaluate(() => (window as typeof window & { __task10cStreamEmit: (text: string) => void }).__task10cStreamEmit("迟到片段"));
  await page.locator(".ai-history-list > button").first().click();
  await expect(page.locator(".chat-bubble").filter({ hasText: "旧会话片段" })).toBeVisible();
  await expect(page.locator(".ai-chat-main")).not.toContainText("迟到片段");
  await expect(page.locator(".assistant-thinking-trace .typing-dots")).toHaveCount(0);

  await page.locator(".quick-prompts button").first().click();
  await page.locator('button[title="清空对话"]').click();
  await expect.poll(() => page.evaluate(() => (window as typeof window & { __task10cStreamAborted: () => number }).__task10cStreamAborted())).toBe(2);
  await expect(page.locator(".assistant-thinking-trace .typing-dots")).toHaveCount(0);
});
