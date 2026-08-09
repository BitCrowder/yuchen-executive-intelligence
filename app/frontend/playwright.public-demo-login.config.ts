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
