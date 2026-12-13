import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const MOCKS = ['@/mocks/*', '**/mocks/*']

export default defineConfig([
  globalIgnores(['dist', 'dist-server', 'public/mockServiceWorker.js']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: { globals: globals.browser },
  },
  {
    // Els components no poden saber que les dades són simulades.
    files: ['src/{app,components,features,lib,i18n,api}/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...MOCKS, '@/portal/*', '**/portal/*'] }],
    },
  },
  {
    // L'única porta entre les dues webs és el router.
    files: ['src/app/router.tsx'],
    rules: { 'no-restricted-imports': ['error', { patterns: MOCKS }] },
  },
  {
    files: ['src/portal/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [...MOCKS, '**/features/**', '**/app/*'] }],
    },
  },
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // shadcn exporta les variants al costat del component, i algunes pantalles, les seves dades de sessió.
    files: ['src/components/ui/**/*.tsx', 'src/features/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
