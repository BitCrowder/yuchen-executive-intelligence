import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  testMatch: "mobile-ai-layout.pw.ts",
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:4177",
    browserName: "chromium",
    channel: "chromium",
    headless: true,
  },
  projects: [
    {
      name: "744px portrait",
      use: { viewport: { width: 744, height: 1133 } },
    },
    {
      name: "844x390 coarse",
      use: {
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 4177",
    url: "http://127.0.0.1:4177/browser/mobile-ai.html",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
