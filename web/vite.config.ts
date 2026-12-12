import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    include: ['{src,server}/**/*.test.{ts,tsx}'],
    setupFiles: 'src/test-setup.ts',
    // Les pantalles amb tota l'agenda triguen uns 5 s quan totes les proves van alhora.
    testTimeout: 15_000,
  },
})
