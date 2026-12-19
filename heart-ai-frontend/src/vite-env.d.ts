/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_SANTA_GOOD_VIDEO_URL?: string;
  readonly VITE_SANTA_NAUGHTY_VIDEO_URL?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_PAYMENTS_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
