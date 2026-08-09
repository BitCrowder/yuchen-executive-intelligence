/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_PUBLIC_DEMO_LOGIN_ENABLED?: string;
  readonly VITE_PUBLIC_DEMO_LOGIN_USERNAME?: string;
  readonly VITE_PUBLIC_DEMO_LOGIN_PASSWORD?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
