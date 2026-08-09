export interface PublicDemoLoginEnvironment {
  VITE_PUBLIC_DEMO_LOGIN_ENABLED?: string;
  VITE_PUBLIC_DEMO_LOGIN_USERNAME?: string;
  VITE_PUBLIC_DEMO_LOGIN_PASSWORD?: string;
}

export interface PublicDemoLoginDefaults {
  enabled: boolean;
  username: string;
  password: string;
}

const enabledValues = new Set(["1", "true", "yes", "on"]);
const blankDefaults: PublicDemoLoginDefaults = { enabled: false, username: "", password: "" };

export function resolvePublicDemoLoginDefaults(env: PublicDemoLoginEnvironment): PublicDemoLoginDefaults {
  const enabled = enabledValues.has((env.VITE_PUBLIC_DEMO_LOGIN_ENABLED ?? "").trim().toLowerCase());
  const username = (env.VITE_PUBLIC_DEMO_LOGIN_USERNAME ?? "").trim();
  const password = env.VITE_PUBLIC_DEMO_LOGIN_PASSWORD ?? "";
  if (!enabled || !username || !password) return { ...blankDefaults };
  return { enabled: true, username, password };
}
