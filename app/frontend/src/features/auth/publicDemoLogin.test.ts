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
    {
      VITE_PUBLIC_DEMO_LOGIN_ENABLED: "false",
      VITE_PUBLIC_DEMO_LOGIN_USERNAME: "demo_owner",
      VITE_PUBLIC_DEMO_LOGIN_PASSWORD: "demo-password-change-me",
    },
    { VITE_PUBLIC_DEMO_LOGIN_ENABLED: "true", VITE_PUBLIC_DEMO_LOGIN_USERNAME: "demo_owner" },
    { VITE_PUBLIC_DEMO_LOGIN_ENABLED: "true", VITE_PUBLIC_DEMO_LOGIN_PASSWORD: "demo-password-change-me" },
  ])("fails closed with blank fields for %o", (env) => {
    expect(resolvePublicDemoLoginDefaults(env)).toEqual({ enabled: false, username: "", password: "" });
  });
});
