import { createBrowserRouter, type RouteObject } from 'react-router'
import { ca } from '@/i18n/ca'
import { Crash, Home, NotFound, RequireView } from './guards'
import { Layout } from './layout'
import { Login } from './login'
import { PendingScreen } from './pending-screen'
import type { View } from './permissions'

/** Pantalles de les fases següents. Cada una se substitueix pel seu component de `features/`. */
const pending = (path: string, view: View, title: string, detail: string): RouteObject => ({
  path,
  element: (
    <RequireView view={view}>
      <PendingScreen title={title} detail={detail} />
    </RequireView>
  ),
})

export const routes: RouteObject[] = [
  {
    errorElement: <Crash />,
    // Només mentre es descarrega una ruta diferida en obrir la web.
    hydrateFallbackElement: <></>,
    children: [
      { path: '/entrar', element: <Login /> },
      {
        element: <Layout />,
        children: [
          {
            path: '/',
            element: (
              <Home>
                <PendingScreen title={ca.nav.control} detail={ca.pending.control} />
              </Home>
            ),
          },
          pending('/agenda', 'agenda', ca.nav.agenda, ca.pending.agenda),
          pending('/imprevistos', 'incidents', ca.nav.incidents, ca.pending.incidents),
          pending('/imprevistos/:id', 'incidents', ca.titles.incident, ca.pending.incident),
          pending('/participants', 'participants', ca.nav.participants, ca.pending.participants),
          pending('/participants/:id', 'participants', ca.titles.participant, ca.pending.participant),
          pending('/capacitat', 'capacity', ca.nav.capacity, ca.pending.capacity),
          pending('/el-meu-dia', 'my_day', ca.nav.my_day, ca.pending.my_day),
          pending('/estudis', 'studies', ca.nav.studies, ca.pending.studies),
          pending('/estudis/importar', 'studies', ca.titles.importStudy, ca.pending.importStudy),
          pending('/registre', 'audit', ca.nav.audit, ca.pending.audit),
          // Mostra de components, només en desenvolupament. No forma part del producte.
          ...(import.meta.env.DEV
            ? [{ path: '/base', lazy: async () => ({ Component: (await import('./base-preview')).BasePreview }) }]
            : []),
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]

export const createRouter = () => createBrowserRouter(routes)
