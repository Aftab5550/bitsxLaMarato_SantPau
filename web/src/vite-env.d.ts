/// <reference types="vite/client" />

declare module '@fontsource/source-sans-3/*'

interface ImportMetaEnv {
  readonly VITE_API_MODE?: string
  readonly VITE_API_URL?: string
  readonly VITE_DEMO?: string
}
