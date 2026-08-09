import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  testMatch: "mobile-chart-occlusion.pw.ts",
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:48183",
    browserName: "chromium",
    channel: "chromium",
    headless: true,
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  },
  webServer: {
    command: "npm run dev -- --port 48183",
    url: "http://127.0.0.1:48183/browser/mobile-chart-occlusion.html",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
