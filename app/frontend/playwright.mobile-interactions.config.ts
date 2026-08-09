import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser",
  testMatch: ["mobile-chart-interactions.pw.ts", "mobile-ai-sticky.pw.ts"],
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:4181",
    browserName: "chromium",
    channel: "chromium",
    headless: true,
    hasTouch: true,
    isMobile: true,
  },
  projects: [
    { name: "360px", use: { viewport: { width: 360, height: 800 } } },
    { name: "390px", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: "npm run dev -- --port 4181",
    url: "http://127.0.0.1:4181/browser/mobile-chart.html",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
