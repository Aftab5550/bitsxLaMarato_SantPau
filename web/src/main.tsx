import '@fontsource/source-sans-3/400.css'
import '@fontsource/source-sans-3/600.css'
import '@fontsource/source-sans-3/700.css'
import './index.css'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { API_MODE } from '@/api/config'
import { createQueryClient } from '@/api/query-client'
import { createRouter } from '@/app/router'
import { restorePalette } from '@/lib/palette'

restorePalette()

// Amb l'API real, ni MSW ni les dades d'exemple no s'arriben a descarregar.
if (API_MODE === 'mock') {
  const { startMockApi } = await import('./mocks/browser')
  await startMockApi()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={createRouter()} />
    </QueryClientProvider>
  </StrictMode>,
)
