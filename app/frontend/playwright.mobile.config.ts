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
      name: "360x800",
      use: { viewport: { width: 360, height: 800 } },
    },
    {
      name: "390x844",
      use: { viewport: { width: 390, height: 844 } },
    },
    {
      name: "430x932",
      use: { viewport: { width: 430, height: 932 } },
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
