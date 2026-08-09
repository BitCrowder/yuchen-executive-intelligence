import { expect, test } from "@playwright/test";

const viewports = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];

for (const viewport of viewports) {
  test(`${viewport.name} public demo login is prefilled and submits once`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let loginBody: unknown = null;
    let loginCount = 0;

    await page.route("**/api/**", (route) => route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "fixture" }),
    }));
    await page.route("**/api/auth/login", async (route) => {
      loginCount += 1;
      loginBody = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          token: "browser-demo-token",
          user: { name: "老板演示账号", role: "owner_admin", role_label: "老板 / 管理员" },
        }),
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
