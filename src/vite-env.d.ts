/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Базовий URL TVmaze API; за замовчуванням https://api.tvmaze.com
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
