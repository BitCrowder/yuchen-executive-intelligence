import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  testMatch: "mobile-focus.pw.ts",
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:4178",
    browserName: "chromium",
    channel: "chromium",
    headless: true,
    viewport: { width: 744, height: 1133 },
  },
  webServer: {
    command: "npm run dev -- --port 4178",
    url: "http://127.0.0.1:4178/browser/mobile-focus.html",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
