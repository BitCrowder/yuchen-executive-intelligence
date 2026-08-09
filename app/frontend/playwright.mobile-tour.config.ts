import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./browser", testMatch: ["mobile-tour-font.pw.ts", "mobile-history.pw.ts"], workers: 1, reporter: "line",
  use: { baseURL: "http://127.0.0.1:4179", browserName: "chromium", channel: "chromium", headless: true, viewport: { width: 390, height: 844 } },
  webServer: { command: "npm run dev -- --port 4179", url: "http://127.0.0.1:4179/browser/mobile-tour.html", reuseExistingServer: false, timeout: 120_000 },
});
